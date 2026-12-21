using System.Globalization;
using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Catalogs;
using Platform.Core.People;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// The candidate's emails about their process (PLAN D107): a rejected document (with the reason), a scheduled interview (date,
/// time and place) and the hire (fecha de ingreso); a rescheduled or cancelled interview and the day-before reminder (D119);
/// a cancelled vacante (D118). Like the invitation (<see cref="CandidateInvitation"/>, D77) they are sent
/// after the commit, only when the person has an email, and a failed send is logged and never fails the request. They link to
/// «Mi postulación», name no internal stage and nothing payroll (D101, D102), and carry no personal data beyond the
/// candidate's own name. Bodies are never logged.
/// </summary>
public static partial class CandidateEmails
{
    private static readonly CultureInfo Mx = CultureInfo.GetCultureInfo("es-MX");

    /// <summary>
    /// A new interview of the application; <c>false</c> when there is no email or the provider failed. Only an open
    /// application on a vacante that is not paused is told: an interview recorded for a candidate already out of the process
    /// sends nothing, and a paused vacante shows no interview to the candidate (D118, D119).
    /// </summary>
    public static Task<bool> InterviewAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs, Guid candidateId,
        DateTimeOffset scheduledAt, string? location, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "interview", openOnly: true,
            (to, first, opening) => Interview(to, first, opening, scheduledAt, location, links.Candidates), ct, notPaused: true);

    /// <summary>
    /// The interview's date, time or place changed (PLAN D119): the new details. Only an open application on a vacante that
    /// is not paused is told (D107, D118).
    /// </summary>
    public static Task<bool> InterviewChangedAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        Guid candidateId, DateTimeOffset scheduledAt, string? location, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "interview_changed", openOnly: true,
            (to, first, opening) => InterviewChanged(to, first, opening, scheduledAt, location, links.Candidates), ct, notPaused: true);

    /// <summary>
    /// Staff cancelled an upcoming interview (PLAN D119). Only an open application is told (D107), except when the interview was
    /// called off because the application or the vacante just closed (<paramref name="closing"/>, PLAN D142): the candidate must
    /// not come to it.
    /// </summary>
    public static Task<bool> InterviewCancelledAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        Guid candidateId, DateTimeOffset scheduledAt, CancellationToken ct, bool closing = false) =>
        SendAsync(db, email, logs, candidateId, "interview_cancelled", openOnly: !closing,
            (to, first, opening) => InterviewCancelled(to, first, opening, scheduledAt, links.Candidates), ct);

    /// <summary>
    /// The day-before reminder (PLAN D119). Only an open application on a vacante that is not paused is reminded: a paused
    /// vacante shows no interview to the candidate (D118).
    /// </summary>
    public static Task<bool> InterviewReminderAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        Guid candidateId, DateTimeOffset scheduledAt, string? location, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "interview_reminder", openOnly: true,
            (to, first, opening) => InterviewReminder(to, first, opening, scheduledAt, location, links.Candidates), ct, notPaused: true);

    /// <summary>
    /// The vacante was cancelled (PLAN D118): one short note to each application that was open when it happened. The caller
    /// picks them before the status changes (afterwards none is open), so the guard is not applied again here.
    /// </summary>
    public static Task<bool> OpeningCancelledAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        Guid candidateId, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "opening_cancelled", openOnly: false,
            (to, first, opening) => OpeningCancelled(to, first, opening, links.Candidates), ct);

    /// <summary>
    /// Applications still in process (D107), as <see cref="OpenApplications"/>: what the status change of a vacante (D118)
    /// works on (the reminder job, D119, uses <see cref="Reachable"/>).
    /// </summary>
    public static IQueryable<Candidate> Open(DbContext db) => OpenApplications(db);

    /// <summary>
    /// Applications an interview email can reach now: open (<see cref="Open"/>), on a vacante that is not paused, of a person with
    /// an email, the same rules the interview emails apply (D107, D118, D119). The reminder job only claims interviews of these.
    /// </summary>
    public static IQueryable<Candidate> Reachable(DbContext db) =>
        OpenApplications(db)
            .Where(c => !db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId && o.Status == OpeningStatus.Paused))
            .Where(c => db.Set<Person>().Any(p => p.Uid == c.PersonId && p.Email != null));

    /// <summary>
    /// PLAN D151 (audit E-12): the application closed as No apto or Descartado. A short, neutral note — never the internal motivo —
    /// that says whether the profile stays in the bolsa de talento (the person's latest consent, D128) or is kept only as the law
    /// requires, and names the interviews the move called off (no separate cancellation email then). The caller decides it is due:
    /// the application was in process, the vacante not cancelled, and the motivo is not one the person already heard of.
    /// </summary>
    public static async Task<bool> ClosedAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs, Guid candidateId,
        IReadOnlyList<DateTimeOffset> cancelledInterviews, CancellationToken ct)
    {
        bool talentPool;
        try
        {
            var personId = await db.Set<Candidate>().Where(c => c.Uid == candidateId).Select(c => c.PersonId).SingleAsync(ct);
            talentPool = await Core.Privacy.PrivacyNotices.TalentPoolAsync(db, personId, ct);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            Failed(logs.CreateLogger(typeof(CandidateEmails)), e, ClosedKind, candidateId);
            return false;
        }
        return await SendAsync(db, email, logs, candidateId, ClosedKind, openOnly: false,
            (to, first, opening) => Closed(to, first, opening, talentPool, cancelledInterviews, links.Candidates), ct);
    }

    public const string ClosedKind = "closed";

    /// <summary>The application was hired, starting on <paramref name="hiredAt"/>.</summary>
    public static Task<bool> HiredAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs, Guid candidateId,
        DateOnly hiredAt, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "hired", openOnly: false, (to, first, opening) => Hired(to, first, opening, hiredAt, links.Candidates), ct);

    /// <summary>
    /// A document of the person was rejected. Only a person with an open application whose vacante asks for that document is
    /// told (D77): someone only in the registry or in Personal, someone whose processes all ended, and a payroll document
    /// (an employee template's) rejected by payroll staff never reach a candidate (D101, D102).
    /// </summary>
    public static async Task<bool> DocumentRejectedAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs,
        Guid personId, Guid documentTypeId, string reason, CancellationToken ct)
    {
        try
        {
            var defaultTemplate = await db.Set<DocumentTemplate>()
                .Where(t => t.Scope == DocumentTemplateScope.Candidate && t.IsDefault).Select(t => (Guid?)t.Uid).FirstOrDefaultAsync(ct);
            var applications = await OpenApplications(db).Where(c => c.PersonId == personId)
                .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => new { c.Uid, Template = o.DocumentTemplateId ?? defaultTemplate })
                .ToListAsync(ct);
            var templates = applications.Select(a => a.Template).ToList();
            var asking = await db.Set<DocumentTemplateItem>().Where(i => templates.Contains(i.TemplateId) && i.DocumentTypeId == documentTypeId)
                .Select(i => (Guid?)i.TemplateId).ToListAsync(ct);
            if (asking.Count == 0)
                return false;
            var documentName = await db.Set<DocumentType>().Where(t => t.Uid == documentTypeId).Select(t => t.NameEs).SingleAsync(ct);
            var person = await db.Set<Person>().AsNoTracking().Where(p => p.Uid == personId)
                .Select(p => new { p.FirstNames, p.Email }).SingleAsync(ct);
            if (person.Email is null)
                return false;
            await email.SendAsync(DocumentRejected(person.Email, PersonText.Display(person.FirstNames), documentName, reason,
                links.Candidates), ct);
            foreach (var a in applications.Where(a => asking.Contains(a.Template)))
                await RecordAsync(db, logs, a.Uid, "document_rejected", person.Email, null, ct);
            return true;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            Failed(logs.CreateLogger(typeof(CandidateEmails)), e, "document_rejected", personId);
            return false;
        }
    }

    /// <summary>Applications still in process: not hired, not out (No apto, Descartado), on a vacante neither filled nor cancelled.</summary>
    private static IQueryable<Candidate> OpenApplications(DbContext db) =>
        db.Set<Candidate>().AsNoTracking()
            .Where(c => c.Stage != CandidateStage.Hired && c.Stage != CandidateStage.NotSuitable && c.Stage != CandidateStage.Discarded)
            .Where(c => db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId
                && o.Status != OpeningStatus.Filled && o.Status != OpeningStatus.Cancelled));

    // Everything after the commit sits in the try: an email never fails the request it follows.
    private static async Task<bool> SendAsync(DbContext db, IEmailSender email, ILoggerFactory logs, Guid candidateId, string kind,
        bool openOnly, Func<string, string, string, EmailMessage> build, CancellationToken ct, bool notPaused = false)
    {
        try
        {
            var rows = openOnly ? OpenApplications(db) : db.Set<Candidate>().AsNoTracking();
            if (notPaused)
                rows = rows.Where(c => !db.Set<JobOpening>().Any(o => o.Uid == c.JobOpeningId && o.Status == OpeningStatus.Paused));
            var row = await rows.Where(c => c.Uid == candidateId)
                .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid, (c, p) => new { c.JobOpeningId, p.FirstNames, p.Email })
                .SingleOrDefaultAsync(ct);
            if (row?.Email is null)
                return false;
            var opening = (await OpeningQueries.PublicNames(db, [row.JobOpeningId], ct))[row.JobOpeningId];
            await email.SendAsync(build(row.Email, PersonText.Display(row.FirstNames), opening), ct);
            await RecordAsync(db, logs, candidateId, kind, row.Email, null, ct);
            return true;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            Failed(logs.CreateLogger(typeof(CandidateEmails)), e, kind, candidateId);
            return false;
        }
    }

    /// <summary>
    /// PLAN D134: keeps the kind and the address of an email that went out, for «Historial» (never the body). A raw insert, so
    /// the caller's tracked changes are not saved with it; a failure is logged and never undoes the send.
    /// </summary>
    public static async Task RecordAsync(DbContext db, ILoggerFactory logs, Guid candidateId, string kind, string sentTo,
        (Guid? By, Guid? ActingFor, DateTimeOffset At)? who, CancellationToken ct)
    {
        try
        {
            var at = who?.At ?? DateTimeOffset.UtcNow;
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO platform.candidate_emails (uid, candidate_id, kind, sent_to, sent_by, acting_for_user_id, sent_at)
                VALUES ({Guid.CreateVersion7()}, {candidateId}, {kind}, {sentTo}, {who?.By}, {who?.ActingFor}, {at})
                """, ct);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            Failed(logs.CreateLogger(typeof(CandidateEmails)), e, $"record_{kind}", candidateId);
        }
    }

    /// <summary>«Historial» text of each email kind (PLAN D134).</summary>
    public static string Label(string kind) => kind switch
    {
        "invitation" => "invitación a Mi postulación",
        "interview" => "entrevista programada",
        "interview_changed" => "cambio de entrevista",
        "interview_cancelled" => "entrevista cancelada",
        "interview_reminder" => "recordatorio de entrevista",
        "opening_cancelled" => "vacante cancelada",
        "hired" => "contratación y fecha de ingreso",
        "document_rejected" => "documento rechazado",
        DocumentsReminderKind => "recordatorio de documentos pendientes",
        ClosedKind => "cierre del proceso",
        _ => kind,
    };

    public const string DocumentsReminderKind = "documents_reminder";

    public static EmailMessage Interview(string to, string firstNames, string opening, DateTimeOffset scheduledAt, string? location,
        string appUrl)
    {
        var (date, time) = Local(scheduledAt);
        var subject = $"Tu entrevista: {opening}";
        var text = $"""
            Hola {firstNames}:

            Programamos tu entrevista para la vacante {opening}.
            Fecha: {date}
            Hora: {time} h{(location is null ? "" : $"\nLugar: {location}")}
            En «Mi postulación» puedes ver cómo va tu proceso.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Programamos tu entrevista para la vacante <strong>{E(opening)}</strong>.</p>
            <p>Fecha: <strong>{E(date)}</strong><br>Hora: <strong>{E(time)} h</strong>{(location is null ? "" : $"<br>Lugar: <strong>{E(location)}</strong>")}</p>
            <p>En «Mi postulación» puedes ver cómo va tu proceso.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    public static EmailMessage InterviewChanged(string to, string firstNames, string opening, DateTimeOffset scheduledAt,
        string? location, string appUrl)
    {
        var (date, time) = Local(scheduledAt);
        var subject = $"Cambió tu entrevista: {opening}";
        var text = $"""
            Hola {firstNames}:

            Cambiamos tu entrevista para la vacante {opening}. Estos son los nuevos datos:
            Fecha: {date}
            Hora: {time} h{(location is null ? "" : $"\nLugar: {location}")}
            En «Mi postulación» puedes ver cómo va tu proceso.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Cambiamos tu entrevista para la vacante <strong>{E(opening)}</strong>. Estos son los nuevos datos:</p>
            <p>Fecha: <strong>{E(date)}</strong><br>Hora: <strong>{E(time)} h</strong>{(location is null ? "" : $"<br>Lugar: <strong>{E(location)}</strong>")}</p>
            <p>En «Mi postulación» puedes ver cómo va tu proceso.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    public static EmailMessage InterviewCancelled(string to, string firstNames, string opening, DateTimeOffset scheduledAt, string appUrl)
    {
        var (date, time) = Local(scheduledAt);
        var subject = $"Se canceló tu entrevista: {opening}";
        var text = $"""
            Hola {firstNames}:

            Se canceló tu entrevista del {date} a las {time} h para la vacante {opening}.
            Si hace falta reprogramarla, te contactaremos.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Se canceló tu entrevista del <strong>{E(date)}</strong> a las <strong>{E(time)} h</strong> para la vacante <strong>{E(opening)}</strong>.<br>
            Si hace falta reprogramarla, te contactaremos.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    public static EmailMessage InterviewReminder(string to, string firstNames, string opening, DateTimeOffset scheduledAt,
        string? location, string appUrl)
    {
        var (date, time) = Local(scheduledAt);
        var subject = $"Mañana es tu entrevista: {opening}";
        var text = $"""
            Hola {firstNames}:

            Te recordamos tu entrevista de mañana para la vacante {opening}.
            Fecha: {date}
            Hora: {time} h{(location is null ? "" : $"\nLugar: {location}")}
            En «Mi postulación» puedes ver cómo va tu proceso.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Te recordamos tu entrevista de mañana para la vacante <strong>{E(opening)}</strong>.</p>
            <p>Fecha: <strong>{E(date)}</strong><br>Hora: <strong>{E(time)} h</strong>{(location is null ? "" : $"<br>Lugar: <strong>{E(location)}</strong>")}</p>
            <p>En «Mi postulación» puedes ver cómo va tu proceso.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    /// <summary>PLAN D134 (audit R-20): «Recordar documentos pendientes», with the list and a link to «Mis documentos».</summary>
    public static EmailMessage DocumentsReminder(string to, string firstNames, string opening, IReadOnlyList<string> documents,
        string appUrl)
    {
        var subject = $"Te faltan documentos: {opening}";
        var url = $"{appUrl.TrimEnd('/')}/documentos";
        var text = $"""
            Hola {firstNames}:

            Para seguir con tu proceso en la vacante {opening} nos faltan estos documentos:
            {string.Join("\n", documents.Select(d => $"- {d}"))}

            Súbelos en «Mis documentos» (una foto clara o un PDF):
            {url}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Para seguir con tu proceso en la vacante <strong>{E(opening)}</strong> nos faltan estos documentos:</p>
            <ul>{string.Concat(documents.Select(d => $"<li>{E(d)}</li>"))}</ul>
            <p>Súbelos en «Mis documentos» (una foto clara o un PDF).</p>
            {Footer(to, url)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    /// <summary>No internal reason (PLAN D118): the motivo is for staff and the client.</summary>
    public static EmailMessage OpeningCancelled(string to, string firstNames, string opening, string appUrl)
    {
        var subject = $"La vacante {opening} se canceló";
        var text = $"""
            Hola {firstNames}:

            La vacante {opening} se canceló. Gracias por tu interés; te contactaremos si surge otra oportunidad.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>La vacante <strong>{E(opening)}</strong> se canceló. Gracias por tu interés; te contactaremos si surge otra oportunidad.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    /// <summary>PLAN D151: «Gracias por tu interés…», no internal reason; the bolsa de talento or the legal retention.</summary>
    public static EmailMessage Closed(string to, string firstNames, string opening, bool talentPool,
        IReadOnlyList<DateTimeOffset> cancelledInterviews, string appUrl)
    {
        var subject = $"Gracias por tu interés: {opening}";
        var keep = talentPool
            ? "Como nos lo autorizaste, conservamos tu perfil para tomarte en cuenta en futuras vacantes. Puedes cambiarlo cuando quieras en «Mis autorizaciones»."
            : "Conservaremos tus datos solo el tiempo que exige la ley, como lo dice nuestro aviso de privacidad.";
        var interviews = cancelledInterviews.Select(at =>
        {
            var (date, time) = Local(at);
            return $"Tu entrevista del {date} a las {time} h quedó cancelada.";
        }).ToList();
        var text = $"""
            Hola {firstNames}:

            Gracias por tu interés en la vacante {opening}. En esta ocasión el proceso concluyó y no seguiremos con tu postulación.
            {string.Join("\n", interviews.Append(keep))}

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Gracias por tu interés en la vacante <strong>{E(opening)}</strong>. En esta ocasión el proceso concluyó y no seguiremos con tu postulación.</p>
            {string.Concat(interviews.Select(i => $"<p>{E(i)}</p>"))}
            <p>{E(keep)}</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    /// <summary>The date and time in Monterrey, as every candidate email writes them.</summary>
    private static (string Date, string Time) Local(DateTimeOffset at)
    {
        var local = TimeZoneInfo.ConvertTime(at, TimeZoneInfo.FindSystemTimeZoneById(ClockExtensions.DefaultTimeZone));
        return (local.ToString("dddd d 'de' MMMM 'de' yyyy", Mx), local.ToString("HH:mm", Mx));
    }

    public static EmailMessage Hired(string to, string firstNames, string opening, DateOnly hiredAt, string appUrl)
    {
        var date = hiredAt.ToString("dddd d 'de' MMMM 'de' yyyy", Mx);
        var subject = $"¡Felicidades! La empresa te contrató: {opening}";
        var text = $"""
            Hola {firstNames}:

            ¡Felicidades! La empresa te contrató para la vacante {opening}.
            Tu fecha de ingreso es el {date}. Te contactaremos con los detalles de tu ingreso.
            En «Mi postulación» puedes ver cómo va tu proceso.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>¡Felicidades! La empresa te contrató para la vacante <strong>{E(opening)}</strong>.<br>
            Tu fecha de ingreso es el <strong>{E(date)}</strong>. Te contactaremos con los detalles de tu ingreso.</p>
            <p>En «Mi postulación» puedes ver cómo va tu proceso.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    public static EmailMessage DocumentRejected(string to, string firstNames, string documentName, string reason, string appUrl)
    {
        var subject = $"Revisa tu documento: {documentName}";
        var text = $"""
            Hola {firstNames}:

            Revisamos tu documento {documentName} y necesitamos que lo subas de nuevo.
            Motivo: {reason}
            En «Mi postulación» puedes subirlo desde el celular.

            {appUrl}

            {SignIn(to)}
            """;
        var html = $"""
            <p>Hola {E(firstNames)}:</p>
            <p>Revisamos tu documento <strong>{E(documentName)}</strong> y necesitamos que lo subas de nuevo.<br>
            Motivo: {E(reason)}</p>
            <p>En «Mi postulación» puedes subirlo desde el celular.</p>
            {Footer(to, appUrl)}
            """;
        return new EmailMessage(to, subject, html, text);
    }

    private static string SignIn(string to) => $"Entra con este correo ({to}); te enviaremos un enlace para iniciar sesión, sin contraseña.";

    private static string Footer(string to, string appUrl) => $"""
        <p><a href="{E(appUrl)}">Abrir Mi postulación</a></p>
        <p style="color:#555">{E(SignIn(to))}</p>
        """;

    private static string E(string value) => WebUtility.HtmlEncode(value);

    [LoggerMessage(Level = LogLevel.Error, Message = "Candidate email {Kind} of {Id} failed")]
    private static partial void Failed(ILogger logger, Exception exception, string kind, Guid id);
}
