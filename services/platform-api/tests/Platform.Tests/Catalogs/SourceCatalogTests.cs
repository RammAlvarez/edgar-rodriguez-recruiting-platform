using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Catalogs;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Tests.Recruiting;
using Platform.Tests.Support;

namespace Platform.Tests.Catalogs;

/// <summary>
/// «Fuentes de reclutamiento» (UX inspection R7, PLAN D153): a catalog the Administrador edits, «Referido» and «Otro» the platform's
/// own; a capture names a row (and «Otro» what it was), an import may still send a text or a former code.
/// </summary>
public sealed class SourceCatalogTests(ApiFactory factory) : ApiTest(factory)
{
    private static async Task<List<JsonElement>> SourcesOf(HttpClient http) =>
        (await BodyOf(await http.GetAsync("/v1/catalogs"))).GetProperty("sources").EnumerateArray().ToList();

    private static Guid IdOf(List<JsonElement> sources, string name) =>
        sources.Single(r => r.GetProperty("nameEs").GetString() == name).GetProperty("id").GetGuid();

    private async Task<(HttpClient Admin, Guid Opening)> Arrange()
    {
        var heb = await WithDb(db => db.AddClient("HEB"));
        var monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var admin = await AsOwner();
        var opening = (await BodyOf(await admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, monica.Uid))))
            .GetProperty("id").GetGuid();
        return (admin, opening);
    }

    private static object Capture(Guid opening, Guid? sourceId, string? source = null, string? detail = null, string? referredBy = null) => new
    {
        // A new person each time (no CURP, so captures never clash).
        person = new { firstNames = $"Ana {Guid.NewGuid():N}"[..20], lastNamePaternal = "López", isForeign = false },
        jobOpeningId = opening,
        source,
        sourceId,
        sourceDetail = detail,
        referredBy,
        offeredSalary = (string?)null,
        comments = (string?)null,
        capturedAt = (string?)null,
    };

    [Fact]
    public async Task A_new_installation_offers_the_usual_fuentes_with_Otro_last()
    {
        var recruiter = await As(UserRole.Recruiter);
        var sources = await SourcesOf(recruiter);
        Assert.Equal(["Facebook", "LinkedIn", "WhatsApp", "Referido", "Bolsa de trabajo", "Indeed / OCC (en línea)", "Volanteo",
            "Feria de empleo", "Llegó a la oficina", "Otro"], sources.Select(s => s.GetProperty("nameEs").GetString()));
        Assert.True(sources.Single(s => s.GetProperty("nameEs").GetString() == "Referido").GetProperty("isReferral").GetBoolean());
        var other = sources.Last();
        Assert.True(other.GetProperty("isOther").GetBoolean());
        Assert.True(other.GetProperty("isSystem").GetBoolean());
        Assert.False(sources[0].GetProperty("isSystem").GetBoolean());
    }

    [Fact]
    public async Task A_capture_stores_the_fuentes_name_and_Otro_asks_what_it_was()
    {
        var (admin, opening) = await Arrange();
        var sources = await SourcesOf(admin);

        var flyer = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, IdOf(sources, "Volanteo"))));
        Assert.Equal("Volanteo", flyer.GetProperty("source").GetString());
        Assert.Equal("Volanteo", flyer.GetProperty("person").GetProperty("source").GetString());

        var noText = await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, IdOf(sources, "Otro")));
        Assert.Equal([RecruitingSources.OtherTextRequired], (await ErrorsOf(noText))["sourceDetail"]);
        var radio = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, IdOf(sources, "Otro"), detail: "Anuncio en la radio")));
        Assert.Equal("Otro", radio.GetProperty("source").GetString());
        Assert.Equal("Anuncio en la radio", radio.GetProperty("sourceDetail").GetString());

        var referred = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates",
            Capture(opening, IdOf(sources, "Referido"), referredBy: "Pedro Gómez")));
        Assert.Equal("Pedro Gómez", referred.GetProperty("referredBy").GetString());

        var none = await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, null));
        Assert.Equal([RecruitingSources.Required], (await ErrorsOf(none))["sourceId"]);
    }

    [Fact]
    public async Task An_import_may_send_a_former_code_or_a_text()
    {
        var (admin, opening) = await Arrange();
        var legacy = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, null, source: "job_board")));
        Assert.Equal("Bolsa de trabajo", legacy.GetProperty("source").GetString());
        // Review round 1: a catalog name in another case is the row (and «referido» keeps «Referido por»).
        var lower = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, null, source: "referido ", referredBy: "Pedro")));
        Assert.Equal("Referido", lower.GetProperty("source").GetString());
        Assert.Equal("Pedro", lower.GetProperty("referredBy").GetString());
        var text = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, null, source: "Periódico El Norte")));
        Assert.Equal("Periódico El Norte", text.GetProperty("source").GetString());
    }

    [Fact]
    public async Task Administrators_add_and_deactivate_fuentes_and_a_deactivated_one_is_refused_but_kept_where_it_was_used()
    {
        var (admin, opening) = await Arrange();
        var created = await admin.PostAsJsonAsync("/v1/catalogs/sources", new { nameEs = "Radio", sortOrder = 10 });
        Assert.Equal(HttpStatusCode.OK, created.StatusCode);
        var radio = (await BodyOf(created)).GetProperty("id").GetGuid();
        Assert.Equal([RecruitingSources.Duplicate], (await ErrorsOf(await admin.PostAsJsonAsync("/v1/catalogs/sources",
            new { nameEs = "RADIO", sortOrder = 11 })))["nameEs"]);

        var candidate = (await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, radio)))).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/v1/catalogs/sources/{radio}",
            new { nameEs = "Radio", sortOrder = 10, isActive = false })).StatusCode);

        var refused = await admin.PostAsJsonAsync("/v1/candidates", Capture(opening, radio));
        Assert.Equal([RecruitingSources.NotInList], (await ErrorsOf(refused))["sourceId"]);
        // An edit without a fuente keeps the one recorded.
        var edited = await BodyOf(await admin.PutAsJsonAsync($"/v1/candidates/{candidate}",
            new { offeredSalary = "9000.00", comments = (string?)null }));
        Assert.Equal("Radio", edited.GetProperty("source").GetString());

        // «Otro» and «Referido» keep their name and stay active.
        var other = IdOf(await SourcesOf(admin), "Otro");
        Assert.Equal([RecruitingSources.SystemFixed], (await ErrorsOf(await admin.PutAsJsonAsync($"/v1/catalogs/sources/{other}",
            new { nameEs = "Otra", sortOrder = 99 })))["nameEs"]);
        Assert.Equal([RecruitingSources.SystemFixed], (await ErrorsOf(await admin.PutAsJsonAsync($"/v1/catalogs/sources/{other}",
            new { nameEs = "Otro", sortOrder = 99, isActive = false })))["nameEs"]);
    }

    [Fact]
    public async Task Recruiters_cannot_edit_the_catalog()
    {
        var recruiter = await As(UserRole.Recruiter);
        Assert.Equal(HttpStatusCode.Forbidden, (await recruiter.PostAsJsonAsync("/v1/catalogs/sources", new { nameEs = "Radio", sortOrder = 10 })).StatusCode);
    }

    [Fact]
    public async Task The_fuente_columns_hold_the_names_after_the_migration()
    {
        await Arrange();
        Assert.Equal(10, await WithDb(db => db.Set<RecruitingSource>().CountAsync()));
        // The enum type is gone: the column takes any name.
        var person = await WithDb(async db =>
        {
            var p = new Person { FirstNames = "ANA", LastNamePaternal = "LÓPEZ", Source = "Feria de empleo" };
            db.Add(p);
            await db.SaveChangesAsync();
            return p.Uid;
        });
        Assert.Equal("Feria de empleo", await WithDb(db => db.Set<Person>().Where(p => p.Uid == person).Select(p => p.Source).SingleAsync()));
    }
}
