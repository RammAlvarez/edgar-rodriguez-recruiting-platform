using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.People;
using Platform.Core.Privacy;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;
using Platform.Recruiting.Portal;

namespace Platform.Recruiting.Dashboard;

/// <summary>An interview of «Mi día»: today's and tomorrow's pending ones, and past ones still without a result.</summary>
public sealed record MyDayInterviewDto(Guid InterviewId, Guid CandidateId, string CandidateName, Guid OpeningId, string OpeningName,
    DateTimeOffset ScheduledAt, string? Location, string? Interviewer, bool Tomorrow);

/// <summary>A candidate whose uploads wait for review: the documents by name and the oldest upload.</summary>
public sealed record MyDayDocumentsDto(Guid CandidateId, string CandidateName, string OpeningName, IReadOnlyList<string> Documents,
    DateTimeOffset Since);

/// <summary>A vacante whose last client comment has no reply.</summary>
public sealed record MyDayCommentDto(Guid OpeningId, string OpeningName, string Body, DateTimeOffset At);

/// <summary>
/// A client's answer from the portal still waiting for the team (PLAN D145): <see cref="Detail"/> is the motivo, the preferred
/// dates or the notes, as the bell says them.
/// </summary>
public sealed record MyDayClientResponseDto(Guid CandidateId, string CandidateName, Guid OpeningId, string OpeningName,
    ClientResponseKind Kind, string? Detail, DateTimeOffset At);

/// <summary>An open application, its stage and since when (days in the stage).</summary>
public sealed record MyDayCandidateDto(Guid CandidateId, string CandidateName, Guid OpeningId, string OpeningName, CandidateStage Stage,
    int DaysInStage);

/// <summary>«¿Se presentó?» (PLAN D150): a hire whose fecha de ingreso arrived with no start recorded.</summary>
public sealed record MyDayStartDto(Guid CandidateId, string CandidateName, Guid OpeningId, string OpeningName, DateOnly StartDate);

/// <summary>
/// «Mi día» (audit §9 #12, PLAN D142, D145): the recruiter's work queue — each list already in the caller's scope, oldest first where
/// waiting matters.
/// </summary>
public sealed record MyDayDto(
    IReadOnlyList<MyDayInterviewDto> Interviews,
    IReadOnlyList<MyDayInterviewDto> AwaitingResult,
    IReadOnlyList<MyDayDocumentsDto> DocumentsToReview,
    IReadOnlyList<MyDayCommentDto> UnansweredComments,
    IReadOnlyList<MyDayClientResponseDto> ClientResponses,
    IReadOnlyList<MyDayCandidateDto> Stalled,
    IReadOnlyList<MyDayCandidateDto> PendingAuthorization,
    int StalledDays,
    IReadOnlyList<MyDayStartDto> StartsToConfirm);

/// <summary>
/// <c>GET /v1/my-day</c> (PLAN D142, audit R-3, R-23): one read for the recruiter's start screen, scoped like every recruiting list
/// (<see cref="RecruitingScope"/>: a Reclutador's vacantes, an Administrador covering one hers, an Administrador outside cover mode
/// every vacante). Open applications are those not hired, No apto or Descartado on a vacante abierta or en proceso.
/// </summary>
public static class MyDayEndpoints
{
    /// <summary>An open application with no stage change for this many days is «detenido» (PLAN D142).</summary>
    public const int StalledDays = 5;

    /// <summary>How far back a past interview still «Pendiente» is listed for its result.</summary>
    public const int AwaitingResultDays = 14;

    public const int Limit = 50;

    public static IEndpointRouteBuilder MapMyDayEndpoints(this IEndpointRouteBuilder v1)
    {
        v1.MapGet("/my-day", Get).WithTags("Dashboard").WithName("GetMyDay").Produces<MyDayDto>().RequireAccess(RecruitingScope.Staff);
        return v1;
    }

    private static async Task<IResult> Get(DbContext db, RequestContext ctx, IClock clock, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var zone = TimeZoneInfo.FindSystemTimeZoneById(ClockExtensions.DefaultTimeZone);
        DateTimeOffset Start(DateOnly day)
        {
            var local = day.ToDateTime(TimeOnly.MinValue);
            return new DateTimeOffset(local, zone.GetUtcOffset(local)).ToUniversalTime();
        }
        var today = clock.Today();
        var todayStart = Start(today);
        var tomorrowStart = Start(today.AddDays(1));
        var end = Start(today.AddDays(2));

        var scope = RecruitingScope.Candidates(db, ctx);
        var active = db.Set<JobOpening>().Where(o => o.Status == OpeningStatus.Open || o.Status == OpeningStatus.InProgress).Select(o => o.Uid);
        var open = scope.Where(c => c.Stage != CandidateStage.Hired && c.Stage != CandidateStage.NotSuitable
            && c.Stage != CandidateStage.Discarded && active.Contains(c.JobOpeningId));

        // Interviews: today (even those already past, waiting for their result) and tomorrow; before today, the ones still waiting
        // for «Marcar resultado».
        // Two reads, each with its own limit (review round 1): a long backlog of past ones never pushes today's and tomorrow's out.
        var since = now.AddDays(-AwaitingResultDays);
        var pending = db.Set<Interview>().AsNoTracking().Where(i => i.Outcome == InterviewOutcome.Pending)
            .Join(open, i => i.CandidateId, c => c.Uid, (i, c) => new { i, c.PersonId, c.JobOpeningId });
        var upcoming = await pending.Where(x => x.i.ScheduledAt >= todayStart && x.i.ScheduledAt < end)
            .OrderBy(x => x.i.ScheduledAt).Take(Limit).ToListAsync(ct);
        var awaiting = await pending.Where(x => x.i.ScheduledAt >= since && x.i.ScheduledAt < todayStart)
            .OrderBy(x => x.i.ScheduledAt).Take(Limit).ToListAsync(ct);
        var interviews = upcoming.Concat(awaiting).ToList();

        // Uploads waiting for review, one row per person (her first open application here).
        var documents = await db.Set<PersonDocument>().AsNoTracking()
            .Where(d => d.SupersededBy == null && d.Status == DocumentStatus.Delivered && open.Any(c => c.PersonId == d.PersonId))
            .Join(db.Set<DocumentType>(), d => d.DocumentTypeId, t => t.Uid, (d, t) => new { d.PersonId, d.CreatedAt, t.NameEs })
            .ToListAsync(ct);

        // Stage age: the latest stage change of each open application.
        var stages = await open
            .Select(c => new
            {
                c.Uid,
                c.PersonId,
                c.JobOpeningId,
                c.Stage,
                Since = db.Set<CandidateStageChange>().Where(h => h.CandidateId == c.Uid).Max(h => (DateTimeOffset?)h.ChangedAt),
            })
            .AsNoTracking().ToListAsync(ct);
        var stalledBefore = now.AddDays(-StalledDays);
        var stalled = stages.Where(s => s.Since is { } at && at < stalledBefore).OrderBy(s => s.Since).Take(Limit).ToList();

        // Apto or Contratado without the candidate's transfer consent (PLAN D129): the client sees initials only.
        var decided = await scope.Where(c => c.Stage == CandidateStage.Suitable || c.Stage == CandidateStage.Hired)
            .Where(c => db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId && o.Status != OpeningStatus.Cancelled))
            .Select(c => new
            {
                c.Uid,
                c.PersonId,
                c.JobOpeningId,
                c.Stage,
                Since = db.Set<CandidateStageChange>().Where(h => h.CandidateId == c.Uid).Max(h => (DateTimeOffset?)h.ChangedAt),
            })
            .AsNoTracking().ToListAsync(ct);
        var authorized = await PrivacyNotices.TransferAuthorizedAsync(db, decided.Select(d => d.PersonId).Distinct().ToList(), ct);
        var unauthorized = decided.Where(d => !authorized.Contains(d.PersonId)).OrderBy(d => d.Since).Take(Limit).ToList();

        var comments = await ClientComments.UnansweredAsync(db,
            RecruitingScope.Openings(db, ctx).Where(o => o.Status != OpeningStatus.Cancelled), ct);

        // PLAN D145: the client's answers in force on an Apto that nobody has acted on since — no stage move, no interview created.
        var answers = await ClientResponses.Current(db)
            .Join(scope.Where(c => c.Stage == CandidateStage.Suitable), r => r.CandidateId, c => c.Uid, (r, c) => new { r, c.PersonId, c.JobOpeningId })
            .Where(x => db.Set<JobOpening>().Any(o => o.Uid == x.JobOpeningId && o.Status != OpeningStatus.Cancelled))
            .Where(x => !db.Set<CandidateStageChange>().Any(h => h.CandidateId == x.r.CandidateId && h.ChangedAt > x.r.CreatedAt))
            .Where(x => !db.Set<Interview>().Any(i => i.CandidateId == x.r.CandidateId && i.CreatedAt > x.r.CreatedAt))
            .OrderBy(x => x.r.CreatedAt).Take(Limit).AsNoTracking().ToListAsync(ct);

        // PLAN D150: «¿Se presentó?» once the fecha de ingreso arrived.
        var starts = await AfterHire.ToConfirm(db, scope, today).OrderBy(c => c.HiredAt).Take(Limit)
            .Select(c => new { c.Uid, c.PersonId, c.JobOpeningId, Start = c.HiredAt!.Value }).AsNoTracking().ToListAsync(ct);

        // Names, once.
        var people = starts.Select(s => s.PersonId).Concat(interviews.Select(i => i.PersonId)).Concat(documents.Select(d => d.PersonId)).Concat(stalled.Select(s => s.PersonId))
            .Concat(unauthorized.Select(u => u.PersonId)).Concat(answers.Select(a => a.PersonId)).Distinct().ToList();
        var names = await db.Set<Person>().Where(p => people.Contains(p.Uid))
            .Select(p => new { p.Uid, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal }).AsNoTracking()
            .ToDictionaryAsync(p => p.Uid, p => PersonText.Prose(p.FirstNames, p.LastNamePaternal, p.LastNameMaternal), ct);
        var openingIds = starts.Select(s => s.JobOpeningId).Concat(interviews.Select(i => i.JobOpeningId)).Concat(stages.Select(s => s.JobOpeningId))
            .Concat(unauthorized.Select(u => u.JobOpeningId)).Concat(comments.Select(c => c.OpeningId))
            .Concat(answers.Select(a => a.JobOpeningId)).Distinct().ToList();
        var openings = await OpeningQueries.DisplayNames(db, openingIds, ct);
        var interviewers = await UserNames.Of(db, interviews.Select(i => i.i.InterviewerId), ct);
        var contactIds = interviews.Select(i => i.i.ClientContactId).OfType<Guid>().Distinct().ToList();
        var contacts = await db.Set<Core.Clients.ClientContact>().Where(c => contactIds.Contains(c.Uid))
            .ToDictionaryAsync(c => c.Uid, c => c.FullName, ct);
        int Days(DateTimeOffset? at) => at is { } t ? Math.Max(0, (int)(now - t).TotalDays) : 0;

        string? Interviewer(Interview i) => i.WithClient
            ? i.ClientContactId is { } who && contacts.TryGetValue(who, out var name) ? $"Con el cliente · {name}" : "Con el cliente"
            : i.InterviewerId is { } id ? interviewers.GetValueOrDefault(id) : null;
        MyDayInterviewDto InterviewDto(Interview i, Guid person, Guid opening) =>
            new(i.Uid, i.CandidateId, names.GetValueOrDefault(person) ?? "", opening, openings.GetValueOrDefault(opening) ?? "",
                i.ScheduledAt, i.Location, Interviewer(i), i.ScheduledAt >= tomorrowStart);

        var firstApplication = stages.GroupBy(s => s.PersonId).ToDictionary(g => g.Key, g => g.First());
        var toReview = documents.GroupBy(d => d.PersonId)
            .Where(g => firstApplication.ContainsKey(g.Key))
            .Select(g =>
            {
                var a = firstApplication[g.Key];
                return new MyDayDocumentsDto(a.Uid, names.GetValueOrDefault(g.Key) ?? "", openings.GetValueOrDefault(a.JobOpeningId) ?? "",
                    g.OrderBy(d => d.CreatedAt).Select(d => d.NameEs).ToList(), g.Min(d => d.CreatedAt));
            })
            .OrderBy(d => d.Since).Take(Limit).ToList();

        return TypedResults.Ok(new MyDayDto(
            upcoming.Select(x => InterviewDto(x.i, x.PersonId, x.JobOpeningId)).ToList(),
            awaiting.Select(x => InterviewDto(x.i, x.PersonId, x.JobOpeningId)).ToList(),
            toReview,
            comments.Take(Limit).Select(c => new MyDayCommentDto(c.OpeningId, openings.GetValueOrDefault(c.OpeningId) ?? "", c.Body, c.At)).ToList(),
            answers.Select(a => new MyDayClientResponseDto(a.r.CandidateId, names.GetValueOrDefault(a.PersonId) ?? "", a.JobOpeningId,
                openings.GetValueOrDefault(a.JobOpeningId) ?? "", a.r.Kind, a.r.Kind switch
                {
                    ClientResponseKind.NotInterested => ClientResponses.ReasonText(a.r.Reason, a.r.OtherReason),
                    ClientResponseKind.InterviewRequested => a.r.PreferredDates ?? a.r.Notes,
                    _ => a.r.Notes,
                }, a.r.CreatedAt)).ToList(),
            stalled.Select(s => new MyDayCandidateDto(s.Uid, names.GetValueOrDefault(s.PersonId) ?? "", s.JobOpeningId,
                openings.GetValueOrDefault(s.JobOpeningId) ?? "", s.Stage, Days(s.Since))).ToList(),
            unauthorized.Select(u => new MyDayCandidateDto(u.Uid, names.GetValueOrDefault(u.PersonId) ?? "", u.JobOpeningId,
                openings.GetValueOrDefault(u.JobOpeningId) ?? "", u.Stage, Days(u.Since))).ToList(),
            StalledDays,
            starts.Select(s => new MyDayStartDto(s.Uid, names.GetValueOrDefault(s.PersonId) ?? "", s.JobOpeningId,
                openings.GetValueOrDefault(s.JobOpeningId) ?? "", s.Start)).ToList()));
    }
}
