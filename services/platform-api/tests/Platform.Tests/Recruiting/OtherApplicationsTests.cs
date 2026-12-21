using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Catalogs;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// A person's other applications (audit §9 #11: R-2, R-26, A-8; PLAN D148): «Otras postulaciones» on the profile (a link only in
/// scope, never the notes), the warning at capture, the hire that offers to close the others and bells their recruiters, and
/// «Documentos por vencer» linked to the application whose checklist asks for the document.
/// </summary>
public sealed class OtherApplicationsTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private User _monica = null!;
    private User _laura = null!;
    private Guid _heb;
    private Guid _logistica;
    private Guid _person;
    private Guid _atHeb;
    private Guid _atLogistica;
    private string _email = null!;

    private async Task Arrange()
    {
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        var heb = await WithDb(db => db.AddClient("HEB"));
        var logistica = await WithDb(db => db.AddClient("LOGÍSTICA CUMBRES"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        _admin = await AsOwner();
        _heb = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, _monica.Uid, "Cajero", headcount: 1))))
            .GetProperty("id").GetGuid();
        _logistica = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(logistica.Uid, _laura.Uid, "Ayudante general"))))
            .GetProperty("id").GetGuid();
        _email = $"diana-{Guid.NewGuid():N}@example.test";
        var first = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_heb,
            new { firstNames = "Diana", lastNamePaternal = "Garza", lastNameMaternal = "Leal", email = _email, isForeign = false })));
        _atHeb = first.GetProperty("id").GetGuid();
        _person = first.GetProperty("person").GetProperty("id").GetGuid();
        _atLogistica = (await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_logistica, personId: _person))))
            .GetProperty("id").GetGuid();
        // The capture by an Administrador gives each application to its vacante's líder (D72).
    }

    private static async Task<List<JsonElement>> Others(HttpClient http, Guid candidate)
    {
        var response = await http.GetAsync($"/v1/candidates/{candidate}/other-applications");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await BodyOf(response)).EnumerateArray().ToList();
    }

    private async Task Schedule(Guid candidate, string at) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _laura.Uid, location = "Bodega Escobedo", outcome = "pending", notes = (string?)null })).StatusCode);

    private Task<HttpResponseMessage> Hire(Guid candidate, bool closeOthers) =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage = "hired", reason = (string?)null, hiredAt = "2027-01-11", closeOtherApplications = closeOthers });

    [Fact]
    public async Task The_profile_lists_the_other_applications_with_a_link_only_in_scope_and_never_their_notes()
    {
        await Arrange();
        await Schedule(_atLogistica, "2027-01-06T16:00:00Z");
        await _admin.PostAsJsonAsync($"/v1/candidates/{_atLogistica}/notes", new { contentHtml = "<p>Vive cerca</p>", contentJson = (string?)null });

        var mine = Assert.Single(await Others(Client(_monica.AuthUid), _atHeb));
        // Out of Mónica's scope (D124's rule, review round 1): no vacante or client name, but the stage, recruiter and dates.
        Assert.Equal(JsonValueKind.Null, mine.GetProperty("openingName").ValueKind);
        Assert.Equal(JsonValueKind.Null, mine.GetProperty("clientName").ValueKind);
        Assert.DoesNotContain("LOGÍSTICA", mine.GetRawText(), StringComparison.Ordinal);
        Assert.Equal("new", mine.GetProperty("stage").GetString());
        Assert.Equal("Laura Treviño", mine.GetProperty("recruiterName").GetString());
        Assert.True(mine.GetProperty("isOpen").GetBoolean());
        Assert.Equal(new DateTimeOffset(2027, 1, 6, 16, 0, 0, TimeSpan.Zero), mine.GetProperty("nextInterviewAt").GetDateTimeOffset());
        // Mónica has no scope on Laura's vacante: text only, and nothing of the notes.
        Assert.Equal(JsonValueKind.Null, mine.GetProperty("candidateId").ValueKind);
        Assert.False(mine.TryGetProperty("notes", out _));
        Assert.DoesNotContain("Vive cerca", mine.GetRawText(), StringComparison.Ordinal);

        var inScope = Assert.Single(await Others(_admin, _atHeb));
        Assert.Equal(_atLogistica, inScope.GetProperty("candidateId").GetGuid());
        Assert.Equal("LOGÍSTICA CUMBRES – Ayudante general", inScope.GetProperty("openingName").GetString());
        Assert.Equal("LOGÍSTICA CUMBRES", inScope.GetProperty("clientName").GetString());

        // «Nuevo candidato» with this person: both applications, for «Ya está en proceso en … con …».
        var ofPerson = (await BodyOf(await Client(_monica.AuthUid).GetAsync($"/v1/candidates/of-person/{_person}"))).EnumerateArray().ToList();
        Assert.Equal(2, ofPerson.Count(a => a.GetProperty("isOpen").GetBoolean()));
        Assert.Equal(["HEB – Cajero"], ofPerson.Select(a => a.GetProperty("openingName").GetString()).OfType<string>().ToList());
        Assert.Equal(HttpStatusCode.NotFound, (await Client(_laura.AuthUid).GetAsync($"/v1/candidates/{_atHeb}/other-applications")).StatusCode);
    }

    [Fact]
    public async Task A_hire_closing_the_others_discards_them_calls_off_their_interviews_and_bells_their_recruiter()
    {
        await Arrange();
        await Schedule(_atLogistica, "2027-01-06T16:00:00Z");

        var result = await BodyOf(await Hire(_atHeb, closeOthers: true));
        Assert.Equal(1, result.GetProperty("otherApplicationsClosed").GetInt32());

        var other = await BodyOf(await _admin.GetAsync($"/v1/candidates/{_atLogistica}"));
        Assert.Equal("discarded", other.GetProperty("stage").GetString());
        Assert.Equal("Contratado en otra vacante", other.GetProperty("discardReason").GetString());
        var history = (await BodyOf(await _admin.GetAsync($"/v1/candidates/{_atLogistica}/history"))).EnumerateArray().ToList();
        Assert.Contains(history, h => h.GetProperty("toStage").GetString() == "discarded" && h.GetProperty("text").GetString() == "Contratado en otra vacante");
        Assert.Equal(InterviewOutcome.Cancelled, await WithDb(db => db.Set<Interview>().Where(i => i.CandidateId == _atLogistica).Select(i => i.Outcome).SingleAsync()));
        // The candidate hears the interview is off (and of the hire), not a closing note.
        Assert.Contains(Factory.Email.To(_email), m => m.Subject.StartsWith("Se canceló tu entrevista", StringComparison.Ordinal));

        var bell = Assert.Single(await WithDb(db => db.Set<Notification>().Where(n => n.Kind == NotificationKind.HiredElsewhere).ToListAsync()));
        Assert.Equal(_laura.Uid, bell.UserId);
        Assert.Equal("Diana Garza Leal fue contratado en HEB – Cajero", bell.Title);
        Assert.Contains("se cerró como Descartado", bell.Body, StringComparison.Ordinal);
        Assert.Equal($"/mis-candidatos/{_atLogistica}", bell.Link);
    }

    [Fact]
    public async Task A_hire_closing_the_others_and_a_move_of_one_of_them_at_once_never_overwrite_each_other()
    {
        // Review round 2: the hire locks the other applications (and their vacantes) with its own, in one global order, and reads
        // them again under the locks: a concurrent move of one of them is either seen (and kept) or happens after the close.
        await Arrange();
        var clients = await WithDb(db => db.Set<JobOpening>().Where(o => o.Uid == _heb || o.Uid == _logistica)
            .ToDictionaryAsync(o => o.Uid, o => o.ClientId));
        for (var round = 0; round < 6; round++)
        {
            var heb = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings",
                OpeningTests.NewOpening(clients[_heb], _monica.Uid, $"Cajero {round}", headcount: 1)))).GetProperty("id").GetGuid();
            var logistica = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings",
                OpeningTests.NewOpening(clients[_logistica], _laura.Uid, $"Ayudante {round}", headcount: 1)))).GetProperty("id").GetGuid();
            var first = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(heb,
                new { firstNames = "Eva", lastNamePaternal = $"Prueba{round}", email = $"eva-{Guid.NewGuid():N}@example.test", isForeign = false })));
            var atHeb = first.GetProperty("id").GetGuid();
            var atLogistica = (await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(logistica,
                personId: first.GetProperty("person").GetProperty("id").GetGuid())))).GetProperty("id").GetGuid();

            // Even rounds hire the other one too (the old lost update left Descartado with is_hired: a 23514 500); odd ones move it on.
            var otherStage = round % 2 == 0 ? "hired" : "interview";
            var responses = await Task.WhenAll(
                Hire(atHeb, closeOthers: true),
                _admin.PostAsJsonAsync($"/v1/candidates/{atLogistica}/stage",
                    new { stage = otherStage, reason = "Sigue en proceso", hiredAt = otherStage == "hired" ? "2027-01-11" : null }));
            Assert.Equal(HttpStatusCode.OK, responses[0].StatusCode);
            Assert.True(responses[1].StatusCode is HttpStatusCode.OK or HttpStatusCode.Conflict or HttpStatusCode.BadRequest,
                $"{responses[1].StatusCode}: {await responses[1].Content.ReadAsStringAsync()}");

            var other = await WithDb(db => db.Set<Candidate>().SingleAsync(c => c.Uid == atLogistica));
            Assert.Equal(other.Stage == CandidateStage.Hired, other.IsHired);
            // The Historial chains: each move starts where the one before ended, and the last one is the current stage.
            var moves = await WithDb(db => db.Set<CandidateStageChange>().Where(h => h.CandidateId == atLogistica)
                .OrderBy(h => h.ChangedAt).ThenBy(h => h.Id).ToListAsync());
            for (var i = 1; i < moves.Count; i++)
                Assert.Equal(moves[i - 1].ToStage, moves[i].FromStage);
            Assert.Equal(other.Stage, moves[^1].ToStage);
        }
    }

    [Fact]
    public async Task Of_person_answers_any_recruiter_but_names_no_vacante_or_client_out_of_scope()
    {
        // PLAN D148 (review round 2, L5): the registry search already gives any recruiter any person for the capture, and the
        // warning names other processes; out of scope (D124) a row carries no application, vacante or client.
        await Arrange();
        var paola = await WithDb(db => db.AddUser(UserRole.Recruiter, "Paola Cantú"));
        var rows = (await BodyOf(await Client(paola.AuthUid).GetAsync($"/v1/candidates/of-person/{_person}"))).EnumerateArray().ToList();
        Assert.Equal(2, rows.Count);
        Assert.All(rows, r =>
        {
            Assert.Equal(JsonValueKind.Null, r.GetProperty("candidateId").ValueKind);
            Assert.Equal(JsonValueKind.Null, r.GetProperty("openingName").ValueKind);
            Assert.Equal(JsonValueKind.Null, r.GetProperty("clientName").ValueKind);
        });
        Assert.DoesNotContain("HEB", string.Join(",", rows.Select(r => r.GetRawText())), StringComparison.Ordinal);
        Assert.DoesNotContain("LOGÍSTICA", string.Join(",", rows.Select(r => r.GetRawText())), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_hire_that_leaves_the_others_open_still_bells_their_recruiter_and_a_paused_vacante_is_never_closed()
    {
        await Arrange();
        var result = await BodyOf(await Hire(_atHeb, closeOthers: false));
        Assert.Equal(0, result.GetProperty("otherApplicationsClosed").GetInt32());
        Assert.Equal("new", (await BodyOf(await _admin.GetAsync($"/v1/candidates/{_atLogistica}"))).GetProperty("stage").GetString());
        var bell = Assert.Single(await WithDb(db => db.Set<Notification>().Where(n => n.Kind == NotificationKind.HiredElsewhere).ToListAsync()));
        Assert.Contains("Sigue en proceso", bell.Body, StringComparison.Ordinal);

        // Undo, pause Laura's vacante, hire again closing the others: the paused one stays.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{_atHeb}/stage",
            new { stage = "suitable", reason = "Error de captura", hiredAt = (string?)null })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_logistica}/status", new { status = "paused", reason = "El cliente lo pidió" })).StatusCode);
        result = await BodyOf(await Hire(_atHeb, closeOthers: true));
        Assert.Equal(0, result.GetProperty("otherApplicationsClosed").GetInt32());
        Assert.Equal("new", (await BodyOf(await _admin.GetAsync($"/v1/candidates/{_atLogistica}"))).GetProperty("stage").GetString());
    }

    [Fact]
    public async Task Documents_about_to_expire_link_to_the_application_whose_checklist_asks_for_them()
    {
        await Arrange();
        // LOGÍSTICA's own template asks only for the INE; HEB keeps the default one (which asks for the CSF).
        var logisticaTemplate = await WithDb(async db =>
        {
            var ine = await db.Set<DocumentType>().SingleAsync(t => t.Code == "INE");
            var t = new DocumentTemplate { NameEs = "Solo INE", Scope = DocumentTemplateScope.Candidate };
            t.Items.Add(new DocumentTemplateItem { DocumentTypeId = ine.Uid, IsRequired = true });
            db.Add(t);
            await db.SaveChangesAsync();
            return t.Uid;
        });
        await WithDb(async db =>
        {
            var o = await db.Set<Platform.Recruiting.Openings.JobOpening>().SingleAsync(x => x.Uid == _logistica);
            o.DocumentTemplateId = logisticaTemplate;
            var rfc = await db.Set<DocumentType>().SingleAsync(t => t.Code == "RFC");
            db.Add(new PersonDocument
            {
                PersonId = _person,
                DocumentTypeId = rfc.Uid,
                Status = DocumentStatus.Validated,
                StorageKey = $"k/{Guid.NewGuid():N}",
                OriginalFilename = "csf.pdf",
                ContentType = "application/pdf",
                SizeBytes = 10,
                ExpiresAt = new DateOnly(2027, 1, 14),
            });
            await db.SaveChangesAsync();
        });

        var row = Assert.Single((await BodyOf(await _admin.GetAsync("/v1/dashboard/expiring-documents"))).EnumerateArray());
        Assert.Equal(_atHeb, row.GetProperty("candidateId").GetGuid());
        Assert.Equal("HEB – Cajero", row.GetProperty("openingName").GetString());
        Assert.Equal("new", row.GetProperty("stage").GetString());
    }
}
