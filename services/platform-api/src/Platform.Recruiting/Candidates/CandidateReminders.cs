using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>«Recordar documentos pendientes»: the address it went to and the documents it listed.</summary>
public sealed record DocumentsReminderResultDto(string Email, IReadOnlyList<string> Documents);

/// <summary>
/// PLAN D134 (audit R-20): staff email the candidate the required documents of the application's checklist that are missing,
/// rejected or expired, with a link to «Mis documentos». Only an open application on a vacante that is not paused (D107, D118),
/// at most once every 24 hours per application (409), never automatic. Kept in «Historial» like every candidate email.
/// </summary>
internal static class CandidateReminders
{
    public static readonly TimeSpan MinInterval = TimeSpan.FromHours(24);

    public static void Map(RouteGroupBuilder g) =>
        g.MapPost("/{id:guid}/documents-reminder", async (Guid id, DbContext db, RequestContext ctx, IClock clock, IEmailSender email,
                AppLinks links, ILoggerFactory logs, CancellationToken ct) =>
            {
                if (await RecruitingScope.Candidates(db, ctx).AsNoTracking().SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                if (!await CandidateEmails.Open(db).AnyAsync(x => x.Uid == id
                        && !db.Set<JobOpening>().Any(o => o.Uid == x.JobOpeningId && o.Status == OpeningStatus.Paused), ct))
                    return ApiResults.Conflict(CandidateMessages.ReminderClosed);
                var person = await db.Set<Person>().AsNoTracking().SingleAsync(p => p.Uid == c.PersonId, ct);
                if (person.Email is null)
                    return ApiResults.Conflict(CandidateInvitation.NoEmail);
                // Review round 1: the 24-hour limit is atomic. The candidate's row is locked, the email row is written in the same
                // transaction before the send, and the transaction commits only once the email went out: a second click waits and
                // then finds today's reminder (409); a failed send leaves no row behind.
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                await CandidateLocks.LockAsync(db, c.JobOpeningId, id, ct);
                var now = clock.UtcNow;
                var since = now - MinInterval;
                if (await db.Set<CandidateEmail>().AnyAsync(e => e.CandidateId == id && e.Kind == CandidateEmails.DocumentsReminderKind
                        && e.SentAt > since, ct))
                    return ApiResults.Conflict(CandidateMessages.ReminderTooSoon);
                var template = await db.Set<JobOpening>().Where(o => o.Uid == c.JobOpeningId).Select(o => o.DocumentTemplateId).SingleAsync(ct);
                var checklist = await DocumentEndpoints.Checklist(db, c.PersonId, template, clock.Today(), false, ct);
                var pending = (checklist?.Items ?? [])
                    .Where(i => i.IsRequired && (i.Current is null
                        || i.Current.Status is DocumentStatus.Pending or DocumentStatus.Rejected or DocumentStatus.Expired))
                    .Select(i => i.NameEs).ToList();
                if (pending.Count == 0)
                    return ApiResults.Conflict(CandidateMessages.NothingToRemind);
                var opening = (await OpeningQueries.PublicNames(db, [c.JobOpeningId], ct))[c.JobOpeningId];
                db.Add(new CandidateEmail
                {
                    CandidateId = id,
                    Kind = CandidateEmails.DocumentsReminderKind,
                    SentTo = person.Email,
                    SentBy = ctx.RequiredPrincipal.UserId,
                    ActingForUserId = ctx.ActingFor?.UserId,
                    SentAt = now,
                });
                await db.SaveChangesAsync(ct);
                try
                {
                    await email.SendAsync(CandidateEmails.DocumentsReminder(person.Email, PersonText.Display(person.FirstNames), opening,
                        pending, links.Candidates), ct);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    Failed(logs.CreateLogger(typeof(CandidateReminders)), e, id);
                    return ApiResults.Conflict(CandidateMessages.ReminderSendFailed);
                }
                await tx.CommitAsync(ct);
                return TypedResults.Ok(new DocumentsReminderResultDto(person.Email, pending));
            })
            .WithName("SendDocumentsReminder").Produces<DocumentsReminderResultDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .Invalidates(CandidateEndpoints.Tag).RequireAccess(RecruitingScope.Staff);

    private static void Failed(ILogger logger, Exception e, Guid id) => FailedLog(logger, e, id);

    private static readonly Action<ILogger, Guid, Exception?> FailedLogAction =
        LoggerMessage.Define<Guid>(LogLevel.Error, new EventId(0, "DocumentsReminderFailed"), "Documents reminder of {Id} failed");

    private static void FailedLog(ILogger logger, Exception e, Guid id) => FailedLogAction(logger, id, e);
}
