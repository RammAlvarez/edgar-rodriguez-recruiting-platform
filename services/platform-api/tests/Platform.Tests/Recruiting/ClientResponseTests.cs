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
/// The client's answer per presented candidate (audit §9 #15: R-11, C-1; PLAN D145): «Me interesa», «Agendar entrevista» and «No
/// me interesa» with a motivo, only about a candidate the client sees by name; the bell to the team, the staff profile and card,
/// «Mi día», «Motivos de pérdida», and comments about a candidate.
/// </summary>
public sealed class ClientResponseTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private HttpClient _heb = null!;
    private Client _hebClient = null!;
    private User _monica = null!;
    private User _sofia = null!;
    private Guid _opening;

    private async Task Arrange()
    {
        _hebClient = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _sofia = await WithDb(db => db.AddUser(UserRole.Recruiter, "Sofía Leal"));
        _admin = await AsOwner();
        _opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_hebClient.Uid, _monica.Uid, "Cajero"))))
            .GetProperty("id").GetGuid();
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/recruiters", new { userIds = new[] { _sofia.Uid }, role = "support" });
        var hebUser = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela (HEB)", clientId: _hebClient.Uid));
        await WithDb(db => db.AcceptClientNotice(hebUser.Uid));
        _heb = Client(hebUser.AuthUid);
    }

    private async Task<Guid> Capture(string first = "Carlos", bool consent = true, Guid? opening = null)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening ?? _opening,
            new { firstNames = first, lastNamePaternal = "Ramírez", lastNameMaternal = "Soto", isForeign = false })));
        if (consent)
            await WithDb(db => db.AcceptCandidateNotice(c.GetProperty("person").GetProperty("id").GetGuid()));
        return c.GetProperty("id").GetGuid();
    }

    private async Task Move(Guid candidate, string stage, string? reason = null, string? hiredAt = null) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage, reason, hiredAt })).StatusCode);

    private Task<HttpResponseMessage> Respond(Guid candidate, string kind, string? reason = null, string? otherReason = null,
        string? preferredDates = null, string? notes = null) =>
        _heb.PostAsJsonAsync($"/v1/client-portal/candidates/{candidate}/response", new { kind, reason, otherReason, preferredDates, notes });

    private async Task<JsonElement> PortalCandidate(Guid candidate) =>
        (await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}"))).GetProperty("candidates").EnumerateArray()
            .Single(c => c.GetProperty("id").GetGuid() == candidate);

    [Fact]
    public async Task Me_interesa_is_saved_shown_on_both_sides_and_rings_the_lider_the_apoyo_and_the_recruiter()
    {
        await Arrange();
        var candidate = await Capture();
        await Move(candidate, "suitable");
        Assert.True((await PortalCandidate(candidate)).GetProperty("canRespond").GetBoolean());

        var response = await Respond(candidate, "interested", notes: "Buen perfil");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("interested", (await BodyOf(response)).GetProperty("kind").GetString());

        var portal = await PortalCandidate(candidate);
        Assert.Equal("interested", portal.GetProperty("response").GetProperty("kind").GetString());
        Assert.Equal("Gabriela (HEB)", portal.GetProperty("response").GetProperty("by").GetString());

        var detail = await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}"));
        var answer = Assert.Single(detail.GetProperty("clientResponses").EnumerateArray());
        Assert.Equal("Buen perfil", answer.GetProperty("notes").GetString());
        var card = (await BodyOf(await _admin.GetAsync($"/v1/candidates?openingId={_opening}"))).EnumerateArray().Single();
        Assert.Equal("interested", card.GetProperty("clientResponse").GetString());

        var bells = await WithDb(db => db.Set<Notification>().Where(n => n.Kind == NotificationKind.ClientResponse).ToListAsync());
        Assert.Equal(new[] { _monica.Uid, _sofia.Uid }.Order(), bells.Select(b => b.UserId).Distinct().Order());
        var bell = bells.First(b => b.UserId == _monica.Uid);
        Assert.Equal("Al cliente le interesa Carlos Ramírez Soto", bell.Title);
        Assert.Equal($"/mis-candidatos/{candidate}", bell.Link);
        Assert.Contains("Buen perfil", bell.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_same_answer_twice_adds_no_row_and_no_bell_but_a_change_does()
    {
        // Review round 1: a double click or a resend of the answer in force is ignored.
        await Arrange();
        var candidate = await Capture();
        await Move(candidate, "suitable");
        Assert.Equal(HttpStatusCode.OK, (await Respond(candidate, "interested", notes: "Buen perfil")).StatusCode);
        var again = await Respond(candidate, "interested", notes: "Buen perfil");
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal("interested", (await BodyOf(again)).GetProperty("kind").GetString());
        Task<int> Bells() => WithDb(db => db.Set<Notification>().CountAsync(n => n.Kind == NotificationKind.ClientResponse && n.UserId == _monica.Uid));
        Assert.Equal(1, await Bells());
        var detail = await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}"));
        Assert.Single(detail.GetProperty("clientResponses").EnumerateArray());

        Assert.Equal(HttpStatusCode.OK, (await Respond(candidate, "interview_requested", preferredDates: "Lunes")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Respond(candidate, "interview_requested", preferredDates: "Martes")).StatusCode);
        detail = await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}"));
        Assert.Equal(3, detail.GetProperty("clientResponses").GetArrayLength());
    }

    [Fact]
    public async Task Only_a_candidate_the_client_sees_by_name_can_be_answered_and_a_closed_process_cannot()
    {
        await Arrange();
        var initials = await Capture("Ana");
        var noConsent = await Capture("Beto", consent: false);
        await Move(noConsent, "suitable");
        var ecovia = await WithDb(db => db.AddClient("ECOVIA"));
        var other = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(ecovia.Uid, _monica.Uid)))).GetProperty("id").GetGuid();
        var foreign = await Capture("Ciro", opening: other);
        await Move(foreign, "suitable");

        foreach (var c in new[] { initials, noConsent, foreign, Guid.NewGuid() })
        {
            var refused = await Respond(c, "interested");
            Assert.Equal(HttpStatusCode.NotFound, refused.StatusCode);
            Assert.Equal("El candidato no está disponible para responder.", await DetailOf(refused));
        }
        Assert.False((await PortalCandidate(noConsent)).GetProperty("canRespond").GetBoolean());

        var hired = await Capture("Dora");
        await Move(hired, "suitable");
        await Move(hired, "hired", hiredAt: DateOnly.FromDateTime(DateTime.UtcNow.AddDays(3)).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
        Assert.Equal(HttpStatusCode.Conflict, (await Respond(hired, "interested")).StatusCode);
        Assert.False((await PortalCandidate(hired)).GetProperty("canRespond").GetBoolean());

        var apto = await Capture("Elsa");
        await Move(apto, "suitable");
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status", new { status = "cancelled", reason = "El cliente ya no la necesita" });
        Assert.Equal(HttpStatusCode.Conflict, (await Respond(apto, "interested")).StatusCode);

        // Staff and the staff of another client never answer as the client.
        Assert.Equal(HttpStatusCode.Forbidden, (await _admin.PostAsJsonAsync($"/v1/client-portal/candidates/{apto}/response",
            new { kind = "interested" })).StatusCode);
    }

    [Fact]
    public async Task No_me_interesa_needs_a_motivo_from_the_list_and_otro_needs_its_text()
    {
        await Arrange();
        var candidate = await Capture();
        await Move(candidate, "suitable");

        Assert.Contains("reason", (await ErrorsOf(await Respond(candidate, "not_interested"))).Keys);
        Assert.Contains("reason", (await ErrorsOf(await Respond(candidate, "not_interested", reason: "Me cayó mal"))).Keys);
        var otro = await ErrorsOf(await Respond(candidate, "not_interested", reason: "Otro"));
        Assert.Equal(["Escribe el motivo."], otro["otherReason"]);

        Assert.Equal(HttpStatusCode.OK, (await Respond(candidate, "not_interested", reason: "Otro", otherReason: "No habla inglés")).StatusCode);
        var answer = (await PortalCandidate(candidate)).GetProperty("response");
        Assert.Equal("Otro", answer.GetProperty("reason").GetString());
        Assert.Equal("No habla inglés", answer.GetProperty("otherReason").GetString());
        var bell = await WithDb(db => db.Set<Notification>().FirstAsync(n => n.Kind == NotificationKind.ClientResponse && n.UserId == _monica.Uid));
        Assert.Equal("Al cliente no le interesa Carlos Ramírez Soto", bell.Title);
        Assert.Contains("Motivo: Otro: No habla inglés", bell.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_client_can_change_the_answer_and_staff_keep_the_history()
    {
        await Arrange();
        var candidate = await Capture();
        await Move(candidate, "suitable");

        await Respond(candidate, "not_interested", reason: "Sueldo fuera de lo previsto");
        Factory.Clock.Now = DateTimeOffset.UtcNow.AddMinutes(5);
        await Respond(candidate, "interview_requested", preferredDates: "Lunes o martes por la mañana", notes: "En sucursal Centro");

        var portal = (await PortalCandidate(candidate)).GetProperty("response");
        Assert.Equal("interview_requested", portal.GetProperty("kind").GetString());
        Assert.Equal("Lunes o martes por la mañana", portal.GetProperty("preferredDates").GetString());
        var history = (await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}"))).GetProperty("clientResponses").EnumerateArray()
            .Select(r => r.GetProperty("kind").GetString()).ToList();
        Assert.Equal(["interview_requested", "not_interested"], history);
        var card = (await BodyOf(await _admin.GetAsync($"/v1/candidates?openingId={_opening}"))).EnumerateArray().Single();
        Assert.Equal("interview_requested", card.GetProperty("clientResponse").GetString());
    }

    [Fact]
    public async Task An_answer_waits_in_mi_dia_until_someone_moves_the_candidate_or_schedules_an_interview()
    {
        await Arrange();
        var waiting = await Capture("Carlos");
        var scheduled = await Capture("Daniel");
        foreach (var c in new[] { waiting, scheduled })
            await Move(c, "suitable");
        await Respond(waiting, "interview_requested", preferredDates: "Jueves 10:00");
        await Respond(scheduled, "interested");
        await _admin.PostAsJsonAsync($"/v1/candidates/{scheduled}/interviews", new
        {
            scheduledAt = DateTimeOffset.UtcNow.AddDays(2),
            interviewerId = _monica.Uid,
            location = "HEB Centro",
            outcome = "pending",
            notes = (string?)null,
        });

        var monica = Client(_monica.AuthUid);
        var day = await BodyOf(await monica.GetAsync("/v1/my-day"));
        var row = Assert.Single(day.GetProperty("clientResponses").EnumerateArray());
        Assert.Equal(waiting, row.GetProperty("candidateId").GetGuid());
        Assert.Equal("interview_requested", row.GetProperty("kind").GetString());
        Assert.Equal("Jueves 10:00", row.GetProperty("detail").GetString());

        Factory.Clock.Now = DateTimeOffset.UtcNow.AddMinutes(1);
        await Move(waiting, "hired", hiredAt: DateOnly.FromDateTime(DateTime.UtcNow.AddDays(3)).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
        Assert.Empty((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("clientResponses").EnumerateArray());
    }

    [Fact]
    public async Task The_clients_no_me_interesa_feeds_motivos_de_perdida_by_motivo()
    {
        await Arrange();
        var a = await Capture("Ana");
        var b = await Capture("Beto");
        var c = await Capture("Ciro");
        foreach (var x in new[] { a, b, c })
            await Move(x, "suitable");
        await Respond(a, "not_interested", reason: "Le falta experiencia");
        await Respond(b, "not_interested", reason: "Le falta experiencia");
        await Respond(c, "not_interested", reason: "Ya cubrimos la plaza");
        Factory.Clock.Now = DateTimeOffset.UtcNow.AddMinutes(1);
        await Respond(c, "interested");

        var year = DateTime.UtcNow.Year;
        var report = await BodyOf(await _admin.GetAsync($"/v1/recruiting-reports/stage-funnel?from={year - 1}-01-01&to={year + 1}-12-31&clientId={_hebClient.Uid}"));
        var declines = report.GetProperty("clientDeclines");
        Assert.Equal(2, declines.GetProperty("count").GetInt32());
        var reason = Assert.Single(declines.GetProperty("reasons").EnumerateArray());
        Assert.Equal(("Le falta experiencia", 2), (reason.GetProperty("reason").GetString(), reason.GetProperty("count").GetInt32()));

        var other = await WithDb(db => db.AddClient("ECOVIA"));
        var none = await BodyOf(await _admin.GetAsync($"/v1/recruiting-reports/stage-funnel?from={year - 1}-01-01&to={year + 1}-12-31&clientId={other.Uid}"));
        Assert.Equal(0, none.GetProperty("clientDeclines").GetProperty("count").GetInt32());
    }

    [Fact]
    public async Task A_comment_may_be_about_a_candidate_the_client_sees_and_staff_see_whom_it_is_about()
    {
        await Arrange();
        var apto = await Capture("Carlos");
        await Move(apto, "suitable");
        var hidden = await Capture("Daniel");

        var refused = await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "¿Y él?", candidateId = hidden });
        Assert.Equal(["Elige un candidato de esta vacante."], (await ErrorsOf(refused))["candidateId"]);

        var posted = await BodyOf(await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments",
            new { body = "¿Puede el lunes?", candidateId = apto }));
        Assert.Equal("Carlos Ramírez Soto", posted.GetProperty("candidateName").GetString());

        var staff = (await BodyOf(await _admin.GetAsync($"/v1/openings/{_opening}/comments"))).EnumerateArray().Single();
        Assert.Equal(apto, staff.GetProperty("candidateId").GetGuid());
        Assert.Equal("Carlos Ramírez Soto", staff.GetProperty("candidateName").GetString());

        // Staff may name any candidate of the vacante; the client reads initials until it may see the name.
        var reply = await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Daniel avanza", visibleToClient = true, candidateId = hidden });
        Assert.Equal("Daniel Ramírez Soto", (await BodyOf(reply)).GetProperty("candidateName").GetString());
        var thread = (await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}/comments"))).EnumerateArray().ToList();
        Assert.Equal("D. R.", thread.Single(m => m.GetProperty("candidateId").GetGuid() == hidden).GetProperty("candidateName").GetString());
        Assert.Contains("candidateId", (await ErrorsOf(await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments",
            new { body = "x", visibleToClient = false, candidateId = Guid.NewGuid() }))).Keys);
    }
}
