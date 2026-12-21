using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Clients;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// The Clients app (SPEC §4.6) and the <c>client</c> row of the permission matrix (DATA_MODEL §8, PLAN D78): own visible
/// vacantes only, candidates anonymized until Apto, never documents, salaries of the vacante, Sexo or Edad.
/// </summary>
public sealed class ClientPortalTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private HttpClient _heb = null!;
    private Client _hebClient = null!;
    private User _monica = null!;
    private Guid _opening;

    private async Task Arrange()
    {
        _hebClient = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(async db =>
        {
            var u = await db.AddUser(UserRole.Recruiter, "Mónica Soto");
            u.Phone = "8110001122";
            await db.SaveChangesAsync();
            return u;
        });
        _admin = await AsOwner();
        _opening = await NewOpening(_hebClient.Uid);
        var hebUser = await WithDb(db => db.AddUser(UserRole.Client, "Laura (HEB)", clientId: _hebClient.Uid));
        await WithDb(db => db.AcceptClientNotice(hebUser.Uid));
        _heb = Client(hebUser.AuthUid);
    }

    private async Task<Guid> NewOpening(Guid clientId, string position = "Auxiliar de limpieza", bool visible = true)
    {
        var body = OpeningTests.NewOpening(clientId, _monica.Uid, position);
        var json = JsonSerializer.SerializeToNode(body)!.AsObject();
        json["visibleToClient"] = visible;
        return (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", json))).GetProperty("id").GetGuid();
    }

    /// <summary>The candidate authorized the transfer in the aviso de privacidad (PLAN D129) unless <paramref name="consent"/> is false.</summary>
    private async Task<(Guid Candidate, Guid Person)> Capture(Guid opening, string first = "Juan", string last = "Ramírez", bool consent = true)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = first, lastNamePaternal = last, lastNameMaternal = "Soto", isForeign = false })));
        var person = c.GetProperty("person").GetProperty("id").GetGuid();
        if (consent)
            await WithDb(db => db.AcceptCandidateNotice(person));
        return (c.GetProperty("id").GetGuid(), person);
    }

    private Task<HttpResponseMessage> Move(Guid candidate, string stage, string? reason = null, string? hiredAt = null) =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage, reason, hiredAt });

    private async Task<JsonElement> PortalCandidate(Guid candidate) =>
        (await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}"))).GetProperty("candidates").EnumerateArray()
            .Single(c => c.GetProperty("id").GetGuid() == candidate);

    [Fact]
    public async Task A_client_sees_only_its_own_vacantes_marked_visible()
    {
        await Arrange();
        var hidden = await NewOpening(_hebClient.Uid, "Cajero", visible: false);
        var ecovia = await WithDb(db => db.AddClient("ECOVIA"));
        var other = await NewOpening(ecovia.Uid, "Validador");

        var cards = (await BodyOf(await _heb.GetAsync("/v1/client-portal/openings"))).EnumerateArray().ToList();

        Assert.Equal(_opening, Assert.Single(cards).GetProperty("id").GetGuid());
        Assert.Equal(HttpStatusCode.NotFound, (await _heb.GetAsync($"/v1/client-portal/openings/{hidden}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _heb.GetAsync($"/v1/client-portal/openings/{other}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _heb.GetAsync($"/v1/client-portal/openings/{other}/comments")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{other}/comments", new { body = "Hola" })).StatusCode);
    }

    [Fact]
    public async Task The_card_has_progress_and_the_lider_but_never_the_salary_sexo_or_edad()
    {
        await Arrange();
        await Capture(_opening);
        var raw = await (await _heb.GetAsync("/v1/client-portal/openings")).Content.ReadAsStringAsync();
        var card = Assert.Single(JsonDocument.Parse(raw).RootElement.EnumerateArray());

        Assert.Equal("Auxiliar de limpieza", card.GetProperty("displayName").GetString());
        Assert.Equal("in_progress", card.GetProperty("status").GetString());
        Assert.Equal(3, card.GetProperty("headcountRequested").GetInt32());
        Assert.Equal(0, card.GetProperty("hired").GetInt32());
        Assert.Equal("Mónica Soto", card.GetProperty("leadRecruiterName").GetString());
        Assert.Equal("8110001122", card.GetProperty("leadRecruiterPhone").GetString());
        Assert.Equal(1, card.GetProperty("stageCounts").EnumerateArray().Single(s => s.GetProperty("stage").GetString() == "new")
            .GetProperty("count").GetInt32());
        foreach (var hiddenField in new[] { "monthlySalary", "genderRequirement", "ageRange", "notes", "25-45" })
            Assert.DoesNotContain(hiddenField, raw, StringComparison.Ordinal);
        // The salary as a JSON value (a random e-mail may contain the digits «9500»).
        Assert.DoesNotMatch(@"[:\[,]\s*""?9500(\.0+)?""?\s*[,}\]]", raw);
    }

    [Fact]
    public async Task The_documents_percentage_the_client_sees_counts_only_validated_documents()
    {
        // Audit C-3: «Documentos: 75 %» with nothing reviewed, a blank PDF among them. The client reads it as quality (PLAN D114).
        await Arrange();
        var (candidate, person) = await Capture(_opening);
        await Move(candidate, "suitable");
        var types = (await BodyOf(await _admin.GetAsync("/v1/catalogs"))).GetProperty("documentTypes").EnumerateArray()
            .ToDictionary(t => t.GetProperty("code").GetString()!, t => t.GetProperty("id").GetGuid());
        var docs = new Dictionary<string, Guid>();
        foreach (var code in new[] { "CURP", "RFC", "NSS" })
        {
            var presign = await BodyOf(await _admin.PostAsJsonAsync("/v1/files/presign-upload",
                new { personId = person, documentTypeId = types[code], fileName = $"{code}.pdf", contentType = "application/pdf", sizeBytes = 1000 }));
            var key = presign.GetProperty("storageKey").GetString()!;
            Factory.Storage.Put(key, 1000, "application/pdf");
            docs[code] = (await BodyOf(await _admin.PostAsJsonAsync($"/v1/people/{person}/documents",
                new { documentTypeId = types[code], storageKey = key, originalFilename = $"{code}.pdf", issuedAt = (string?)null, expiresAt = (string?)null })))
                .GetProperty("id").GetGuid();
        }

        Assert.Equal("0.00", (await PortalCandidate(candidate)).GetProperty("documentsCompleteness").GetString());

        await _admin.PostAsJsonAsync($"/v1/documents/{docs["CURP"]}/validate", new { seenStatus = "delivered" });
        // One of the six required documents of the default template.
        Assert.Equal("16.66", (await PortalCandidate(candidate)).GetProperty("documentsCompleteness").GetString());
    }

    [Fact]
    public async Task Candidates_are_initials_until_apto_and_identified_at_apto_and_contratado()
    {
        await Arrange();
        var (candidate, _) = await Capture(_opening);

        var before = await PortalCandidate(candidate);
        Assert.False(before.GetProperty("isIdentified").GetBoolean());
        Assert.Equal("J. R.", before.GetProperty("name").GetString());
        Assert.False(before.TryGetProperty("source", out _)); // PLAN D154: the fuente is internal
        Assert.Equal(JsonValueKind.Null, before.GetProperty("offeredSalary").ValueKind);
        Assert.Equal(JsonValueKind.Null, before.GetProperty("documentsCompleteness").ValueKind);
        var raw = await (await _heb.GetAsync($"/v1/client-portal/openings/{_opening}")).Content.ReadAsStringAsync();
        Assert.DoesNotContain("RAMÍREZ", raw, StringComparison.Ordinal);
        // The candidate's sueldo ofrecido (the vacante's own sueldo is in «Datos de la vacante», PLAN D144).
        Assert.DoesNotContain("9500", JsonDocument.Parse(raw).RootElement.GetProperty("candidates").GetRawText(), StringComparison.Ordinal);

        await Move(candidate, "interview");
        Assert.Equal("interview", (await PortalCandidate(candidate)).GetProperty("stage").GetString());
        Assert.False((await PortalCandidate(candidate)).GetProperty("isIdentified").GetBoolean());

        var at = DateTimeOffset.UtcNow.AddDays(1);
        await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _monica.Uid, location = "HEB Centro", outcome = "pending", notes = (string?)null });
        await Move(candidate, "suitable");
        var apto = await PortalCandidate(candidate);
        Assert.True(apto.GetProperty("isIdentified").GetBoolean());
        Assert.Equal("Juan Ramírez Soto", apto.GetProperty("name").GetString());
        Assert.Equal("9500.00", apto.GetProperty("offeredSalary").GetString());
        Assert.Equal("0.00", apto.GetProperty("documentsCompleteness").GetString());
        Assert.Equal(at.ToUnixTimeSeconds(), apto.GetProperty("interviewAt").GetDateTimeOffset().ToUnixTimeSeconds());

        var start = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(1)).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        await Move(candidate, "hired", hiredAt: start);
        var hired = await PortalCandidate(candidate);
        Assert.True(hired.GetProperty("isIdentified").GetBoolean());
        // After the hire the client sees the fecha de ingreso, not the interview nor the documents % (PLAN D105).
        Assert.Equal(start, hired.GetProperty("hiredAt").GetString());
        Assert.Equal(JsonValueKind.Null, hired.GetProperty("interviewAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, hired.GetProperty("documentsCompleteness").ValueKind);

        // Back out of Apto (e.g. the client rejected them): anonymous again.
        await Move(candidate, "discarded", reason: "El cliente lo rechazó");
        var discarded = await PortalCandidate(candidate);
        Assert.False(discarded.GetProperty("isIdentified").GetBoolean());
        Assert.DoesNotContain("El cliente lo rechazó",
            await (await _heb.GetAsync($"/v1/client-portal/openings/{_opening}")).Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_recruiters_summary_reaches_the_client_only_with_the_name()
    {
        await Arrange();
        var (candidate, _) = await Capture(_opening);
        const string summary = "3 años como cajero; disponible para turno mixto.";
        var saved = await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/client-summary", new { summary });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        Assert.Equal(summary, (await BodyOf(saved)).GetProperty("clientSummary").GetString());

        // PLAN D154: before Apto the client sees initials and no summary.
        Assert.Equal(JsonValueKind.Null, (await PortalCandidate(candidate)).GetProperty("summary").ValueKind);
        await Move(candidate, "suitable");
        Assert.Equal(summary, (await PortalCandidate(candidate)).GetProperty("summary").GetString());

        // Empty clears it; over 500 characters is refused.
        await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/client-summary", new { summary = "  " });
        Assert.Equal(JsonValueKind.Null, (await PortalCandidate(candidate)).GetProperty("summary").ValueKind);
        var tooLong = await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/client-summary", new { summary = new string('a', 501) });
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);

        // A recruiter outside the vacante does not see the candidate (404, review round 2).
        var pricila = await WithDb(db => db.AddUser(UserRole.Recruiter, "Pricila de León"));
        Assert.Equal(HttpStatusCode.NotFound, (await Client(pricila.AuthUid).PutAsJsonAsync($"/v1/candidates/{candidate}/client-summary",
            new { summary = "x" })).StatusCode);
    }

    [Fact]
    public async Task The_summary_of_a_candidate_who_did_not_authorize_the_transfer_stays_internal()
    {
        await Arrange();
        var (candidate, _) = await Capture(_opening, consent: false);
        await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/client-summary", new { summary = "Experiencia en limpieza industrial." });
        await Move(candidate, "suitable");
        var row = await PortalCandidate(candidate);
        Assert.True(row.GetProperty("pendingAuthorization").GetBoolean());
        Assert.Equal(JsonValueKind.Null, row.GetProperty("summary").ValueKind);
    }

    [Fact]
    public async Task A_candidate_at_apto_whose_only_interview_was_cancelled_shows_no_interview_date()
    {
        await Arrange();
        var (candidate, _) = await Capture(_opening);
        var at = DateTimeOffset.UtcNow.AddDays(2);
        var interview = (await BodyOf(await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _monica.Uid, location = "HEB Centro", outcome = "pending", notes = (string?)null })))
            .GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/interviews/{interview}",
            new { scheduledAt = at, interviewerId = _monica.Uid, location = "HEB Centro", outcome = "cancelled", notes = (string?)null })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Move(candidate, "interview")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Move(candidate, "suitable")).StatusCode);

        // PLAN D119: the client never sees a cancelled interview, not even as the latest one.
        var apto = await PortalCandidate(candidate);
        Assert.True(apto.GetProperty("isIdentified").GetBoolean());
        Assert.Equal(JsonValueKind.Null, apto.GetProperty("interviewAt").ValueKind);
    }

    [Fact]
    public async Task The_thread_shows_only_comments_meant_for_the_client_and_its_messages_reach_the_recruiters()
    {
        await Arrange();
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Mañana enviamos 2 candidatos", visibleToClient = true });
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Interno: el cliente paga tarde", visibleToClient = false });

        var posted = await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "¿Pueden venir el lunes?" });
        Assert.Equal(HttpStatusCode.OK, posted.StatusCode);
        var mine = await BodyOf(posted);
        Assert.True(mine.GetProperty("fromClient").GetBoolean());
        Assert.Equal("Laura (HEB)", mine.GetProperty("author").GetString());

        var thread = (await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}/comments"))).EnumerateArray().ToList();
        Assert.Equal(["Mañana enviamos 2 candidatos", "¿Pueden venir el lunes?"], thread.Select(c => c.GetProperty("body").GetString()));
        Assert.False(thread[0].GetProperty("fromClient").GetBoolean());

        var staff = (await BodyOf(await _admin.GetAsync($"/v1/openings/{_opening}/comments"))).EnumerateArray().ToList();
        Assert.Contains(staff, c => c.GetProperty("body").GetString() == "¿Pueden venir el lunes?" && c.GetProperty("visibleToClient").GetBoolean());

        var feed = (await BodyOf(await _heb.GetAsync("/v1/client-portal/comments"))).EnumerateArray().ToList();
        Assert.Equal("¿Pueden venir el lunes?", feed[0].GetProperty("body").GetString());
        Assert.Equal("Auxiliar de limpieza", feed[0].GetProperty("openingName").GetString());
        Assert.DoesNotContain(feed, c => c.GetProperty("body").GetString()!.StartsWith("Interno", StringComparison.Ordinal));

        Assert.Contains("body", (await ErrorsOf(await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "  " }))).Keys);
    }

    [Fact]
    public async Task A_clients_comment_rings_the_bell_of_the_vacantes_lider_and_apoyo_only()
    {
        await Arrange();
        var pricila = await WithDb(db => db.AddUser(UserRole.Recruiter, "Pricila de León"));
        var outsider = await WithDb(db => db.AddUser(UserRole.Recruiter, "Otra Reclutadora"));
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/recruiters",
            new { userIds = new[] { pricila.Uid }, role = "support" })).StatusCode);

        var posted = await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "¿Pueden venir el lunes?" });
        Assert.Equal(HttpStatusCode.OK, posted.StatusCode);

        Task<List<Notification>> Of(Guid user) => WithDb(db => db.Set<Notification>()
            .Where(n => n.UserId == user && n.Kind == NotificationKind.ClientComment).ToListAsync());
        foreach (var user in new[] { _monica.Uid, pricila.Uid })
        {
            var n = Assert.Single(await Of(user));
            Assert.Equal("El cliente comentó en HEB – Auxiliar de limpieza", n.Title);
            Assert.Equal("¿Pueden venir el lunes?", n.Body);
            Assert.Equal($"/mis-vacantes/{_opening}?tab=comentarios", n.Link);
        }
        Assert.Empty(await Of(outsider.Uid));

        // The lead sees it in her bell; a second comment is a second notice.
        var bell = await BodyOf(await Client(_monica.AuthUid).GetAsync("/v1/notifications"));
        Assert.Contains(bell.GetProperty("items").EnumerateArray(), i => i.GetProperty("kind").GetString() == "client_comment");
        await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "Gracias" });
        Assert.Equal(2, (await Of(_monica.Uid)).Count);

        // A staff comment tells nobody.
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Sí, el lunes", visibleToClient = true });
        Assert.Equal(2, (await Of(_monica.Uid)).Count);
    }

    [Fact]
    public async Task A_comment_written_in_cover_mode_reads_as_the_covered_recruiter_alone()
    {
        await Arrange();
        var edgar = await WithDb(db => db.AddUser(UserRole.Administrator, "Edgar",
            grants: PermissionModules.All.Select(m => new UserPermission { Module = m })));
        var covering = Client(edgar.AuthUid, actingFor: _monica.Uid.ToString());
        var staffView = await BodyOf(await covering.PostAsJsonAsync($"/v1/openings/{_opening}/comments",
            new { body = "Entrevistas el jueves", visibleToClient = true }));
        Assert.Equal("Edgar (cubriendo a Mónica Soto)", staffView.GetProperty("author").GetString());

        var thread = (await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}/comments"))).EnumerateArray().Single();
        Assert.Equal("Mónica Soto", thread.GetProperty("author").GetString());
        var feed = (await BodyOf(await _heb.GetAsync("/v1/client-portal/comments"))).EnumerateArray().Single();
        Assert.Equal("Mónica Soto", feed.GetProperty("author").GetString());
    }

    [Fact]
    public async Task A_client_cannot_reach_staff_document_or_candidate_routes_and_staff_cannot_use_the_portal()
    {
        await Arrange();
        var (candidate, person) = await Capture(_opening);

        foreach (var path in new[] { "/v1/candidates", $"/v1/candidates/{candidate}", $"/v1/openings/{_opening}", $"/v1/people/{person}",
                     $"/v1/people/{person}/documents", "/v1/candidate-portal/profile", "/v1/users" })
            Assert.Equal(HttpStatusCode.Forbidden, (await _heb.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await _heb.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId = person, documentTypeId = Guid.NewGuid(), fileName = "x.pdf", contentType = "application/pdf", sizeBytes = 10 })).StatusCode);

        Assert.Equal(HttpStatusCode.Forbidden, (await _admin.GetAsync("/v1/client-portal/openings")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await As(UserRole.Recruiter)).GetAsync("/v1/client-portal/openings")).StatusCode);
    }
    [Fact]
    public async Task The_detail_has_the_client_safe_terms_of_the_job_order_but_never_sexo_or_edad()
    {
        // Audit C-4, PLAN D144: «Datos de la vacante» in the portal.
        await Arrange();
        var female = await NewOpening(_hebClient.Uid, "Cajera");
        await _admin.PutAsJsonAsync($"/v1/openings/{female}", OpeningTests.NewOpening(_hebClient.Uid, _monica.Uid, "Cajera", gender: "female"));

        var raw = await (await _heb.GetAsync($"/v1/client-portal/openings/{female}")).Content.ReadAsStringAsync();
        var terms = JsonDocument.Parse(raw).RootElement.GetProperty("terms");

        Assert.Equal("Cajera", terms.GetProperty("positionName").GetString());
        Assert.Equal(3, terms.GetProperty("headcountRequested").GetInt32());
        Assert.Equal("L-V 8:00 a 17:00", terms.GetProperty("schedule").GetString());
        Assert.Equal("9500.00", terms.GetProperty("monthlySalary").GetString());
        Assert.Equal(["De ley", "Vales de despensa"], terms.GetProperty("benefits").EnumerateArray().Select(b => b.GetString()));
        // Never Sexo or Edad, the banco de pago, the plantilla or the internal observaciones — not even as names.
        foreach (var hidden in new[] { "gender", "female", "ageRange", "25-45", "paymentBank", "documentTemplate", "notes" })
            Assert.DoesNotContain(hidden, raw, StringComparison.OrdinalIgnoreCase);
        var names = terms.EnumerateObject().Select(p => p.Name).ToList();
        Assert.Equal(["positionName", "headcountRequested", "schedule", "zoneName", "monthlySalary", "benefits", "educationLevel"], names);
    }
}
