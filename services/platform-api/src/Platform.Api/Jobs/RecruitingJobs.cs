using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Abstractions;
using Platform.Recruiting.Candidates;

namespace Platform.Api.Jobs;

/// <summary>
/// <c>interview-reminders</c>, daily (PLAN D119): each «Pendiente» interview of tomorrow (Monterrey calendar) is reminded to the
/// candidate by email once — <see cref="Interview.ReminderSentAt"/> marks it, and a new date clears it. Only open applications
/// on a vacante that is not paused (D107, D118); a failed send stays unmarked, so running the job again the same day retries it.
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
        var due = await db.Set<Interview>()
            .Where(i => i.Outcome == InterviewOutcome.Pending && i.ReminderSentAt == null && i.ScheduledAt >= from && i.ScheduledAt < to)
            .OrderBy(i => i.ScheduledAt).ToListAsync(ct);
        var sent = 0;
        foreach (var i in due)
        {
            if (!await CandidateEmails.InterviewReminderAsync(db, email, links, logs, i.CandidateId, i.ScheduledAt, i.Location, ct))
                continue;
            i.ReminderSentAt = clock.UtcNow;
            await db.SaveChangesAsync(ct);
            sent++;
        }
        return new { remindersSent = sent };
    }
}
