using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Npgsql;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Tests.Recruiting;
using Platform.Tests.Support;

namespace Platform.Tests.People;

/// <summary>
/// PLAN D121 (audit E-2): the person record carries its row version; the recruiter's «Datos personales», Personal's panel and
/// the candidate's «Mi perfil» send back the one they loaded, and a stale one answers 409 without touching the row.
/// </summary>
public sealed class PersonVersionTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private string _email = null!;
    private Guid _person;

    private async Task Arrange()
    {
        var heb = await WithDb(db => db.AddClient("HEB"));
        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        _admin = await AsOwner();
        var opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, laura.Uid))))
            .GetProperty("id").GetGuid();
        _email = $"cand-{Guid.NewGuid():N}@example.test";
        var candidate = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening, new
        {
            firstNames = "Diana",
            lastNamePaternal = "Leal",
            lastNameMaternal = "Garza",
            isForeign = false,
            email = _email,
        })));
        _person = candidate.GetProperty("person").GetProperty("id").GetGuid();
    }

    /// <summary>The staff panel's whole-record body, built from what it loaded.</summary>
    private static object StaffBody(JsonElement p, string? rfc = null, string? nss = null, string? street = null) => new
    {
        firstNames = p.GetProperty("firstNames").GetString(),
        lastNamePaternal = p.GetProperty("lastNamePaternal").GetString(),
        lastNameMaternal = p.GetProperty("lastNameMaternal").GetString(),
        isForeign = false,
        email = p.GetProperty("email").GetString(),
        rfc = rfc ?? p.GetProperty("rfc").GetString(),
        nss = nss ?? p.GetProperty("nss").GetString(),
        street = street ?? p.GetProperty("street").GetString(),
        version = p.GetProperty("version").GetUInt32(),
    };

    private Task<Person> Stored() => WithDb(db => db.Set<Person>().AsNoTracking().SingleAsync(p => p.Uid == _person));

    [Fact]
    public async Task A_stale_staff_edit_answers_409_and_changes_nothing_while_a_fresh_one_saves()
    {
        await Arrange();
        var loaded = await BodyOf(await _admin.GetAsync($"/v1/people/{_person}"));
        Assert.True(loaded.GetProperty("version").GetUInt32() > 0);

        // The candidate saves «Mi perfil» meanwhile.
        var me = AsEmail(_email);
        var profile = await BodyOf(await me.GetAsync("/v1/candidate-portal/profile"));
        Assert.Equal(loaded.GetProperty("version").GetUInt32(), profile.GetProperty("version").GetUInt32());
        var saved = await me.PutAsJsonAsync("/v1/candidate-portal/profile", new
        {
            firstNames = "Diana",
            lastNamePaternal = "Leal",
            lastNameMaternal = "Garza",
            nss = "12345678901",
            street = "Av. Sendero",
            version = profile.GetProperty("version").GetUInt32(),
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var newer = (await BodyOf(saved)).GetProperty("version").GetUInt32();
        Assert.NotEqual(profile.GetProperty("version").GetUInt32(), newer);

        // The recruiter's panel, opened before, saves an RFC from the old form.
        var stale = await _admin.PutAsJsonAsync($"/v1/people/{_person}", StaffBody(loaded, rfc: "LEGD900101AB1"));
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal(ApiResults.StaleMessage, await DetailOf(stale));
        Assert.Equal(ApiResults.StaleType, (await BodyOf(stale)).GetProperty("type").GetString());
        Assert.Contains("people", stale.Headers.GetValues("X-Invalidates").Single(), StringComparison.Ordinal);
        var after = await Stored();
        Assert.Equal("12345678901", after.Nss);
        Assert.Equal("Av. Sendero", after.Street);
        Assert.Null(after.Rfc);
        Assert.Equal(newer, after.Version);

        // Reloaded, the same edit goes through and keeps the candidate's data.
        var fresh = await BodyOf(await _admin.GetAsync($"/v1/people/{_person}"));
        var ok = await _admin.PutAsJsonAsync($"/v1/people/{_person}", StaffBody(fresh, rfc: "LEGD900101AB1"));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.NotEqual(newer, (await BodyOf(ok)).GetProperty("version").GetUInt32());
        after = await Stored();
        Assert.Equal("LEGD900101AB1", after.Rfc);
        Assert.Equal("12345678901", after.Nss);
        Assert.Equal("Av. Sendero", after.Street);
    }

    [Fact]
    public async Task A_stale_mi_perfil_answers_409_and_changes_nothing()
    {
        await Arrange();
        var me = AsEmail(_email);
        var profile = await BodyOf(await me.GetAsync("/v1/candidate-portal/profile"));

        var loaded = await BodyOf(await _admin.GetAsync($"/v1/people/{_person}"));
        Assert.Equal(HttpStatusCode.OK,
            (await _admin.PutAsJsonAsync($"/v1/people/{_person}", StaffBody(loaded, rfc: "LEGD900101AB1"))).StatusCode);

        var stale = await me.PutAsJsonAsync("/v1/candidate-portal/profile", new
        {
            firstNames = "Diana",
            lastNamePaternal = "Leal",
            nss = "12345678901",
            version = profile.GetProperty("version").GetUInt32(),
        });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal(ApiResults.StaleMessage, await DetailOf(stale));
        var after = await Stored();
        Assert.Equal("LEGD900101AB1", after.Rfc);
        Assert.Null(after.Nss);
        Assert.Equal("GARZA", after.LastNameMaternal);
    }

    [Fact]
    public async Task An_edit_without_a_version_is_refused_with_400()
    {
        await Arrange();
        var loaded = await BodyOf(await _admin.GetAsync($"/v1/people/{_person}"));
        var body = new { firstNames = "Diana", lastNamePaternal = "Leal", isForeign = false, rfc = "LEGD900101AB1" };

        var staff = await _admin.PutAsJsonAsync($"/v1/people/{_person}", body);
        Assert.Equal([PeopleEndpoints.VersionRequired], (await ErrorsOf(staff))["version"]);
        var mine = await AsEmail(_email).PutAsJsonAsync("/v1/candidate-portal/profile", body);
        Assert.Equal([PeopleEndpoints.VersionRequired], (await ErrorsOf(mine))["version"]);
        Assert.Null((await Stored()).Rfc);
        Assert.Equal(loaded.GetProperty("version").GetUInt32(), (await Stored()).Version);
    }

    [Fact]
    public void A_concurrency_exception_from_any_route_is_mapped_to_409()
    {
        var services = new ServiceCollection().AddPlatformProblemDetails().BuildServiceProvider();
        var selector = services.GetRequiredService<IOptions<ExceptionHandlerOptions>>().Value.StatusCodeSelector!;
        Assert.Equal(StatusCodes.Status409Conflict, selector(new DbUpdateConcurrencyException()));
        // A deadlock (raw SQL throws it as is) or a serialization failure (a save wraps it): «Alguien más hizo un cambio…».
        Assert.Equal(StatusCodes.Status409Conflict, selector(new PostgresException("deadlock detected", "ERROR", "ERROR", "40P01")));
        Assert.Equal(StatusCodes.Status409Conflict,
            selector(new DbUpdateException("save", new PostgresException("could not serialize", "ERROR", "ERROR", "40001"))));
        Assert.Equal(StatusCodes.Status500InternalServerError,
            selector(new PostgresException("syntax error", "ERROR", "ERROR", "42601")));
        Assert.Equal(StatusCodes.Status500InternalServerError, selector(new InvalidOperationException()));
    }

    [Fact]
    public async Task A_save_that_loses_the_race_after_the_check_fails_on_the_xmin_token()
    {
        await Arrange();
        // Two contexts load the same version; the second save fails on the token, which the API maps centrally.
        await WithDb(async first =>
        {
            var a = await first.Set<Person>().SingleAsync(p => p.Uid == _person);
            await WithDb(async second =>
            {
                var b = await second.Set<Person>().SingleAsync(p => p.Uid == _person);
                b.Nss = "12345678901";
                await second.SaveChangesAsync();
            });
            a.Rfc = "LEGD900101AB1";
            await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => first.SaveChangesAsync());
        });
        Assert.Null((await Stored()).Rfc);
    }
}
