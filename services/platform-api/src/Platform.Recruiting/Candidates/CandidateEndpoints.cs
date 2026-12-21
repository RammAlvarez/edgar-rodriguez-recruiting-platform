using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Audit;
using Platform.Core.Catalogs;
using Platform.Core.Clients;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Persistence;
using Platform.Core.Privacy;
using Platform.Core.Users;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// Candidatos (SPEC §4.2–4.3): capture with the people registry, the stage machine (PLAN D72) that keeps the vacante's derived
/// status in the same transaction (D70), notes (D74), interviews and the Historial. Scoped by <see cref="RecruitingScope"/>.
/// </summary>
public static class CandidateEndpoints
{
    public const string Tag = "candidates";

    private static readonly string[] Touches = [Tag, OpeningEndpoints.Tag, OpeningEndpoints.RecruitersTag, PeopleEndpoints.Tag];

    public static IEndpointRouteBuilder MapCandidateEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/candidates").WithTags("Candidates");

        g.MapGet("", List).WithName("ListCandidates").Produces<List<CandidateListItemDto>>().ProducesValidationProblem()
            .RequireAccess(RecruitingScope.Staff);
        g.MapGet("/{id:guid}", async (Guid id, DbContext db, RequestContext ctx, IClock clock, DataAccess log, CancellationToken ct) =>
            {
                if (await Detail(db, ctx, id, clock, ct) is not { } dto)
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                await log.RecordAsync(dto.Person.Id, DataAccessKind.ViewProfile, null, ct);
                return TypedResults.Ok(dto);
            })
            .WithName("GetCandidate").Produces<CandidateDetailDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(RecruitingScope.Staff);

        g.MapPost("", Create).WithName("CreateCandidate").Validate<CreateCandidateRequest>().Produces<CandidateDetailDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict).Invalidates(Touches)
            .RequireAccess(RecruitingScope.Staff);
        g.MapPut("/{id:guid}", Update).WithName("UpdateCandidate").Validate<UpdateCandidateRequest>().Produces<CandidateDetailDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).Invalidates(Touches).RequireAccess(RecruitingScope.Staff);
        // PLAN D154 (UX inspection CL2): what the client reads about the candidate, next to the name.
        g.MapPut("/{id:guid}/client-summary", ClientSummary).WithName("SetCandidateClientSummary").Validate<ClientSummaryRequest>()
            .Produces<CandidateDetailDto>().ProducesProblem(StatusCodes.Status404NotFound).Invalidates(Touches)
            .RequireAccess(RecruitingScope.Staff);
        g.MapPost("/{id:guid}/stage", MoveStage).WithName("MoveCandidateStage").Validate<MoveStageRequest>()
            .Produces<MoveStageResultDto>().ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .Invalidates(Touches).RequireAccess(RecruitingScope.Staff);
        g.MapGet("/{id:guid}/history", History).WithName("GetCandidateHistory").Produces<List<TimelineEntryDto>>()
            .ProducesProblem(StatusCodes.Status404NotFound).RequireAccess(RecruitingScope.Staff);

        CandidateNotes.Map(g);
        CandidateInterviews.Map(g);
        CandidateInvitation.Map(g);
        CandidateReminders.Map(g);
        OtherApplications.Map(g);
        AfterHire.Map(g, v1);
        return v1;
    }

    private static async Task<IResult> List(Guid? openingId, string? stage, Guid? recruiterId, Guid? clientId, string? search,
        DbContext db, RequestContext ctx, IClock clock, CancellationToken ct)
    {
        if (!WireEnum.TryParse<CandidateStage>(stage, out var s))
            return ApiResults.Validation(new Dictionary<string, string[]> { ["stage"] = ["Etapa desconocida."] });
        var q = RecruitingScope.Candidates(db, ctx);
        if (openingId is { } o)
            q = q.Where(c => c.JobOpeningId == o);
        if (s is { } st)
            q = q.Where(c => c.Stage == st);
        if (recruiterId is { } r)
            q = q.Where(c => c.RecruiterId == r);
        if (clientId is { } cl)
            q = q.Where(c => db.Set<JobOpening>().Any(x => x.Uid == c.JobOpeningId && x.ClientId == cl));
        if (search.Clean() is { } text)
        {
            var people = SearchText.Matching(db.Set<Person>(), text);
            q = q.Where(c => people.Any(p => p.Uid == c.PersonId));
        }
        return TypedResults.Ok(await ListItems(db, q, clock, ct));
    }

    public static async Task<List<CandidateListItemDto>> ListItems(DbContext db, IQueryable<Candidate> q, IClock clock, CancellationToken ct)
    {
        var rows = await q.OrderByDescending(c => c.CapturedAt).ThenByDescending(c => c.Id)
            .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid, (c, p) => new { c, p.FullName, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal, p.MobilePhone, p.Curp })
            .Join(db.Set<JobOpening>(), x => x.c.JobOpeningId, o => o.Uid, (x, o) => new
            {
                x.c,
                x.FullName,
                x.FirstNames,
                x.LastNamePaternal,
                x.LastNameMaternal,
                x.MobilePhone,
                x.Curp,
                Client = db.Set<Client>().Where(cl => cl.Uid == o.ClientId).Select(cl => cl.ShortName).First(),
                Recruiter = db.Set<User>().Where(u => u.Uid == x.c.RecruiterId).Select(u => u.DisplayName).FirstOrDefault(),
                // PLAN D142: stage age and «Última actividad».
                StageSince = db.Set<CandidateStageChange>().Where(h => h.CandidateId == x.c.Uid).Max(h => (DateTimeOffset?)h.ChangedAt),
                LastNote = db.Set<CandidateNote>().Where(n => n.CandidateId == x.c.Uid && n.DeletedAt == null).Max(n => (DateTimeOffset?)n.UpdatedAt),
                LastInterview = db.Set<Interview>().Where(i => i.CandidateId == x.c.Uid).Max(i => (DateTimeOffset?)i.UpdatedAt),
                LastEmail = db.Set<CandidateEmail>().Where(e => e.CandidateId == x.c.Uid).Max(e => (DateTimeOffset?)e.SentAt),
                LastUpload = db.Set<PersonDocument>().Where(d => d.PersonId == x.c.PersonId).Max(d => (DateTimeOffset?)d.CreatedAt),
            })
            .AsNoTracking().Take(500).ToListAsync(ct);
        var names = await OpeningQueries.DisplayNames(db, rows.Select(r => r.c.JobOpeningId).Distinct().ToList(), ct);
        var today = clock.Today();
        var authorized = await PrivacyNotices.TransferAuthorizedAsync(db, rows.Select(r => r.c.PersonId).Distinct().ToList(), ct);
        var ids = rows.Select(r => r.c.Uid).ToList();
        var responses = await Portal.ClientResponses.Current(db).Where(x => ids.Contains(x.CandidateId))
            .ToDictionaryAsync(x => x.CandidateId, x => x.Kind, ct);
        return rows.Select(r => new CandidateListItemDto(r.c.Uid, r.c.PersonId, r.FullName,
            PersonText.Prose(r.FirstNames, r.LastNamePaternal, r.LastNameMaternal), r.MobilePhone, r.c.JobOpeningId,
            names[r.c.JobOpeningId], r.Client, r.c.RecruiterId, r.Recruiter, r.c.Source, r.c.Stage, r.c.IsSuitable, r.c.IsHired,
            r.c.CapturedAt, r.c.HiredAt, r.c.DaysInProcess(today), r.c.OfferedSalary, authorized.Contains(r.c.PersonId), r.Curp,
            r.StageSince, Latest(r.StageSince, r.LastNote, r.LastInterview, r.LastEmail, r.LastUpload),
            responses.TryGetValue(r.c.Uid, out var kind) ? kind : null, r.c.HireDecidedOn)).ToList();
    }

    private static DateTimeOffset? Latest(params DateTimeOffset?[] values) => values.Max();

    public static async Task<CandidateDetailDto?> Detail(DbContext db, RequestContext ctx, Guid id, IClock clock, CancellationToken ct)
    {
        var c = await RecruitingScope.Candidates(db, ctx).AsNoTracking().SingleOrDefaultAsync(x => x.Uid == id, ct);
        if (c is null)
            return null;
        var person = await db.Set<Person>().AsNoTracking().SingleAsync(p => p.Uid == c.PersonId, ct);
        var o = await db.Set<JobOpening>().AsNoTracking().SingleAsync(x => x.Uid == c.JobOpeningId, ct);
        var client = await db.Set<Client>().Where(x => x.Uid == o.ClientId).Select(x => x.ShortName).SingleAsync(ct);
        var recruiter = c.RecruiterId is { } r
            ? await db.Set<User>().Where(u => u.Uid == r).Select(u => u.DisplayName).SingleOrDefaultAsync(ct)
            : null;
        var name = (await OpeningQueries.DisplayNames(db, [o.Uid], ct))[o.Uid];
        var invited = await db.Set<CandidateEmail>().Where(e => e.CandidateId == c.Uid && e.Kind == "invitation")
            .MaxAsync(e => (DateTimeOffset?)e.SentAt, ct);
        return new CandidateDetailDto(c.Uid, PersonDto.From(person), o.Uid, name, o.ClientId, client, o.Status, o.DocumentTemplateId,
            c.RecruiterId, recruiter, c.Source, c.Stage, c.IsSuitable, c.IsHired, c.CapturedAt, c.HiredAt, c.DaysInProcess(clock.Today()),
            c.OfferedSalary, c.Comments, c.DiscardReason, PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal),
            (await PrivacyNotices.TransferAuthorizedAsync(db, [c.PersonId], ct)).Count > 0, c.ReferredBy, invited, null,
            (await Portal.ClientResponses.OfAsync(db, [c.Uid], ct))[c.Uid].ToList(), c.StartConfirmedAt, c.HireDecidedOn, c.SourceDetail,
            c.ClientSummary);
    }

    private static async Task<IResult> Create(CreateCandidateRequest r, DbContext db, RequestContext ctx, IClock clock,
        IEmailSender email, AppLinks links, ILoggerFactory logs, CancellationToken ct)
    {
        if (await RecruitingScope.Openings(db, ctx).SingleOrDefaultAsync(o => o.Uid == r.JobOpeningId, ct) is not { } opening)
            return ApiResults.NotFound(RecruitingScope.OpeningNotFound);
        if (!OpeningRules.Active.Contains(opening.Status))
            return ApiResults.Conflict(CandidateMessages.OpeningClosed(opening.Status));

        // PLAN D153: the fuente as the catalog names it («Otro» with its text), or the text an import sends.
        var (source, sourceProblem) = await RecruitingSources.ResolveAsync(db, r.SourceId, r.Source, r.SourceDetail, ct);
        if (sourceProblem is not null)
            return sourceProblem;

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        Guid personId;
        if (r.PersonId is { } existing)
        {
            if (!await db.Set<Person>().AnyAsync(p => p.Uid == existing && p.DeletedAt == null, ct))
                return ApiResults.NotFound(PeopleEndpoints.NotFound);
            personId = existing;
        }
        else
        {
            var person = new Person { FirstNames = "", LastNamePaternal = "" };
            PeopleEndpoints.Apply(person, r.Person!);
            person.Source = await RecruitingSources.CanonicalAsync(db, person.Source, ct);
            person.Source ??= source?.Name;
            if (await PeopleEndpoints.DuplicateConflict(db, person, ct) is { } conflict)
                return conflict;
            db.Add(person);
            personId = person.Uid;
        }
        if (await db.Set<Candidate>().AnyAsync(c => c.PersonId == personId && c.JobOpeningId == opening.Uid, ct))
            return ApiResults.Conflict("Esta persona ya es candidata de esta vacante.");

        var candidate = new Candidate
        {
            CapturedAt = r.CapturedAt ?? clock.Today(),
            PersonId = personId,
            JobOpeningId = opening.Uid,
            // D72: the covered recruiter in cover mode, the Reclutador herself, otherwise the vacante's líder.
            RecruiterId = ctx.ActingFor?.UserId
                ?? (ctx.RequiredPrincipal.Role == UserRole.Recruiter ? ctx.RequiredPrincipal.UserId : opening.LeadRecruiterId),
            Source = source?.Name,
            SourceDetail = source?.Detail,
            OfferedSalary = r.OfferedSalary,
            Comments = r.Comments.Clean(),
            ReferredBy = source?.IsReferral == true ? r.ReferredBy.Clean() : null,
        };
        db.Add(candidate);
        db.Add(StageChange(ctx, clock, candidate, null, CandidateStage.New, null));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException e) when (DbErrors.UniqueViolation(e) is not null)
        {
            return ApiResults.Conflict("Esta persona ya es candidata de esta vacante, o su CURP o RFC ya está registrada.");
        }
        await OpeningRules.RecomputeAsync(db, opening, ctx, clock, ct);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        // SPEC §4.3 Nuevo: the invitation to the Candidates app, after the commit (D77); the toast says where it went (D134).
        var invited = await CandidateInvitation.SendAsync(db, email, links, logs, candidate.Uid, ct);
        var created = (await Detail(db, ctx, candidate.Uid, clock, ct))!;
        return TypedResults.Ok(invited ? created with { EmailedTo = created.Person.Email } : created);
    }

    private static async Task<IResult> Update(Guid id, UpdateCandidateRequest r, DbContext db, RequestContext ctx, IClock clock,
        CancellationToken ct)
    {
        if (await RecruitingScope.Candidates(db, ctx).SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        var (source, problem) = await RecruitingSources.ResolveAsync(db, r.SourceId, r.Source, r.SourceDetail, ct);
        if (problem is not null)
            return problem;
        // PLAN D153: without a fuente in the request the application keeps the one it has (it may be a row deactivated since).
        if (source is not null)
            (c.Source, c.SourceDetail) = (source.Name, source.Detail);
        c.OfferedSalary = r.OfferedSalary;
        c.Comments = r.Comments.Clean();
        c.ReferredBy = (source?.IsReferral ?? string.Equals(c.Source, "Referido", StringComparison.OrdinalIgnoreCase))
            ? r.ReferredBy.Clean() : null;
        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(await Detail(db, ctx, id, clock, ct));
    }

    private static async Task<IResult> ClientSummary(Guid id, ClientSummaryRequest r, DbContext db, RequestContext ctx, IClock clock,
        CancellationToken ct)
    {
        if (await RecruitingScope.Candidates(db, ctx).SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        c.ClientSummary = r.Summary.Clean();
        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(await Detail(db, ctx, id, clock, ct));
    }

    private static async Task<IResult> MoveStage(Guid id, MoveStageRequest r, DbContext db, RequestContext ctx, IClock clock,
        IEmailSender email, AppLinks links, ILoggerFactory logs, CancellationToken ct)
    {
        if (await RecruitingScope.Candidates(db, ctx).Where(c => c.Uid == id).Select(c => new { c.JobOpeningId, c.PersonId })
                .SingleOrDefaultAsync(ct) is not { } target)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        // Review round 1: everything is read under the vacante's and the candidate's row locks, so a double click moves once (the
        // second one finds the stage already there: 409) and two hires on one vacante cannot both pass the headcount check. Review
        // round 2: a hire may close the person's other applications (D148), so their vacantes and rows are locked with these, all
        // at once in CandidateLocks' global order (two hires of one person at once cannot deadlock).
        var others = r.Stage == CandidateStage.Hired
            ? await OtherApplications.Open(db).Where(x => x.PersonId == target.PersonId && x.Uid != id)
                .Select(x => new { x.Uid, x.JobOpeningId }).ToListAsync(ct)
            : [];
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await CandidateLocks.LockManyAsync(db, [target.JobOpeningId, .. others.Select(x => x.JobOpeningId)],
            [id, .. others.Select(x => x.Uid)], ct);
        if (await RecruitingScope.Candidates(db, ctx).SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        var opening = await db.Set<JobOpening>().SingleAsync(o => o.Uid == c.JobOpeningId, ct);
        if (r.Stage == c.Stage)
            return ApiResults.Conflict(CandidateMessages.SameStage);
        if (opening.Status is OpeningStatus.Paused or OpeningStatus.Cancelled)
            return ApiResults.Conflict(CandidateMessages.OpeningClosed(opening.Status));
        // PLAN D109: undoing a hire is an Administrador's, with a reason kept in the Historial.
        var undoesHire = c.Stage == CandidateStage.Hired;
        if (undoesHire && ctx.RequiredPrincipal.Role != UserRole.Administrator)
            return ApiResults.Forbidden(CandidateMessages.UndoHireForbidden);
        var discards = r.Stage is CandidateStage.NotSuitable or CandidateStage.Discarded;
        // PLAN D147: No apto and Descartado take a motivo of their catalog (or a bare text, kept as it is).
        Reasons.Choice? chosen = null;
        if (discards)
        {
            var (choice, problem) = await Reasons.ResolveAsync(db,
                r.Stage == CandidateStage.NotSuitable ? ReasonKind.NotSuitable : ReasonKind.Discarded, r.ReasonId, r.Reason, ct);
            if (problem is not null)
                return problem;
            chosen = choice;
        }
        if (undoesHire && !discards && r.Reason.Clean() is null)
            return ApiResults.Validation(new Dictionary<string, string[]> { ["reason"] = [CandidateMessages.UndoHireReasonRequired] });
        // PLAN D132 (audit E-9): reversing a decision needs a reason too; Apto → Contratado is the way forward, not a reversal.
        var reverses = CandidateMessages.IsDecision(c.Stage) && r.Stage != CandidateStage.Hired;
        if (reverses && !discards && r.Reason.Clean() is null)
            return ApiResults.Validation(new Dictionary<string, string[]> { ["reason"] = [CandidateMessages.ReverseReasonRequired] });
        if (r.Stage == CandidateStage.Hired)
        {
            if (r.HiredAt < c.CapturedAt)
                return ApiResults.Validation(new Dictionary<string, string[]> { ["hiredAt"] = [CandidateMessages.HiredBeforeCapture] });
            var hired = await db.Set<Candidate>().CountAsync(x => x.JobOpeningId == opening.Uid && x.IsHired && x.Uid != c.Uid, ct);
            if (hired >= opening.HeadcountRequested)
                return ApiResults.Conflict(CandidateMessages.HeadcountReached(opening.HeadcountRequested));
        }

        // PLAN D151: closing an application still in process tells the candidate, in a short note without the motivo — not when
        // the motivo is the hire elsewhere (the person just got the hire email, D148).
        var closes = discards && c.Stage is CandidateStage.New or CandidateStage.Contacted or CandidateStage.Interview or CandidateStage.Suitable
            && chosen?.Code != Reason.HiredElsewhereCode;
        var reason = discards ? chosen?.Text : undoesHire || reverses ? r.Reason.Clean() : null;
        db.Add(StageChange(ctx, clock, c, c.Stage, r.Stage, reason));
        c.Stage = r.Stage;
        c.IsSuitable = r.Stage switch
        {
            CandidateStage.Suitable or CandidateStage.Hired => true,
            CandidateStage.NotSuitable => false,
            _ => null,
        };
        c.IsHired = r.Stage == CandidateStage.Hired;
        c.HiredAt = c.IsHired ? r.HiredAt : null;
        c.HireDecidedOn = c.IsHired ? clock.Today() : null;
        c.HireFromHistory = false;
        if (!c.IsHired)
        {
            c.StartConfirmedAt = null;
            c.StartConfirmedBy = null;
        }
        c.DiscardReason = discards ? reason : null;
        // PLAN D133: the vacante's «Actividad» logs its hires and undone hires.
        if (c.IsHired)
            OpeningRules.AddEvent(db, ctx, clock, opening, OpeningEventKind.CandidateHired, candidate: c.Uid);
        else if (undoesHire)
            OpeningRules.AddEvent(db, ctx, clock, opening, OpeningEventKind.HireUndone, reason: reason, candidate: c.Uid);
        // PLAN D142 (audit R-6): an application that ends calls off its upcoming interviews.
        var cancelled = CandidateMessages.IsExit(r.Stage)
            ? await CancelUpcomingInterviewsAsync(db, clock.UtcNow, i => i.CandidateId == c.Uid, ct)
            : [];
        await db.SaveChangesAsync(ct);
        var statusBefore = opening.Status;
        await OpeningRules.RecomputeAsync(db, opening, ctx, clock, ct);
        // The hire that fills the vacante closes it for the others too: their upcoming interviews are called off.
        var othersCancelled = opening.Status == OpeningStatus.Filled && statusBefore != OpeningStatus.Filled
            ? await CancelUpcomingInterviewsAsync(db, clock.UtcNow,
                i => i.CandidateId != c.Uid && db.Set<Candidate>().Any(x => x.Uid == i.CandidateId && x.JobOpeningId == opening.Uid), ct)
            : [];
        // PLAN D148: the person's other open applications — closed if the dialog said so — and their recruiters hear of the hire.
        var elsewhere = (Closed: 0, Cancelled: new List<(Guid CandidateId, DateTimeOffset ScheduledAt)>());
        if (c.IsHired)
        {
            var person = await db.Set<Person>().AsNoTracking().Where(p => p.Uid == c.PersonId)
                .Select(p => new { p.FirstNames, p.LastNamePaternal, p.LastNameMaternal }).SingleAsync(ct);
            var openingName = (await OpeningQueries.DisplayNames(db, [opening.Uid], ct))[opening.Uid];
            elsewhere = await OtherApplications.AfterHireAsync(db, ctx, clock, c,
                PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal), openingName, r.CloseOtherApplications, ct);
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        // PLAN D107: the candidate hears of the hire and the fecha de ingreso, after the commit.
        var emailed = c.IsHired && await CandidateEmails.HiredAsync(db, email, links, logs, c.Uid, c.HiredAt!.Value, ct);
        if (closes)
            emailed = await CandidateEmails.ClosedAsync(db, email, links, logs, c.Uid, cancelled.Select(i => i.ScheduledAt).ToList(), ct);
        // PLAN D119, D142: a called-off interview is told, except to the person just hired (the hire email says it all) or closed
        // when the closing note went out (it names it, D151; review round 1: without that note, each one is told on its own).
        foreach (var i in (c.IsHired || (closes && emailed) ? [] : cancelled).Concat(othersCancelled).Concat(elsewhere.Cancelled))
            await CandidateEmails.InterviewCancelledAsync(db, email, links, logs, i.CandidateId, i.ScheduledAt, ct, closing: true);

        var detail = (await Detail(db, ctx, id, clock, ct))!;
        var hiredNow = await db.Set<Candidate>().CountAsync(x => x.JobOpeningId == opening.Uid && x.IsHired, ct);
        return TypedResults.Ok(new MoveStageResultDto(detail, detail.OpeningName, hiredNow, opening.HeadcountRequested, opening.Status,
            emailed ? detail.Person.Email : null, cancelled.Count, elsewhere.Closed));
    }

    /// <summary>
    /// PLAN D142: the matching upcoming «Pendiente» interviews become «Cancelada» (in the caller's transaction, not saved). Past
    /// ones still waiting for a result keep «Pendiente», so «Marcar resultado» can record what happened (as D118).
    /// </summary>
    private static async Task<List<(Guid CandidateId, DateTimeOffset ScheduledAt)>> CancelUpcomingInterviewsAsync(DbContext db,
        DateTimeOffset now, System.Linq.Expressions.Expression<Func<Interview, bool>> which, CancellationToken ct)
    {
        var interviews = await db.Set<Interview>().Where(i => i.Outcome == InterviewOutcome.Pending && i.ScheduledAt > now)
            .Where(which).ToListAsync(ct);
        foreach (var i in interviews)
            i.Outcome = InterviewOutcome.Cancelled;
        return interviews.Select(i => (i.CandidateId, i.ScheduledAt)).ToList();
    }

    private static CandidateStageChange StageChange(RequestContext ctx, IClock clock, Candidate c, CandidateStage? from,
        CandidateStage to, string? note) => new()
        {
            CandidateId = c.Uid,
            FromStage = from,
            ToStage = to,
            ChangedBy = ctx.RequiredPrincipal.UserId,
            ActingForUserId = ctx.ActingFor?.UserId,
            ChangedAt = clock.UtcNow,
            Note = note,
        };

    private static async Task<IResult> History(Guid id, DbContext db, RequestContext ctx, CancellationToken ct)
    {
        if (await RecruitingScope.Candidates(db, ctx).AsNoTracking().SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } candidate)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        // PLAN D134: the emails sent and the document decisions since the capture are part of the story.
        var emails = await db.Set<CandidateEmail>().Where(e => e.CandidateId == id).AsNoTracking().ToListAsync(ct);
        var since = new DateTimeOffset(candidate.CapturedAt.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero).AddDays(-1);
        var decisions = await db.Set<PersonDocument>()
            .Where(d => d.PersonId == candidate.PersonId && d.ValidatedAt != null && d.ValidatedAt >= since
                && (d.Status == DocumentStatus.Validated || d.Status == DocumentStatus.Rejected || d.Status == DocumentStatus.Expired))
            .Join(db.Set<DocumentType>(), d => d.DocumentTypeId, t => t.Uid, (d, t) => new { d.Status, d.RejectionReason, d.ValidatedBy, d.ValidatedAt, t.NameEs })
            .AsNoTracking().ToListAsync(ct);
        var stages = await db.Set<CandidateStageChange>().Where(h => h.CandidateId == id).AsNoTracking().ToListAsync(ct);
        var notes = await db.Set<CandidateNote>().Where(n => n.CandidateId == id && n.DeletedAt == null).AsNoTracking().ToListAsync(ct);
        var interviews = await db.Set<Interview>().Where(i => i.CandidateId == id).AsNoTracking().ToListAsync(ct);
        var names = await UserNames.Of(db, stages.SelectMany(h => new[] { h.ChangedBy, h.ActingForUserId })
            .Concat(notes.SelectMany(n => new Guid?[] { n.AuthorUserId, n.ActingForUserId }))
            .Concat(interviews.SelectMany(i => new[] { i.CreatedBy, i.ActingForUserId }))
            .Concat(emails.SelectMany(e => new[] { e.SentBy, e.ActingForUserId }))
            .Concat(decisions.Select(d => d.ValidatedBy)), ct);
        var entries = stages.Select(h => new TimelineEntryDto(TimelineKind.Stage, h.FromStage, h.ToStage, h.Note,
                UserNames.Author(names, h.ChangedBy, h.ActingForUserId), h.ChangedAt))
            .Concat(notes.Select(n => new TimelineEntryDto(TimelineKind.Note, null, null, "Nota agregada",
                UserNames.Author(names, n.AuthorUserId, n.ActingForUserId), n.CreatedAt)))
            .Concat(interviews.Select(i => new TimelineEntryDto(TimelineKind.Interview, null, null, "Entrevista programada",
                UserNames.Author(names, i.CreatedBy, i.ActingForUserId), i.CreatedAt)))
            .Concat(emails.Select(e => new TimelineEntryDto(TimelineKind.Email, null, null,
                $"Correo a {e.SentTo}: {CandidateEmails.Label(e.Kind)}",
                e.SentBy is null ? null : UserNames.Author(names, e.SentBy, e.ActingForUserId), e.SentAt)))
            .Concat(decisions.Select(d => new TimelineEntryDto(TimelineKind.Document, null, null,
                d.Status == DocumentStatus.Rejected ? $"Documento rechazado: {d.NameEs} · {d.RejectionReason}" : $"Documento validado: {d.NameEs}",
                d.ValidatedBy is null ? null : UserNames.Author(names, d.ValidatedBy, null), d.ValidatedAt!.Value)))
            .OrderByDescending(e => e.At).ToList();
        return TypedResults.Ok(entries);
    }
}
