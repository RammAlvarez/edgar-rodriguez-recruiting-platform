using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Clients;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// PLAN D142 (audit §9 #16: R-6, R-7): a result only after the interview's time; «Con el cliente» with a contact of that client;
/// «Lugar» from the client's sites; an application that ends (No apto, Descartado, Contratado) — or a vacante that fills — calls
/// off its upcoming interviews and tells the candidate (D119), except the person hired.
/// </summary>
public sealed class InterviewFlowTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private User _monica = null!;
    private Client _heb = null!;
    private Guid _opening;

    private async Task Arrange(int headcount = 3)
    {
        // Monday 4 January 2027, 9:00 in Monterrey.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _heb = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _admin = await AsOwner();
        _opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings",
            OpeningTests.NewOpening(_heb.Uid, _monica.Uid, "Cajero", headcount)))).GetProperty("id").GetGuid();
    }

    private static string NewEmail() => $"cand-{Guid.NewGuid():N}@example.test";

    private async Task<Guid> Capture(string? email = null) =>
        (await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = "Rosa", lastNamePaternal = "Leal", lastNameMaternal = "Garza", isForeign = false, email = email ?? NewEmail() }))))
        .GetProperty("id").GetGuid();

    private static object Body(string at, string outcome = "pending", Guid? interviewer = null, bool withClient = false,
        Guid? contact = null, string? location = "Sucursal Centro") =>
        new { scheduledAt = at, interviewerId = interviewer, location, outcome, notes = (string?)null, withClient, clientContactId = contact };

    private Task<HttpResponseMessage> Schedule(Guid candidate, object body) =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews", body);

    private async Task<Guid> Scheduled(Guid candidate, string at)
    {
        var response = await Schedule(candidate, Body(at));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await BodyOf(response)).GetProperty("id").GetGuid();
    }

    private async Task<JsonElement> Move(Guid candidate, string stage, string? reason = null, string? hiredAt = null)
    {
        var response = await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage, reason, hiredAt });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await BodyOf(response);
    }

    private Task<InterviewOutcome> OutcomeOf(Guid interview) =>
        WithDb(db => db.Set<Interview>().Where(i => i.Uid == interview).Select(i => i.Outcome).SingleAsync());

    [Fact]
    public async Task A_result_is_refused_before_the_interviews_time_and_accepted_after_it()
    {
        await Arrange();
        var candidate = await Capture();
        // Tuesday 5 January, 10:00 in Monterrey.
        var id = await Scheduled(candidate, "2027-01-05T16:00:00Z");

        foreach (var outcome in new[] { "attended", "no_show" })
        {
            var early = await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/interviews/{id}", Body("2027-01-05T16:00:00Z", outcome));
            Assert.Equal(HttpStatusCode.BadRequest, early.StatusCode);
            Assert.Equal(["El resultado se registra después de la hora de la entrevista."], (await ErrorsOf(early))["outcome"]);
        }
        // Recorded after the fact on creation is refused for a future date too; cancelling is always possible.
        Assert.Equal(HttpStatusCode.BadRequest, (await Schedule(candidate, Body("2027-01-06T16:00:00Z", "no_show"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Schedule(candidate, Body("2027-01-06T16:00:00Z", "cancelled"))).StatusCode);

        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 5, 10, 30, 0));
        var late = await _admin.PutAsJsonAsync($"/v1/candidates/{candidate}/interviews/{id}", Body("2027-01-05T16:00:00Z", "no_show"));
        Assert.Equal(HttpStatusCode.OK, late.StatusCode);
        Assert.Equal(InterviewOutcome.NoShow, await OutcomeOf(id));
    }

    [Fact]
    public async Task With_the_client_takes_a_contact_of_that_client_only_and_no_team_interviewer()
    {
        await Arrange();
        var candidate = await Capture();
        var gabriela = await WithDb(async db =>
        {
            var c = new ClientContact { ClientId = _heb.Uid, FullName = "Gabriela Villarreal", JobTitle = "Gerente de tienda" };
            db.Add(c);
            await db.SaveChangesAsync();
            return c;
        });
        var other = await WithDb(async db =>
        {
            var client = await db.AddClient("SORIANA");
            var c = new ClientContact { ClientId = client.Uid, FullName = "Otro Contacto" };
            db.Add(c);
            await db.SaveChangesAsync();
            return c;
        });

        var saved = await Schedule(candidate, Body("2027-01-05T16:00:00Z", withClient: true, contact: gabriela.Uid));
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var dto = await BodyOf(saved);
        Assert.True(dto.GetProperty("withClient").GetBoolean());
        Assert.Equal("Gabriela Villarreal", dto.GetProperty("clientContactName").GetString());
        Assert.Equal(JsonValueKind.Null, dto.GetProperty("interviewerId").ValueKind);
        var listed = Assert.Single((await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}/interviews"))).EnumerateArray());
        Assert.Equal("Gabriela Villarreal", listed.GetProperty("clientContactName").GetString());

        // «Con el cliente» with nobody named is fine; a contact of another client, or a team member as well, is not.
        Assert.Equal(HttpStatusCode.OK, (await Schedule(candidate, Body("2027-01-06T16:00:00Z", withClient: true))).StatusCode);
        Assert.Equal(["Elige un contacto de este cliente."], (await ErrorsOf(await Schedule(candidate,
            Body("2027-01-07T16:00:00Z", withClient: true, contact: other.Uid))))["clientContactId"]);
        Assert.Equal(["Elige a alguien del equipo o «Con el cliente», no ambos."], (await ErrorsOf(await Schedule(candidate,
            Body("2027-01-07T16:00:00Z", interviewer: _monica.Uid, withClient: true))))["interviewerId"]);

        // A contact sent without «Con el cliente» is not kept.
        var team = await BodyOf(await Schedule(candidate, Body("2027-01-08T16:00:00Z", interviewer: _monica.Uid, contact: gabriela.Uid)));
        Assert.Equal(JsonValueKind.Null, team.GetProperty("clientContactId").ValueKind);
        Assert.Equal("Mónica Soto", team.GetProperty("interviewerName").GetString());
    }

    [Fact]
    public async Task The_interview_options_are_the_vacante_clients_active_sites_and_contacts_in_the_callers_scope()
    {
        await Arrange();
        var candidate = await Capture();
        await WithDb(async db =>
        {
            db.Add(new ClientSite
            {
                ClientId = _heb.Uid,
                Name = "HEB Monterrey Centro",
                Street = "Av. Juárez",
                ExtNumber = "100",
                Neighborhood = "Centro",
                PostalCode = "64000",
                Municipality = "Monterrey",
            });
            db.Add(new ClientSite { ClientId = _heb.Uid, Name = "HEB Cerrada", IsActive = false });
            db.Add(new ClientContact { ClientId = _heb.Uid, FullName = "Gabriela Villarreal", IsPrimary = true });
            await db.SaveChangesAsync();
        });

        var monica = Client(_monica.AuthUid);
        var options = await BodyOf(await monica.GetAsync($"/v1/candidates/{candidate}/interview-options"));
        Assert.Equal("HEB", options.GetProperty("clientName").GetString());
        var site = Assert.Single(options.GetProperty("sites").EnumerateArray());
        Assert.Equal("HEB Monterrey Centro · Av. Juárez 100, Centro, CP 64000, Monterrey", site.GetProperty("label").GetString());
        Assert.Equal("Gabriela Villarreal", Assert.Single(options.GetProperty("contacts").EnumerateArray()).GetProperty("fullName").GetString());

        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        Assert.Equal(HttpStatusCode.NotFound, (await Client(laura.AuthUid).GetAsync($"/v1/candidates/{candidate}/interview-options")).StatusCode);
    }

    [Fact]
    public async Task No_apto_or_Descartado_call_off_the_upcoming_interviews_and_tell_the_candidate_in_the_closing_note_but_keep_past_ones()
    {
        await Arrange();
        foreach (var stage in new[] { "not_suitable", "discarded" })
        {
            var email = NewEmail();
            var candidate = await Capture(email);
            var past = await WithDb(async db =>
            {
                var i = new Interview { CandidateId = candidate, ScheduledAt = Factory.Clock.UtcNow.AddDays(-1) };
                db.Add(i);
                await db.SaveChangesAsync();
                return i.Uid;
            });
            var upcoming = await Scheduled(candidate, "2027-01-06T16:00:00Z");

            var result = await Move(candidate, stage, "No cumple el horario");

            Assert.Equal(1, result.GetProperty("interviewsCancelled").GetInt32());
            Assert.Equal(InterviewOutcome.Cancelled, await OutcomeOf(upcoming));
            Assert.Equal(InterviewOutcome.Pending, await OutcomeOf(past));
            // PLAN D151: the closing note names the interview called off; no separate cancellation email.
            Assert.DoesNotContain(Factory.Email.To(email), m => m.Subject.StartsWith("Se canceló", StringComparison.Ordinal));
            Assert.Contains("quedó cancelada", Assert.Single(Factory.Email.To(email), m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal)).Text,
                StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task The_hire_calls_off_its_own_interviews_quietly_and_filling_the_vacante_calls_off_the_others()
    {
        await Arrange(headcount: 1);
        var hiredEmail = NewEmail();
        var hired = await Capture(hiredEmail);
        var otherEmail = NewEmail();
        var other = await Capture(otherEmail);
        var own = await Scheduled(hired, "2027-01-06T16:00:00Z");
        var theirs = await Scheduled(other, "2027-01-07T16:00:00Z");
        await Move(hired, "suitable");

        var result = await Move(hired, "hired", hiredAt: "2027-01-11");

        Assert.Equal("filled", result.GetProperty("openingStatus").GetString());
        Assert.Equal(1, result.GetProperty("interviewsCancelled").GetInt32());
        Assert.Equal(InterviewOutcome.Cancelled, await OutcomeOf(own));
        Assert.Equal(InterviewOutcome.Cancelled, await OutcomeOf(theirs));
        Assert.DoesNotContain(Factory.Email.To(hiredEmail), m => m.Subject.StartsWith("Se canceló", StringComparison.Ordinal));
        Assert.Single(Factory.Email.To(otherEmail), m => m.Subject.StartsWith("Se canceló", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Other_stages_leave_the_interviews_alone()
    {
        await Arrange();
        var candidate = await Capture();
        var upcoming = await Scheduled(candidate, "2027-01-06T16:00:00Z");

        foreach (var stage in new[] { "contacted", "interview", "suitable" })
            Assert.Equal(0, (await Move(candidate, stage)).GetProperty("interviewsCancelled").GetInt32());

        Assert.Equal(InterviewOutcome.Pending, await OutcomeOf(upcoming));
    }
}
