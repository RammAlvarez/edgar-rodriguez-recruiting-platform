using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Audit;
using Platform.Core.Http;

namespace Platform.Core.Users;

public sealed record GrantDto(PermissionModule Module, Guid? ClientId);

public sealed record ActingForDto(Guid Id, string DisplayName);

/// <summary>Who is signed in: a <c>users</c> role, or <see cref="Candidate"/> — a person with no users row (PLAN D77).</summary>
public enum MeRole
{
    Administrator,
    Recruiter,
    Client,
    Candidate,
}

/// <summary>
/// What the apps learn about the signed-in user (D36): role, grants and client scope come from the database. For a candidate
/// <see cref="Id"/> and <see cref="PersonId"/> are the person's id.
/// </summary>
public sealed record MeDto(
    Guid Id,
    string DisplayName,
    string Email,
    MeRole Role,
    Guid? ClientId,
    bool MfaRequired,
    IReadOnlyList<GrantDto> Grants,
    ActingForDto? ActingFor,
    Guid? PersonId,
    bool MfaEnabled = false,
    bool MfaVerified = false,
    string? Phone = null,
    bool UnansweredCommentsDigest = false);

/// <summary>Where the «Cambiar contraseña» link went (PLAN D138).</summary>
public sealed record PasswordEmailResultDto(string Email);

public static class MeEndpoints
{
    public static IEndpointRouteBuilder MapMeEndpoints(this IEndpointRouteBuilder v1)
    {
        v1.MapGet("/me", (RequestContext ctx) => TypedResults.Ok(Me(ctx)))
            .WithName("GetMe")
            .WithTags("Users")
            .RequireAccess(AccessRule.AnySignedInUser);

        // Called by the apps once per sign-in (and app start): last access, invitation accepted, audit «login».
        v1.MapPost("/me/sessions", async (RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
            {
                var now = clock.UtcNow;
                if (ctx.Candidate is { } candidate)
                {
                    // No users row to stamp: the login is recorded against the person (D77).
                    db.Add(new AuditEntry
                    {
                        OccurredAt = now,
                        Action = AuditAction.Login,
                        SchemaName = "platform",
                        TableName = "people",
                        RowId = candidate.PersonId,
                        RequestId = ctx.RequestId,
                    });
                    await db.SaveChangesAsync(ct);
                    return TypedResults.Ok(Me(ctx));
                }
                var user = await db.Set<User>().SingleAsync(u => u.Uid == ctx.RequiredPrincipal.UserId, ct);
                user.LastLoginAt = now;
                user.AcceptedAt ??= now;
                db.Add(new AuditEntry
                {
                    OccurredAt = now,
                    UserId = user.Uid,
                    Action = AuditAction.Login,
                    SchemaName = "platform",
                    TableName = "users",
                    RowId = user.Uid,
                    RequestId = ctx.RequestId,
                });
                await db.SaveChangesAsync(ct);
                return TypedResults.Ok(Me(ctx));
            })
            .WithName("StartSession")
            .WithTags("Users")
            .RequireAccess(AccessRule.AnySignedInUser)
            .Invalidates(UserEndpoints.Tag);

        // «Mi perfil»: a staff user's own celular, shown to their clients and candidates (PLAN D104).
        v1.MapPut("/me/profile", async (UpdateMyProfileRequest r, RequestContext ctx, DbContext db, CancellationToken ct) =>
            {
                var user = await db.Set<User>().SingleAsync(u => u.Uid == ctx.RequiredPrincipal.UserId, ct);
                user.Phone = r.Phone.Clean();
                // PLAN D141: only an Administrador opts in to the unanswered-comments digest; left out, it stays as it is.
                if (r.UnansweredCommentsDigest is { } digest)
                {
                    if (digest && user.Role != UserRole.Administrator)
                        return ApiResults.Validation(new Dictionary<string, string[]>
                        {
                            ["unansweredCommentsDigest"] = ["Este resumen es solo para administradores."],
                        });
                    user.UnansweredCommentsDigest = digest;
                }
                await db.SaveChangesAsync(ct);
                return Results.Ok(Me(ctx) with { Phone = user.Phone, UnansweredCommentsDigest = user.UnansweredCommentsDigest });
            })
            .WithName("UpdateMyProfile")
            .WithTags("Users")
            .Validate<UpdateMyProfileRequest>()
            .Produces<MeDto>()
            .RequireAccess(AccessRule.ForRoles(UserRole.Administrator, UserRole.Recruiter))
            .Invalidates("me", UserEndpoints.Tag);

        // PLAN D138: «Cambiar contraseña» emails the «Define tu contraseña» link (D113) to the signed-in staff user.
        v1.MapPost("/me/password-email", async (RequestContext ctx, DbContext db, IAuthProvider auth, IEmailSender email,
                AppLinks links, CancellationToken ct) =>
            {
                var user = await db.Set<User>().AsNoTracking().SingleAsync(u => u.Uid == ctx.RequiredPrincipal.UserId, ct);
                try
                {
                    var link = await UserEndpoints.PasswordSetupLink(user.Email, auth, links, ct);
                    await email.SendAsync(PasswordChangeEmail.Build(user, link), ct);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    return ApiResults.Conflict("No se pudo enviar el correo. Inténtalo de nuevo en unos minutos.");
                }
                return Results.Ok(new PasswordEmailResultDto(user.Email));
            })
            .WithName("SendMyPasswordEmail")
            .WithTags("Users")
            .Produces<PasswordEmailResultDto>()
            .RequireAccess(AccessRule.ForRoles(UserRole.Administrator, UserRole.Recruiter))
            // Nothing cached changes; the tag only satisfies the mutation convention.
            .Invalidates("me");
        return v1;
    }

    private static MeDto Me(RequestContext ctx)
    {
        if (ctx.Candidate is { } c)
            return new MeDto(c.PersonId, c.DisplayName, c.Email, MeRole.Candidate, null, false, [], null, c.PersonId);
        var p = ctx.RequiredPrincipal;
        var role = p.Role switch
        {
            UserRole.Administrator => MeRole.Administrator,
            UserRole.Recruiter => MeRole.Recruiter,
            _ => MeRole.Client,
        };
        return new MeDto(p.UserId, p.DisplayName, p.Email, role, p.ClientId, p.MfaRequired,
            p.Grants.Select(g => new GrantDto(g.Module, g.ClientId)).ToList(),
            ctx.ActingFor is { } a ? new ActingForDto(a.UserId, a.DisplayName) : null, null, p.MfaEnabled, p.MfaVerified, p.Phone,
            p.UnansweredCommentsDigest);
    }
}
