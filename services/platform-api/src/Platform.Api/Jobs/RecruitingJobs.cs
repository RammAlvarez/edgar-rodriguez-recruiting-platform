using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Abstractions;
using Platform.Recruiting.Candidates;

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
