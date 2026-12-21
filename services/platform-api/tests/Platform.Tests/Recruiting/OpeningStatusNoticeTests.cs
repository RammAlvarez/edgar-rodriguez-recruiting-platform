using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// PLAN D118 (audit E-4): pausing, cancelling and reopening a vacante tell the people in it the right thing. Paused: neutral
/// candidate copy, no interview, no email. Cancelled: upcoming interviews cancelled in the same step, one short email per open
/// application, stages untouched. Reopened: the open candidates are back in process; interviews stay cancelled. Each change
/// rings the líder and apoyo (not the actor), and the client reads the motivo.
/// </summary>
public sealed class OpeningStatusNoticeTests(ApiFactory factory) : ApiTest(factory)
{
    private const string OpeningName = "HEB – Auxiliar de limpieza";

    private HttpClient _admin = null!;
    private HttpClient _heb = null!;
    private User _monica = null!;
    private User _laura = null!;
    private Guid _opening;
    private Guid _client;

    private async Task Arrange()
    {
        // Monday 4 January 2027, 9:00 in Monterrey: the interviews below stay in the future.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        var heb = await WithDb(db => db.AddClient("HEB"));
        _client = heb.Uid;
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Pérez"));
        _admin = await AsOwner();
        _opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, _monica.Uid))))
            .GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/recruiters",
            new { userIds = new[] { _laura.Uid }, role = "support" })).StatusCode);
        var hebUser = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela (HEB)", clientId: heb.Uid));
        await WithDb(db => db.AcceptClientNotice(hebUser.Uid));
        _heb = Client(hebUser.AuthUid);
    }

    private static string NewEmail() => $"cand-{Guid.NewGuid():N}@example.test";

    private async Task<Guid> Capture(string? email, string first = "Rosa")
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = first, lastNamePaternal = "Leal", lastNameMaternal = "Garza", isForeign = false, email })));
        return c.GetProperty("id").GetGuid();
    }

    private async Task Move(Guid candidate, string stage, string? reason = null, string? hiredAt = null) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage, reason, hiredAt })).StatusCode);

    private async Task<Guid> Schedule(Guid candidate, string at = "2027-01-13T16:30:00Z") =>
        (await BodyOf(await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _monica.Uid, location = "Sucursal Centro", outcome = "pending", notes = (string?)null })))
        .GetProperty("id").GetGuid();

    private async Task<JsonElement> SetStatus(string status, string? reason)
    {
        var response = await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status", new { status, reason });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await BodyOf(response);
    }

    private async Task<JsonElement> Application(string email) =>
        Assert.Single((await BodyOf(await AsEmail(email).GetAsync("/v1/candidate-portal/applications"))).EnumerateArray());

    private Task<List<Notification>> Bells(Guid userId) =>
        WithDb(db => db.Set<Notification>().Where(n => n.UserId == userId && n.Kind == NotificationKind.OpeningStatusChanged)
            .OrderBy(n => n.Id).ToListAsync());

    private async Task<JsonElement> ClientCard() =>
        (await BodyOf(await _heb.GetAsync("/v1/client-portal/openings"))).EnumerateArray()
            .Single(o => o.GetProperty("id").GetGuid() == _opening);

    [Fact]
    public async Task Pausing_shows_neutral_copy_without_the_interview_sends_no_email_and_rings_lider_and_apoyo()
    {
        await Arrange();
        var email = NewEmail();
        var valeria = await Capture(email, "Valeria");
        await Move(valeria, "suitable");
        await Schedule(valeria);
        Assert.Equal("selected", (await Application(email)).GetProperty("outcome").GetString());
        var sent = Factory.Email.Sent.Count;

        await SetStatus("paused", "El cliente congeló la contratación");

        // Never «Te seleccionamos» on a frozen vacante, and no interview: the outcome is «paused» and the step not Resultado.
        var app = await Application(email);
        Assert.Equal("paused", app.GetProperty("outcome").GetString());
        Assert.Equal("interview", app.GetProperty("step").GetString());
        Assert.Equal(JsonValueKind.Null, app.GetProperty("nextInterviewAt").ValueKind);
        Assert.Equal(sent, Factory.Email.Sent.Count);
        // The interview itself is left for the recruiter: a pause is not a cancellation.
        Assert.Equal(InterviewOutcome.Pending, await WithDb(db => db.Set<Interview>().Where(i => i.CandidateId == valeria)
            .Select(i => i.Outcome).SingleAsync()));

        foreach (var who in new[] { _monica, _laura })
        {
            var bell = Assert.Single(await Bells(who.Uid));
            Assert.Equal($"Se pausó {OpeningName}", bell.Title);
            Assert.Contains("El cliente congeló la contratación", bell.Body, StringComparison.Ordinal);
            Assert.Equal($"/mis-vacantes/{_opening}", bell.Link);
        }

        var card = await ClientCard();
        Assert.Equal("paused", card.GetProperty("status").GetString());
        Assert.Equal("El cliente congeló la contratación", card.GetProperty("statusReason").GetString());
    }

    [Fact]
    public async Task Cancelling_cancels_upcoming_interviews_emails_each_open_candidate_once_and_keeps_the_stages()
    {
        await Arrange();
        var (rosaEmail, carlosEmail, luisEmail) = (NewEmail(), NewEmail(), NewEmail());
        var rosa = await Capture(rosaEmail);
        await Move(rosa, "interview");
        var upcoming = await Schedule(rosa);
        var past = await Schedule(rosa, "2027-01-02T16:30:00Z");
        var carlos = await Capture(carlosEmail, "Carlos");
        var luis = await Capture(luisEmail, "Luis");
        await Move(luis, "discarded", "No se presentó");
        await Capture(null, "Sin correo");
        var sent = Factory.Email.Sent.Count;

        var detail = await BodyOf(await _admin.GetAsync($"/v1/openings/{_opening}"));
        Assert.Equal(1, detail.GetProperty("upcomingInterviews").GetInt32());

        var cancelled = await SetStatus("cancelled", "El cliente ya no la necesita");

        Assert.Equal("cancelled", cancelled.GetProperty("status").GetString());
        Assert.Equal(0, cancelled.GetProperty("upcomingInterviews").GetInt32());
        var outcomes = await WithDb(db => db.Set<Interview>().Where(i => i.CandidateId == rosa).ToDictionaryAsync(i => i.Uid, i => i.Outcome));
        Assert.Equal(InterviewOutcome.Cancelled, outcomes[upcoming]);
        // A past interview still waiting for its result keeps «Pendiente» for «Marcar resultado».
        Assert.Equal(InterviewOutcome.Pending, outcomes[past]);
        // Stages are untouched, so a reopen can restore them.
        var stages = await WithDb(db => db.Set<Candidate>().Where(c => c.JobOpeningId == _opening).ToDictionaryAsync(c => c.Uid, c => c.Stage));
        Assert.Equal(CandidateStage.Interview, stages[rosa]);
        Assert.Equal(CandidateStage.New, stages[carlos]);

        // One short email to each open application with an email; none to the discarded one; no internal reason.
        Assert.Equal(sent + 2, Factory.Email.Sent.Count);
        foreach (var address in new[] { rosaEmail, carlosEmail })
        {
            var mail = Assert.Single(Factory.Email.To(address), m => m.Subject.Contains("se canceló", StringComparison.Ordinal));
            Assert.Equal($"La vacante {OpeningName} se canceló", mail.Subject);
            Assert.Contains($"La vacante {OpeningName} se canceló. Gracias por tu interés; te contactaremos si surge otra oportunidad.",
                mail.Text, StringComparison.Ordinal);
            Assert.DoesNotContain("ya no la necesita", mail.Text, StringComparison.Ordinal);
        }
        Assert.DoesNotContain(Factory.Email.To(luisEmail), m => m.Subject.Contains("se canceló", StringComparison.Ordinal));

        var app = await Application(rosaEmail);
        Assert.Equal("closed", app.GetProperty("outcome").GetString());
        Assert.Equal(JsonValueKind.Null, app.GetProperty("nextInterviewAt").ValueKind);

        foreach (var who in new[] { _monica, _laura })
            Assert.Equal($"Se canceló {OpeningName}", Assert.Single(await Bells(who.Uid)).Title);
        Assert.Equal("El cliente ya no la necesita", (await ClientCard()).GetProperty("statusReason").GetString());
    }

    [Fact]
    public async Task Reopening_restores_the_open_candidates_keeps_interviews_cancelled_and_rings_again()
    {
        await Arrange();
        var email = NewEmail();
        var rosa = await Capture(email);
        await Move(rosa, "interview");
        await Schedule(rosa);
        await SetStatus("cancelled", "Presupuesto");
        var sent = Factory.Email.Sent.Count;

        var reopened = await SetStatus("open", null);

        Assert.Equal("in_progress", reopened.GetProperty("status").GetString());
        var app = await Application(email);
        Assert.Equal("in_process", app.GetProperty("outcome").GetString());
        Assert.Equal("interview", app.GetProperty("step").GetString());
        // The interview stays cancelled: the candidate sees none until the recruiter schedules again.
        Assert.Equal(JsonValueKind.Null, app.GetProperty("nextInterviewAt").ValueKind);
        Assert.Equal(sent, Factory.Email.Sent.Count);
        foreach (var who in new[] { _monica, _laura })
            Assert.Equal([$"Se canceló {OpeningName}", $"Se reabrió {OpeningName}"], (await Bells(who.Uid)).Select(n => n.Title));
        var card = await ClientCard();
        Assert.Equal("in_progress", card.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, card.GetProperty("statusReason").ValueKind);
    }

    [Fact]
    public async Task More_plazas_on_a_cubierta_vacante_ring_the_team()
    {
        // Audit E-17 (PLAN D137).
        await Arrange();
        Assert.Equal(HttpStatusCode.OK, (await _admin.PutAsJsonAsync($"/v1/openings/{_opening}",
            OpeningTests.NewOpening(_client, _monica.Uid, headcount: 1))).StatusCode);
        await Move(await Capture(NewEmail()), "hired", hiredAt: "2027-01-04");
        Assert.Empty(await Bells(_monica.Uid));

        var raised = await _admin.PutAsJsonAsync($"/v1/openings/{_opening}", OpeningTests.NewOpening(_client, _monica.Uid, headcount: 2));
        Assert.Equal(HttpStatusCode.OK, raised.StatusCode);
        Assert.NotEqual("filled", (await BodyOf(raised)).GetProperty("status").GetString());
        foreach (var user in new[] { _monica.Uid, _laura.Uid })
        {
            var bell = Assert.Single(await Bells(user));
            Assert.Equal($"Se abrió una plaza más en {OpeningName}", bell.Title);
        }

        // Another edit that changes nothing rings nobody.
        await _admin.PutAsJsonAsync($"/v1/openings/{_opening}", OpeningTests.NewOpening(_client, _monica.Uid, headcount: 2));
        Assert.Single(await Bells(_monica.Uid));
    }
}
