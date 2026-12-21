using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Clients;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// The client is told (audit §9 #14: R-10, C-2, C-7; PLAN D146): the <c>client-digest</c> job — at most one email a day per
/// Cliente user, only with news of their visible vacantes, respecting the opt-out, inactive users and clients and the privacy gate
/// (D128, D129) —, the portal's «nuevos» badges since the last visit, and the staff toast «Enviado a …».
/// </summary>
public sealed class ClientDigestTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private HttpClient _heb = null!;
    private User _gabriela = null!;
    private Client _hebClient = null!;
    private User _monica = null!;
    private Guid _opening;

    // Monday 4 January 2027, 9:00 in Monterrey.
    private static readonly DateTime Monday = new(2027, 1, 4, 9, 0, 0);

    private async Task Arrange()
    {
        Factory.Clock.SetMonterrey(Monday);
        _hebClient = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _admin = await AsOwner();
        _opening = await Opening("Cajero");
        _gabriela = await ClientUser("Gabriela Ruiz");
        _heb = Client(_gabriela.AuthUid);
    }

    private async Task<Guid> Opening(string position, bool visible = true)
    {
        var body = JsonSerializer.SerializeToNode(OpeningTests.NewOpening(_hebClient.Uid, _monica.Uid, position))!.AsObject();
        body["visibleToClient"] = visible;
        return (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", body))).GetProperty("id").GetGuid();
    }

    private async Task<User> ClientUser(string name, bool accepted = true, bool active = true)
    {
        var user = await WithDb(db => db.AddUser(UserRole.Client, name, active: active, clientId: _hebClient.Uid));
        if (accepted)
            await WithDb(db => db.AcceptClientNotice(user.Uid));
        return user;
    }

    private async Task<Guid> Capture(string first, bool consent = true, Guid? opening = null)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening ?? _opening,
            new { firstNames = first, lastNamePaternal = "Ramírez", lastNameMaternal = "Soto", isForeign = false })));
        if (consent)
            await WithDb(db => db.AcceptCandidateNotice(c.GetProperty("person").GetProperty("id").GetGuid(), at: DateTimeOffset.UnixEpoch));
        return c.GetProperty("id").GetGuid();
    }

    private async Task Move(Guid candidate, string stage, string? hiredAt = null) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage, reason = (string?)null, hiredAt })).StatusCode);

    private async Task<int> RunDigest()
    {
        var http = Client();
        http.DefaultRequestHeaders.Add(InternalEndpoints.SecretHeader, ApiFactory.InternalSecret);
        var response = await http.PostAsync("/internal/jobs/client-digest", null);
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await BodyOf(response)).GetProperty("emailsSent").GetInt32();
    }

    private void At(DateTime monterrey) => Factory.Clock.SetMonterrey(monterrey);

    [Fact]
    public async Task One_email_a_day_with_the_presented_candidates_replies_hires_and_status_and_nothing_without_news()
    {
        await Arrange();
        var carlos = await Capture("Carlos");
        var ana = await Capture("Ana");
        var hidden = await Capture("Beto", consent: false);
        At(Monday.AddHours(1));
        await Move(carlos, "suitable");
        await Move(hidden, "suitable");
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Carlos puede el lunes", visibleToClient = true });
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Nota del equipo", visibleToClient = false });
        await Move(ana, "suitable");
        await Move(ana, "hired", hiredAt: "2027-01-11");

        At(Monday.AddDays(1));
        Assert.True(await RunDigest() >= 1);
        var mail = Assert.Single(Factory.Email.To(_gabriela.Email));
        Assert.Equal("Novedades en tu vacante Cajero", mail.Subject);
        Assert.Contains("2 candidatos nuevos presentados: Ana Ramírez Soto, Carlos Ramírez Soto", mail.Text, StringComparison.Ordinal);
        Assert.Contains("1 mensaje nuevo del equipo en Comentarios", mail.Text, StringComparison.Ordinal);
        Assert.Contains("Contratado: Ana Ramírez Soto, ingresa el 11/01/2027", mail.Text, StringComparison.Ordinal);
        Assert.Contains($"/vacantes/{_opening}", mail.Text, StringComparison.Ordinal);
        // Never the candidate without the transfer consent, the internal note or the message itself.
        Assert.DoesNotContain("Beto", mail.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Nota del equipo", mail.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Carlos puede el lunes", mail.Html, StringComparison.Ordinal);

        // A second run the same day sends nothing, even with news.
        At(Monday.AddDays(1).AddHours(2));
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Otra cosa", visibleToClient = true });
        await RunDigest();
        Assert.Single(Factory.Email.To(_gabriela.Email));

        // The next day: only what is new since the last window.
        At(Monday.AddDays(2));
        await RunDigest();
        Assert.Equal(2, Factory.Email.To(_gabriela.Email).Count);
        var second = Factory.Email.To(_gabriela.Email)[^1];
        Assert.Contains("1 mensaje nuevo del equipo", second.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("presentados", second.Text, StringComparison.Ordinal);

        // A day without news: no email.
        At(Monday.AddDays(3));
        await RunDigest();
        Assert.Equal(2, Factory.Email.To(_gabriela.Email).Count);
    }

    [Fact]
    public async Task A_pause_or_a_cancellation_is_told_with_its_motivo_while_it_lasts()
    {
        await Arrange();
        var reopened = await Opening("Almacenista");
        At(Monday.AddHours(1));
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status", new { status = "paused", reason = "Cambio de turno" });
        await _admin.PostAsJsonAsync($"/v1/openings/{reopened}/status", new { status = "paused", reason = "Revisión" });
        await _admin.PostAsJsonAsync($"/v1/openings/{reopened}/status", new { status = "open", reason = (string?)null });

        At(Monday.AddDays(1));
        await RunDigest();
        var mail = Assert.Single(Factory.Email.To(_gabriela.Email));
        Assert.Contains("La vacante está en pausa. Motivo: Cambio de turno", mail.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Almacenista", mail.Text, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_opt_out_inactive_users_and_clients_the_aviso_and_hidden_vacantes_are_respected()
    {
        await Arrange();
        var optedOut = await ClientUser("Sin resumen");
        var inactive = await ClientUser("Inactiva", active: false);
        var notAccepted = await ClientUser("Sin aviso", accepted: false);
        Assert.Equal(HttpStatusCode.OK, (await Client(optedOut.AuthUid).PutAsJsonAsync("/v1/client-portal/preferences", new { dailyDigest = false })).StatusCode);
        var hiddenOpening = await Opening("Oculta", visible: false);
        var inHidden = await Capture("Hilda", opening: hiddenOpening);
        var carlos = await Capture("Carlos");
        At(Monday.AddHours(1));
        await Move(inHidden, "suitable");
        await Move(carlos, "suitable");

        At(Monday.AddDays(1));
        await RunDigest();
        Assert.DoesNotContain("Hilda", Assert.Single(Factory.Email.To(_gabriela.Email)).Text, StringComparison.Ordinal);
        foreach (var u in new[] { optedOut, inactive, notAccepted })
            Assert.Empty(Factory.Email.To(u.Email));

        // A client deactivated: nobody of it is emailed.
        await WithDb(async db =>
        {
            (await db.Set<Client>().SingleAsync(c => c.Uid == _hebClient.Uid)).IsActive = false;
            await db.SaveChangesAsync();
        });
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Hola", visibleToClient = true });
        At(Monday.AddDays(2));
        await RunDigest();
        Assert.Single(Factory.Email.To(_gabriela.Email));
    }

    [Fact]
    public async Task Turning_the_digest_back_on_starts_from_now_and_the_setting_reads_back()
    {
        await Arrange();
        Assert.True((await BodyOf(await _heb.GetAsync("/v1/client-portal/preferences"))).GetProperty("dailyDigest").GetBoolean());
        await _heb.PutAsJsonAsync("/v1/client-portal/preferences", new { dailyDigest = false });
        Assert.False((await BodyOf(await _heb.GetAsync("/v1/client-portal/preferences"))).GetProperty("dailyDigest").GetBoolean());
        var carlos = await Capture("Carlos");
        At(Monday.AddHours(1));
        await Move(carlos, "suitable");

        At(Monday.AddHours(3));
        var on = await _heb.PutAsJsonAsync("/v1/client-portal/preferences", new { dailyDigest = true });
        Assert.True((await BodyOf(on)).GetProperty("dailyDigest").GetBoolean());
        At(Monday.AddDays(1));
        await RunDigest();
        Assert.Empty(Factory.Email.To(_gabriela.Email));
    }

    [Fact]
    public async Task The_cards_count_new_candidates_and_replies_until_the_vacante_is_opened()
    {
        await Arrange();
        var carlos = await Capture("Carlos");
        At(Monday.AddHours(1));
        await Move(carlos, "suitable");
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Hola", visibleToClient = true });
        await _heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "Gracias" });

        var card = (await BodyOf(await _heb.GetAsync("/v1/client-portal/openings"))).EnumerateArray().Single();
        Assert.Equal((1, 1), (card.GetProperty("newCandidates").GetInt32(), card.GetProperty("newReplies").GetInt32()));
        var detail = await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}"));
        Assert.True(detail.GetProperty("candidates").EnumerateArray().Single().GetProperty("isNew").GetBoolean());

        At(Monday.AddHours(2));
        // Two tabs at once (review round 1): one upsert each, never a 500 on the unique row.
        var tabs = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => _heb.PostAsync($"/v1/client-portal/openings/{_opening}/seen", null)));
        Assert.All(tabs, t => Assert.Equal(HttpStatusCode.NoContent, t.StatusCode));
        var seen = await _heb.PostAsync($"/v1/client-portal/openings/{_opening}/seen", null);
        Assert.Equal(HttpStatusCode.NoContent, seen.StatusCode);
        Assert.Contains("client-portal-visits", seen.Headers.GetValues("X-Invalidates").Single().Split(','));
        card = (await BodyOf(await _heb.GetAsync("/v1/client-portal/openings"))).EnumerateArray().Single();
        Assert.Equal((0, 0), (card.GetProperty("newCandidates").GetInt32(), card.GetProperty("newReplies").GetInt32()));
        Assert.False((await BodyOf(await _heb.GetAsync($"/v1/client-portal/openings/{_opening}"))).GetProperty("candidates")
            .EnumerateArray().Single().GetProperty("isNew").GetBoolean());

        At(Monday.AddHours(3));
        await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "¿Otra cosa?", visibleToClient = true });
        card = (await BodyOf(await _heb.GetAsync("/v1/client-portal/openings"))).EnumerateArray().Single();
        Assert.Equal(1, card.GetProperty("newReplies").GetInt32());

        // Another client's vacante cannot be marked.
        var ecovia = await WithDb(db => db.AddClient("ECOVIA"));
        var other = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(ecovia.Uid, _monica.Uid)))).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await _heb.PostAsync($"/v1/client-portal/openings/{other}/seen", null)).StatusCode);
    }

    [Fact]
    public async Task A_staff_reply_says_who_will_be_told_and_a_hidden_vacante_says_the_client_does_not_see_it()
    {
        await Arrange();
        await ClientUser("Ana López");
        await ClientUser("Sin aviso", accepted: false);

        var reply = await BodyOf(await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Hola", visibleToClient = true }));
        Assert.True(reply.GetProperty("clientSees").GetBoolean());
        Assert.Equal(["Ana López", "Gabriela Ruiz"], reply.GetProperty("clientRecipients").EnumerateArray().Select(n => n.GetString()));

        var note = await BodyOf(await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Interna", visibleToClient = false }));
        Assert.Equal(JsonValueKind.Null, note.GetProperty("clientSees").ValueKind);

        var hidden = await Opening("Oculta", visible: false);
        var toHidden = await BodyOf(await _admin.PostAsJsonAsync($"/v1/openings/{hidden}/comments", new { body = "Hola", visibleToClient = true }));
        Assert.False(toHidden.GetProperty("clientSees").GetBoolean());
        Assert.Empty(toHidden.GetProperty("clientRecipients").EnumerateArray());
    }
}
