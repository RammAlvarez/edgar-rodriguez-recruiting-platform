using FluentValidation;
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
using Platform.Core.Privacy;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Portal;

/// <summary>
/// A card of «Mis vacantes» (SPEC §4.6). Its own shape, so the vacante's Sexo and Edad (D22) can never reach a client; the sueldo
/// and the other client-safe terms come only in the detail's <see cref="ClientOpeningTermsDto"/> (PLAN D144).
/// <see cref="StatusReason"/>: the motivo staff gave when pausing or cancelling it (PLAN D118), only while it is so.
/// <see cref="NewCandidates"/> / <see cref="NewReplies"/>: candidates presented and team messages since this user last opened the
/// vacante (all of them before the first visit; PLAN D146).
/// </summary>
public sealed record ClientOpeningDto(
    Guid Id,
    string DisplayName,
    string PositionName,
    string? ZoneName,
    OpeningStatus Status,
    int HeadcountRequested,
    int Hired,
    DateOnly RequestedAt,
    DateOnly? FilledAt,
    int DaysOpen,
    string? LeadRecruiterName,
    string? LeadRecruiterPhone,
    string? LeadRecruiterEmail,
    IReadOnlyList<StageCountDto> StageCounts,
    string? StatusReason = null,
    int NewCandidates = 0,
    int NewReplies = 0);

/// <summary>
/// A candidate as the client sees them (SPEC §4.6, DATA_MODEL §8): before Apto only initials, etapa and fecha de captura (the
/// fuente is internal since PLAN D154) (<see cref="IsIdentified"/> false, the other fields null); at Apto or Contratado the full name, sueldo ofrecido
/// (D20), fecha de entrevista and the % of required documents validated (PLAN D114) — never the documents. From Apto on, only
/// when the candidate authorized the transfer in the aviso de privacidad (PLAN D129); otherwise initials again and
/// <see cref="PendingAuthorization"/> true («Pendiente de autorización del candidato»), with the fecha de ingreso of a hire.
/// <see cref="Response"/>: the client's answer in force about an identified candidate; <see cref="CanRespond"/>: an identified
/// Apto on a vacante not cancelled may be answered (PLAN D145). <see cref="IsNew"/>: presented since the user's last visit (D146).
/// <see cref="MissingDocuments"/>: for an identified hire, the names of the template's required documents not yet delivered
/// (pending, rejected or expired) — names only, never the files nor the reasons (PLAN D150, audit C-5).
/// <see cref="Summary"/>: the recruiter's «Resumen para el cliente» of an identified candidate (PLAN D154).
/// </summary>
public sealed record ClientCandidateDto(
    Guid Id,
    bool IsIdentified,
    string Name,
    CandidateStage Stage,
    DateOnly CapturedAt,
    decimal? OfferedSalary,
    DateTimeOffset? InterviewAt,
    decimal? DocumentsCompleteness,
    DateOnly? HiredAt = null,
    bool PendingAuthorization = false,
    ClientResponseDto? Response = null,
    bool CanRespond = false,
    bool IsNew = false,
    IReadOnlyList<string>? MissingDocuments = null,
    string? Summary = null);

/// <summary>
/// «Datos de la vacante» in the portal (audit C-4, PLAN D144): the client-safe terms of their own job order — puesto, vacantes
/// solicitadas, turno / horario, zona, sueldo, prestaciones and escolaridad. Never Sexo or Edad (D22, «Solo interno»), the banco
/// de pago, the plantilla de documentos or the internal observaciones.
/// </summary>
public sealed record ClientOpeningTermsDto(string PositionName, int HeadcountRequested, string? Schedule, string? ZoneName,
    decimal? MonthlySalary, IReadOnlyList<string> Benefits, string? EducationLevel);

/// <summary><see cref="ResponseReasons"/>: the active motivos of «No me interesa», in order (PLAN D145; a catalog since D147).</summary>
public sealed record ClientOpeningDetailDto(ClientOpeningDto Opening, IReadOnlyList<ClientCandidateDto> Candidates, ClientOpeningTermsDto Terms,
    IReadOnlyList<string> ResponseReasons);

/// <summary>
/// A message of a vacante's thread; <see cref="FromClient"/> tells the client's own side from the recruiters'.
/// <see cref="CandidateName"/>: the candidate it is about (PLAN D145) — the name while the client may see it, else initials.
/// </summary>
public sealed record ClientCommentDto(Guid Id, Guid OpeningId, string OpeningName, string Body, string Author, bool FromClient,
    DateTimeOffset CreatedAt, Guid? CandidateId = null, string? CandidateName = null);

/// <summary>A Cliente user's own settings: «Recibir resumen diario» (PLAN D146).</summary>
public sealed record ClientPreferencesDto(bool DailyDigest);

/// <summary><see cref="CandidateId"/>: optional, an identified candidate of the vacante («Sobre», PLAN D145).</summary>
public sealed record ClientCommentRequest(string Body, Guid? CandidateId = null);

internal sealed class ClientCommentRequestValidator : AbstractValidator<ClientCommentRequest>
{
    public ClientCommentRequestValidator() =>
        RuleFor(r => r.Body).Must(b => b.Clean() is not null).WithMessage("Escribe el comentario.").MaximumLength(2000).WithMessage("Admite hasta 2000 caracteres.");
}

/// <summary>
/// The Clients app (SPEC §4.6, DATA_MODEL §8 row <c>client</c>, PLAN D78): read-only progress of the client's own vacantes
/// marked visible, and a comment thread per vacante. Every query is limited to the caller's <c>client_id</c>.
/// </summary>
public static class ClientPortalEndpoints
{
    public const string Tag = "client-portal";

    /// <summary>Invalidated by a visit: only the cards' badges listen to it (PLAN D146).</summary>
    public const string VisitsTag = "client-portal-visits";

    public const string PreferencesTag = "client-portal-preferences";

    public const string NotFound = "La vacante no existe o no está disponible en el portal.";

    private static readonly AccessRule Client = AccessRule.ForRoles(UserRole.Client);

    /// <summary>The stages from which the client sees who the candidate is (DATA_MODEL §8).</summary>
    public static readonly CandidateStage[] Identified = [CandidateStage.Suitable, CandidateStage.Hired];

    public static IEndpointRouteBuilder MapClientPortalEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/client-portal").WithTags("Client portal");

        // PLAN D128: the client's aviso de privacidad (with the confidentiality commitment over the candidates' data).
        g.MapGet("/privacy-notice", async (RequestContext ctx, DbContext db, CancellationToken ct) =>
                await PrivacyNotices.StatusAsync(db, PrivacyAudience.Client, null, ctx.RequiredPrincipal.UserId, ct) is { } status
                    ? TypedResults.Ok(status)
                    : ApiResults.NotFound(PrivacyNotices.NotFound))
            .WithName("GetClientPrivacyStatus").Produces<PrivacyStatusDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(Client);

        g.MapPost("/privacy-notice", async (AcceptPrivacyNoticeRequest r, RequestContext ctx, DbContext db, IClock clock, CancellationToken ct) =>
            {
                var userId = ctx.RequiredPrincipal.UserId;
                if (await PrivacyNotices.AcceptAsync(db, PrivacyAudience.Client, null, userId, r, clock.UtcNow, ct) is { } refused)
                    return refused;
                await db.SaveChangesAsync(ct);
                return TypedResults.Ok((await PrivacyNotices.StatusAsync(db, PrivacyAudience.Client, null, userId, ct))!);
            })
            .WithName("AcceptClientPrivacyNotice").Validate<AcceptPrivacyNoticeRequest>().Produces<PrivacyStatusDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(Client).Invalidates(Tag);

        g.MapGet("/openings", async (DbContext db, RequestContext ctx, IClock clock, CancellationToken ct) =>
                TypedResults.Ok(await Cards(db, Openings(db, ctx), ctx.RequiredPrincipal.UserId, clock, ct)))
            .WithName("ListClientOpenings").RequireAccess(Client).RequireClientNoticeAccepted();

        g.MapGet("/openings/{id:guid}", Detail).WithName("GetClientOpening").Produces<ClientOpeningDetailDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).RequireAccess(Client).RequireClientNoticeAccepted();

        g.MapGet("/openings/{id:guid}/comments", async (Guid id, DbContext db, RequestContext ctx, CancellationToken ct) =>
                await Openings(db, ctx).AnyAsync(o => o.Uid == id, ct)
                    ? TypedResults.Ok(await Comments(db, db.Set<OpeningComment>().Where(c => c.JobOpeningId == id), false, ct))
                    : ApiResults.NotFound(NotFound))
            .WithName("ListClientOpeningComments").Produces<List<ClientCommentDto>>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(Client).RequireClientNoticeAccepted();

        g.MapPost("/openings/{id:guid}/comments", async (Guid id, ClientCommentRequest r, DbContext db, RequestContext ctx,
                IClock clock, CancellationToken ct) =>
            {
                if (!await Openings(db, ctx).AnyAsync(o => o.Uid == id, ct))
                    return ApiResults.NotFound(NotFound);
                // PLAN D145: «Sobre» names only a candidate the client already sees by name, on this vacante.
                if (r.CandidateId is { } about && (await IdentifiedAsync(db, ctx, about, ct))?.JobOpeningId != id)
                    return ApiResults.Validation(new Dictionary<string, string[]> { ["candidateId"] = [NotInThisOpening] });
                // The client's side of the thread is always visible to both sides (D75, D78).
                var comment = new OpeningComment
                {
                    JobOpeningId = id,
                    AuthorUserId = ctx.RequiredPrincipal.UserId,
                    Body = r.Body.Trim(),
                    VisibleToClient = true,
                    CandidateId = r.CandidateId,
                };
                db.Add(comment);
                await NotifyRecruitersAsync(db, clock, id, comment, ct);
                await db.SaveChangesAsync(ct);
                return TypedResults.Ok((await Comments(db, db.Set<OpeningComment>().Where(c => c.Uid == comment.Uid), false, ct)).Single());
            })
            .WithName("PostClientOpeningComment").Validate<ClientCommentRequest>().Produces<ClientCommentDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).RequireAccess(Client).Invalidates(Tag, OpeningEndpoints.Tag)
            .RequireRateLimiting(RateLimitPolicies.Comments).RequireClientNoticeAccepted();

        // PLAN D146: opening a vacante clears its «nuevos»; only the cards' list listens (VisitsTag), so the detail keeps its chips.
        g.MapPost("/openings/{id:guid}/seen", async (Guid id, DbContext db, RequestContext ctx, IClock clock, CancellationToken ct) =>
            {
                if (!await Openings(db, ctx).AnyAsync(o => o.Uid == id, ct))
                    return ApiResults.NotFound(NotFound);
                // One upsert (review round 1): two tabs opening the vacante at once never collide on the unique (user, vacante) row.
                var userId = ctx.RequiredPrincipal.UserId;
                var now = clock.UtcNow;
                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO platform.client_opening_visits (user_id, job_opening_id, seen_at) VALUES ({userId}, {id}, {now})
                    ON CONFLICT (user_id, job_opening_id)
                    DO UPDATE SET seen_at = GREATEST(platform.client_opening_visits.seen_at, EXCLUDED.seen_at)
                    """, ct);
                return TypedResults.NoContent();
            })
            .WithName("MarkClientOpeningSeen").Produces(StatusCodes.Status204NoContent).ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(Client).Invalidates(VisitsTag).RequireClientNoticeAccepted();

        // PLAN D146: «Recibir resumen diario» in the account menu.
        g.MapGet("/preferences", async (DbContext db, RequestContext ctx, CancellationToken ct) =>
                TypedResults.Ok(new ClientPreferencesDto(await db.Set<User>().Where(u => u.Uid == ctx.RequiredPrincipal.UserId)
                    .Select(u => u.ClientDailyDigest).SingleAsync(ct))))
            .WithName("GetClientPreferences").RequireAccess(Client).RequireClientNoticeAccepted();

        g.MapPut("/preferences", async (ClientPreferencesDto r, DbContext db, RequestContext ctx, IClock clock, CancellationToken ct) =>
            {
                var user = await db.Set<User>().SingleAsync(u => u.Uid == ctx.RequiredPrincipal.UserId, ct);
                // Turned back on, the next digest starts now: no week-old news.
                if (r.DailyDigest && !user.ClientDailyDigest)
                    user.ClientDigestThrough = clock.UtcNow;
                user.ClientDailyDigest = r.DailyDigest;
                await db.SaveChangesAsync(ct);
                return TypedResults.Ok(new ClientPreferencesDto(user.ClientDailyDigest));
            })
            .WithName("UpdateClientPreferences").Produces<ClientPreferencesDto>().RequireAccess(Client).Invalidates(PreferencesTag)
            .RequireClientNoticeAccepted();

        // PLAN D145: «Me interesa · Agendar entrevista · No me interesa (motivo)» about a presented candidate.
        g.MapPost("/candidates/{id:guid}/response", Respond).WithName("RespondToClientCandidate").Validate<ClientResponseRequest>()
            .Produces<ClientResponseDto>().ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(Client).Invalidates(Tag, OpeningEndpoints.Tag, CandidateEndpoints.Tag).RequireRateLimiting(RateLimitPolicies.Comments)
            .RequireClientNoticeAccepted();

        // «Comentarios»: the latest messages across the client's vacantes, newest first.
        g.MapGet("/comments", async (DbContext db, RequestContext ctx, CancellationToken ct) =>
            {
                var openings = Openings(db, ctx).Select(o => o.Uid);
                return TypedResults.Ok(await Comments(db, db.Set<OpeningComment>().Where(c => openings.Contains(c.JobOpeningId)), true, ct));
            })
            .WithName("ListClientComments").RequireAccess(Client).RequireClientNoticeAccepted();

        return v1;
    }

    /// <summary>
    /// PLAN D107: the vacante's líder and apoyo hear of a client's comment in the bell (and the daily digest), linking to the
    /// vacante in «Mis vacantes» (only Reclutadores are assigned). Saved with the comment.
    /// </summary>
    private static async Task NotifyRecruitersAsync(DbContext db, IClock clock, Guid openingId, OpeningComment comment, CancellationToken ct)
    {
        var recruiters = await db.Set<JobOpeningRecruiter>().Where(x => x.JobOpeningId == openingId).Select(x => x.UserId).ToListAsync(ct);
        if (recruiters.Count == 0)
            return;
        var name = (await OpeningQueries.DisplayNames(db, [openingId], ct)).GetValueOrDefault(openingId) ?? "una vacante";
        await Notifier.NotifyAsync(db, recruiters, new NotificationDraft(NotificationKind.ClientComment, $"client-comment:{comment.Uid}",
                $"El cliente comentó en {name}", comment.Body, $"/mis-vacantes/{openingId}?tab=comentarios"),
            clock.UtcNow, ct);
    }

    public const string NotInThisOpening = "Elige un candidato de esta vacante.";

    public const string ResponseClosed = "Este proceso ya terminó; si necesitas algo, escríbelo en Comentarios.";

    /// <summary>
    /// A candidate of the client's visible vacantes whom the client sees by name: Apto or Contratado with the transfer consent in
    /// force (PLAN D129); otherwise null.
    /// </summary>
    private static async Task<Candidate?> IdentifiedAsync(DbContext db, RequestContext ctx, Guid candidateId, CancellationToken ct)
    {
        var openings = Openings(db, ctx).Select(o => o.Uid);
        var c = await db.Set<Candidate>().AsNoTracking().SingleOrDefaultAsync(x => x.Uid == candidateId && openings.Contains(x.JobOpeningId), ct);
        if (c is null || !Identified.Contains(c.Stage))
            return null;
        return (await PrivacyNotices.TransferAuthorizedAsync(db, [c.PersonId], ct)).Count > 0 ? c : null;
    }

    private static async Task<IResult> Respond(Guid id, ClientResponseRequest r, DbContext db, RequestContext ctx, IClock clock,
        CancellationToken ct)
    {
        if (await IdentifiedAsync(db, ctx, id, ct) is not { } found)
            return ApiResults.NotFound(ClientResponses.NotAvailable);
        // Review round 1: the same answer as the one in force (a second click, a resend) adds no row and rings no bell. Under the
        // candidate's row lock, so two at once cannot both pass. Review round 2: «identified» (Apto with the consent in force) and
        // the vacante's status are read again under the lock, so a stage move or a withdrawn consent that committed meanwhile wins.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await CandidateLocks.LockAsync(db, found.JobOpeningId, found.Uid, ct);
        if (await IdentifiedAsync(db, ctx, id, ct) is not { } candidate)
            return ApiResults.NotFound(ClientResponses.NotAvailable);
        var status = await db.Set<JobOpening>().Where(o => o.Uid == candidate.JobOpeningId).Select(o => o.Status).SingleAsync(ct);
        if (candidate.Stage != CandidateStage.Suitable || status == OpeningStatus.Cancelled)
            return ApiResults.Conflict(ResponseClosed);
        var notInterested = r.Kind == ClientResponseKind.NotInterested;
        var reason = notInterested ? r.Reason!.Trim() : null;
        // PLAN D147: the motivo is one of the active «No me interesa» list, edited in Catálogos.
        if (notInterested && !(await Reasons.ActiveAsync(db, ReasonKind.ClientDecline, ct)).Any(x => x.NameEs == reason))
            return ApiResults.Validation(new Dictionary<string, string[]> { ["reason"] = ["Elige el motivo."] });
        var response = new ClientCandidateResponse
        {
            CandidateId = candidate.Uid,
            ClientUserId = ctx.RequiredPrincipal.UserId,
            Kind = r.Kind,
            Reason = reason,
            OtherReason = reason == ClientResponses.Other ? r.OtherReason.Clean() : null,
            PreferredDates = r.Kind == ClientResponseKind.InterviewRequested ? r.PreferredDates.Clean() : null,
            Notes = r.Notes.Clean(),
        };
        var current = await ClientResponses.Current(db).AsNoTracking().Where(x => x.CandidateId == candidate.Uid).FirstOrDefaultAsync(ct);
        if (current is null || !ClientResponses.SameAnswer(current, response))
        {
            db.Add(response);
            var person = await db.Set<Person>().Where(p => p.Uid == candidate.PersonId)
                .Select(p => new { p.FirstNames, p.LastNamePaternal, p.LastNameMaternal }).SingleAsync(ct);
            await ClientResponses.NotifyAsync(db, clock.UtcNow, candidate,
                PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal), response, ct);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return TypedResults.Ok((await ClientResponses.OfAsync(db, [candidate.Uid], ct))[candidate.Uid].First());
    }

    /// <summary>DATA_MODEL §8: <c>client_id = :client_id AND visible_to_client</c>.</summary>
    public static IQueryable<JobOpening> Openings(DbContext db, RequestContext ctx)
    {
        var client = ctx.RequiredPrincipal.ClientId;
        return db.Set<JobOpening>().Where(o => o.ClientId == client && o.VisibleToClient);
    }

    private static async Task<List<ClientOpeningDto>> Cards(DbContext db, IQueryable<JobOpening> q, Guid userId, IClock clock,
        CancellationToken ct)
    {
        var rows = await q.AsNoTracking()
            .Select(o => new
            {
                o,
                Zone = db.Set<Zone>().Where(z => z.Uid == o.ZoneId).Select(z => z.NameEs).FirstOrDefault(),
                // PLAN D122: an inactive líder (a closed vacante keeps her as history) is no contact.
                Lead = db.Set<User>().Where(u => u.Uid == o.LeadRecruiterId && u.IsActive).Select(u => new { u.DisplayName, u.Phone, u.Email })
                    .FirstOrDefault(),
                Reason = o.Status == OpeningStatus.Paused || o.Status == OpeningStatus.Cancelled
                    ? db.Set<JobOpeningEvent>()
                        .Where(e => e.JobOpeningId == o.Uid && e.Kind == OpeningEventKind.StatusChanged && e.ToStatus == o.Status)
                        .OrderByDescending(e => e.OccurredAt).ThenByDescending(e => e.Id).Select(e => e.Reason).FirstOrDefault()
                    : null,
            })
            .ToListAsync(ct);
        var ids = rows.Select(r => r.o.Uid).ToList();
        var names = await OpeningQueries.ClientNames(db, ids, ct);
        var stages = (await db.Set<Candidate>().Where(c => ids.Contains(c.JobOpeningId))
                .GroupBy(c => new { c.JobOpeningId, c.Stage }).Select(g => new { g.Key.JobOpeningId, g.Key.Stage, Count = g.Count() })
                .ToListAsync(ct))
            .ToLookup(x => x.JobOpeningId);
        var today = clock.Today();
        var badges = await ClientDigest.BadgesAsync(db, userId, ids, ct);
        return rows
            // Open and in-process first, then the rest; newest request first within each.
            .OrderBy(r => OpeningRules.Active.Contains(r.o.Status) ? 0 : 1).ThenByDescending(r => r.o.RequestedAt).ThenByDescending(r => r.o.Id)
            .Select(r =>
            {
                var counts = stages[r.o.Uid].ToDictionary(x => x.Stage, x => x.Count);
                return new ClientOpeningDto(r.o.Uid, names[r.o.Uid], r.o.PositionName, r.Zone, r.o.Status, r.o.HeadcountRequested,
                    counts.GetValueOrDefault(CandidateStage.Hired), r.o.RequestedAt, r.o.FilledAt, r.o.DaysOpen(today),
                    r.Lead?.DisplayName, r.Lead?.Phone, r.Lead?.Email,
                    Enum.GetValues<CandidateStage>().Select(s => new StageCountDto(s, counts.GetValueOrDefault(s))).ToList(), r.Reason,
                    badges[r.o.Uid].Candidates, badges[r.o.Uid].Replies);
            })
            .ToList();
    }

    private static async Task<IResult> Detail(Guid id, DbContext db, RequestContext ctx, IClock clock, CancellationToken ct)
    {
        var card = (await Cards(db, Openings(db, ctx).Where(o => o.Uid == id), ctx.RequiredPrincipal.UserId, clock, ct)).SingleOrDefault();
        if (card is null)
            return ApiResults.NotFound(NotFound);
        var opening = await db.Set<JobOpening>().AsNoTracking().Where(o => o.Uid == id)
            .Select(o => new
            {
                o.DocumentTemplateId,
                o.PositionName,
                o.HeadcountRequested,
                o.Schedule,
                o.MonthlySalary,
                o.Benefits,
                Education = db.Set<EducationLevel>().Where(e => e.Uid == o.EducationLevelId).Select(e => e.NameEs).FirstOrDefault(),
            })
            .SingleAsync(ct);
        var terms = new ClientOpeningTermsDto(opening.PositionName, opening.HeadcountRequested, opening.Schedule, card.ZoneName,
            opening.MonthlySalary, opening.Benefits, opening.Education);
        var templateId = opening.DocumentTemplateId
            ?? await db.Set<DocumentTemplate>().Where(t => t.Scope == DocumentTemplateScope.Candidate && t.IsDefault)
                .Select(t => (Guid?)t.Uid).SingleOrDefaultAsync(ct);
        var rows = await db.Set<Candidate>().AsNoTracking().Where(c => c.JobOpeningId == id)
            .OrderByDescending(c => c.CapturedAt).ThenByDescending(c => c.Id)
            .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid, (c, p) => new { c, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal })
            .ToListAsync(ct);
        // PLAN D129: from Apto on the name is shown only with the candidate's transfer consent in force.
        var authorized = await PrivacyNotices.TransferAuthorizedAsync(db,
            rows.Where(r => Identified.Contains(r.c.Stage)).Select(r => r.c.PersonId).Distinct().ToList(), ct);
        var identifiedIds = rows.Where(r => Identified.Contains(r.c.Stage) && authorized.Contains(r.c.PersonId)).Select(r => r.c.Uid).ToList();
        var responses = await ClientResponses.OfAsync(db, identifiedIds, ct);
        var fresh = await ClientDigest.NewCandidatesAsync(db, ctx.RequiredPrincipal.UserId, id, ct);
        var cancelled = card.Status == OpeningStatus.Cancelled;
        var now = clock.UtcNow;
        // A cancelled interview is never shown to the client (PLAN D119), not even as the latest one held.
        var interviews = (await db.Set<Interview>().AsNoTracking()
                .Where(i => identifiedIds.Contains(i.CandidateId) && i.Outcome != InterviewOutcome.Cancelled).ToListAsync(ct))
            .ToLookup(i => i.CandidateId);

        var candidates = new List<ClientCandidateDto>();
        foreach (var r in rows)
        {
            if (!Identified.Contains(r.c.Stage))
            {
                candidates.Add(new ClientCandidateDto(r.c.Uid, false, Initials(r.FirstNames, r.LastNamePaternal), r.c.Stage,
                    r.c.CapturedAt, null, null, null));
                continue;
            }
            if (!authorized.Contains(r.c.PersonId))
            {
                // Selected but not authorized: initials and the stage; a hire keeps its fecha de ingreso (the client hired them).
                candidates.Add(new ClientCandidateDto(r.c.Uid, false, Initials(r.FirstNames, r.LastNamePaternal), r.c.Stage,
                    r.c.CapturedAt, null, null, null, r.c.Stage == CandidateStage.Hired ? r.c.HiredAt : null, PendingAuthorization: true));
                continue;
            }
            var name = PersonText.Prose(r.FirstNames, r.LastNamePaternal, r.LastNameMaternal);
            // A hire shows the fecha de ingreso, not the past interview nor the documents % (PLAN D105).
            if (r.c.Stage == CandidateStage.Hired)
            {
                var missing = await DocumentEndpoints.Checklist(db, r.c.PersonId, templateId, clock.Today(), withReviewers: false, ct) is { } list
                    ? list.Items.Where(i => i.InTemplate && i.IsRequired
                        && i.Current?.Status is not (DocumentStatus.Delivered or DocumentStatus.Validated)).Select(i => i.NameEs).ToList()
                    : [];
                candidates.Add(new ClientCandidateDto(r.c.Uid, true, name, r.c.Stage, r.c.CapturedAt, r.c.OfferedSalary,
                    null, null, r.c.HiredAt, Response: responses[r.c.Uid].FirstOrDefault(), IsNew: fresh.Contains(r.c.Uid),
                    MissingDocuments: missing, Summary: r.c.ClientSummary));
                continue;
            }
            // The next pending interview, otherwise the latest one held (never a cancelled one: filtered above).
            var mine = interviews[r.c.Uid].ToList();
            var interview = mine.Where(i => i.ScheduledAt >= now && i.Outcome == InterviewOutcome.Pending).MinBy(i => i.ScheduledAt)
                ?? mine.MaxBy(i => i.ScheduledAt);
            var completeness = templateId is { } t ? await DocumentEndpoints.Completeness(db, r.c.PersonId, t, ct) : (decimal?)null;
            candidates.Add(new ClientCandidateDto(r.c.Uid, true, name, r.c.Stage, r.c.CapturedAt, r.c.OfferedSalary,
                interview?.ScheduledAt, completeness, Response: responses[r.c.Uid].FirstOrDefault(), CanRespond: !cancelled,
                IsNew: fresh.Contains(r.c.Uid), Summary: r.c.ClientSummary));
        }
        var reasons = (await Reasons.ActiveAsync(db, ReasonKind.ClientDecline, ct)).Select(x => x.NameEs).ToList();
        return TypedResults.Ok(new ClientOpeningDetailDto(card, candidates, terms, reasons));
    }

    /// <summary>"J. R.": first name and paternal surname initials (prototype).</summary>
    public static string Initials(string firstNames, string lastNamePaternal) =>
        string.Join(' ', new[] { firstNames, lastNamePaternal }.Where(s => s.Trim().Length > 0).Select(s => $"{char.ToUpperInvariant(s.Trim()[0])}."));

    private static async Task<List<ClientCommentDto>> Comments(DbContext db, IQueryable<OpeningComment> q, bool newestFirst,
        CancellationToken ct)
    {
        var visible = q.Where(c => c.VisibleToClient);
        var rows = await (newestFirst ? visible.OrderByDescending(c => c.CreatedAt) : visible.OrderBy(c => c.CreatedAt))
            .Take(200).AsNoTracking().ToListAsync(ct);
        var userIds = rows.SelectMany(c => new Guid?[] { c.AuthorUserId, c.ActingForUserId }).OfType<Guid>().Distinct().ToList();
        var users = await db.Set<User>().AsNoTracking().Where(u => userIds.Contains(u.Uid))
            .ToDictionaryAsync(u => u.Uid, u => new { u.DisplayName, u.Role }, ct);
        var names = users.ToDictionary(u => u.Key, u => u.Value.DisplayName);
        var openings = await OpeningQueries.ClientNames(db, rows.Select(c => c.JobOpeningId).Distinct().ToList(), ct);
        var about = await CandidateNamesAsync(db, rows.Select(c => c.CandidateId).OfType<Guid>().Distinct().ToList(), ct);
        return rows.Select(c => new ClientCommentDto(c.Uid, c.JobOpeningId, openings[c.JobOpeningId], c.Body,
            UserNames.ClientAuthor(names, c.AuthorUserId, c.ActingForUserId) ?? "", users.GetValueOrDefault(c.AuthorUserId)?.Role == UserRole.Client,
            c.CreatedAt, c.CandidateId, c.CandidateId is { } id ? about.GetValueOrDefault(id) : null)).ToList();
    }

    /// <summary>How the client names each candidate now: the full name when identified and authorized (D129), else initials.</summary>
    private static async Task<Dictionary<Guid, string>> CandidateNamesAsync(DbContext db, List<Guid> ids, CancellationToken ct)
    {
        if (ids.Count == 0)
            return [];
        var rows = await db.Set<Candidate>().AsNoTracking().Where(c => ids.Contains(c.Uid))
            .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid, (c, p) => new { c.Uid, c.Stage, c.PersonId, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal })
            .ToListAsync(ct);
        var authorized = await PrivacyNotices.TransferAuthorizedAsync(db, rows.Select(r => r.PersonId).Distinct().ToList(), ct);
        return rows.ToDictionary(r => r.Uid, r => Identified.Contains(r.Stage) && authorized.Contains(r.PersonId)
            ? PersonText.Prose(r.FirstNames, r.LastNamePaternal, r.LastNameMaternal)
            : Initials(r.FirstNames, r.LastNamePaternal));
    }
}
