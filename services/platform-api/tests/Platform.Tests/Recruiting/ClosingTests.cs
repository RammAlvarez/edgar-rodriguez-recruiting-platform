using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Catalogs;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// Closing the loop with the candidate (audit §9 #27: E-12; #11: A-9; PLAN D151): a short closing email without the motivo when an
/// application in process ends as No apto or Descartado — the bolsa de talento or the legal retention said — and «Mis documentos»
/// with one checklist per open application, read-only once no process is open.
/// </summary>
public sealed class ClosingTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private Guid _client;
    private Guid _opening;

    private async Task Arrange()
    {
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _client = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _admin = await AsOwner();
        _opening = await Opening("Cajero");
    }

    private async Task<Guid> Opening(string position, Guid? template = null)
    {
        var id = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_client, null, position)))).GetProperty("id").GetGuid();
        if (template is { } t)
            await WithDb(async db =>
            {
                var o = await db.Set<Platform.Recruiting.Openings.JobOpening>().SingleAsync(x => x.Uid == id);
                o.DocumentTemplateId = t;
                await db.SaveChangesAsync();
            });
        return id;
    }

    private async Task<(Guid Candidate, Guid Person, string Email)> Capture(Guid opening, Guid? personId = null)
    {
        var email = $"c-{Guid.NewGuid():N}@example.test";
        var body = personId is { } p
            ? CandidateTests.NewCandidate(opening, personId: p)
            : CandidateTests.NewCandidate(opening, new { firstNames = "Rosa", lastNamePaternal = "Leal", email, isForeign = false });
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", body));
        return (c.GetProperty("id").GetGuid(), c.GetProperty("person").GetProperty("id").GetGuid(), email);
    }

    private async Task<Guid> ReasonId(string kind, string name) =>
        await WithDb(db => db.Set<Reason>().Where(r => r.Kind == (kind == "discarded" ? ReasonKind.Discarded : ReasonKind.NotSuitable)
            && r.NameEs == name).Select(r => r.Uid).SingleAsync());

    private Task<HttpResponseMessage> Move(Guid candidate, string stage, Guid? reasonId = null, string? reason = null, string? hiredAt = null) =>
        _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage, reasonId, reason, hiredAt });

    [Fact]
    public async Task No_apto_sends_a_short_closing_email_without_the_motivo_that_names_the_interview_called_off()
    {
        await Arrange();
        var (candidate, _, email) = await Capture(_opening);
        await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = "2027-01-06T16:00:00Z", interviewerId = (Guid?)null, withClient = true, location = "Sucursal", outcome = "pending", notes = (string?)null });
        var before = Factory.Email.To(email).Count;

        var moved = await BodyOf(await Move(candidate, "not_suitable", await ReasonId("not_suitable", "Sueldo fuera de rango")));
        Assert.Equal(email, moved.GetProperty("emailedTo").GetString());

        var sent = Factory.Email.To(email).Skip(before).ToList();
        var mail = Assert.Single(sent);
        Assert.Equal("Gracias por tu interés: HEB – Cajero", mail.Subject);
        Assert.Contains("En esta ocasión el proceso concluyó", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Tu entrevista del miércoles 6 de enero de 2027 a las 10:00 h quedó cancelada.", mail.Text, StringComparison.Ordinal);
        Assert.Contains("solo el tiempo que exige la ley", mail.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Sueldo", mail.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Sueldo", mail.Html, StringComparison.Ordinal);

        var history = (await BodyOf(await _admin.GetAsync($"/v1/candidates/{candidate}/history"))).EnumerateArray();
        Assert.Contains(history, h => h.GetProperty("text").GetString() == $"Correo a {email}: cierre del proceso");

        // Changing the decision again sends nothing more.
        Assert.Equal(HttpStatusCode.OK, (await Move(candidate, "discarded", await ReasonId("discarded", "No responde"))).StatusCode);
        Assert.Single(Factory.Email.To(email).Skip(before));
    }

    [Fact]
    public async Task With_the_bolsa_de_talento_the_email_says_the_profile_stays()
    {
        await Arrange();
        var (candidate, person, email) = await Capture(_opening);
        await WithDb(db => db.AcceptCandidateNotice(person, talentPool: true));
        await Move(candidate, "discarded", await ReasonId("discarded", "Ya no le interesa"));
        var mail = Factory.Email.To(email)[^1];
        Assert.Contains("conservamos tu perfil para tomarte en cuenta en futuras vacantes", mail.Text, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Never_for_a_hire_an_undone_hire_or_the_hire_elsewhere_motivo()
    {
        await Arrange();
        var (hired, _, email) = await Capture(_opening);
        await Move(hired, "hired", hiredAt: "2027-01-11");
        Assert.DoesNotContain(Factory.Email.To(email), m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal));
        Assert.Equal(HttpStatusCode.OK, (await Move(hired, "discarded", await ReasonId("discarded", "Aceptó otra oferta"))).StatusCode);
        Assert.DoesNotContain(Factory.Email.To(email), m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal));

        var (other, _, otherEmail) = await Capture(_opening);
        await Move(other, "discarded", await ReasonId("discarded", "Contratado en otra vacante"));
        Assert.DoesNotContain(Factory.Email.To(otherEmail), m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Mis_documentos_has_one_checklist_per_open_application_and_none_to_upload_once_closed()
    {
        await Arrange();
        var onlyIne = await WithDb(async db =>
        {
            var ine = await db.Set<DocumentType>().SingleAsync(t => t.Code == "INE");
            var t = new DocumentTemplate { NameEs = "Solo INE", Scope = DocumentTemplateScope.Candidate };
            t.Items.Add(new DocumentTemplateItem { DocumentTypeId = ine.Uid, IsRequired = true });
            db.Add(t);
            await db.SaveChangesAsync();
            return t.Uid;
        });
        var bodega = await Opening("Almacenista", onlyIne);
        var (atHeb, person, email) = await Capture(_opening);
        var (atBodega, _, _) = await Capture(bodega, person);
        var me = AsEmail(email);

        var docs = await BodyOf(await me.GetAsync("/v1/candidate-portal/documents"));
        Assert.True(docs.GetProperty("canUpload").GetBoolean());
        var lists = docs.GetProperty("checklists").EnumerateArray().ToList();
        Assert.Equal(2, lists.Count);
        Assert.Contains(lists, l => l.GetProperty("openingNames")[0].GetString() == "HEB – Almacenista"
            && l.GetProperty("checklist").GetProperty("items").GetArrayLength() == 1);

        await Move(atBodega, "discarded", await ReasonId("discarded", "No responde"));
        await Move(atHeb, "hired", hiredAt: "2027-01-11");
        docs = await BodyOf(await me.GetAsync("/v1/candidate-portal/documents"));
        Assert.False(docs.GetProperty("canUpload").GetBoolean());
        Assert.True(docs.GetProperty("hired").GetBoolean());
        Assert.Equal("HEB – Cajero", Assert.Single(docs.GetProperty("checklists").EnumerateArray()).GetProperty("openingNames")[0].GetString());
    }
}
