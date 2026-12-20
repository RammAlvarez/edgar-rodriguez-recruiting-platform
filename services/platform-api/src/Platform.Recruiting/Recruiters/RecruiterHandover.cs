using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Recruiters;

/// <summary>
/// <see cref="IRecruiterHandover"/> (PLAN D122): what a leaving Reclutador still carries and who gets it. A vacante is hers to
/// hand over while it is open, in process or paused; filled and cancelled ones keep her as history, and so do her closed
/// applications (Contratado, No apto, Descartado). Candidates without a recruiter follow the líder already (D72). Interviews
/// still to come (Pendiente, in the future) where she is the entrevistador go to the replacement too; past ones keep her.
/// </summary>
public sealed class RecruiterHandover(DbContext db, RequestContext ctx, IClock clock) : IRecruiterHandover
{
    private static readonly OpeningStatus[] Live = [OpeningStatus.Open, OpeningStatus.InProgress, OpeningStatus.Paused];
    private static readonly CandidateStage[] ClosedStages = [CandidateStage.Hired, CandidateStage.NotSuitable, CandidateStage.Discarded];

    private IQueryable<JobOpeningRecruiter> Slots(Guid recruiterId) =>
        db.Set<JobOpeningRecruiter>().Where(r => r.UserId == recruiterId
            && db.Set<JobOpening>().Any(o => o.Uid == r.JobOpeningId && Live.Contains(o.Status)));

    private IQueryable<Candidate> OpenApplications(Guid recruiterId) =>
        db.Set<Candidate>().Where(c => c.RecruiterId == recruiterId && !ClosedStages.Contains(c.Stage)
            && db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId && Live.Contains(o.Status)));

    private IQueryable<Interview> PendingInterviews(Guid recruiterId)
    {
        var now = clock.UtcNow;
        return db.Set<Interview>().Where(i => i.InterviewerId == recruiterId && i.Outcome == InterviewOutcome.Pending && i.ScheduledAt > now);
    }

    public async Task<RecruiterWorkload> WorkloadAsync(Guid recruiterId, CancellationToken ct)
    {
        var slots = await Slots(recruiterId).Select(r => r.IsLead).ToListAsync(ct);
        return new RecruiterWorkload(slots.Count(l => l), slots.Count(l => !l), await OpenApplications(recruiterId).CountAsync(ct),
            await PendingInterviews(recruiterId).CountAsync(ct));
    }

    public async Task<Guid?> SuggestedReplacementAsync(Guid recruiterId, CancellationToken ct)
    {
        var led = Slots(recruiterId).Where(r => r.IsLead).Select(r => r.JobOpeningId);
        var others = await db.Set<JobOpeningRecruiter>().Where(r => led.Contains(r.JobOpeningId) && r.UserId != recruiterId)
            .Where(r => db.Set<User>().Any(u => u.Uid == r.UserId && u.IsActive && u.Role == UserRole.Recruiter))
            .Select(r => r.UserId).Distinct().Take(2).ToListAsync(ct);
        return others.Count == 1 ? others[0] : null;
    }

    public async Task HandOverAsync(Guid recruiterId, string recruiterName, Guid replacementId, CancellationToken ct)
    {
        var openings = await db.Set<JobOpening>().Include(o => o.Recruiters)
            .Where(o => Live.Contains(o.Status) && o.Recruiters.Any(r => r.UserId == recruiterId)).ToListAsync(ct);
        var applications = await OpenApplications(recruiterId).ToListAsync(ct);
        var withCandidates = applications.Select(c => c.JobOpeningId).ToHashSet();
        int led = 0, supported = 0;
        foreach (var o in openings)
        {
            var slot = o.Recruiters.Single(r => r.UserId == recruiterId);
            o.Recruiters.Remove(slot);
            OpeningRules.AddEvent(db, ctx, clock, o, OpeningEventKind.RecruiterRemoved, recruiter: recruiterId);
            if (slot.IsLead)
            {
                // One líder per vacante is a partial unique index: the old row goes before the new líder is written.
                o.LeadRecruiterId = null;
                await db.SaveChangesAsync(ct);
                var row = OpeningRules.Assign(db, ctx, clock, o, replacementId, log: false);
                row.IsLead = true;
                o.LeadRecruiterId = replacementId;
                OpeningRules.AddEvent(db, ctx, clock, o, OpeningEventKind.LeadChanged, recruiter: replacementId);
                led++;
            }
            // Her apoyo slot goes, unless the vacante would be left with nobody or she has candidates in process there: the
            // replacement then takes it, so the candidates she receives stay in her scope (D73).
            else if ((o.Recruiters.Count == 0 || withCandidates.Contains(o.Uid)) && o.Recruiters.All(r => r.UserId != replacementId))
            {
                OpeningRules.Assign(db, ctx, clock, o, replacementId);
                supported++;
            }
        }

        // Candidates she still owns on a vacante she was no longer assigned to: the replacement joins it as apoyo.
        var handled = openings.Select(o => o.Uid).ToHashSet();
        var rest = withCandidates.Where(id => !handled.Contains(id)).ToList();
        foreach (var o in await db.Set<JobOpening>().Include(o => o.Recruiters).Where(o => rest.Contains(o.Uid)).ToListAsync(ct))
        {
            if (o.Recruiters.Any(r => r.UserId == replacementId))
                continue;
            OpeningRules.Assign(db, ctx, clock, o, replacementId);
            supported++;
        }

        foreach (var c in applications)
            c.RecruiterId = replacementId;

        var interviews = await PendingInterviews(recruiterId).ToListAsync(ct);
        foreach (var i in interviews)
            i.InterviewerId = replacementId;

        if (Summary(led, supported, applications.Count, interviews.Count) is { } body)
        {
            var now = clock.UtcNow;
            await Notifier.NotifyAsync(db, [replacementId], new NotificationDraft(NotificationKind.WorkReassigned,
                $"work-reassigned:{recruiterId}:{now:O}", $"Recibiste el trabajo de {recruiterName}", body, "/mis-vacantes"), now, ct);
        }
        await db.SaveChangesAsync(ct);
    }

    /// <summary>«Ahora lideras 2 vacantes, apoyas 1 vacante, llevas 5 candidatos en proceso y tienes 2 entrevistas pendientes.»</summary>
    public static string? Summary(int led, int supported, int candidates, int interviews = 0)
    {
        var parts = new List<string>();
        if (led > 0)
            parts.Add($"lideras {led} {(led == 1 ? "vacante" : "vacantes")}");
        if (supported > 0)
            parts.Add($"apoyas {supported} {(supported == 1 ? "vacante" : "vacantes")}");
        if (candidates > 0)
            parts.Add($"llevas {candidates} {(candidates == 1 ? "candidato" : "candidatos")} en proceso");
        if (interviews > 0)
            parts.Add($"tienes {interviews} {(interviews == 1 ? "entrevista pendiente" : "entrevistas pendientes")}");
        if (parts.Count == 0)
            return null;
        var list = parts.Count == 1 ? parts[0] : $"{string.Join(", ", parts[..^1])} y {parts[^1]}";
        return $"Ahora {list}.";
    }
}
