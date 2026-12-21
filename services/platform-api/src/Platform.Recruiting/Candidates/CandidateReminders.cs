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
                var person = await db.Set<Person>().AsNoTracking().SingleAsync(p => p.Uid == c.PersonId, ct);
                if (person.Email is null)
                    return ApiResults.Conflict(CandidateInvitation.NoEmail);
                // Review round 2: the 24-hour slot is claimed in a short transaction under the candidate's row lock alone (the
                // vacante is not locked: a reminder decides nothing about it), and no lock is held during the send. The claim is
                // the email row itself, committed before the send: a second click waits for the claim and then finds it (409); a
                // failed send deletes it again; a send that went out is never repeated, since nothing is left to commit after it.
                var now = clock.UtcNow;
                var since = now - MinInterval;
                List<string> pending;
                var claim = new CandidateEmail
                {
                    CandidateId = id,
                    Kind = CandidateEmails.DocumentsReminderKind,
                    SentTo = person.Email,
                    SentBy = ctx.RequiredPrincipal.UserId,
                    ActingForUserId = ctx.ActingFor?.UserId,
                    SentAt = now,
                };
                await using (var tx = await db.Database.BeginTransactionAsync(ct))
                {
                    await CandidateLocks.CandidateAsync(db, id, ct);
                    // Read again under the lock: a stage move or a pause that committed meanwhile closes it (review round 2).
                    if (!await CandidateEmails.Open(db).AnyAsync(x => x.Uid == id
                            && !db.Set<JobOpening>().Any(o => o.Uid == x.JobOpeningId && o.Status == OpeningStatus.Paused), ct))
                        return ApiResults.Conflict(CandidateMessages.ReminderClosed);
                    if (await db.Set<CandidateEmail>().AnyAsync(e => e.CandidateId == id && e.Kind == CandidateEmails.DocumentsReminderKind
                            && e.SentAt > since, ct))
                        return ApiResults.Conflict(CandidateMessages.ReminderTooSoon);
                    var template = await db.Set<JobOpening>().Where(o => o.Uid == c.JobOpeningId).Select(o => o.DocumentTemplateId).SingleAsync(ct);
                    var checklist = await DocumentEndpoints.Checklist(db, c.PersonId, template, clock.Today(), false, ct);
                    pending = (checklist?.Items ?? [])
                        .Where(i => i.IsRequired && (i.Current is null
                            || i.Current.Status is DocumentStatus.Pending or DocumentStatus.Rejected or DocumentStatus.Expired))
                        .Select(i => i.NameEs).ToList();
                    if (pending.Count == 0)
                        return ApiResults.Conflict(CandidateMessages.NothingToRemind);
                    db.Add(claim);
                    await db.SaveChangesAsync(ct);
                    await tx.CommitAsync(ct);
                }
                var opening = (await OpeningQueries.PublicNames(db, [c.JobOpeningId], ct))[c.JobOpeningId];
                try
                {
                    await email.SendAsync(CandidateEmails.DocumentsReminder(person.Email, PersonText.Display(person.FirstNames), opening,
                        pending, links.Candidates), ct);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    Failed(logs.CreateLogger(typeof(CandidateReminders)), e, id);
                    // Not sent: the claim goes, so the Historial does not show it and it can be tried again at once.
                    await db.Set<CandidateEmail>().Where(x => x.Id == claim.Id).ExecuteDeleteAsync(CancellationToken.None);
                    return ApiResults.Conflict(CandidateMessages.ReminderSendFailed);
                }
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
