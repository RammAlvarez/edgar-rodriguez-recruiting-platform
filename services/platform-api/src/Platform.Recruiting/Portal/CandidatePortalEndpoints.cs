using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.Http;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Persistence;
using Platform.Core.Privacy;
using Platform.Core.Security;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Portal;

/// <summary>
/// The Candidates app (SPEC §7, PLAN D77): the signed-in candidate's own profile, the aviso de privacidad, their applications
/// in friendly words and the document checklist of their current application. Uploads and views use the shared document
/// routes, which let a candidate reach only their own person.
/// </summary>
public static class CandidatePortalEndpoints
{
    public const string Tag = "candidate-portal";

    public const string DuplicateId =
        "Esa CURP o ese RFC ya están registrados con otra persona. Revisa que estén bien escritos o avisa a tu reclutador.";

    public static IEndpointRouteBuilder MapCandidatePortalEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/candidate-portal").WithTags("Candidate portal");

        g.MapGet("/profile", async (RequestContext ctx, DbContext db, CancellationToken ct) =>
                TypedResults.Ok(CandidateProfileDto.From(await Self(db, ctx, ct))))
            .WithName("GetCandidateProfile").RequireAccess(AccessRule.Candidate);

        g.MapPut("/profile", async (CandidateProfileRequest r, RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
            {
                var person = await db.Set<Person>().SingleAsync(p => p.Uid == ctx.Candidate!.PersonId, ct);
                // PLAN D121: a recruiter may have saved the same person since «Mi perfil» loaded.
                if (PeopleEndpoints.StaleEdit(person, r.Version) is { } stale)
                    return stale;
                var wasComplete = ProfileComplete(person);
                PeopleEndpoints.Apply(person, r.ToPersonRequest(person));
                // Never name the other person to a candidate (the staff message does).
                if (await PeopleEndpoints.DuplicateConflict(db, person, ct) is not null)
                    return ApiResults.Conflict(DuplicateId);
                if (!wasComplete && ProfileComplete(person))
                    await NotifyProfileCompletedAsync(db, person, clock.UtcNow, ct);
                return await db.SaveOrConflictAsync(async () => TypedResults.Ok(CandidateProfileDto.From(await Self(db, ctx, ct))),
                    DuplicateId, ct);
            })
            .WithName("UpdateCandidateProfile").Validate<CandidateProfileRequest>().Produces<CandidateProfileDto>()
            .ProducesProblem(StatusCodes.Status409Conflict).RequireAccess(AccessRule.Candidate).Invalidates(Tag, PeopleEndpoints.Tag)
            .RequireRateLimiting(RateLimitPolicies.Profile);

        // No bank account here (D101): a hired candidate is the client's employee, never paid through this platform.

        // PLAN D128, D129: the current aviso and what the candidate accepted; accepting (or changing «Mis autorizaciones») adds a row.
        g.MapGet("/privacy-notice", async (RequestContext ctx, DbContext db, CancellationToken ct) =>
                await PrivacyNotices.StatusAsync(db, PrivacyAudience.Candidate, ctx.Candidate!.PersonId, null, ct) is { } status
                    ? TypedResults.Ok(status)
                    : ApiResults.NotFound(PrivacyNotices.NotFound))
            .WithName("GetCandidatePrivacyStatus").Produces<PrivacyStatusDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(AccessRule.Candidate);

        g.MapPost("/privacy-notice", async (AcceptPrivacyNoticeRequest r, RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
            {
                var personId = ctx.Candidate!.PersonId;
                var now = clock.UtcNow;
                if (await PrivacyNotices.AcceptAsync(db, PrivacyAudience.Candidate, personId, null, r, now, ct) is { } refused)
                    return refused;
                // Kept for the profile and the older readers: the latest acceptance (PLAN D128).
                var person = await db.Set<Person>().SingleAsync(p => p.Uid == personId, ct);
                person.PrivacyNoticeAcceptedAt = now;
                await db.SaveChangesAsync(ct);
                return TypedResults.Ok((await PrivacyNotices.StatusAsync(db, PrivacyAudience.Candidate, personId, null, ct))!);
            })
            .WithName("AcceptPrivacyNotice").Validate<AcceptPrivacyNoticeRequest>().Produces<PrivacyStatusDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(AccessRule.Candidate).Invalidates(Tag, PeopleEndpoints.Tag, CandidateEndpoints.Tag, ClientPortalEndpoints.Tag);

        g.MapGet("/applications", async (RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
                TypedResults.Ok(await Applications(db, ctx.Candidate!.PersonId, clock, ct)))
            .WithName("ListCandidateApplications").RequireAccess(AccessRule.Candidate);

        g.MapGet("/documents", async (RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
                await DocumentsAsync(db, ctx.Candidate!.PersonId, clock.Today(), ct) is { } docs
                    ? TypedResults.Ok(docs)
                    : ApiResults.NotFound(PeopleEndpoints.NotFound))
            .WithName("GetCandidateDocuments").Produces<CandidateDocumentsDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(AccessRule.Candidate);

        return v1;
    }

    /// <summary>
    /// PLAN D151 (audit A-9, E-12): one checklist per template of the open applications (in process, selected or paused), titled
    /// with their vacantes, newest first; with none open, the latest application's (hired first) to read only. Null when the person
    /// is gone.
    /// </summary>
    public static async Task<CandidateDocumentsDto?> DocumentsAsync(DbContext db, Guid personId, DateOnly today, CancellationToken ct)
    {
        var rows = (await Rows(db, personId, ct)).OrderByDescending(r => r.CapturedAt).ThenByDescending(r => r.Id).ToList();
        var defaultTemplate = await db.Set<DocumentTemplate>().Where(t => t.Scope == DocumentTemplateScope.Candidate && t.IsDefault)
            .Select(t => (Guid?)t.Uid).FirstOrDefaultAsync(ct);
        var open = rows.Where(r => Outcome(r.Stage, r.Status) is ApplicationOutcome.InProcess or ApplicationOutcome.Selected or ApplicationOutcome.Paused)
            .ToList();
        var hired = open.Count == 0 && rows.Any(r => r.Stage == CandidateStage.Hired);
        var shown = open.Count > 0
            ? open
            : rows.OrderByDescending(r => r.Stage == CandidateStage.Hired).Take(1).ToList();
        var names = await OpeningQueries.PublicNames(db, shown.Select(r => r.OpeningId).Distinct().ToList(), ct);
        var checklists = new List<CandidateChecklistDto>();
        foreach (var group in shown.GroupBy(r => r.TemplateId ?? defaultTemplate))
        {
            if (await DocumentEndpoints.Checklist(db, personId, group.Key, today, withReviewers: false, ct) is not { } list)
                return null;
            checklists.Add(new CandidateChecklistDto(group.Select(r => names[r.OpeningId]).Distinct().ToList(), list));
        }
        if (checklists.Count == 0)
        {
            // Only in the registry (no application): the default checklist, to read.
            if (await DocumentEndpoints.Checklist(db, personId, null, today, withReviewers: false, ct) is not { } list)
                return null;
            checklists.Add(new CandidateChecklistDto([], list));
        }
        return new CandidateDocumentsDto(personId, checklists, open.Count > 0, hired);
    }

    /// <summary>PLAN D136: what «completed the profile» means for the recruiter's bell: CURP, RFC, NSS and the address.</summary>
    public static bool ProfileComplete(Person p) =>
        p.Curp is not null && p.Rfc is not null && p.Nss is not null && p.Street is not null && p.Neighborhood is not null
        && p.PostalCode is not null && p.Municipality is not null && p.State is not null;

    /// <summary>
    /// PLAN D136 (UX inspection §3): the líder and apoyo of each open application hear once that the candidate completed the
    /// profile (the key is per person, so later saves ring nothing). Saved with the profile.
    /// </summary>
    private static async Task NotifyProfileCompletedAsync(DbContext db, Person person, DateTimeOffset now, CancellationToken ct)
    {
        var applications = await CandidateEmails.Open(db).Where(c => c.PersonId == person.Uid)
            .Select(c => new { c.Uid, c.JobOpeningId }).ToListAsync(ct);
        var name = PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal);
        foreach (var a in applications)
        {
            var team = await db.Set<JobOpeningRecruiter>().Where(x => x.JobOpeningId == a.JobOpeningId).Select(x => x.UserId).ToListAsync(ct);
            await Notifier.NotifyAsync(db, team, new NotificationDraft(NotificationKind.ProfileCompleted, $"profile-completed:{person.Uid}",
                $"{name} completó su perfil", "CURP, RFC, NSS y domicilio capturados. Revisa sus documentos.", $"/mis-candidatos/{a.Uid}?tab=documentos"),
                now, ct);
        }
    }

    private static Task<Person> Self(DbContext db, RequestContext ctx, CancellationToken ct) =>
        db.Set<Person>().AsNoTracking().SingleAsync(p => p.Uid == ctx.Candidate!.PersonId, ct);

    private sealed record Row(long Id, Guid Uid, Guid OpeningId, CandidateStage Stage, OpeningStatus Status, DateOnly CapturedAt,
        DateOnly? HiredAt, Guid? RecruiterId, Guid? TemplateId);

    private static Task<List<Row>> Rows(DbContext db, Guid personId, CancellationToken ct) =>
        db.Set<Candidate>().AsNoTracking().Where(c => c.PersonId == personId)
            .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => new Row(c.Id, c.Uid, o.Uid, c.Stage, o.Status,
                c.CapturedAt, c.HiredAt, c.RecruiterId ?? o.LeadRecruiterId, o.DocumentTemplateId))
            .ToListAsync(ct);

    public static async Task<List<CandidateApplicationDto>> Applications(DbContext db, Guid personId, IClock clock, CancellationToken ct)
    {
        var rows = await Rows(db, personId, ct);
        var names = await OpeningQueries.PublicNames(db, rows.Select(r => r.OpeningId).Distinct().ToList(), ct);
        var recruiterIds = rows.Select(r => r.RecruiterId).OfType<Guid>().Distinct().ToList();
        // An inactive recruiter is never the candidate's contact (PLAN D122): her open applications were handed over; closed
        // ones keep her as history but show no one.
        var recruiters = await db.Set<User>().AsNoTracking().Where(u => recruiterIds.Contains(u.Uid) && u.IsActive)
            .ToDictionaryAsync(u => u.Uid, ct);
        var ids = rows.Select(r => r.Uid).ToList();
        var now = clock.UtcNow;
        var interviews = (await db.Set<Interview>().AsNoTracking()
                .Where(i => ids.Contains(i.CandidateId) && i.Outcome == InterviewOutcome.Pending && i.ScheduledAt >= now)
                .ToListAsync(ct))
            .GroupBy(i => i.CandidateId).ToDictionary(g => g.Key, g => g.MinBy(i => i.ScheduledAt)!);
        return rows.OrderBy(r => Outcome(r.Stage, r.Status) == ApplicationOutcome.Closed)
            .ThenByDescending(r => r.CapturedAt).ThenByDescending(r => r.Id)
            .Select(r =>
            {
                var recruiter = r.RecruiterId is { } id ? recruiters.GetValueOrDefault(id) : null;
                var outcome = Outcome(r.Stage, r.Status);
                // Apto may still meet the company (PLAN D106): the next pending interview shows until a hire or a close;
                // never on a paused vacante (D118).
                var interview = outcome is ApplicationOutcome.InProcess or ApplicationOutcome.Selected
                    ? interviews.GetValueOrDefault(r.Uid)
                    : null;
                return new CandidateApplicationDto(r.Uid, names[r.OpeningId], Step(r.Stage, outcome), outcome, r.CapturedAt,
                    r.HiredAt, recruiter?.DisplayName, recruiter?.Phone, recruiter?.Email, interview?.ScheduledAt, interview?.Location);
            })
            .ToList();
    }

    public static ApplicationOutcome Outcome(CandidateStage stage, OpeningStatus opening) => stage switch
    {
        CandidateStage.Hired => ApplicationOutcome.Hired,
        CandidateStage.NotSuitable or CandidateStage.Discarded => ApplicationOutcome.Closed,
        _ when opening is OpeningStatus.Cancelled or OpeningStatus.Filled => ApplicationOutcome.Closed,
        _ when opening is OpeningStatus.Paused => ApplicationOutcome.Paused,
        CandidateStage.Suitable => ApplicationOutcome.Selected,
        _ => ApplicationOutcome.InProcess,
    };

    /// <summary>A paused application keeps its step; Apto reads as Entrevista there, so a pause never hints «seleccionado» (D118).</summary>
    public static ApplicationStep Step(CandidateStage stage, ApplicationOutcome outcome) =>
        outcome is not (ApplicationOutcome.InProcess or ApplicationOutcome.Paused)
            ? ApplicationStep.Result
            : stage switch
            {
                CandidateStage.Contacted => ApplicationStep.Contacted,
                CandidateStage.Interview or CandidateStage.Suitable => ApplicationStep.Interview,
                _ => ApplicationStep.Received,
            };
}
