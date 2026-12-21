using System.Globalization;
using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.Http;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// «¿Se presentó?» (PLAN D150): <see cref="ShowedUp"/> true is «Ingreso confirmado», false «No se presentó». Required: a body without
/// it is a 400, never a no-show (review round 2).
/// </summary>
public sealed record StartRequest(bool? ShowedUp);

/// <summary>«Cerrar a los demás» (PLAN D150): how many applications closed and how many candidates were emailed (D151).</summary>
public sealed record CloseRemainingResultDto(int Closed, int Emailed);

/// <summary>
/// After the hire (audit §9 #26: R-22, C-5, A-12; PLAN D150): «¿Se presentó?» once the fecha de ingreso arrived — «Ingreso
/// confirmado» or «No se presentó» (the application becomes Descartado «No se presentó a su ingreso» and the plaza opens again) —
/// and «Cerrar a los demás» on a Cubierta vacante. No guarantee period (owner: only once client contracts define one).
/// </summary>
public static class AfterHire
{
    public const string NotHired = "Solo un contratado tiene un ingreso por confirmar.";
    public const string AlreadyRecorded = "Ya se registró su ingreso.";
    public const string NotFilled = "La vacante no está cubierta.";
    public const string NothingToClose = "No quedan candidatos en proceso en esta vacante.";

    public static string NotYet(DateOnly start) =>
        $"Aún no llega la fecha de ingreso ({start.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)}).";

    private static readonly CandidateStage[] InProcess =
        [CandidateStage.New, CandidateStage.Contacted, CandidateStage.Interview, CandidateStage.Suitable];

    public static void Map(RouteGroupBuilder candidates, IEndpointRouteBuilder v1)
    {
        candidates.MapPost("/{id:guid}/start", RecordStart).WithName("RecordCandidateStart").Validate<StartRequest>()
            .Produces<CandidateDetailDto>().ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .Invalidates(CandidateEndpoints.Tag, OpeningEndpoints.Tag, OpeningEndpoints.RecruitersTag).RequireAccess(RecruitingScope.Staff);

        v1.MapPost("/openings/{id:guid}/close-remaining", CloseRemaining).WithTags("Openings").WithName("CloseRemainingCandidates")
            .Produces<CloseRemainingResultDto>().ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .Invalidates(CandidateEndpoints.Tag, OpeningEndpoints.Tag, OpeningEndpoints.RecruitersTag).RequireAccess(RecruitingScope.Staff);
    }

    /// <summary>
    /// Hires in scope whose fecha de ingreso is past (from the day after it, Monterrey) with no start recorded, decided in the app
    /// (not <see cref="Candidate.HireFromHistory"/>: hires older than the feature are history, never a backlog to confirm, and
    /// nothing is filled in for them — PLAN D150, independent of the deploy date since review round 2), on a vacante neither paused
    /// nor cancelled («Mi día», the bell). Recording the result is allowed from the fecha de ingreso itself.
    /// </summary>
    public static IQueryable<Candidate> ToConfirm(DbContext db, IQueryable<Candidate> scope, DateOnly today) =>
        scope.Where(c => c.Stage == CandidateStage.Hired && c.HiredAt != null && c.HiredAt < today && c.StartConfirmedAt == null
                && !c.HireFromHistory)
            .Where(c => db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId
                && o.Status != OpeningStatus.Cancelled && o.Status != OpeningStatus.Paused));

    private static async Task<IResult> RecordStart(Guid id, StartRequest r, DbContext db, RequestContext ctx, IClock clock,
        CancellationToken ct)
    {
        if (await RecruitingScope.Candidates(db, ctx).Where(c => c.Uid == id).Select(c => (Guid?)c.JobOpeningId)
                .SingleOrDefaultAsync(ct) is not { } openingId)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        // Review round 1: read under the row locks, so a double click records it once (the second one answers «Ya se registró…»).
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await CandidateLocks.LockAsync(db, openingId, id, ct);
        if (await RecruitingScope.Candidates(db, ctx).SingleOrDefaultAsync(c => c.Uid == id, ct) is not { } c)
            return ApiResults.NotFound(RecruitingScope.CandidateNotFound);
        if (c.Stage != CandidateStage.Hired)
            return ApiResults.Conflict(NotHired);
        if (c.StartConfirmedAt is not null)
            return ApiResults.Conflict(AlreadyRecorded);
        var today = clock.Today();
        if (c.HiredAt is not { } start || start > today)
            return ApiResults.Conflict(NotYet(c.HiredAt ?? today));
        var opening = await db.Set<JobOpening>().Include(o => o.Recruiters).SingleAsync(o => o.Uid == c.JobOpeningId, ct);
        var showedUp = r.ShowedUp!.Value;
        if (!showedUp && opening.Status is OpeningStatus.Paused or OpeningStatus.Cancelled)
            return ApiResults.Conflict(CandidateMessages.OpeningClosed(opening.Status));

        var now = clock.UtcNow;
        if (showedUp)
        {
            c.StartConfirmedAt = now;
            c.StartConfirmedBy = ctx.RequiredPrincipal.UserId;
            OpeningRules.AddEvent(db, ctx, clock, opening, OpeningEventKind.StartConfirmed, candidate: c.Uid);
        }
        else
        {
            // The plaza opens again: Descartado «No se presentó a su ingreso», kept in the Historial with the date it was due; the
            // vacante's status is recomputed (Cubierta → En proceso) and its team hears of it. No email to the person.
            var reason = await Reasons.SystemAsync(db, ReasonKind.Discarded, Reason.NoShowCode, ct);
            db.Add(new CandidateStageChange
            {
                CandidateId = c.Uid,
                FromStage = CandidateStage.Hired,
                ToStage = CandidateStage.Discarded,
                ChangedBy = ctx.RequiredPrincipal.UserId,
                ActingForUserId = ctx.ActingFor?.UserId,
                ChangedAt = now,
                Note = $"{reason.Text} ({start.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture)})",
            });
            c.Stage = CandidateStage.Discarded;
            c.IsHired = false;
            c.IsSuitable = null;
            c.HiredAt = null;
            c.HireDecidedOn = null;
            c.HireFromHistory = false;
            c.DiscardReason = reason.Text;
            OpeningRules.AddEvent(db, ctx, clock, opening, OpeningEventKind.StartNoShow, reason: reason.Text, candidate: c.Uid);
            await db.SaveChangesAsync(ct);
            await OpeningRules.RecomputeAsync(db, opening, ctx, clock, ct);
            await NotifyNoShowAsync(db, ctx, clock, opening, c, ct);
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return TypedResults.Ok(await CandidateEndpoints.Detail(db, ctx, id, clock, ct));
    }

    /// <summary>PLAN D150: the vacante's líder and apoyo (not whoever recorded it) hear that a plaza opened again.</summary>
    private static async Task NotifyNoShowAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, Candidate c, CancellationToken ct)
    {
        var actor = ctx.RequiredPrincipal.UserId;
        var recipients = o.Recruiters.Select(r => r.UserId).Where(u => u != actor).ToList();
        if (recipients.Count == 0)
            return;
        var name = (await OpeningQueries.DisplayNames(db, [o.Uid], ct)).GetValueOrDefault(o.Uid) ?? o.PositionName;
        var person = await db.Set<Person>().Where(p => p.Uid == c.PersonId)
            .Select(p => new { p.FirstNames, p.LastNamePaternal, p.LastNameMaternal }).SingleAsync(ct);
        var now = clock.UtcNow;
        await Notifier.NotifyAsync(db, recipients, new NotificationDraft(NotificationKind.OpeningStatusChanged, $"start-no-show:{c.Uid}",
            $"{PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal)} no se presentó a su ingreso",
            $"Se abrió de nuevo una plaza en {name}; el cliente lo sabrá en su resumen diario.", $"/mis-vacantes/{o.Uid}"), now, ct);
    }

    private static async Task<IResult> CloseRemaining(Guid id, DbContext db, RequestContext ctx, IClock clock, IEmailSender email,
        AppLinks links, ILoggerFactory logs, CancellationToken ct)
    {
        if (!await RecruitingScope.Openings(db, ctx).AnyAsync(o => o.Uid == id, ct))
            return ApiResults.NotFound(RecruitingScope.OpeningNotFound);
        // Review round 1: the vacante's row is locked before its candidates are read, so a second click (or a stage move of one of
        // them, which locks the same row first) waits and then finds nothing left to close.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await CandidateLocks.OpeningAsync(db, id, ct);
        var opening = await db.Set<JobOpening>().SingleAsync(o => o.Uid == id, ct);
        if (opening.Status != OpeningStatus.Filled)
            return ApiResults.Conflict(NotFilled);
        var remaining = await db.Set<Candidate>().Where(c => c.JobOpeningId == id && InProcess.Contains(c.Stage)).ToListAsync(ct);
        if (remaining.Count == 0)
            return ApiResults.Conflict(NothingToClose);

        var reason = await Reasons.SystemAsync(db, ReasonKind.Discarded, Reason.OpeningFilledCode, ct);
        var now = clock.UtcNow;
        foreach (var c in remaining)
        {
            db.Add(new CandidateStageChange
            {
                CandidateId = c.Uid,
                FromStage = c.Stage,
                ToStage = CandidateStage.Discarded,
                ChangedBy = ctx.RequiredPrincipal.UserId,
                ActingForUserId = ctx.ActingFor?.UserId,
                ChangedAt = now,
                Note = reason.Text,
            });
            c.Stage = CandidateStage.Discarded;
            c.IsSuitable = null;
            c.DiscardReason = reason.Text;
        }
        var ids = remaining.Select(c => c.Uid).ToList();
        var interviews = await db.Set<Interview>()
            .Where(i => ids.Contains(i.CandidateId) && i.Outcome == InterviewOutcome.Pending && i.ScheduledAt > now).ToListAsync(ct);
        foreach (var i in interviews)
            i.Outcome = InterviewOutcome.Cancelled;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        // PLAN D151: each one hears that the process ended, without the motivo; the closing note names the interviews it called
        // off. When that note did not go out, each called-off interview is still told on its own (D142).
        var emailed = 0;
        foreach (var c in remaining)
        {
            var called = interviews.Where(i => i.CandidateId == c.Uid).Select(i => i.ScheduledAt).ToList();
            if (await CandidateEmails.ClosedAsync(db, email, links, logs, c.Uid, called, ct))
                emailed++;
            else
                foreach (var at in called)
                    await CandidateEmails.InterviewCancelledAsync(db, email, links, logs, c.Uid, at, ct, closing: true);
        }
        return TypedResults.Ok(new CloseRemainingResultDto(remaining.Count, emailed));
    }
}

internal sealed class StartRequestValidator : AbstractValidator<StartRequest>
{
    public StartRequestValidator() => RuleFor(r => r.ShowedUp).NotNull().WithMessage("Indica si se presentó.");
}
