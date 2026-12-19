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
/// time and place) and the hire (fecha de ingreso). Like the invitation (<see cref="CandidateInvitation"/>, D77) they are sent
/// after the commit, only when the person has an email, and a failed send is logged and never fails the request. They link to
/// «Mi postulación», name no internal stage and nothing payroll (D101, D102), and carry no personal data beyond the
/// candidate's own name. Bodies are never logged.
/// </summary>
public static partial class CandidateEmails
{
    private static readonly CultureInfo Mx = CultureInfo.GetCultureInfo("es-MX");

    /// <summary>A new interview of the application; <c>false</c> when there is no email or the provider failed.</summary>
    /// Only an open application is told: an interview recorded for a candidate already out of the process sends nothing.
    public static Task<bool> InterviewAsync(DbContext db, IEmailSender email, AppLinks links, ILoggerFactory logs, Guid candidateId,
        DateTimeOffset scheduledAt, string? location, CancellationToken ct) =>
        SendAsync(db, email, logs, candidateId, "interview", openOnly: true,
            (to, first, opening) => Interview(to, first, opening, scheduledAt, location, links.Candidates), ct);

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
            var templates = await OpenApplications(db).Where(c => c.PersonId == personId)
                .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => o.DocumentTemplateId ?? defaultTemplate)
                .ToListAsync(ct);
            if (!await db.Set<DocumentTemplateItem>().AnyAsync(i => templates.Contains(i.TemplateId) && i.DocumentTypeId == documentTypeId, ct))
                return false;
            var documentName = await db.Set<DocumentType>().Where(t => t.Uid == documentTypeId).Select(t => t.NameEs).SingleAsync(ct);
            var person = await db.Set<Person>().AsNoTracking().Where(p => p.Uid == personId)
                .Select(p => new { p.FirstNames, p.Email }).SingleAsync(ct);
            if (person.Email is null)
                return false;
            await email.SendAsync(DocumentRejected(person.Email, PersonText.Display(person.FirstNames), documentName, reason,
                links.Candidates), ct);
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
        bool openOnly, Func<string, string, string, EmailMessage> build, CancellationToken ct)
    {
        try
        {
            var rows = openOnly ? OpenApplications(db) : db.Set<Candidate>().AsNoTracking();
            var row = await rows.Where(c => c.Uid == candidateId)
                .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid, (c, p) => new { c.JobOpeningId, p.FirstNames, p.Email })
                .SingleOrDefaultAsync(ct);
            if (row?.Email is null)
                return false;
            var opening = (await OpeningQueries.DisplayNames(db, [row.JobOpeningId], ct))[row.JobOpeningId];
            await email.SendAsync(build(row.Email, PersonText.Display(row.FirstNames), opening), ct);
            return true;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            Failed(logs.CreateLogger(typeof(CandidateEmails)), e, kind, candidateId);
            return false;
        }
    }

    public static EmailMessage Interview(string to, string firstNames, string opening, DateTimeOffset scheduledAt, string? location,
        string appUrl)
    {
        var local = TimeZoneInfo.ConvertTime(scheduledAt, TimeZoneInfo.FindSystemTimeZoneById(ClockExtensions.DefaultTimeZone));
        var date = local.ToString("dddd d 'de' MMMM 'de' yyyy", Mx);
        var time = local.ToString("HH:mm", Mx);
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
