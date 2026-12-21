using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// Attribution and metrics (audit §9 #23: R-12, R-16, A-16; PLAN D149): an application nobody owns counts for the vacante's líder,
/// «Capturados» vs «Presentados (Apto)» (ever reached Apto) with conversion over the presentados, and time-to-hire ending at the
/// move to Contratado with the fecha de ingreso as a separate figure.
/// </summary>
public sealed class AttributionTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private Guid _client;
    private DateOnly _today;

    private async Task Arrange()
    {
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _today = new DateOnly(2027, 1, 4);
        _client = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _admin = await AsOwner();
    }

    private async Task<Guid> Opening(Guid? lead)
    {
        var response = await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_client, lead, "Cajero", 3, "2027-01-01"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await BodyOf(response)).GetProperty("id").GetGuid();
    }

    private async Task<Guid> Capture(Guid opening, string first) =>
        (await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = first, lastNamePaternal = "Garza", isForeign = false })))).GetProperty("id").GetGuid();

    private async Task Move(Guid candidate, string stage, string? reason = null, string? hiredAt = null) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage, reason, hiredAt })).StatusCode);

    [Fact]
    public async Task An_application_captured_with_no_lider_goes_to_the_lider_named_later()
    {
        await Arrange();
        var monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var opening = await Opening(null);
        var ana = await Capture(opening, "Ana");
        Assert.Null(await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == ana).Select(c => c.RecruiterId).SingleAsync()));

        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{opening}/recruiters",
            new { userIds = new[] { monica.Uid }, role = "lead" })).StatusCode);
        Assert.Equal(monica.Uid, await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == ana).Select(c => c.RecruiterId).SingleAsync()));

        var cards = (await BodyOf(await _admin.GetAsync("/v1/recruiters"))).EnumerateArray();
        var card = cards.Single(r => r.GetProperty("id").GetGuid() == monica.Uid);
        Assert.Equal(1, card.GetProperty("candidatesCaptured").GetInt32());
        Assert.Equal(0, card.GetProperty("candidatesPresented").GetInt32());
    }

    [Fact]
    public async Task Presentados_are_those_that_ever_reached_Apto_and_time_to_hire_ends_at_the_move()
    {
        await Arrange();
        var monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var opening = await Opening(monica.Uid);
        var ana = await Capture(opening, "Ana");
        var beto = await Capture(opening, "Beto");
        await Capture(opening, "Carla");
        // Beto was Apto and then the client chose someone else: still «presentado».
        await Move(beto, "suitable");
        await Move(beto, "discarded", "El cliente no lo eligió");

        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 9, 9, 0, 0));
        await Move(ana, "hired", hiredAt: "2027-01-18");

        var detail = await BodyOf(await _admin.GetAsync($"/v1/candidates/{ana}"));
        Assert.Equal("2027-01-09", detail.GetProperty("hireDecidedOn").GetString());
        Assert.Equal(5, detail.GetProperty("daysInProcess").GetInt32()); // 4 → 9 January, not → the 18th

        var card = (await BodyOf(await _admin.GetAsync("/v1/recruiters"))).EnumerateArray().Single(r => r.GetProperty("id").GetGuid() == monica.Uid);
        Assert.Equal((3, 2, 1), (card.GetProperty("candidatesCaptured").GetInt32(), card.GetProperty("candidatesPresented").GetInt32(),
            card.GetProperty("candidatesHired").GetInt32()));

        var range = $"from={_today.AddDays(-30).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}&to=2027-01-31";
        var facebook = (await BodyOf(await _admin.GetAsync($"/v1/recruiting-reports/sources?{range}"))).GetProperty("sources").EnumerateArray()
            .Single(s => s.GetProperty("source").GetString() == "facebook");
        Assert.Equal((3, 2, 1), (facebook.GetProperty("candidates").GetInt32(), facebook.GetProperty("presented").GetInt32(),
            facebook.GetProperty("hired").GetInt32()));
        decimal Dec(string name) => decimal.Parse(facebook.GetProperty(name).ToString(), CultureInfo.InvariantCulture);
        Assert.Equal(0.5m, Dec("conversion"));
        Assert.Equal(5m, Dec("avgDaysToHire"));
        Assert.Equal(14m, Dec("avgDaysToStart"));

        // Undoing the hire clears the day of the decision.
        await Move(ana, "suitable", "Se equivocó de candidato");
        Assert.Null(await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == ana).Select(c => c.HireDecidedOn).SingleAsync()));
    }
}
