using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.Clients;
using Platform.Core.Http;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;

namespace Platform.Recruiting.Openings;

/// <summary>Server rules of a vacante: references, the derived status (PLAN D70), líder / apoyo (D71) and Actividad entries.</summary>
public static class OpeningRules
{
    public static readonly OpeningStatus[] Active = [OpeningStatus.Open, OpeningStatus.InProgress];
    private static readonly OpeningStatus[] Derived = [OpeningStatus.Open, OpeningStatus.InProgress, OpeningStatus.Filled];

    /// <summary>
    /// Sets <c>open</c> / <c>in_progress</c> / <c>filled</c> from the saved candidates. Call after the candidate write is saved,
    /// in the same transaction, and save again. Paused and cancelled vacantes keep their status.
    /// </summary>
    public static async Task RecomputeAsync(DbContext db, JobOpening o, RequestContext ctx, IClock clock, CancellationToken ct)
    {
        if (!Derived.Contains(o.Status))
            return;
        var counts = await db.Set<Candidate>().Where(c => c.JobOpeningId == o.Uid)
            .GroupBy(_ => 1).Select(g => new { Total = g.Count(), Hired = g.Count(c => c.IsHired) }).SingleOrDefaultAsync(ct);
        SetDerived(db, o, counts?.Total ?? 0, counts?.Hired ?? 0, ctx, clock);
    }

    public static void SetDerived(DbContext db, JobOpening o, int candidates, int hired, RequestContext ctx, IClock clock)
    {
        var target = hired >= o.HeadcountRequested ? OpeningStatus.Filled
            : candidates > 0 ? OpeningStatus.InProgress
            : OpeningStatus.Open;
        if (target == o.Status)
            return;
        AddEvent(db, ctx, clock, o, OpeningEventKind.StatusChanged, from: o.Status, to: target);
        o.Status = target;
        o.FilledAt = target == OpeningStatus.Filled ? clock.Today() : null;
    }

    public static void AddEvent(DbContext db, RequestContext ctx, IClock clock, JobOpening o, OpeningEventKind kind,
        OpeningStatus? from = null, OpeningStatus? to = null, string? reason = null, Guid? recruiter = null, Guid? candidate = null) =>
        db.Add(new JobOpeningEvent
        {
            JobOpeningId = o.Uid,
            Kind = kind,
            FromStatus = from,
            ToStatus = to,
            Reason = reason,
            RecruiterUserId = recruiter,
            CandidateId = candidate,
            UserId = ctx.Principal?.UserId,
            ActingForUserId = ctx.ActingFor?.UserId,
            OccurredAt = clock.UtcNow,
        });

    /// <summary>
    /// Client, zona, nivel de estudios, plantilla (candidate scope), bancos and líder must exist; 400 on the field. The líder's
    /// row is locked (PLAN D122, <see cref="UserLocks"/>): call it inside the save's transaction.
    /// </summary>
    public static async Task<IResult?> ReferenceProblems(DbContext db, OpeningRequest r, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        if (!await db.Set<Client>().AnyAsync(c => c.Uid == r.ClientId && c.IsActive, ct))
            errors["clientId"] = ["El cliente no existe o está inactivo."];
        if (r.ZoneId is { } zone && !await db.Set<Zone>().AnyAsync(z => z.Uid == zone, ct))
            errors["zoneId"] = ["La zona no existe."];
        if (r.EducationLevelId is { } level && !await db.Set<EducationLevel>().AnyAsync(e => e.Uid == level, ct))
            errors["educationLevelId"] = ["El nivel de estudios no existe."];
        if (r.DocumentTemplateId is { } template
            && !await db.Set<DocumentTemplate>().AnyAsync(t => t.Uid == template && t.Scope == DocumentTemplateScope.Candidate, ct))
            errors["documentTemplateId"] = ["Elige una plantilla de documentos para candidatos."];
        var banks = (r.PaymentBankIds ?? []).Distinct().ToList();
        if (banks.Count > 0 && await db.Set<Bank>().CountAsync(b => banks.Contains(b.Uid), ct) != banks.Count)
            errors["paymentBankIds"] = ["Uno de los bancos no existe."];
        if (r.LeadRecruiterId is { } lead && !await IsActiveRecruiter(db, lead, ct, locking: true))
            errors["leadRecruiterId"] = [OpeningMessages.NotARecruiter];
        return errors.Count == 0 ? null : ApiResults.Validation(errors);
    }

    /// <summary>
    /// With <paramref name="locking"/>, her row is locked <c>FOR SHARE</c> first (PLAN D122): a write that gives her work, inside
    /// its transaction, either commits before her deactivation reads her workload or finds her inactive.
    /// </summary>
    public static async Task<bool> IsActiveRecruiter(DbContext db, Guid userId, CancellationToken ct, bool locking = false)
    {
        if (locking)
            await UserLocks.ShareAsync(db, [userId], ct);
        return await db.Set<User>().AnyAsync(u => u.Uid == userId && u.Role == UserRole.Recruiter && u.IsActive, ct);
    }

    public static void Apply(JobOpening o, OpeningRequest r)
    {
        o.ClientId = r.ClientId;
        o.ZoneId = r.ZoneId;
        o.PositionName = PositionName(r.PositionName);
        o.HeadcountRequested = r.HeadcountRequested;
        o.MonthlySalary = r.MonthlySalary;
        o.Benefits = (r.Benefits ?? []).Select(b => b.Trim()).Where(b => b.Length > 0).Distinct().ToList();
        o.Schedule = r.Schedule.Clean();
        o.PaymentBankIds = (r.PaymentBankIds ?? []).Distinct().ToList();
        o.EducationLevelId = r.EducationLevelId;
        o.YearsExperience = r.YearsExperience;
        o.RequiredExperience = r.RequiredExperience.Clean();
        o.GenderRequirement = r.GenderRequirement;
        o.AgeRange = r.AgeRange.Clean();
        o.Priority = r.Priority;
        o.DocumentTemplateId = r.DocumentTemplateId;
        o.VisibleToClient = r.VisibleToClient;
        o.Notes = r.Notes.Clean();
    }

    /// <summary>Puestos are shown exactly as typed (owner, 2026-10-18): only the spaces are tidied.</summary>
    public static string PositionName(string value) => string.Join(' ', value.Split(' ', StringSplitOptions.RemoveEmptyEntries));

    /// <summary>
    /// Adds the recruiter as apoyo when not assigned yet (Actividad «Asignada a … como apoyo»). <paramref name="log"/> is false
    /// when the row is created to make her líder: that entry alone says «como líder».
    /// </summary>
    public static JobOpeningRecruiter Assign(DbContext db, RequestContext ctx, IClock clock, JobOpening o, Guid userId, bool log = true)
    {
        if (o.Recruiters.FirstOrDefault(r => r.UserId == userId) is { } existing)
            return existing;
        var row = new JobOpeningRecruiter { JobOpeningId = o.Uid, UserId = userId, AssignedAt = clock.Today() };
        o.Recruiters.Add(row);
        if (log)
            AddEvent(db, ctx, clock, o, OpeningEventKind.RecruiterAssigned, recruiter: userId);
        return row;
    }

    /// <summary>«Asignar como apoyo»: <see cref="Assign"/>, and the recruiter hears of it when she was not assigned yet.</summary>
    public static async Task AssignAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, Guid userId, CancellationToken ct)
    {
        var wasAssigned = o.Recruiters.Any(r => r.UserId == userId);
        Assign(db, ctx, clock, o, userId);
        if (!wasAssigned)
            await NotifyAssignedAsync(db, clock, o, userId, lead: false, ct);
    }

    /// <summary>
    /// SPEC §4.4: the bell (and the daily digest) tells the recruiter which vacante she got and as what, linking to it in
    /// «Mis vacantes» (only Reclutadores are assigned). Once per vacante, role and day.
    /// </summary>
    private static async Task NotifyAssignedAsync(DbContext db, IClock clock, JobOpening o, Guid userId, bool lead, CancellationToken ct)
    {
        var name = (await OpeningQueries.DisplayNames(db, [o.Uid], ct)).GetValueOrDefault(o.Uid) ?? o.PositionName;
        var role = lead ? "líder" : "apoyo";
        await Notifier.NotifyAsync(db, [userId], new NotificationDraft(NotificationKind.OpeningAssigned,
                $"opening-assigned:{o.Uid}:{role}:{clock.Today():yyyy-MM-dd}", $"Te asignaron {name} como {role}",
                "Revisa la vacante y empieza a capturar candidatos.", $"/mis-vacantes/{o.Uid}"),
            clock.UtcNow, ct);
    }

    /// <summary>
    /// PLAN D118: pausing, cancelling or reopening the vacante rings its líder and apoyo (not whoever did it), linking to it in
    /// «Mis vacantes»; the motivo is the body. One item per status change.
    /// </summary>
    public static async Task NotifyStatusChangedAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, OpeningStatus to,
        string? reason, CancellationToken ct)
    {
        var actor = ctx.Principal?.UserId;
        var recipients = o.Recruiters.Select(r => r.UserId).Where(u => u != actor).ToList();
        if (recipients.Count == 0)
            return;
        var name = (await OpeningQueries.DisplayNames(db, [o.Uid], ct)).GetValueOrDefault(o.Uid) ?? o.PositionName;
        var (title, body) = to switch
        {
            OpeningStatus.Paused => ($"Se pausó {name}", $"Motivo: {reason}. Sus candidatos ven que la vacante está en pausa."),
            OpeningStatus.Cancelled => ($"Se canceló {name}",
                $"Motivo: {reason}. Se cancelaron sus entrevistas pendientes y se avisó por correo a los candidatos en proceso."),
            _ => ($"Se reabrió {name}", "Los candidatos que seguían en proceso lo ven de nuevo. Las entrevistas canceladas no se reprograman solas."),
        };
        var now = clock.UtcNow;
        await Notifier.NotifyAsync(db, recipients, new NotificationDraft(NotificationKind.OpeningStatusChanged,
            $"opening-status:{o.Uid}:{to}:{now:O}", title, body, $"/mis-vacantes/{o.Uid}"), now, ct);
    }

    /// <summary>
    /// Audit E-17 (PLAN D137): a Cubierta vacante given more plazas is open again; its líder and apoyo (not whoever did it)
    /// hear «Se abrió una plaza más en …», one item per change.
    /// </summary>
    public static async Task NotifyHeadcountRaisedAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, CancellationToken ct)
    {
        var actor = ctx.Principal?.UserId;
        var recipients = o.Recruiters.Select(r => r.UserId).Where(u => u != actor).ToList();
        if (recipients.Count == 0)
            return;
        var name = (await OpeningQueries.DisplayNames(db, [o.Uid], ct)).GetValueOrDefault(o.Uid) ?? o.PositionName;
        var now = clock.UtcNow;
        await Notifier.NotifyAsync(db, recipients, new NotificationDraft(NotificationKind.OpeningStatusChanged,
            $"opening-headcount:{o.Uid}:{o.HeadcountRequested}:{now:O}", $"Se abrió una plaza más en {name}",
            $"Ahora son {o.HeadcountRequested} plazas solicitadas; la vacante sigue abierta.", $"/mis-vacantes/{o.Uid}"), now, ct);
    }

    /// <summary>
    /// Makes an assigned recruiter líder; the previous líder stays as apoyo. Saves the demotion first: the one-líder index is
    /// partial, so it cannot be deferred to the end of the statement batch. Run inside a transaction.
    /// </summary>
    public static async Task MakeLeadAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, Guid userId, CancellationToken ct)
    {
        var row = Assign(db, ctx, clock, o, userId, log: false);
        if (row.IsLead)
            return;
        if (o.Recruiters.FirstOrDefault(r => r.IsLead) is { } previous)
        {
            previous.IsLead = false;
            await db.SaveChangesAsync(ct);
        }
        row.IsLead = true;
        o.LeadRecruiterId = userId;
        // PLAN D149 (audit R-12): applications nobody owns (captured while the vacante had no líder) count for the new líder.
        foreach (var c in await db.Set<Candidate>().Where(c => c.JobOpeningId == o.Uid && c.RecruiterId == null).ToListAsync(ct))
            c.RecruiterId = userId;
        AddEvent(db, ctx, clock, o, OpeningEventKind.LeadChanged, recruiter: userId);
        await NotifyAssignedAsync(db, clock, o, userId, lead: true, ct);
    }

    /// <summary>«Quitar»: a líder is replaced by <paramref name="newLeadId"/>, required while other recruiters remain (D71).</summary>
    public static async Task<IResult?> RemoveAsync(DbContext db, RequestContext ctx, IClock clock, JobOpening o, Guid userId,
        Guid? newLeadId, CancellationToken ct)
    {
        if (o.Recruiters.FirstOrDefault(r => r.UserId == userId) is not { } row)
            return ApiResults.NotFound("Ese reclutador no está asignado a la vacante.");
        var others = o.Recruiters.Where(r => r.UserId != userId).ToList();
        if (row.IsLead && others.Count > 0)
        {
            if (newLeadId is not { } next || others.All(r => r.UserId != next))
                return ApiResults.Validation(new Dictionary<string, string[]>
                {
                    ["newLeadId"] = ["Elige el nuevo líder entre los reclutadores asignados."],
                });
            o.Recruiters.Remove(row);
            o.LeadRecruiterId = null;
            AddEvent(db, ctx, clock, o, OpeningEventKind.RecruiterRemoved, recruiter: userId);
            await db.SaveChangesAsync(ct);
            await MakeLeadAsync(db, ctx, clock, o, next, ct);
            return null;
        }
        o.Recruiters.Remove(row);
        if (row.IsLead)
            o.LeadRecruiterId = null;
        AddEvent(db, ctx, clock, o, OpeningEventKind.RecruiterRemoved, recruiter: userId);
        return null;
    }
}
