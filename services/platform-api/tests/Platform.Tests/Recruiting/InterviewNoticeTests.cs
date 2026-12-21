using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// PLAN D119 (audit R-5): a rescheduled interview emails the new details, a cancelled one a short notice, and the day before
/// (Monterrey) the candidate gets one reminder; only open applications (D107). PLAN D120 (audit E-6): another pending interview of
/// the same person within an hour is a warning in the answer, never a refusal.
/// </summary>
public sealed class InterviewNoticeTests(ApiFactory factory) : ApiTest(factory)
{
    private const string OpeningName = "HEB – Auxiliar de limpieza";

    private HttpClient _admin = null!;
    private User _monica = null!;
    private Guid _heb;
    private Guid _opening;

    private async Task Arrange()
    {
        // Monday 4 January 2027, 9:00 in Monterrey.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _heb = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _admin = await AsOwner();
        _opening = await NewOpening("Auxiliar de limpieza");
    }

    private async Task<Guid> NewOpening(string position) =>
        (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, _monica.Uid, position))))
        .GetProperty("id").GetGuid();

    private static string NewEmail() => $"cand-{Guid.NewGuid():N}@example.test";

    private async Task<(Guid Candidate, Guid Person)> Capture(string? email, Guid? opening = null, Guid? personId = null)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening ?? _opening,
            new { firstNames = "Rosa", lastNamePaternal = "Leal", lastNameMaternal = "Garza", isForeign = false, email }, personId)));
        return (c.GetProperty("id").GetGuid(), c.GetProperty("person").GetProperty("id").GetGuid());
    }

    private static object Body(string at, string? location = "Sucursal Centro", string outcome = "pending", string? notes = null) =>
        new { scheduledAt = at, interviewerId = (Guid?)null, location, outcome, notes };

    private async Task<JsonElement> Schedule(Guid candidate, string at, string? location = "Sucursal Centro")
    {
        var response = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews", Body(at, location));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await BodyOf(response);
    }

    private async Task<JsonElement> Edit(Guid candidate, Guid interview, object body)
    {
        var response = await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/interviews/{interview}", body);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await BodyOf(response);
    }

    private async Task<int> Reminders()
    {
        var http = Client();
        http.DefaultRequestHeaders.Add(InternalEndpoints.SecretHeader, ApiFactory.InternalSecret);
        var response = await http.PostAsync("/internal/jobs/interview-reminders", null);
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await BodyOf(response)).GetProperty("remindersSent").GetInt32();
    }

    [Fact]
    public async Task Rescheduling_emails_the_new_date_time_and_place_and_a_result_or_a_note_sends_nothing()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var id = (await Schedule(candidate, "2027-01-13T16:30:00Z")).GetProperty("id").GetGuid();

        await Edit(candidate, id, Body("2027-01-14T18:00:00Z", "Sucursal Norte"));

        var mail = Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Cambió", StringComparison.Ordinal));
        Assert.Equal($"Cambió tu entrevista: {OpeningName}", mail.Subject);
        Assert.Contains("Fecha: jueves 14 de enero de 2027", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Hora: 12:00 h", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Lugar: Sucursal Norte", mail.Text, StringComparison.Ordinal);

        // Only the place changes: still news.
        await Edit(candidate, id, Body("2027-01-14T18:00:00Z", "Videollamada"));
        Assert.Contains("Lugar: Videollamada", Factory.Email.To(email)[^1].Text, StringComparison.Ordinal);

        // Notes alone, or a result, send nothing.
        var count = Factory.Email.To(email).Count;
        await Edit(candidate, id, Body("2027-01-14T18:00:00Z", "Videollamada", notes: "Llega 10 minutos antes"));
        // A result is recorded once the interview's time has passed (PLAN D142).
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 14, 13, 0, 0));
        await Edit(candidate, id, Body("2027-01-14T18:00:00Z", "Videollamada", outcome: "attended"));
        Assert.Equal(count, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task Cancelling_an_upcoming_interview_sends_a_short_notice_once()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var id = (await Schedule(candidate, "2027-01-13T16:30:00Z")).GetProperty("id").GetGuid();

        var saved = await Edit(candidate, id, Body("2027-01-13T16:30:00Z", outcome: "cancelled"));

        Assert.Equal("cancelled", saved.GetProperty("outcome").GetString());
        var mail = Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Se canceló", StringComparison.Ordinal));
        Assert.Equal($"Se canceló tu entrevista: {OpeningName}", mail.Subject);
        Assert.Contains("Se canceló tu entrevista del miércoles 13 de enero de 2027 a las 10:30 h", mail.Text, StringComparison.Ordinal);

        // Saving it again cancelled sends nothing more; putting it back to «Pendiente» is a new appointment.
        await Edit(candidate, id, Body("2027-01-13T16:30:00Z", outcome: "cancelled", notes: "El cliente movió la agenda"));
        Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Se canceló", StringComparison.Ordinal));
        await Edit(candidate, id, Body("2027-01-15T16:30:00Z"));
        Assert.Equal(2, Factory.Email.To(email).Count(m => m.Subject.StartsWith("Tu entrevista", StringComparison.Ordinal)));

        // The candidate's app shows no cancelled interview.
        await Edit(candidate, id, Body("2027-01-15T16:30:00Z", outcome: "cancelled"));
        var app = Assert.Single((await BodyOf(await AsEmail(email).GetAsync("/v1/candidate-portal/applications"))).EnumerateArray());
        Assert.Equal(JsonValueKind.Null, app.GetProperty("nextInterviewAt").ValueKind);
    }

    [Fact]
    public async Task A_closed_application_gets_no_reschedule_cancel_or_reminder_email()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var id = (await Schedule(candidate, "2027-01-05T16:30:00Z")).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage = "not_suitable", reason = "Perfil distinto", hiredAt = (string?)null })).StatusCode);
        var before = Factory.Email.To(email).Count;

        await Edit(candidate, id, Body("2027-01-05T18:30:00Z", "Sucursal Norte"));
        Assert.Equal(0, await Reminders());
        await Edit(candidate, id, Body("2027-01-05T18:30:00Z", outcome: "cancelled"));

        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task The_reminder_goes_the_day_before_in_Monterrey_once_and_again_after_a_new_date()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        // Tuesday 5 January 2027, 9:30 in Monterrey (15:30 UTC): tomorrow for a job run on Monday.
        var id = (await Schedule(candidate, "2027-01-05T15:30:00Z")).GetProperty("id").GetGuid();
        // Tuesday 23:30 in Monterrey is Wednesday 05:30 UTC: still tomorrow there.
        var (late, _) = await Capture(NewEmail(), await NewOpening("Cajero"));
        await Schedule(late, "2027-01-06T05:30:00Z");
        // Wednesday: not yet.
        var (later, _) = await Capture(NewEmail(), await NewOpening("Almacenista"));
        await Schedule(later, "2027-01-06T15:30:00Z");

        Assert.Equal(2, await Reminders());
        Assert.Equal(0, await Reminders());

        var mail = Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Mañana", StringComparison.Ordinal));
        Assert.Equal($"Mañana es tu entrevista: {OpeningName}", mail.Subject);
        Assert.Contains("Te recordamos tu entrevista de mañana", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Hora: 09:30 h", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Lugar: Sucursal Centro", mail.Text, StringComparison.Ordinal);
        Assert.NotNull(await WithDb(db => db.Set<Interview>().Where(i => i.Uid == id).Select(i => i.ReminderSentAt).SingleAsync()));

        // Moved to another hour of the same day: a new date is reminded again.
        await Edit(candidate, id, Body("2027-01-05T17:00:00Z"));
        Assert.Equal(1, await Reminders());
        Assert.Equal(2, Factory.Email.To(email).Count(m => m.Subject.StartsWith("Mañana", StringComparison.Ordinal)));
    }

    [Fact]
    public async Task No_reminder_on_a_paused_vacante_or_for_a_cancelled_interview()
    {
        await Arrange();
        var (paused, _) = await Capture(NewEmail());
        await Schedule(paused, "2027-01-05T15:30:00Z");
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status",
            new { status = "paused", reason = "Presupuesto" })).StatusCode);
        var (cancelled, _) = await Capture(NewEmail(), await NewOpening("Cajero"));
        var id = (await Schedule(cancelled, "2027-01-05T15:30:00Z")).GetProperty("id").GetGuid();
        await Edit(cancelled, id, Body("2027-01-05T15:30:00Z", outcome: "cancelled"));

        Assert.Equal(0, await Reminders());

        // Skipped, not marked: reminder_sent_at means «reminded», so resumed before its day the interview is still reminded.
        Assert.Equal(0, await WithDb(db => db.Set<Interview>().CountAsync(i => i.ReminderSentAt != null)));
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status",
            new { status = "open", reason = (string?)null })).StatusCode);
        Assert.Equal(1, await Reminders());
    }

    [Fact]
    public async Task On_a_paused_vacante_scheduling_or_rescheduling_an_interview_emails_nothing()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status",
            new { status = "paused", reason = "Presupuesto" })).StatusCode);
        var before = Factory.Email.To(email).Count;

        // D118 hides the interview from the candidate while the vacante is paused, so no email names it (D119).
        var id = (await Schedule(candidate, "2027-01-13T16:30:00Z")).GetProperty("id").GetGuid();
        await Edit(candidate, id, Body("2027-01-14T18:00:00Z", "Sucursal Norte"));

        Assert.Equal(before, Factory.Email.To(email).Count);
    }

    [Fact]
    public async Task Two_reminder_runs_at_once_send_each_reminder_once()
    {
        await Arrange();
        var emails = new List<string>();
        for (var n = 0; n < 4; n++)
        {
            var email = NewEmail();
            emails.Add(email);
            var (candidate, _) = await Capture(email, await NewOpening($"Puesto {n}"));
            await Schedule(candidate, $"2027-01-05T1{n}:30:00Z");
        }

        var runs = await Task.WhenAll(Reminders(), Reminders());

        Assert.Equal(4, runs.Sum());
        Assert.All(emails, e => Assert.Single(Factory.Email.To(e), m => m.Subject.StartsWith("Mañana", StringComparison.Ordinal)));
        Assert.Equal(0, await Reminders());
    }

    [Fact]
    public async Task A_reminder_whose_send_fails_after_the_claim_is_not_retried()
    {
        await Arrange();
        var email = NewEmail();
        var (candidate, _) = await Capture(email);
        var id = (await Schedule(candidate, "2027-01-05T15:30:00Z")).GetProperty("id").GetGuid();

        Factory.Email.Fail = true;
        try
        {
            Assert.Equal(0, await Reminders());
        }
        finally
        {
            Factory.Email.Fail = false;
        }

        // Best-effort (D119): claimed, logged, and not sent again by the next run.
        Assert.NotNull(await WithDb(db => db.Set<Interview>().Where(i => i.Uid == id).Select(i => i.ReminderSentAt).SingleAsync()));
        Assert.Equal(0, await Reminders());
        Assert.DoesNotContain(Factory.Email.To(email), m => m.Subject.StartsWith("Mañana", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Another_pending_interview_of_the_same_person_within_an_hour_is_a_warning_not_a_refusal()
    {
        await Arrange();
        var (heb, person) = await Capture(NewEmail());
        var logistica = await NewOpening("Cajero");
        var (other, _) = await Capture(null, logistica, person);
        var first = await Schedule(heb, "2027-01-13T16:00:00Z");
        Assert.Equal(JsonValueKind.Null, first.GetProperty("clash").ValueKind);

        // 45 minutes later, on the other application: saved, with the clash named.
        var second = await Schedule(other, "2027-01-13T16:45:00Z", "Bodega Escobedo");
        Assert.NotEqual(Guid.Empty, second.GetProperty("id").GetGuid());
        var clash = second.GetProperty("clash");
        Assert.Equal(new DateTimeOffset(2027, 1, 13, 16, 0, 0, TimeSpan.Zero), clash.GetProperty("scheduledAt").GetDateTimeOffset());
        Assert.Equal(OpeningName, clash.GetProperty("openingName").GetString());
        Assert.Equal(2, await WithDb(db => db.Set<Interview>().CountAsync()));

        // Rescheduled out of the window: no warning. A cancelled or resolved interview never clashes.
        var secondId = second.GetProperty("id").GetGuid();
        Assert.Equal(JsonValueKind.Null, (await Edit(other, secondId, Body("2027-01-13T18:00:00Z"))).GetProperty("clash").ValueKind);
        Assert.Equal(JsonValueKind.Object, (await Edit(other, secondId, Body("2027-01-13T17:00:00Z"))).GetProperty("clash").ValueKind);
        await Edit(heb, first.GetProperty("id").GetGuid(), Body("2027-01-13T16:00:00Z", outcome: "cancelled"));
        Assert.Equal(JsonValueKind.Null, (await Edit(other, secondId, Body("2027-01-13T16:30:00Z"))).GetProperty("clash").ValueKind);
        // The list does not carry the warning.
        Assert.All((await BodyOf(await _admin.GetAsync($"/v1/candidates/{other}/interviews"))).EnumerateArray(),
            i => Assert.Equal(JsonValueKind.Null, i.GetProperty("clash").ValueKind));
    }

    [Fact]
    public async Task A_clash_on_a_vacante_outside_the_callers_scope_names_the_other_recruiter_not_the_vacante()
    {
        // PLAN D124 (amends D120): a recruiter sees the other vacante's name only when she is líder or apoyo there.
        await Arrange();
        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        var paola = await WithDb(db => db.AddUser(UserRole.Recruiter, "Paola Ruiz"));
        var edgar = await WithDb(db => db.AddUser(UserRole.Administrator, "Edgar",
            grants: PermissionModules.All.Select(m => new UserPermission { Module = m })));
        var cajero = await IdOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, laura.Uid, "Cajero")));
        var (heb, person) = await Capture(NewEmail());
        var (mine, _) = await Capture(null, cajero, person);
        await Schedule(heb, "2027-01-13T16:00:00Z");
        await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == heb).ExecuteUpdateAsync(u => u.SetProperty(c => c.RecruiterId, paola.Uid)));

        // The first save creates her interview; the next ones edit it (a second one of hers would be the nearest clash).
        Guid? saved = null;
        async Task<JsonElement> Clash(HttpClient http)
        {
            var response = saved is { } id
                ? await http.PutAsJsonAsync($"/v1/candidates/{mine}/interviews/{id}", Body("2027-01-13T16:30:00Z"))
                : await http.PostAsJsonAsync($"/v1/candidates/{mine}/interviews", Body("2027-01-13T16:30:00Z"));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var body = await BodyOf(response);
            saved = body.GetProperty("id").GetGuid();
            return body.GetProperty("clash");
        }

        var lauraHttp = Client(laura.AuthUid);
        // Out of her scope: the application's recruiter, never the vacante; the same in cover mode.
        foreach (var http in new[] { lauraHttp, Client(edgar.AuthUid, actingFor: laura.Uid.ToString()) })
        {
            var clash = await Clash(http);
            Assert.Equal(new DateTimeOffset(2027, 1, 13, 16, 0, 0, TimeSpan.Zero), clash.GetProperty("scheduledAt").GetDateTimeOffset());
            Assert.Equal(JsonValueKind.Null, clash.GetProperty("openingName").ValueKind);
            Assert.Equal("Paola Ruiz", clash.GetProperty("recruiterName").GetString());
        }

        // No recruiter on the application: that vacante's líder; nobody at all: no name.
        await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == heb).ExecuteUpdateAsync(u => u.SetProperty(c => c.RecruiterId, (Guid?)null)));
        Assert.Equal("Mónica Soto", (await Clash(lauraHttp)).GetProperty("recruiterName").GetString());

        // An Administrador outside cover mode sees every vacante.
        var asAdmin = await Clash(Client(edgar.AuthUid));
        Assert.Equal(OpeningName, asAdmin.GetProperty("openingName").GetString());
        Assert.Equal(JsonValueKind.Null, asAdmin.GetProperty("recruiterName").ValueKind);

        // Once she is apoyo there, the vacante is hers to see.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/recruiters",
            new { userIds = new[] { laura.Uid }, role = "support" })).StatusCode);
        var inScope = await Clash(lauraHttp);
        Assert.Equal(OpeningName, inScope.GetProperty("openingName").GetString());
        Assert.Equal(JsonValueKind.Null, inScope.GetProperty("recruiterName").ValueKind);

        await WithDb(db => db.Set<JobOpeningRecruiter>().Where(r => r.JobOpeningId == _opening)
            .ExecuteDeleteAsync());
        var nobody = await Clash(lauraHttp);
        Assert.Equal(JsonValueKind.Null, nobody.GetProperty("openingName").ValueKind);
        Assert.Equal(JsonValueKind.Null, nobody.GetProperty("recruiterName").ValueKind);
    }

    private static async Task<Guid> IdOf(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await BodyOf(response)).GetProperty("id").GetGuid();
    }
}
