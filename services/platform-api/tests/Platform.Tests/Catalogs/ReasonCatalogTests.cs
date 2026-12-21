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
/// The reason catalogs (audit §9 #17, R-8; PLAN D147): «Motivos de No apto», «de Descartado», «de rechazo de documento» and «de No me
/// interesa», seeded, edited in Catálogos (the platform's own rows fixed), and used by the stage dialogs, «Rechazar documento» and
/// the portal.
/// </summary>
public sealed class ReasonCatalogTests(ApiFactory factory) : ApiTest(factory)
{
    private static async Task<List<JsonElement>> ReasonsOf(HttpClient http, string kind) =>
        (await BodyOf(await http.GetAsync("/v1/catalogs"))).GetProperty("reasons").EnumerateArray()
            .Where(r => r.GetProperty("kind").GetString() == kind).ToList();

    private static Guid IdOf(List<JsonElement> reasons, string name) =>
        reasons.Single(r => r.GetProperty("nameEs").GetString() == name).GetProperty("id").GetGuid();

    [Fact]
    public async Task A_new_installation_has_the_four_lists_each_ending_in_Otro()
    {
        var recruiter = await As(UserRole.Recruiter);
        var notSuitable = await ReasonsOf(recruiter, "not_suitable");
        Assert.Equal(["No cumple el perfil", "Documentación incompleta", "No aprobó la entrevista", "Sueldo fuera de rango",
            "Horario o zona no le conviene", "Otro"], notSuitable.Select(r => r.GetProperty("nameEs").GetString()));
        var discarded = (await ReasonsOf(recruiter, "discarded")).Select(r => r.GetProperty("nameEs").GetString()).ToList();
        Assert.Contains("Contratado en otra vacante", discarded);
        Assert.Contains("Vacante cubierta", discarded);
        Assert.Contains("No se presentó a su ingreso", discarded);
        Assert.Equal(6, (await ReasonsOf(recruiter, "document_rejection")).Count);
        Assert.Equal("El perfil no se ajusta", (await ReasonsOf(recruiter, "client_decline"))[0].GetProperty("nameEs").GetString());
        var other = notSuitable.Last();
        Assert.True(other.GetProperty("isOther").GetBoolean());
        Assert.True(other.GetProperty("isSystem").GetBoolean());
        Assert.False(notSuitable[0].GetProperty("isSystem").GetBoolean());
    }

    [Fact]
    public async Task Administrators_add_and_edit_motivos_but_the_platform_rows_keep_their_name_and_stay_active()
    {
        var admin = await AsOwner();
        var created = await admin.PostAsJsonAsync("/v1/catalogs/reasons", new { kind = "not_suitable", nameEs = "Adeudo con el banco de pago", sortOrder = 6 });
        Assert.Equal(HttpStatusCode.OK, created.StatusCode);
        var id = (await BodyOf(created)).GetProperty("id").GetGuid();

        // The same name ignoring case and accents is refused in the same list; another list may have it.
        var duplicate = await admin.PostAsJsonAsync("/v1/catalogs/reasons", new { kind = "not_suitable", nameEs = "ADEUDO con el banco de pagó", sortOrder = 7 });
        Assert.Equal([Reasons.Duplicate], (await ErrorsOf(duplicate))["nameEs"]);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/v1/catalogs/reasons",
            new { kind = "discarded", nameEs = "Adeudo con el banco de pago", sortOrder = 7 })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{id}",
            new { kind = "not_suitable", nameEs = "Adeudo bancario", sortOrder = 6, isActive = false })).StatusCode);

        var other = IdOf(await ReasonsOf(admin, "discarded"), "Contratado en otra vacante");
        Assert.Equal([Reasons.SystemFixed], (await ErrorsOf(await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{other}",
            new { kind = "discarded", nameEs = "Contratado", sortOrder = 5 })))["nameEs"]);
        Assert.Equal([Reasons.SystemFixed], (await ErrorsOf(await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{other}",
            new { kind = "discarded", nameEs = "Contratado en otra vacante", sortOrder = 5, isActive = false })))["nameEs"]);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{other}",
            new { kind = "discarded", nameEs = "Contratado en otra vacante", sortOrder = 1 })).StatusCode);

        Assert.Equal(HttpStatusCode.Forbidden, (await (await As(UserRole.Recruiter)).PostAsJsonAsync("/v1/catalogs/reasons",
            new { kind = "discarded", nameEs = "Otra cosa", sortOrder = 1 })).StatusCode);
    }

    [Fact]
    public async Task No_apto_and_Descartado_take_a_motivo_of_their_list_and_Otro_needs_the_text()
    {
        var admin = await AsOwner();
        var client = await WithDb(db => db.AddClient("HEB"));
        var opening = (await BodyOf(await admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(client.Uid, null, "Cajero"))))
            .GetProperty("id").GetGuid();
        async Task<Guid> Capture(string first) => (await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = first, lastNamePaternal = "Leal", isForeign = false })))).GetProperty("id").GetGuid();
        Task<HttpResponseMessage> Move(Guid id, string stage, Guid? reasonId, string? reason = null) =>
            admin.PostAsJsonAsync($"/v1/candidates/{id}/stage", new { stage, reasonId, reason, hiredAt = (string?)null });
        var notSuitable = await ReasonsOf(admin, "not_suitable");
        var discarded = await ReasonsOf(admin, "discarded");

        var ana = await Capture("Ana");
        var moved = await BodyOf(await Move(ana, "not_suitable", IdOf(notSuitable, "No aprobó la entrevista")));
        Assert.Equal("No aprobó la entrevista", moved.GetProperty("candidate").GetProperty("discardReason").GetString());

        var eva = await Capture("Eva");
        Assert.Equal([Reasons.OtherTextRequired], (await ErrorsOf(await Move(eva, "discarded", IdOf(discarded, "Otro"))))["reason"]);
        // A motivo of the other list, or one deactivated, is refused.
        Assert.Equal([Reasons.NotInList], (await ErrorsOf(await Move(eva, "discarded", IdOf(notSuitable, "No cumple el perfil"))))["reasonId"]);
        var inactive = IdOf(discarded, "Ya no le interesa");
        await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{inactive}", new { kind = "discarded", nameEs = "Ya no le interesa", sortOrder = 3, isActive = false });
        Assert.Equal([Reasons.NotInList], (await ErrorsOf(await Move(eva, "discarded", inactive)))["reasonId"]);
        moved = await BodyOf(await Move(eva, "discarded", IdOf(discarded, "Otro"), "Se mudó de ciudad"));
        Assert.Equal("Otro: Se mudó de ciudad", moved.GetProperty("candidate").GetProperty("discardReason").GetString());

        // A bare text (an older client) is kept as it is.
        var luis = await Capture("Luis");
        moved = await BodyOf(await Move(luis, "discarded", null, "Texto libre"));
        Assert.Equal("Texto libre", moved.GetProperty("candidate").GetProperty("discardReason").GetString());

        // «Motivos de pérdida» groups by the motivo as it was recorded.
        var funnel = await BodyOf(await admin.GetAsync("/v1/recruiting-reports/stage-funnel"));
        var losses = funnel.GetProperty("losses").EnumerateArray().ToDictionary(l => l.GetProperty("outcome").GetString()!);
        Assert.Equal("No aprobó la entrevista", losses["not_suitable"].GetProperty("reasons")[0].GetProperty("reason").GetString());
    }

    [Fact]
    public async Task Rejecting_a_document_takes_a_motivo_and_Otro_sends_the_typed_text_to_the_person()
    {
        var admin = await AsOwner();
        var person = await WithDb(db => db.AddPerson());
        var docs = await WithDb(async db =>
        {
            var ine = await db.Set<DocumentType>().SingleAsync(t => t.Code == "INE");
            var curp = await db.Set<DocumentType>().SingleAsync(t => t.Code == "CURP");
            PersonDocument Doc(Guid type) => new()
            {
                PersonId = person.Uid,
                DocumentTypeId = type,
                Status = DocumentStatus.Delivered,
                StorageKey = $"k/{Guid.NewGuid():N}",
                OriginalFilename = "a.pdf",
                ContentType = "application/pdf",
                SizeBytes = 10,
            };
            var a = Doc(ine.Uid);
            var b = Doc(curp.Uid);
            db.AddRange(a, b);
            await db.SaveChangesAsync();
            return (a.Uid, b.Uid);
        });
        var reasons = await ReasonsOf(admin, "document_rejection");

        var rejected = await admin.PostAsJsonAsync($"/v1/documents/{docs.Item1}/reject",
            new { reasonId = IdOf(reasons, "Ilegible"), seenStatus = "delivered" });
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        Assert.Equal("Ilegible", (await BodyOf(rejected)).GetProperty("rejectionReason").GetString());

        Assert.Equal([Reasons.OtherTextRequired], (await ErrorsOf(await admin.PostAsJsonAsync($"/v1/documents/{docs.Item2}/reject",
            new { reasonId = IdOf(reasons, "Otro"), seenStatus = "delivered" })))["reason"]);
        rejected = await admin.PostAsJsonAsync($"/v1/documents/{docs.Item2}/reject",
            new { reasonId = IdOf(reasons, "Otro"), reason = "Falta la página 2", seenStatus = "delivered" });
        Assert.Equal("Falta la página 2", (await BodyOf(rejected)).GetProperty("rejectionReason").GetString());
    }

    [Fact]
    public async Task The_portal_offers_the_active_No_me_interesa_motivos_and_refuses_others()
    {
        var admin = await AsOwner();
        var client = await WithDb(db => db.AddClient("HEB"));
        var monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var opening = (await BodyOf(await admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(client.Uid, monica.Uid, "Cajero"))))
            .GetProperty("id").GetGuid();
        var gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela", clientId: client.Uid));
        await WithDb(db => db.AcceptClientNotice(gabriela.Uid));
        var portal = Client(gabriela.AuthUid);
        var c = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = "Carlos", lastNamePaternal = "Ramírez", isForeign = false })));
        var candidate = c.GetProperty("id").GetGuid();
        await WithDb(db => db.AcceptCandidateNotice(c.GetProperty("person").GetProperty("id").GetGuid()));
        await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "suitable" });

        var declines = await ReasonsOf(admin, "client_decline");
        var far = IdOf(declines, "Vive lejos o no tiene transporte");
        await admin.PutAsJsonAsync($"/v1/catalogs/reasons/{far}", new { kind = "client_decline", nameEs = "Vive lejos o no tiene transporte", sortOrder = 4, isActive = false });
        await admin.PostAsJsonAsync("/v1/catalogs/reasons", new { kind = "client_decline", nameEs = "No habla inglés", sortOrder = 6 });

        var offered = (await BodyOf(await portal.GetAsync($"/v1/client-portal/openings/{opening}"))).GetProperty("responseReasons")
            .EnumerateArray().Select(r => r.GetString()).ToList();
        Assert.DoesNotContain("Vive lejos o no tiene transporte", offered);
        Assert.Contains("No habla inglés", offered);
        Assert.Equal("Otro", offered[^1]);

        Assert.Equal(HttpStatusCode.BadRequest, (await portal.PostAsJsonAsync($"/v1/client-portal/candidates/{candidate}/response",
            new { kind = "not_interested", reason = "Vive lejos o no tiene transporte" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await portal.PostAsJsonAsync($"/v1/client-portal/candidates/{candidate}/response",
            new { kind = "not_interested", reason = "No habla inglés" })).StatusCode);
    }
}
