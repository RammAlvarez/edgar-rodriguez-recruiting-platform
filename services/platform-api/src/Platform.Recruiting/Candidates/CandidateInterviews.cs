using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Clients;
using Platform.Core.Http;
using Platform.Core.Users;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>«Entrevistas» of the candidate detail (DATA_MODEL §4.5, PLAN D75). The entrevistador is any active staff user.</summary>
internal static class CandidateInterviews
{
    public static void Map(RouteGroupBuilder g)
    {
        g.MapGet("/{id:guid}/interviews", async (Guid id, DbContext db, RequestContext ctx, CancellationToken ct) =>
            {
                if (!await RecruitingScope.Candidates(db, ctx).AnyAsync(c => c.Uid == id, ct))
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                var rows = await db.Set<Interview>().Where(i => i.CandidateId == id).OrderByDescending(i => i.ScheduledAt)
                    .AsNoTracking().ToListAsync(ct);
                var names = await UserNames.Of(db, rows.Select(i => i.InterviewerId), ct);
                var contacts = await ContactNames(db, rows.Select(i => i.ClientContactId), ct);
                return TypedResults.Ok(rows.Select(i => Dto(i, names, contacts)).ToList());
            })
            .WithName("ListInterviews").Produces<List<InterviewDto>>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(RecruitingScope.Staff);

        // PLAN D142 (audit R-7): «Lugar» offers the client's sites and «Con el cliente» its contacts; any recruiter of the vacante
        // may read them, even without access to Clientes.
        g.MapGet("/{id:guid}/interview-options", async (Guid id, DbContext db, RequestContext ctx, CancellationToken ct) =>
            {
                var clientId = await RecruitingScope.Candidates(db, ctx).Where(c => c.Uid == id)
                    .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => (Guid?)o.ClientId).SingleOrDefaultAsync(ct);
                if (clientId is not { } client)
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                var name = await db.Set<Client>().Where(c => c.Uid == client).Select(c => c.ShortName).SingleAsync(ct);
                var sites = await db.Set<ClientSite>().AsNoTracking().Where(s => s.ClientId == client && s.IsActive)
                    .OrderBy(s => s.Name).ToListAsync(ct);
                var contacts = await db.Set<ClientContact>().AsNoTracking().Where(c => c.ClientId == client)
                    .OrderByDescending(c => c.IsPrimary).ThenBy(c => c.FullName)
                    .Select(c => new InterviewContactDto(c.Uid, c.FullName, c.JobTitle)).ToListAsync(ct);
                return TypedResults.Ok(new InterviewOptionsDto(name, sites.Select(s => new InterviewSiteDto(s.Uid, s.Name, SiteLabel(s))).ToList(),
                    contacts));
            })
            .WithName("GetInterviewOptions").Produces<InterviewOptionsDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(RecruitingScope.Staff);

        g.MapPost("/{id:guid}/interviews", async (Guid id, InterviewRequest r, DbContext db, RequestContext ctx, IClock clock,
                IEmailSender email, AppLinks links, ILoggerFactory logs, CancellationToken ct) =>
            {
                if (!await RecruitingScope.Candidates(db, ctx).AnyAsync(c => c.Uid == id, ct))
                    return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
                if (await RequestProblem(db, id, r, clock.UtcNow, ct) is { } invalid)
                    return invalid;
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                if (await InterviewerProblem(db, r.InterviewerId, ct) is { } problem)
                    return problem;
                var interview = new Interview { CandidateId = id, ActingForUserId = ctx.ActingFor?.UserId };
                Apply(interview, r);
                db.Add(interview);
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                // PLAN D107: the candidate hears of an upcoming interview (not of one recorded after the fact).
                var emailed = interview.Outcome == InterviewOutcome.Pending && interview.ScheduledAt > clock.UtcNow
                    && await CandidateEmails.InterviewAsync(db, email, links, logs, id, interview.ScheduledAt, interview.Location, ct);
                return TypedResults.Ok(Dto(interview, await UserNames.Of(db, [interview.InterviewerId], ct),
                        await ContactNames(db, [interview.ClientContactId], ct), await ClashAsync(db, ctx, interview, ct))
                    with
                { EmailedTo = emailed ? await AddressOf(db, id, ct) : null });
            })
            .WithName("CreateInterview").Validate<InterviewRequest>().Produces<InterviewDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).Invalidates(CandidateEndpoints.Tag).RequireAccess(RecruitingScope.Staff);

        g.MapPut("/{id:guid}/interviews/{interviewId:guid}", async (Guid id, Guid interviewId, InterviewRequest r, DbContext db,
                RequestContext ctx, IClock clock, IEmailSender email, AppLinks links, ILoggerFactory logs, CancellationToken ct) =>
            {
                if (!await RecruitingScope.Candidates(db, ctx).AnyAsync(c => c.Uid == id, ct)
                    || await db.Set<Interview>().SingleOrDefaultAsync(i => i.Uid == interviewId && i.CandidateId == id, ct) is not { } interview)
                    return ApiResults.NotFound("La entrevista no existe.");
                if (await RequestProblem(db, id, r, clock.UtcNow, ct) is { } invalid)
                    return invalid;
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                // Only a new entrevistador is checked: one deactivated since keeps her past interviews (D122), and recording
                // their result sends her back unchanged.
                if (r.InterviewerId != interview.InterviewerId && await InterviewerProblem(db, r.InterviewerId, ct) is { } problem)
                    return problem;
                var before = (interview.ScheduledAt, interview.Location, interview.Outcome);
                Apply(interview, r);
                // A new date is reminded again (PLAN D119).
                if (interview.ScheduledAt != before.ScheduledAt)
                    interview.ReminderSentAt = null;
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                var emailed = await TellCandidateAsync(db, email, links, logs, clock.UtcNow, interview, before, ct);
                return TypedResults.Ok(Dto(interview, await UserNames.Of(db, [interview.InterviewerId], ct),
                        await ContactNames(db, [interview.ClientContactId], ct), await ClashAsync(db, ctx, interview, ct))
                    with
                { EmailedTo = emailed ? await AddressOf(db, id, ct) : null });
            })
            .WithName("UpdateInterview").Validate<InterviewRequest>().Produces<InterviewDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).Invalidates(CandidateEndpoints.Tag).RequireAccess(RecruitingScope.Staff);
    }

    /// <summary>
    /// PLAN D119, after the commit: an upcoming interview cancelled («Cancelada») sends a short notice; a pending one moved
    /// (date, time or place) sends the new details; a cancelled one put back to «Pendiente» is a new appointment. Recording a
    /// result (Asistió, No se presentó), notes or the entrevistador sends nothing. Only open applications (D107).
    /// </summary>
    private static async Task<bool> TellCandidateAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        DateTimeOffset now, Interview i, (DateTimeOffset ScheduledAt, string? Location, InterviewOutcome Outcome) before,
        CancellationToken ct)
    {
        if (i.Outcome == InterviewOutcome.Cancelled)
            return before.Outcome == InterviewOutcome.Pending && before.ScheduledAt > now
                && await CandidateEmails.InterviewCancelledAsync(db, email, links, logs, i.CandidateId, before.ScheduledAt, ct);
        if (i.Outcome != InterviewOutcome.Pending || i.ScheduledAt <= now)
            return false;
        if (before.Outcome == InterviewOutcome.Cancelled)
            return await CandidateEmails.InterviewAsync(db, email, links, logs, i.CandidateId, i.ScheduledAt, i.Location, ct);
        if (before.Outcome == InterviewOutcome.Pending && (i.ScheduledAt != before.ScheduledAt || i.Location != before.Location))
            return await CandidateEmails.InterviewChangedAsync(db, email, links, logs, i.CandidateId, i.ScheduledAt, i.Location, ct);
        return false;
    }

    /// <summary>The address an email of the application went to (the person's), for the staff toast (PLAN D134).</summary>
    private static Task<string?> AddressOf(DbContext db, Guid candidateId, CancellationToken ct) =>
        db.Set<Candidate>().Where(c => c.Uid == candidateId)
            .Join(db.Set<Core.People.Person>(), c => c.PersonId, p => p.Uid, (c, p) => p.Email).SingleOrDefaultAsync(ct);

    /// <summary>How close another pending interview of the same person may be before staff are warned (PLAN D120).</summary>
    public static readonly TimeSpan ClashWindow = TimeSpan.FromMinutes(60);

    /// <summary>
    /// PLAN D120: the person's nearest other pending interview within <see cref="ClashWindow"/>, on any of their applications
    /// (the same one included). Only a warning: the interview is saved anyway. PLAN D124: the other vacante is named only when it
    /// is in the caller's scope (<see cref="RecruitingScope.Openings"/>); otherwise the warning names the recruiter of that
    /// application, else that vacante's líder.
    /// </summary>
    private static async Task<InterviewClashDto?> ClashAsync(DbContext db, RequestContext ctx, Interview i, CancellationToken ct)
    {
        if (i.Outcome != InterviewOutcome.Pending)
            return null;
        var from = i.ScheduledAt - ClashWindow;
        var to = i.ScheduledAt + ClashWindow;
        var person = db.Set<Candidate>().Where(c => c.Uid == i.CandidateId).Select(c => c.PersonId);
        var others = await db.Set<Interview>().AsNoTracking()
            .Where(x => x.Uid != i.Uid && x.Outcome == InterviewOutcome.Pending && x.ScheduledAt >= from && x.ScheduledAt <= to)
            .Join(db.Set<Candidate>().Where(c => person.Contains(c.PersonId)), x => x.CandidateId, c => c.Uid,
                (x, c) => new { x.ScheduledAt, c.JobOpeningId, c.RecruiterId })
            .ToListAsync(ct);
        if (others.MinBy(x => (x.ScheduledAt - i.ScheduledAt).Duration()) is not { } nearest)
            return null;
        if (await RecruitingScope.Openings(db, ctx).AnyAsync(o => o.Uid == nearest.JobOpeningId, ct))
        {
            var opening = (await OpeningQueries.DisplayNames(db, [nearest.JobOpeningId], ct)).GetValueOrDefault(nearest.JobOpeningId) ?? "";
            return new InterviewClashDto(nearest.ScheduledAt, opening, null);
        }
        var recruiter = nearest.RecruiterId ?? await db.Set<JobOpeningRecruiter>()
            .Where(r => r.JobOpeningId == nearest.JobOpeningId && r.IsLead).Select(r => (Guid?)r.UserId).FirstOrDefaultAsync(ct);
        var name = recruiter is { } who ? (await UserNames.Of(db, [who], ct)).GetValueOrDefault(who) : null;
        return new InterviewClashDto(nearest.ScheduledAt, null, name);
    }

    /// <summary>
    /// The entrevistador must be active staff. Her row is locked first (PLAN D122, <see cref="UserLocks"/>), so a deactivation
    /// handing her interviews over either sees this one or makes this check fail: call it inside the save's transaction.
    /// </summary>
    private static async Task<IResult?> InterviewerProblem(DbContext db, Guid? interviewerId, CancellationToken ct)
    {
        if (interviewerId is not { } who)
            return null;
        await UserLocks.ShareAsync(db, [who], ct);
        return await db.Set<User>().AnyAsync(u => u.Uid == who && u.IsActive
            && (u.Role == UserRole.Administrator || u.Role == UserRole.Recruiter), ct)
            ? null
            : ApiResults.Validation(new Dictionary<string, string[]> { ["interviewerId"] = ["Elige un entrevistador del equipo."] });
    }

    /// <summary>
    /// PLAN D142 (audit R-6, R-7): «Asistió» or «No se presentó» only once the interview's time has passed, and a client contact
    /// only of the vacante's client.
    /// </summary>
    private static async Task<IResult?> RequestProblem(DbContext db, Guid candidateId, InterviewRequest r, DateTimeOffset now,
        CancellationToken ct)
    {
        if ((r.Outcome is InterviewOutcome.Attended or InterviewOutcome.NoShow) && r.ScheduledAt > now)
            return ApiResults.Validation(new Dictionary<string, string[]> { ["outcome"] = [CandidateMessages.ResultTooEarly] });
        if (r.WithClient && r.ClientContactId is { } contact && !await db.Set<Candidate>().Where(c => c.Uid == candidateId)
                .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => o.ClientId)
                .AnyAsync(client => db.Set<ClientContact>().Any(x => x.Uid == contact && x.ClientId == client), ct))
            return ApiResults.Validation(new Dictionary<string, string[]> { ["clientContactId"] = [CandidateMessages.ContactNotOfClient] });
        return null;
    }

    private static void Apply(Interview i, InterviewRequest r)
    {
        i.ScheduledAt = r.ScheduledAt;
        i.WithClient = r.WithClient;
        i.InterviewerId = r.WithClient ? null : r.InterviewerId;
        i.ClientContactId = r.WithClient ? r.ClientContactId : null;
        i.Location = r.Location.Clean();
        i.Outcome = r.Outcome;
        i.Notes = r.Notes.Clean();
    }

    /// <summary>«HEB Monterrey Centro · Av. Juárez 100, Centro, CP 64000, Monterrey»: the site as «Lugar» stores it.</summary>
    public static string SiteLabel(ClientSite s)
    {
        var street = string.Join(' ', new[] { s.Street, s.ExtNumber }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var address = string.Join(", ", new[] { street, s.Neighborhood, s.PostalCode is { Length: > 0 } cp ? $"CP {cp}" : null, s.Municipality }
            .Where(x => !string.IsNullOrWhiteSpace(x)));
        var label = address.Length > 0 ? $"{s.Name} · {address}" : s.Name;
        return label.Length <= 200 ? label : label[..200];
    }

    private static async Task<IReadOnlyDictionary<Guid, string>> ContactNames(DbContext db, IEnumerable<Guid?> ids, CancellationToken ct)
    {
        var wanted = ids.OfType<Guid>().Distinct().ToList();
        return wanted.Count == 0
            ? new Dictionary<Guid, string>()
            : await db.Set<ClientContact>().Where(c => wanted.Contains(c.Uid)).ToDictionaryAsync(c => c.Uid, c => c.FullName, ct);
    }

    private static InterviewDto Dto(Interview i, IReadOnlyDictionary<Guid, string> names, IReadOnlyDictionary<Guid, string> contacts,
        InterviewClashDto? clash = null) =>
        new(i.Uid, i.ScheduledAt, i.InterviewerId, i.InterviewerId is { } who ? names.GetValueOrDefault(who) : null, i.Location,
            i.Outcome, i.Notes, clash, null, i.WithClient, i.ClientContactId,
            i.ClientContactId is { } contact ? contacts.GetValueOrDefault(contact) : null);
}
