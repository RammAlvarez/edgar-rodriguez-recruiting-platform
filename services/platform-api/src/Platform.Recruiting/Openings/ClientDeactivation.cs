using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Clients;
using Platform.Core.Http;
using Platform.Core.Users;

namespace Platform.Recruiting.Openings;

public sealed record DeactivationOpeningDto(Guid Id, string Name, OpeningStatus Status);

public sealed record DeactivationUserDto(Guid Id, string DisplayName, string Email);

/// <summary>
/// What deactivating a client touches (PLAN D152, audit A-17): its vacantes abiertas or en proceso and its active portal users.
/// <see cref="CanDeactivatePortalUsers"/>: the caller holds Usuarios, so the option is offered and <see cref="PortalUsers"/> names
/// them; without it the list is empty and only <see cref="PortalUserCount"/> says how many (review round 1). Its Nómina side
/// (<see cref="PayrollGroups"/> active groups, <see cref="PayrollEmployees"/> employees not dados de baja) is only counted:
/// deactivating the client changes nothing there.
/// </summary>
public sealed record ClientDeactivationImpactDto(bool IsActive, IReadOnlyList<DeactivationOpeningDto> OpenOpenings,
    IReadOnlyList<DeactivationUserDto> PortalUsers, bool CanDeactivatePortalUsers, int PortalUserCount, int PayrollGroups,
    int PayrollEmployees);

/// <summary>
/// «Desactivar cliente» (PLAN D152): the client becomes inactive; optionally its open vacantes are paused (D118 effects, with
/// <see cref="Reason"/>, default «Cliente inactivo») and its portal users deactivated (needs the Usuarios grant).
/// </summary>
public sealed record DeactivateClientRequest(bool PauseOpenings, bool DeactivatePortalUsers, string? Reason = null);

public sealed record ClientDeactivationResultDto(int OpeningsPaused, int PortalUsersDeactivated);

/// <summary>
/// PLAN D152 (audit §9 #28: A-17): deactivating a client says what it leaves behind and offers to pause its open vacantes and to
/// deactivate its portal users. The API enforces nothing new beyond those options; every change is audited (stamped rows).
/// </summary>
public static class ClientDeactivation
{
    public const string DefaultReason = "Cliente inactivo";
    public const string AlreadyInactive = "El cliente ya está inactivo.";
    public const string UsersGrantRequired = "Desactivar a sus usuarios del portal requiere el permiso de Usuarios.";

    private static readonly AccessRule Access = AccessRule.Administrator(PermissionModule.Recruiting);

    public static IEndpointRouteBuilder MapClientDeactivationEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/clients").WithTags("Clients");
        g.MapGet("/{id:guid}/deactivation-impact", Impact).WithName("GetClientDeactivationImpact")
            .Produces<ClientDeactivationImpactDto>().ProducesProblem(StatusCodes.Status404NotFound).RequireAccess(Access);
        g.MapPost("/{id:guid}/deactivate", Deactivate).WithName("DeactivateClient").Validate<DeactivateClientRequest>()
            .Produces<ClientDeactivationResultDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status403Forbidden).ProducesProblem(StatusCodes.Status409Conflict)
            .Invalidates(ClientEndpoints.Tag, OpeningEndpoints.Tag, UserEndpoints.Tag).RequireAccess(Access);
        return v1;
    }

    private static IQueryable<JobOpening> Open(DbContext db, Guid clientId) =>
        db.Set<JobOpening>().Where(o => o.ClientId == clientId && (o.Status == OpeningStatus.Open || o.Status == OpeningStatus.InProgress));

    private static IQueryable<User> PortalUsers(DbContext db, Guid clientId) =>
        db.Set<User>().Where(u => u.Role == UserRole.Client && u.ClientId == clientId && u.IsActive);

    private static async Task<IResult> Impact(Guid id, DbContext db, RequestContext ctx, IClientPayrollFootprint payroll,
        CancellationToken ct)
    {
        if (await db.Set<Client>().Where(c => c.Uid == id).Select(c => (bool?)c.IsActive).SingleOrDefaultAsync(ct) is not { } active)
            return ApiResults.NotFound(ClientEndpoints.NotFound);
        var openings = await Open(db, id).OrderBy(o => o.RequestedAt).Select(o => new { o.Uid, o.Status }).ToListAsync(ct);
        var names = await OpeningQueries.DisplayNames(db, openings.Select(o => o.Uid).ToList(), ct);
        // Who the portal users are (names and emails) is the Usuarios grant's to see; without it, only how many.
        var canUsers = ctx.RequiredPrincipal.HasGrant(PermissionModule.Users);
        var userCount = await PortalUsers(db, id).CountAsync(ct);
        var users = canUsers
            ? await PortalUsers(db, id).OrderBy(u => u.DisplayName).Select(u => new DeactivationUserDto(u.Uid, u.DisplayName, u.Email))
                .ToListAsync(ct)
            : [];
        var footprint = await payroll.CountAsync(id, ct);
        return TypedResults.Ok(new ClientDeactivationImpactDto(active,
            openings.Select(o => new DeactivationOpeningDto(o.Uid, names[o.Uid], o.Status)).ToList(), users, canUsers, userCount,
            footprint.ActiveGroups, footprint.ActiveEmployees));
    }

    private static async Task<IResult> Deactivate(Guid id, DeactivateClientRequest r, DbContext db, RequestContext ctx, IClock clock,
        CancellationToken ct)
    {
        if (!await db.Set<Client>().AnyAsync(c => c.Uid == id, ct))
            return ApiResults.NotFound(ClientEndpoints.NotFound);
        if (r.DeactivatePortalUsers && !ctx.RequiredPrincipal.HasGrant(PermissionModule.Users))
            return ApiResults.Forbidden(UsersGrantRequired);

        // Review round 2: the client's row is locked and read under the lock, so two submits at once deactivate (and pause, and
        // bell) once; the second one waits and then finds it inactive (409).
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM platform.clients WHERE uid = {id} FOR NO KEY UPDATE", ct);
        var client = await db.Set<Client>().SingleAsync(c => c.Uid == id, ct);
        if (!client.IsActive)
            return ApiResults.Conflict(AlreadyInactive);
        client.IsActive = false;
        var paused = 0;
        if (r.PauseOpenings)
        {
            // PLAN D118's pause: stages and interviews kept, no email; the client sees the motivo; líder and apoyo hear of it.
            var reason = r.Reason.Clean() ?? DefaultReason;
            foreach (var o in await Open(db, id).Include(o => o.Recruiters).ToListAsync(ct))
            {
                var from = o.Status;
                o.Status = OpeningStatus.Paused;
                OpeningRules.AddEvent(db, ctx, clock, o, OpeningEventKind.StatusChanged, from, OpeningStatus.Paused, reason);
                await OpeningRules.NotifyStatusChangedAsync(db, ctx, clock, o, OpeningStatus.Paused, reason, ct);
                paused++;
            }
        }
        var deactivated = 0;
        if (r.DeactivatePortalUsers)
            foreach (var u in await PortalUsers(db, id).ToListAsync(ct))
            {
                u.IsActive = false;
                deactivated++;
            }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return TypedResults.Ok(new ClientDeactivationResultDto(paused, deactivated));
    }
}

internal sealed class DeactivateClientRequestValidator : AbstractValidator<DeactivateClientRequest>
{
    public DeactivateClientRequestValidator() =>
        RuleFor(r => r.Reason).MaximumLength(300).WithMessage("Admite hasta 300 caracteres.");
}
