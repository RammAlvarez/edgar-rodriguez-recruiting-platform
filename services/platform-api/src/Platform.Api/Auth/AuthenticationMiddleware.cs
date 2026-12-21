using Microsoft.EntityFrameworkCore;
using Platform.Core.Access;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Serilog.Context;

namespace Platform.Api.Auth;

/// <summary>
/// For <c>/v1</c>: bearer token → <see cref="IAuthProvider.VerifyAsync"/> → uid → <c>users</c> row (role, active, grants)
/// → <see cref="RequestContext"/>. Cover mode (<c>X-Acting-For</c>) is accepted only for Administradores (DATA_MODEL §8).
/// A token with no users row is a candidate when its <em>verified</em> email belongs to exactly one person with an
/// application (PLAN D77). Requests without a token continue without a principal; the route's access filter answers 401.
/// </summary>
public sealed class AuthenticationMiddleware(RequestDelegate next)
{
    public const string ActingForHeader = "X-Acting-For";

    /// <summary>What a user pending the MFA code may still call: who they are, the session start, and the MFA routes.</summary>
    private static bool MfaExempt(HttpRequest request) =>
        request.Path.Equals("/v1/me", StringComparison.OrdinalIgnoreCase)
        || request.Path.Equals("/v1/me/sessions", StringComparison.OrdinalIgnoreCase)
        || request.Path.StartsWithSegments("/v1/me/mfa", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// What cover mode of an inactive recruiter allows: reads, the read-style POSTs in <see cref="ReadStylePosts"/> (exports and
    /// downloads, which only write their audit row), the Administrador's own session (<c>/v1/me</c>) and the bell's routes. In
    /// cover mode the bell lists the covered recruiter's notifications, read only: marking them read answers 403 in the route
    /// itself (PLAN D141), so letting <c>/v1/notifications</c> through writes nothing for her.
    /// </summary>
    public static bool ReadsOnly(HttpRequest request) =>
        HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method) || HttpMethods.IsOptions(request.Method)
        || (HttpMethods.IsPost(request.Method) && IsReadStylePost(request.Path))
        || request.Path.StartsWithSegments("/v1/me", StringComparison.OrdinalIgnoreCase)
        || request.Path.StartsWithSegments("/v1/notifications", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// The POSTs that read: they build a file from data the caller may already see and write only the export's audit row.
    /// An explicit list of whole routes (<c>{id}</c> must be a GUID), never a pattern, so no write can slip through by its path.
    /// A new export route is added here on purpose.
    /// </summary>
    public static readonly string[] ReadStylePosts =
    [
        "/v1/recruiting-reports/exports",
        "/v1/payroll-reports/exports",
        "/v1/payroll/periods/{id}/exports",
        "/v1/payroll/payment-batches/{id}/download",
        "/v1/card-batches/{id}/download",
    ];

    private static bool IsReadStylePost(PathString path)
    {
        var segments = (path.Value ?? "").TrimEnd('/').Split('/');
        return ReadStylePosts.Any(route =>
        {
            var template = route.Split('/');
            if (template.Length != segments.Length)
                return false;
            for (var i = 0; i < template.Length; i++)
            {
                var ok = template[i] == "{id}"
                    ? Guid.TryParse(segments[i], out _)
                    : string.Equals(template[i], segments[i], StringComparison.OrdinalIgnoreCase);
                if (!ok)
                    return false;
            }
            return true;
        });
    }

    public async Task InvokeAsync(HttpContext http, RequestContext ctx, IAuthProvider auth, DbContext db)
    {
        ctx.RequestId = http.TraceIdentifier;
        if (!http.Request.Path.StartsWithSegments("/v1"))
        {
            await next(http);
            return;
        }

        var header = http.Request.Headers.Authorization.ToString();
        if (header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            var identity = await auth.VerifyAsync(header["Bearer ".Length..].Trim(), http.RequestAborted);
            if (identity is null)
            {
                await ApiResults.Unauthorized("Tu sesión expiró. Vuelve a iniciar sesión.").ExecuteAsync(http);
                return;
            }

            var user = await db.Set<User>().AsNoTracking()
                .Include(u => u.Permissions)
                .SingleOrDefaultAsync(u => u.AuthUid == identity.Uid, http.RequestAborted);
            if (user is null)
            {
                var problem = await ResolveCandidateAsync(ctx, identity, db, http.RequestAborted);
                if (problem is not null)
                {
                    await problem.ExecuteAsync(http);
                    return;
                }
                using (LogContext.PushProperty("personId", ctx.Candidate!.PersonId))
                    await next(http);
                return;
            }
            if (!user.IsActive)
            {
                await ApiResults.Forbidden(AccessMessages.Inactive).ExecuteAsync(http);
                return;
            }

            // Users are authorised by uid alone, so the provider must vouch for the mailbox: an account somebody self-registered
            // with the invited address stays unverified until its owner uses the password-setup link (staff) or signs in with the
            // email link (Cliente users), both of which verify it.
            if (!identity.EmailVerified)
            {
                await ApiResults.Forbidden(AccessMessages.EmailNotVerified).ExecuteAsync(http);
                return;
            }

            ctx.AuthTime = identity.AuthTime;
            var mfaEnabled = user.MfaEnabledAt is not null;
            var mfaVerified = mfaEnabled && identity.AuthTime is { } signedInAt
                && await db.Set<MfaSession>().AnyAsync(s => s.UserId == user.Uid && s.AuthTime == signedInAt, http.RequestAborted);
            ctx.Principal = new Principal(user.Uid, user.DisplayName, user.Email, user.Role, user.ClientId, user.MfaRequired,
                user.Role == UserRole.Administrator
                    ? user.Permissions.Select(p => new Grant(p.Module, p.ClientId)).ToList()
                    : [],
                mfaEnabled, mfaVerified, user.Phone, user.UnansweredCommentsDigest);

            // Verificación en dos pasos (D89): staff who have it, or must, pass the code before anything but /me and /me/mfa.
            if (user.Role is UserRole.Administrator or UserRole.Recruiter && (mfaEnabled || user.MfaRequired) && !mfaVerified
                && !MfaExempt(http.Request))
            {
                await MfaEndpoints.Problem(enrolled: mfaEnabled).ExecuteAsync(http);
                return;
            }

            if (http.Request.Headers.TryGetValue(ActingForHeader, out var actingFor) && actingFor.ToString() is { Length: > 0 } raw)
            {
                if (user.Role != UserRole.Administrator)
                {
                    await ApiResults.Forbidden(AccessMessages.CoverModeAdminOnly).ExecuteAsync(http);
                    return;
                }
                var recruiter = Guid.TryParse(raw, out var recruiterId)
                    ? await db.Set<User>().AsNoTracking().SingleOrDefaultAsync(
                        u => u.Uid == recruiterId && u.Role == UserRole.Recruiter, http.RequestAborted)
                    : null;
                if (recruiter is null)
                {
                    await ApiResults.Forbidden(AccessMessages.CoverModeTargetInvalid).ExecuteAsync(http);
                    return;
                }
                // PLAN D122: an inactive recruiter can still be covered, to read her history; nothing is written for her.
                if (!recruiter.IsActive && !ReadsOnly(http.Request))
                {
                    await ApiResults.Forbidden(AccessMessages.CoverModeReadOnly).ExecuteAsync(http);
                    return;
                }
                ctx.ActingFor = new ActingFor(recruiter.Uid, recruiter.DisplayName);
            }
        }

        using (LogContext.PushProperty("userId", ctx.Principal?.UserId))
        using (LogContext.PushProperty("actingForUserId", ctx.ActingFor?.UserId))
        {
            await next(http);
        }
    }

    private static async Task<IResult?> ResolveCandidateAsync(RequestContext ctx, VerifiedIdentity identity, DbContext db,
        CancellationToken ct)
    {
        if (!identity.EmailVerified || identity.Email is not { Length: > 0 } email)
            return ApiResults.Forbidden(AccessMessages.NoAccount);
        var address = email.Trim().ToLowerInvariant();
        var people = await db.Set<Person>().AsNoTracking()
            .Where(p => p.Email == address && p.DeletedAt == null && db.Set<Candidate>().Any(c => c.PersonId == p.Uid))
            .Select(p => new { p.Uid, p.FirstNames, p.LastNamePaternal }).Take(2).ToListAsync(ct);
        if (people.Count == 0)
            return ApiResults.Forbidden(AccessMessages.NoAccount);
        if (people.Count > 1)
            return ApiResults.Forbidden(AccessMessages.CandidateEmailShared);
        var p = people[0];
        ctx.Candidate = new CandidatePrincipal(p.Uid, PersonText.Display($"{p.FirstNames} {p.LastNamePaternal}"), address);
        return null;
    }
}
