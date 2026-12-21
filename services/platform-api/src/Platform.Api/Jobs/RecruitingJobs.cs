using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Abstractions;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Portal;

namespace Platform.Api.Jobs;

/// <summary>
/// <c>interview-reminders</c>, daily (PLAN D119): each «Pendiente» interview of tomorrow (Monterrey calendar) is reminded to the
/// candidate by email once — <see cref="Interview.ReminderSentAt"/> marks it, and a new date clears it. Only open applications
/// on a vacante that is not paused, of a person with an email (<see cref="CandidateEmails.Reachable"/>, D107, D118): the others
/// are not claimed, so <c>reminder_sent_at</c> means «reminded» and an interview whose vacante is resumed before its day is
/// still reminded. Each interview is claimed before its email goes: a conditional update sets
/// <c>reminder_sent_at</c> where it is still null (and the date and «Pendiente» are unchanged), and only the run whose update
/// touched the row sends, so two runs at once (a retried Cloud Scheduler call, two instances) remind once. Sending is
/// best-effort: a send that fails after the claim is logged (never the body) and not retried.
/// </summary>
public sealed class InterviewRemindersJob(DbContext db, IClock clock, IEmailSender email, AppLinks links, ILoggerFactory logs) : IJob
{
    public string Name => "interview-reminders";

    public async Task<object> RunAsync(CancellationToken cancellationToken)
    {
        var ct = cancellationToken;
        var zone = TimeZoneInfo.FindSystemTimeZoneById(ClockExtensions.DefaultTimeZone);
        var tomorrow = clock.Today().AddDays(1).ToDateTime(TimeOnly.MinValue);
        var from = new DateTimeOffset(tomorrow, zone.GetUtcOffset(tomorrow)).ToUniversalTime();
        var dayAfter = tomorrow.AddDays(1);
        var to = new DateTimeOffset(dayAfter, zone.GetUtcOffset(dayAfter)).ToUniversalTime();
        var due = await db.Set<Interview>().AsNoTracking()
            .Where(i => i.Outcome == InterviewOutcome.Pending && i.ReminderSentAt == null && i.ScheduledAt >= from && i.ScheduledAt < to)
            .Where(i => CandidateEmails.Reachable(db).Any(c => c.Uid == i.CandidateId))
            .OrderBy(i => i.ScheduledAt).Select(i => new { i.Id, i.CandidateId, i.ScheduledAt, i.Location }).ToListAsync(ct);
        var sent = 0;
        foreach (var i in due)
        {
            var now = clock.UtcNow;
            var claimed = await db.Set<Interview>()
                .Where(x => x.Id == i.Id && x.ReminderSentAt == null && x.Outcome == InterviewOutcome.Pending && x.ScheduledAt == i.ScheduledAt)
                .ExecuteUpdateAsync(u => u.SetProperty(x => x.ReminderSentAt, now), ct);
            if (claimed != 1)
                continue;
            if (await CandidateEmails.InterviewReminderAsync(db, email, links, logs, i.CandidateId, i.ScheduledAt, i.Location, ct))
                sent++;
        }
        return new { remindersSent = sent };
    }
}

/// <summary>
/// <c>client-digest</c>, daily (PLAN D146, audit §9 #14: R-10, C-2, C-7): one email per Cliente user — active, of an active client,
/// with «Recibir resumen diario» on and the current client aviso accepted — and only when something happened on their visible
/// vacantes since the window they were last covered for (<see cref="User.ClientDigestThrough"/>, at most 7 days back): candidates
/// newly presented (D129), the team's messages, hires with their start date, a vacante paused, cancelled or filled. A user
/// covered less than 20 hours ago is skipped, so a retried or doubled run never sends twice in a day. Each user is claimed before
/// the send with a conditional update of <c>client_digest_through</c> (the value read), so two runs at once send once; sending is
/// best-effort, a failed send is logged (never the body) and its window is not retried.
/// </summary>
public sealed partial class ClientDigestJob(DbContext db, IClock clock, IEmailSender email, AppLinks links, ILogger<ClientDigestJob> log) : IJob
{
    public string Name => "client-digest";

    public async Task<object> RunAsync(CancellationToken cancellationToken)
    {
        var ct = cancellationToken;
        var now = clock.UtcNow;
        var recent = now - ClientDigest.MinGap;
        var users = await (await ClientDigest.RecipientsAsync(db, null, ct))
            .Where(u => u.ClientDigestThrough == null || u.ClientDigestThrough < recent)
            .Select(u => new { u.Uid, u.Email, u.DisplayName, ClientId = u.ClientId!.Value, u.ClientDigestThrough })
            .AsNoTracking().ToListAsync(ct);
        var sent = 0;
        foreach (var u in users)
        {
            // The first digest looks back one day; after a long pause, at most a week.
            var since = u.ClientDigestThrough ?? now.AddDays(-1);
            if (since < now - ClientDigest.MaxWindow)
                since = now - ClientDigest.MaxWindow;
            var news = await ClientDigest.NewsAsync(db, u.ClientId, since, now, ct);
            var claimed = await db.Set<User>()
                .Where(x => x.Uid == u.Uid && (u.ClientDigestThrough == null ? x.ClientDigestThrough == null : x.ClientDigestThrough == u.ClientDigestThrough))
                .ExecuteUpdateAsync(x => x.SetProperty(v => v.ClientDigestThrough, now), ct);
            if (claimed != 1 || news.Count == 0)
                continue;
            try
            {
                await email.SendAsync(ClientDigest.Build(u.Email, u.DisplayName, news, links.Clients), ct);
                sent++;
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                DigestNotSent(log, e);
            }
        }
        return new { emailsSent = sent };
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Client digest not sent to a user")]
    private static partial void DigestNotSent(ILogger logger, Exception exception);
}
