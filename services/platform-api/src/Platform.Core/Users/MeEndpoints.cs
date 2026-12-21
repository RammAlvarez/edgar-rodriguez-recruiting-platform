using System.Collections.Concurrent;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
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

public static partial class MeEndpoints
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
        // Review round 1: at most one a minute per user (429), and a failed send is logged without the link or the email.
        v1.MapPost("/me/password-email", async (RequestContext ctx, DbContext db, IAuthProvider auth, IEmailSender email,
                AppLinks links, IClock clock, ILoggerFactory logs, CancellationToken ct) =>
            {
                var userId = ctx.RequiredPrincipal.UserId;
                var now = clock.UtcNow;
                if (!TryTakePasswordEmailSlot(userId, now))
                    return TypedResults.Problem(title: "Demasiadas solicitudes", detail: PasswordEmailTooSoon,
                        statusCode: StatusCodes.Status429TooManyRequests);
                var user = await db.Set<User>().AsNoTracking().SingleAsync(u => u.Uid == userId, ct);
                try
                {
                    var link = await UserEndpoints.PasswordSetupLink(user.Email, auth, links, ct);
                    await email.SendAsync(PasswordChangeEmail.Build(user, link), ct);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    // The slot is given back: nothing went out, so trying again right away is fine.
                    LastPasswordEmail.TryRemove(new KeyValuePair<Guid, DateTimeOffset>(userId, now));
                    PasswordEmailFailed(logs.CreateLogger(typeof(MeEndpoints)), e.GetType().Name, userId);
                    return ApiResults.Conflict("No se pudo enviar el correo. Inténtalo de nuevo en unos minutos.");
                }
                return Results.Ok(new PasswordEmailResultDto(user.Email));
            })
            .WithName("SendMyPasswordEmail")
            .WithTags("Users")
            .Produces<PasswordEmailResultDto>()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status429TooManyRequests)
            .RequireAccess(AccessRule.ForRoles(UserRole.Administrator, UserRole.Recruiter))
            // Nothing cached changes; the tag only satisfies the mutation convention.
            .Invalidates("me");
        return v1;
    }

    public static readonly TimeSpan PasswordEmailInterval = TimeSpan.FromMinutes(1);

    public const string PasswordEmailTooSoon = "Ya te enviamos el correo hace un momento. Revisa tu bandeja o inténtalo de nuevo en un minuto.";

    /// <summary>
    /// The last «Cambiar contraseña» email per user, in this instance's memory (like the rate limits of D92: with several
    /// instances a user can reach it once per instance).
    /// </summary>
    private static readonly ConcurrentDictionary<Guid, DateTimeOffset> LastPasswordEmail = new();

    /// <summary>Takes the user's slot atomically: false when one was taken less than a minute ago.</summary>
    private static bool TryTakePasswordEmailSlot(Guid userId, DateTimeOffset now)
    {
        while (true)
        {
            if (!LastPasswordEmail.TryGetValue(userId, out var last))
            {
                if (LastPasswordEmail.TryAdd(userId, now))
                    return true;
                continue;
            }
            if (now - last < PasswordEmailInterval && now >= last)
                return false;
            if (LastPasswordEmail.TryUpdate(userId, now, last))
                return true;
        }
    }

    // Only the exception's type and the user: never the link, the address or the email's body (CLAUDE.md).
    [LoggerMessage(Level = LogLevel.Error, Message = "Password email to user {UserId} failed ({ErrorType})")]
    private static partial void PasswordEmailFailed(ILogger logger, string errorType, Guid userId);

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
