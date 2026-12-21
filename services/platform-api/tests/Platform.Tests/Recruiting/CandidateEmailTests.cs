using System.Net;
using System.Net.Http.Json;
using Platform.Core.Abstractions;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// PLAN D107: the candidate is emailed a rejected document (with the reason), a scheduled interview and the hire, linking to «Mi
/// postulación», naming no internal stage and nothing payroll; nothing is sent without an email, and a failed send never fails
/// the request (as the invitation, D77).
/// </summary>
public sealed class CandidateEmailTests(ApiFactory factory) : ApiTest(factory)
{
    private const string AppUrl = "http://localhost:4301";
    private const string OpeningName = "HEB – Auxiliar de limpieza";

    private HttpClient _admin = null!;
    private User _monica = null!;
    private Guid _opening;

    private async Task Arrange()
    {
        // Monday 4 January 2027, 9:00 in Monterrey: fixed, so the interview below stays in the future.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        var heb = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _admin = await AsOwner();
        _opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, _monica.Uid))))
            .GetProperty("id").GetGuid();
    }

    private static string NewEmail() => $"cand-{Guid.NewGuid():N}@example.test";

    /// <summary>Captures a candidate, with that email or none; returns (candidate id, person id).</summary>
    private async Task<(Guid Candidate, Guid Person)> Capture(string? email)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = "Rosa", lastNamePaternal = "Leal", lastNameMaternal = "Garza", isForeign = false, email })));
        return (c.GetProperty("id").GetGuid(), c.GetProperty("person").GetProperty("id").GetGuid());
    }

    private Task<HttpResponseMessage> ScheduleInterview(Guid candidate, string at, string? location = "Sucursal Centro") =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _monica.Uid, location, outcome = "pending", notes = "Nota interna" });

    private Task<HttpResponseMessage> Hire(Guid candidate, string hiredAt = "2027-01-18") =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "hired", reason = (string?)null, hiredAt });

    /// <summary>Uploads an INE for the person as staff; returns (document id, the type's name).</summary>
    private async Task<(Guid Document, string TypeName)> UploadIne(Guid personId, string code = "INE")
    {
        var ine = (await BodyOf(await _admin.GetAsync("/v1/catalogs"))).GetProperty("documentTypes").EnumerateArray()
            .Single(t => t.GetProperty("code").GetString() == code);
        var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload", new
        {
            personId,
            documentTypeId = ine.GetProperty("id").GetGuid(),
            fileName = "INE.jpg",
            contentType = "image/jpeg",
            sizeBytes = 2000,
        }));
        var key = presign.GetProperty("storageKey").GetString()!;
        Factory.Storage.Put(key, 2000, "image/jpeg");
        var doc = await BodyOf(await _admin.PostAsJsonAsync($"/v1/people/{personId}/documents", new
        {
            documentTypeId = ine.GetProperty("id").GetGuid(),
            storageKey = key,
            originalFilename = "INE.jpg",
            issuedAt = (string?)null,
            expiresAt = "2030-01-01",
        }));
        return (doc.GetProperty("id").GetGuid(), ine.GetProperty("nameEs").GetString()!);
    }

    private static void AssertCandidateSafe(EmailMessage mail)
    {
        Assert.Contains(AppUrl, mail.Text, StringComparison.Ordinal);
        Assert.Contains(AppUrl, mail.Html, StringComparison.Ordinal);
        Assert.Contains("Mi postulación", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Hola Rosa:", mail.Text, StringComparison.Ordinal);
        foreach (var word in new[] { "Contratado", "Apto", "Nuevo", "Contactado", "nómina", "Nómina", "Personal", "Nota interna", "Mónica" })
        {
            Assert.DoesNotContain(word, mail.Subject, StringComparison.Ordinal);
            Assert.DoesNotContain(word, mail.Text, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task A_rejected_document_emails_the_candidate_its_name_and_the_reason()
    {
        await Arrange();
        var email = NewEmail();
        var (_, person) = await Capture(email);
        var (doc, typeName) = await UploadIne(person);

        var rejected = await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Imagen ilegible", seenStatus = "delivered" });

        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        // The staff toast says the candidate was told (PLAN D117).
        Assert.True((await BodyOf(rejected)).GetProperty("candidateEmailed").GetBoolean());
        var mail = Factory.Email.To(email).Single(m => m.Subject.StartsWith("Revisa", StringComparison.Ordinal));
        Assert.Equal($"Revisa tu documento: {typeName}", mail.Subject);
        Assert.Contains($"Revisamos tu documento {typeName}", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Motivo: Imagen ilegible", mail.Text, StringComparison.Ordinal);
        AssertCandidateSafe(mail);

        // Validating sends nothing.
        var before = Factory.Email.To(email).Count;
        var (again, _) = await UploadIne(person);
        await _admin.PostAsJsonAsync($"/v1/documents/{again}/validate", new { seenStatus = "delivered" });
        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task A_rejected_document_sends_nothing_without_an_email_or_to_someone_who_is_not_a_candidate()
    {
        await Arrange();
        var (_, noEmail) = await Capture(null);
        var registryOnly = await WithDb(async db =>
        {
            var p = await db.AddPerson("LUIS", "MORA");
            p.Email = NewEmail();
            await db.SaveChangesAsync();
            return p;
        });
        var sent = Factory.Email.Sent.Count;

        foreach (var person in new[] { noEmail, registryOnly.Uid })
        {
            var (doc, _) = await UploadIne(person);
            Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Ilegible", seenStatus = "delivered" })).StatusCode);
        }

        Assert.Equal(sent, Factory.Email.Sent.Count);
        Assert.Empty(Factory.Email.To(registryOnly.Email!));
    }

    [Fact]
    public async Task Scheduling_an_interview_emails_the_candidate_the_date_time_and_place()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);

        Assert.Equal(HttpStatusCode.OK, (await ScheduleInterview(candidate, "2027-01-13T16:30:00Z")).StatusCode);

        var mail = Factory.Email.To(email).Single(m => m.Subject.StartsWith("Tu entrevista", StringComparison.Ordinal));
        Assert.Equal($"Tu entrevista: {OpeningName}", mail.Subject);
        Assert.Contains($"Programamos tu entrevista para la vacante {OpeningName}.", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Fecha: miércoles 13 de enero de 2027", mail.Text, StringComparison.Ordinal); // Monterrey, UTC−6
        Assert.Contains("Hora: 10:30 h", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Lugar: Sucursal Centro", mail.Text, StringComparison.Ordinal);
        AssertCandidateSafe(mail);

        // Without a place the line is left out; an interview recorded after the fact is not news.
        await ScheduleInterview(candidate, "2027-01-20T16:30:00Z", location: null);
        Assert.DoesNotContain("Lugar:", Factory.Email.To(email)[^1].Text, StringComparison.Ordinal);
        var count = Factory.Email.To(email).Count;
        await ScheduleInterview(candidate, "2026-12-01T16:30:00Z");
        Assert.Equal(count, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task An_interview_sends_nothing_without_an_email_and_a_failed_send_keeps_the_interview()
    {
        await Arrange();
        var (noEmail, _) = await Capture(null);
        var sent = Factory.Email.Sent.Count;
        Assert.Equal(HttpStatusCode.OK, (await ScheduleInterview(noEmail, "2027-01-13T16:30:00Z")).StatusCode);
        Assert.Equal(sent, Factory.Email.Sent.Count);

        var (candidate, _) = await Capture(NewEmail());
        Factory.Email.Fail = true;
        try
        {
            Assert.Equal(HttpStatusCode.OK, (await ScheduleInterview(candidate, "2027-01-13T16:30:00Z")).StatusCode);
        }
        finally
        {
            Factory.Email.Fail = false;
        }
        Assert.Single((await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}/interviews"))).EnumerateArray());
    }

    [Fact]
    public async Task A_hire_emails_the_candidate_the_fecha_de_ingreso()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);

        Assert.Equal(HttpStatusCode.OK, (await Hire(candidate)).StatusCode);

        var mail = Factory.Email.To(email).Single(m => m.Subject.StartsWith("¡Felicidades!", StringComparison.Ordinal));
        Assert.Equal($"¡Felicidades! La empresa te contrató: {OpeningName}", mail.Subject);
        Assert.Contains("Tu fecha de ingreso es el lunes 18 de enero de 2027.", mail.Text, StringComparison.Ordinal);
        AssertCandidateSafe(mail);
    }

    [Fact]
    public async Task A_hire_sends_nothing_without_an_email_and_a_failed_send_keeps_the_hire()
    {
        await Arrange();
        var (noEmail, _) = await Capture(null);
        var sent = Factory.Email.Sent.Count;
        Assert.Equal(HttpStatusCode.OK, (await Hire(noEmail)).StatusCode);
        Assert.Equal(sent, Factory.Email.Sent.Count);

        var (candidate, _) = await Capture(NewEmail());
        Factory.Email.Fail = true;
        try
        {
            var hired = await Hire(candidate);
            Assert.Equal(HttpStatusCode.OK, hired.StatusCode);
            Assert.True((await BodyOf(hired)).GetProperty("candidate").GetProperty("isHired").GetBoolean());
        }
        finally
        {
            Factory.Email.Fail = false;
        }
    }

    [Fact]
    public async Task A_closed_application_gets_no_rejected_document_nor_interview_email()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, person) = await Capture(email);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage = "discarded", reason = "No se presentó", hiredAt = (string?)null })).StatusCode);
        var before = Factory.Email.To(email).Count;

        var (doc, _) = await UploadIne(person);
        var rejected = await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Ilegible", seenStatus = "delivered" });
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        // «Documento rechazado. No se envió correo al candidato.» (PLAN D117).
        Assert.False((await BodyOf(rejected)).GetProperty("candidateEmailed").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, (await ScheduleInterview(candidate, "2027-01-06T16:00:00Z")).StatusCode);

        // Out of the process (D107): staff may still keep the record, but the person is not written to about it.
        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task A_document_rejected_after_the_hire_sends_no_email_and_the_answer_says_so()
    {
        // Audit A-7: the owner rejected antecedentes after the hire; nobody was told and the toast did not say so.
        await Arrange();
        var email = NewEmail();
        var (candidate, person) = await Capture(email);
        Assert.Equal(HttpStatusCode.OK, (await Hire(candidate)).StatusCode);
        var before = Factory.Email.To(email).Count;

        var (doc, _) = await UploadIne(person);
        var rejected = await BodyOf(await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "El PDF está en blanco.", seenStatus = "delivered" }));

        Assert.Equal("rejected", rejected.GetProperty("status").GetString());
        Assert.False(rejected.GetProperty("candidateEmailed").GetBoolean());
        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task A_payroll_document_rejected_for_an_open_candidate_sends_no_email()
    {
        await Arrange();
        var email = NewEmail();
        var (_, person) = await Capture(email);
        var before = Factory.Email.To(email).Count;

        // The bank-account statement is an employee document (Personal), not in the candidate template (D101, D102).
        var (doc, _) = await UploadIne(person, "CUENTA_BANCO");
        var rejected = await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "CLABE ilegible", seenStatus = "delivered" });
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        Assert.False((await BodyOf(rejected)).GetProperty("candidateEmailed").GetBoolean());

        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    private async Task<List<string?>> HistoryTexts(Guid candidate) =>
        (await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}/history"))).EnumerateArray()
            .Select(e => e.GetProperty("text").GetString()).ToList();

    [Fact]
    public async Task Each_email_is_said_to_staff_and_kept_in_the_historial_with_the_document_decisions()
    {
        // PLAN D134 (audit R-13, R-14).
        await Arrange();
        var email = NewEmail();
        var created = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = "Rosa", lastNamePaternal = "Leal", isForeign = false, email })));
        Assert.Equal(email, created.GetProperty("emailedTo").GetString());
        var candidate = created.GetProperty("id").GetGuid();
        var person = created.GetProperty("person").GetProperty("id").GetGuid();
        var detail = await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}"));
        Assert.NotEqual(System.Text.Json.JsonValueKind.Null, detail.GetProperty("invitationSentAt").ValueKind);
        Assert.Equal(System.Text.Json.JsonValueKind.Null, detail.GetProperty("emailedTo").ValueKind);

        var interview = await BodyOf(await ScheduleInterview(candidate, "2027-01-06T16:00:00Z"));
        Assert.Equal(email, interview.GetProperty("emailedTo").GetString());
        var (doc, typeName) = await UploadIne(person);
        await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Imagen ilegible", seenStatus = "delivered" });
        var (again, _) = await UploadIne(person);
        await _admin.PostAsJsonAsync($"/v1/documents/{again}/validate", new { seenStatus = "delivered" });
        var hire = await BodyOf(await Hire(candidate));
        Assert.Equal(email, hire.GetProperty("emailedTo").GetString());

        var texts = await HistoryTexts(candidate);
        foreach (var expected in new[]
        {
            $"Correo a {email}: invitación a Mi postulación", $"Correo a {email}: entrevista programada",
            $"Correo a {email}: documento rechazado", $"Correo a {email}: contratación y fecha de ingreso",
            $"Documento rechazado: {typeName} · Imagen ilegible", $"Documento validado: {typeName}",
        })
            Assert.Contains(expected, texts);

        // Without an email nothing is said, and no invitation is on record («Enviar invitación», not «Reenviar»).
        var silent = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = "Luis", lastNamePaternal = "Leal", isForeign = false })));
        Assert.Equal(System.Text.Json.JsonValueKind.Null, silent.GetProperty("emailedTo").ValueKind);
        Assert.Equal(System.Text.Json.JsonValueKind.Null, silent.GetProperty("invitationSentAt").ValueKind);
    }

    [Fact]
    public async Task Recordar_documentos_lists_the_missing_ones_once_a_day_and_only_for_an_open_application()
    {
        // PLAN D134 (audit R-20).
        await Arrange();
        var email = NewEmail();
        var (candidate, person) = await Capture(email);
        var (doc, typeName) = await UploadIne(person);
        await _admin.PostAsJsonAsync($"/v1/documents/{doc}/reject", new { reason = "Imagen ilegible", seenStatus = "delivered" });

        var sent = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { });
        Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        var body = await BodyOf(sent);
        Assert.Equal(email, body.GetProperty("email").GetString());
        var documents = body.GetProperty("documents").EnumerateArray().Select(d => d.GetString()).ToList();
        Assert.Contains(typeName, documents);
        var mail = Factory.Email.To(email).Single(m => m.Subject.StartsWith("Te faltan documentos", StringComparison.Ordinal));
        Assert.Contains($"- {typeName}", mail.Text, StringComparison.Ordinal);
        Assert.Contains($"{AppUrl}/documentos", mail.Text, StringComparison.Ordinal);
        Assert.Contains($"Correo a {email}: recordatorio de documentos pendientes", await HistoryTexts(candidate));

        var again = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(Platform.Recruiting.Candidates.CandidateMessages.ReminderTooSoon, await DetailOf(again));

        Factory.Clock.Now = Factory.Clock.UtcNow.AddHours(25);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { })).StatusCode);

        await Hire(candidate, "2027-01-20");
        var closed = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { });
        Assert.Equal(Platform.Recruiting.Candidates.CandidateMessages.ReminderClosed, await DetailOf(closed));

        var (noEmail, _) = await Capture(null);
        Assert.Equal(Platform.Recruiting.Candidates.CandidateInvitation.NoEmail,
            await DetailOf(await _admin.PostAsJsonAsync($"/v1/candidates/{noEmail}/documents-reminder", new { })));
    }

    [Fact]
    public async Task Recordar_documentos_is_atomic_out_of_scope_404_and_a_failed_send_leaves_no_row()
    {
        // Review round 1: two clicks at once send one; a failed send can be retried at once; another recruiter's candidate: 404.
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        Assert.Equal(HttpStatusCode.NotFound,
            (await Client(laura.AuthUid).PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { })).StatusCode);

        Factory.Email.Fail = true;
        try
        {
            var failed = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { });
            Assert.Equal(Platform.Recruiting.Candidates.CandidateMessages.ReminderSendFailed, await DetailOf(failed));
        }
        finally
        {
            Factory.Email.Fail = false;
        }
        Assert.DoesNotContain("recordatorio de documentos pendientes", string.Join("\n", await HistoryTexts(candidate)), StringComparison.Ordinal);

        var both = await Task.WhenAll(Enumerable.Range(0, 2)
            .Select(_ => _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { })));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], both.Select(r => r.StatusCode).Order());
        Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Te faltan documentos", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Recordar_documentos_holds_no_lock_while_the_email_is_sent()
    {
        // Review round 2: the 24-hour slot is claimed and committed before the send; a slow provider blocks neither a stage move
        // of the candidate nor an interview on the vacante, and a second click meanwhile finds the claim (409).
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var inFlight = new TaskCompletionSource();
        var release = new TaskCompletionSource();
        Factory.Email.Before = m =>
        {
            if (m.To != email || !m.Subject.StartsWith("Te faltan documentos", StringComparison.Ordinal))
                return Task.CompletedTask;
            inFlight.TrySetResult();
            return release.Task;
        };
        try
        {
            var reminder = _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { });
            await inFlight.Task.WaitAsync(TimeSpan.FromSeconds(20));
            var move = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
                new { stage = "contacted", reason = (string?)null, hiredAt = (string?)null }).WaitAsync(TimeSpan.FromSeconds(20));
            Assert.Equal(HttpStatusCode.OK, move.StatusCode);
            var second = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/documents-reminder", new { }).WaitAsync(TimeSpan.FromSeconds(20));
            Assert.Equal(Platform.Recruiting.Candidates.CandidateMessages.ReminderTooSoon, await DetailOf(second));
            release.TrySetResult();
            Assert.Equal(HttpStatusCode.OK, (await reminder).StatusCode);
        }
        finally
        {
            release.TrySetResult();
            Factory.Email.Before = null;
        }
        Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Te faltan documentos", StringComparison.Ordinal));
        Assert.Single(await HistoryTexts(candidate), t => t != null && t.Contains("recordatorio de documentos pendientes", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Referido_por_is_kept_only_for_a_referral()
    {
        // PLAN D134 (audit R-25).
        await Arrange();
        var referral = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", new
        {
            person = new { firstNames = "Ana", lastNamePaternal = "Ruiz", isForeign = false },
            jobOpeningId = _opening,
            source = "referral",
            offeredSalary = "9500.00",
            referredBy = "  Pedro Gómez (cajero) ",
        }));
        Assert.Equal("Pedro Gómez (cajero)", referral.GetProperty("referredBy").GetString());
        var id = referral.GetProperty("id").GetGuid();
        var changed = await BodyOf(await _admin.PutAsJsonAsync($"/v1/candidates/{id}",
            new { source = "facebook", offeredSalary = "9500.00", comments = (string?)null, referredBy = "Pedro Gómez" }));
        Assert.Equal(System.Text.Json.JsonValueKind.Null, changed.GetProperty("referredBy").ValueKind);
    }
}
