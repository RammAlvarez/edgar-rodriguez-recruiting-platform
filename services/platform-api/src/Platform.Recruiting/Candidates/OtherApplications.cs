using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.Clients;
using Platform.Core.Http;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// Another application of the same person (audit §9 #11: R-2, R-26; PLAN D148): the vacante, its client, the stage, the recruiter
/// (the application's, else the vacante's líder), the next pending interview and the dates. Within the caller's scope
/// <see cref="CandidateId"/>, <see cref="OpeningName"/> and <see cref="ClientName"/> are set (the card links to it); out of it they
/// are null, as D124 does for the interview clash — the apps say «Otra vacante» — and the stage, recruiter and dates still show.
/// Never its notes (owner 2026-12-20). <see cref="IsOpen"/>: still in process (not Contratado, No apto or Descartado, on a vacante
/// neither filled nor cancelled).
/// </summary>
public sealed record OtherApplicationDto(Guid? CandidateId, string? OpeningName, string? ClientName, CandidateStage Stage,
    OpeningStatus OpeningStatus, string? RecruiterName, DateTimeOffset? NextInterviewAt, DateOnly CapturedAt, DateOnly? HiredAt,
    bool IsOpen);

/// <summary>
/// «Otras postulaciones» (PLAN D148): a person's applications seen from one of them or from «Nuevo candidato», and the hire that
/// offers to close the others («Contratado en otra vacante») and bells their recruiters either way.
/// </summary>
public static class OtherApplications
{
    public static void Map(RouteGroupBuilder g)
    {
        g.MapGet("/{id:guid}/other-applications", async (Guid id, DbContext db, RequestContext ctx, IClock clock, CancellationToken ct) =>
            {
                if (await RecruitingScope.Candidates(db, ctx).AsNoTracking().SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                return TypedResults.Ok(await OfPersonAsync(db, ctx, clock, c.PersonId, c.Uid, ct));
            })
            .WithName("ListOtherApplications").Produces<List<OtherApplicationDto>>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(RecruitingScope.Staff);

        // «Nuevo candidato» with a person of the registry: «Ya está en proceso en … con …» (PLAN D148).
        g.MapGet("/of-person/{personId:guid}", async (Guid personId, DbContext db, RequestContext ctx, IClock clock, CancellationToken ct) =>
                await db.Set<Person>().AnyAsync(p => p.Uid == personId && p.DeletedAt == null, ct)
                    ? TypedResults.Ok(await OfPersonAsync(db, ctx, clock, personId, null, ct))
                    : ApiResults.NotFound(PeopleEndpoints.NotFound))
            .WithName("ListApplicationsOfPerson").Produces<List<OtherApplicationDto>>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(RecruitingScope.Staff);
    }

    /// <summary>Applications still in process: not hired, not out, on a vacante neither filled nor cancelled (D107's guard).</summary>
    public static IQueryable<Candidate> Open(DbContext db) => CandidateEmails.Open(db);

    /// <summary>The person's applications but <paramref name="except"/>, open ones first, newest first.</summary>
    public static async Task<List<OtherApplicationDto>> OfPersonAsync(DbContext db, RequestContext ctx, IClock clock, Guid personId,
        Guid? except, CancellationToken ct)
    {
        var rows = await db.Set<Candidate>().AsNoTracking().Where(c => c.PersonId == personId && c.Uid != except)
            .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => new
            {
                c.Id,
                c.Uid,
                c.JobOpeningId,
                c.Stage,
                o.Status,
                c.CapturedAt,
                c.HiredAt,
                Client = db.Set<Client>().Where(x => x.Uid == o.ClientId).Select(x => x.ShortName).First(),
                Recruiter = db.Set<User>().Where(u => u.Uid == (c.RecruiterId ?? o.LeadRecruiterId)).Select(u => u.DisplayName).FirstOrDefault(),
            })
            .ToListAsync(ct);
        if (rows.Count == 0)
            return [];
        var ids = rows.Select(r => r.Uid).ToList();
        var inScope = await RecruitingScope.Candidates(db, ctx).Where(c => ids.Contains(c.Uid)).Select(c => c.Uid).ToListAsync(ct);
        var now = clock.UtcNow;
        var next = await db.Set<Interview>().AsNoTracking()
            .Where(i => ids.Contains(i.CandidateId) && i.Outcome == InterviewOutcome.Pending && i.ScheduledAt >= now)
            .GroupBy(i => i.CandidateId).Select(g => new { g.Key, At = g.Min(i => i.ScheduledAt) })
            .ToDictionaryAsync(x => x.Key, x => x.At, ct);
        var names = await OpeningQueries.DisplayNames(db, rows.Select(r => r.JobOpeningId).Distinct().ToList(), ct);
        return rows
            .Select(r =>
            {
                var open = IsOpen(r.Stage, r.Status);
                var mine = inScope.Contains(r.Uid);
                return new OtherApplicationDto(mine ? r.Uid : null, mine ? names[r.JobOpeningId] : null, mine ? r.Client : null, r.Stage,
                    r.Status, r.Recruiter, open && next.TryGetValue(r.Uid, out var at) ? at : null, r.CapturedAt, r.HiredAt, open);
            })
            .OrderByDescending(r => r.IsOpen).ThenByDescending(r => r.CapturedAt).ToList();
    }

    public static bool IsOpen(CandidateStage stage, OpeningStatus opening) =>
        stage is not (CandidateStage.Hired or CandidateStage.NotSuitable or CandidateStage.Discarded)
        && opening is not (OpeningStatus.Filled or OpeningStatus.Cancelled);

    /// <summary>
    /// PLAN D148: after <paramref name="hired"/> is hired, the person's other open applications. With <paramref name="close"/>, those
    /// on a vacante abierta or en proceso become Descartado «Contratado en otra vacante» (history, upcoming interviews called off,
    /// the vacante's status recomputed); a paused one is left as it is. Either way their recruiter and the vacante's líder (not
    /// whoever hired) hear of the hire, each linking to the application in their workspace. In the caller's transaction, saved by
    /// it. Returns the closed applications and their called-off interviews, for the emails after the commit.
    /// </summary>
    public static async Task<(int Closed, List<(Guid CandidateId, DateTimeOffset ScheduledAt)> Cancelled)> AfterHireAsync(DbContext db,
        RequestContext ctx, IClock clock, Candidate hired, string personName, string openingName, bool close, CancellationToken ct)
    {
        // Review round 2: the stage move already locked these rows (and their vacantes) in CandidateLocks' global order; locking
        // again is a no-op for them and also covers an application captured since. They are read again under the locks, so one
        // moved meanwhile (hired, closed) is skipped instead of overwritten.
        var found = await Open(db).Where(c => c.PersonId == hired.PersonId && c.Uid != hired.Uid)
            .Select(c => new { c.Uid, c.JobOpeningId }).ToListAsync(ct);
        if (found.Count == 0)
            return (0, []);
        await CandidateLocks.LockManyAsync(db, found.Select(c => c.JobOpeningId).ToList(), found.Select(c => c.Uid).ToList(), ct);
        var foundIds = found.Select(c => c.Uid).ToList();
        var others = await Open(db).AsTracking().Where(c => foundIds.Contains(c.Uid)).ToListAsync(ct);
        if (others.Count == 0)
            return (0, []);
        var openingIds = others.Select(o => o.JobOpeningId).Distinct().ToList();
        var openings = await db.Set<JobOpening>().Where(o => openingIds.Contains(o.Uid)).ToDictionaryAsync(o => o.Uid, ct);
        var names = await OpeningQueries.DisplayNames(db, openingIds, ct);
        var reason = close ? await Reasons.SystemAsync(db, ReasonKind.Discarded, Reason.HiredElsewhereCode, ct) : null;
        var now = clock.UtcNow;
        var closed = new List<Candidate>();
        foreach (var other in others)
        {
            var opening = openings[other.JobOpeningId];
            if (reason is null || !OpeningRules.Active.Contains(opening.Status))
                continue;
            db.Add(new CandidateStageChange
            {
                CandidateId = other.Uid,
                FromStage = other.Stage,
                ToStage = CandidateStage.Discarded,
                ChangedBy = ctx.RequiredPrincipal.UserId,
                ActingForUserId = ctx.ActingFor?.UserId,
                ChangedAt = now,
                Note = reason.Text,
            });
            other.Stage = CandidateStage.Discarded;
            other.IsSuitable = null;
            other.DiscardReason = reason.Text;
            closed.Add(other);
        }
        var closedIds = closed.Select(c => c.Uid).ToList();
        var cancelled = new List<(Guid, DateTimeOffset)>();
        if (closedIds.Count > 0)
        {
            var interviews = await db.Set<Interview>()
                .Where(i => closedIds.Contains(i.CandidateId) && i.Outcome == InterviewOutcome.Pending && i.ScheduledAt > now).ToListAsync(ct);
            foreach (var i in interviews)
            {
                i.Outcome = InterviewOutcome.Cancelled;
                cancelled.Add((i.CandidateId, i.ScheduledAt));
            }
            await db.SaveChangesAsync(ct);
            foreach (var o in closed.Select(c => openings[c.JobOpeningId]).Distinct())
                await OpeningRules.RecomputeAsync(db, o, ctx, clock, ct);
        }

        var actor = ctx.RequiredPrincipal.UserId;
        foreach (var other in others)
        {
            var opening = openings[other.JobOpeningId];
            var people = new[] { other.RecruiterId, opening.LeadRecruiterId }.OfType<Guid>().Where(u => u != actor).Distinct().ToList();
            var roles = await db.Set<User>().Where(u => people.Contains(u.Uid)).Select(u => new { u.Uid, u.Role }).ToListAsync(ct);
            var wasClosed = closedIds.Contains(other.Uid);
            var body = wasClosed
                ? $"Su postulación en {names[other.JobOpeningId]} se cerró como Descartado (Contratado en otra vacante)."
                : $"Sigue en proceso en {names[other.JobOpeningId]}; decide si continúa.";
            foreach (var group in roles.GroupBy(r => r.Role == UserRole.Recruiter))
                await Notifier.NotifyAsync(db, group.Select(r => r.Uid), new NotificationDraft(NotificationKind.HiredElsewhere,
                    $"hired-elsewhere:{hired.Uid}:{other.Uid}", $"{personName} fue contratado en {openingName}", body,
                    $"{(group.Key ? "/mis-candidatos" : "/candidatos")}/{other.Uid}"), now, ct);
        }
        return (closed.Count, cancelled);
    }
}
