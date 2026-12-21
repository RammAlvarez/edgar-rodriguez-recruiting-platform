using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.People;
using Platform.Core.Privacy;
using Platform.Core.Users;
using Platform.Tests.Recruiting;
using Platform.Tests.Support;

namespace Platform.Tests.Privacy;

/// <summary>
/// Avisos de privacidad (PLAN D128–D130): versions published in Catálogos, the public current text, acceptance by candidates
/// and Cliente users with a stale-version check, the consents in force, and the client portal's gating on the transfer consent.
/// </summary>
public sealed class PrivacyNoticeTests(ApiFactory factory) : ApiTest(factory)
{
    private static string Repo()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
            if (File.Exists(Path.Combine(dir.FullName, "angular.json")))
                return dir.FullName;
        throw new InvalidOperationException("Repo root not found.");
    }

    private static object Accept(int version, bool dataUse = true, bool clientTransfer = false, bool talentPool = false) =>
        new { version, dataUse, clientTransfer, talentPool };

    [Theory]
    [InlineData("candidate", "AVISO_DE_PRIVACIDAD_CANDIDATOS.md")]
    [InlineData("client", "AVISO_DE_PRIVACIDAD_CLIENTES.md")]
    public async Task Version_1_is_public_without_a_session_and_equals_the_record_in_docs(string audience, string file)
    {
        var anonymous = Client();
        var response = await anonymous.GetAsync($"/v1/privacy-notices/{audience}/current");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await BodyOf(response);
        Assert.Equal(1, body.GetProperty("version").GetInt32());
        Assert.Equal(audience, body.GetProperty("audience").GetString());
        var record = (await File.ReadAllTextAsync(Path.Combine(Repo(), "docs", file))).Trim();
        Assert.Equal(record, body.GetProperty("body").GetString());
    }

    [Fact]
    public async Task An_unknown_audience_is_404_and_the_staff_history_needs_a_session()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await Client().GetAsync("/v1/privacy-notices/employee/current")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Client().GetAsync("/v1/privacy-notices/candidate")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await Client().PostAsJsonAsync("/v1/privacy-notices/candidate", new { body = "# Aviso" })).StatusCode);
    }

    [Fact]
    public async Task Only_an_administrador_with_reclutamiento_lists_and_publishes()
    {
        var recruiter = await As(UserRole.Recruiter);
        var payrollOnly = await As(UserRole.Administrator, PermissionModule.PayrollStaff);
        var client = await As(UserRole.Client);
        foreach (var http in new[] { recruiter, payrollOnly, client })
        {
            Assert.Equal(HttpStatusCode.Forbidden, (await http.GetAsync("/v1/privacy-notices/candidate")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden,
                (await http.PostAsJsonAsync("/v1/privacy-notices/candidate", new { body = "# Aviso" })).StatusCode);
        }

        var (editor, admin) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.Recruiting });
        var published = await admin.PostAsJsonAsync("/v1/privacy-notices/candidate", new { body = "  # Aviso v2\n\nTexto.  " });

        Assert.Equal(HttpStatusCode.OK, published.StatusCode);
        Assert.Contains("privacy-notices", published.Headers.GetValues("X-Invalidates").Single(), StringComparison.Ordinal);
        var v2 = await BodyOf(published);
        Assert.Equal(2, v2.GetProperty("version").GetInt32());
        Assert.Equal("# Aviso v2\n\nTexto.", v2.GetProperty("body").GetString());
        Assert.Equal(editor.DisplayName, v2.GetProperty("publishedByName").GetString());

        var history = (await BodyOf(await admin.GetAsync("/v1/privacy-notices/candidate"))).EnumerateArray().ToList();
        Assert.Equal([2, 1], history.Select(h => h.GetProperty("version").GetInt32()));
        Assert.Equal(JsonValueKind.Null, history[1].GetProperty("publishedByName").ValueKind);
        Assert.Equal(2, (await BodyOf(await Client().GetAsync("/v1/privacy-notices/candidate/current"))).GetProperty("version").GetInt32());
        // The other audience is untouched.
        Assert.Equal(1, (await BodyOf(await Client().GetAsync("/v1/privacy-notices/client/current"))).GetProperty("version").GetInt32());

        // Publishing is audited like any insert.
        Assert.True(await WithDb(db => db.Set<Platform.Core.Audit.AuditEntry>()
            .AnyAsync(a => a.TableName == "privacy_notices" && a.UserId == editor.Uid)));
    }

    [Fact]
    public async Task The_body_is_required_and_has_a_limit()
    {
        var admin = await AsOwner();
        var empty = await admin.PostAsJsonAsync("/v1/privacy-notices/client", new { body = "   " });
        Assert.Equal(["Escribe el texto del aviso."], (await ErrorsOf(empty))["body"]);
        var huge = await admin.PostAsJsonAsync("/v1/privacy-notices/client", new { body = new string('a', PrivacyNotices.MaxBodyLength + 1) });
        Assert.Equal(HttpStatusCode.BadRequest, huge.StatusCode);
    }

    [Fact]
    public async Task A_published_version_is_never_changed_in_place()
    {
        var ex = await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db =>
            db.Database.ExecuteSqlRawAsync("UPDATE platform.privacy_notices SET body = 'otro' WHERE version = 1")));
        Assert.Contains("cannot be changed", ex.Message, StringComparison.Ordinal);
    }

    private async Task<(HttpClient Admin, HttpClient Me, Guid Person, Guid Candidate, Guid Opening, HttpClient Heb)> Candidate()
    {
        var heb = await WithDb(db => db.AddClient("HEB"));
        var monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var admin = await AsOwner();
        var json = JsonSerializer.SerializeToNode(OpeningTests.NewOpening(heb.Uid, monica.Uid))!.AsObject();
        json["visibleToClient"] = true;
        var opening = (await BodyOf(await admin.PostAsJsonAsync("/v1/openings", json))).GetProperty("id").GetGuid();
        var email = $"cand-{Guid.NewGuid():N}@example.test";
        var c = await BodyOf(await admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = "Juan", lastNamePaternal = "Ramírez", lastNameMaternal = "Soto", isForeign = false, email })));
        var hebUser = await WithDb(db => db.AddUser(UserRole.Client, "Laura (HEB)", clientId: heb.Uid));
        return (admin, AsEmail(email), c.GetProperty("person").GetProperty("id").GetGuid(), c.GetProperty("id").GetGuid(), opening,
            Client(hebUser.AuthUid));
    }

    [Fact]
    public async Task A_candidate_accepts_the_current_version_with_their_consents()
    {
        var (_, me, person, _, _, _) = await Candidate();
        var before = await BodyOf(await me.GetAsync("/v1/candidate-portal/privacy-notice"));
        Assert.False(before.GetProperty("accepted").GetBoolean());
        Assert.Equal(1, before.GetProperty("current").GetProperty("version").GetInt32());
        Assert.False(before.GetProperty("clientTransfer").GetBoolean());

        var refused = await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, dataUse: false));
        Assert.Equal(["Para continuar, acepta el aviso de privacidad."], (await ErrorsOf(refused))["dataUse"]);

        var stale = await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(7));
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal("Hay una versión nueva del aviso; recarga la página.", await DetailOf(stale));

        var ok = await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, clientTransfer: true, talentPool: true));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var status = await BodyOf(ok);
        Assert.True(status.GetProperty("accepted").GetBoolean());
        Assert.Equal(1, status.GetProperty("acceptedVersion").GetInt32());
        Assert.True(status.GetProperty("clientTransfer").GetBoolean());
        Assert.True(status.GetProperty("talentPool").GetBoolean());
        // The stamp on the person stays (the profile reads it).
        Assert.NotNull(await WithDb(db => db.Set<Person>().Where(p => p.Uid == person).Select(p => p.PrivacyNoticeAcceptedAt).SingleAsync()));
        var row = await WithDb(db => db.Set<PrivacyNoticeAcceptance>().SingleAsync(a => a.PersonId == person));
        Assert.True(row.DataUse);
        Assert.Null(row.UserId);

        // «Mis autorizaciones»: withdrawing the optional ones adds a row; the latest is in force.
        var changed = await BodyOf(await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1)));
        Assert.False(changed.GetProperty("clientTransfer").GetBoolean());
        Assert.False(changed.GetProperty("talentPool").GetBoolean());
        Assert.Equal(2, await WithDb(db => db.Set<PrivacyNoticeAcceptance>().CountAsync(a => a.PersonId == person)));
    }

    [Fact]
    public async Task A_new_version_asks_again_and_a_screen_showing_the_old_one_is_refused()
    {
        var (admin, me, _, _, _, _) = await Candidate();
        await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, clientTransfer: true));
        await admin.PostAsJsonAsync("/v1/privacy-notices/candidate", new { body = "# Aviso v2" });

        var status = await BodyOf(await me.GetAsync("/v1/candidate-portal/privacy-notice"));
        Assert.False(status.GetProperty("accepted").GetBoolean());
        Assert.Equal(2, status.GetProperty("current").GetProperty("version").GetInt32());
        Assert.Equal(1, status.GetProperty("acceptedVersion").GetInt32());
        // The previous choices are what the screen pre-ticks.
        Assert.True(status.GetProperty("clientTransfer").GetBoolean());

        var stale = await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, clientTransfer: true));
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.True((await BodyOf(await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(2, clientTransfer: true))))
            .GetProperty("accepted").GetBoolean());
    }

    [Fact]
    public async Task A_cliente_user_accepts_the_client_notice_and_has_no_candidate_consents()
    {
        var (_, _, _, _, _, heb) = await Candidate();
        Assert.False((await BodyOf(await heb.GetAsync("/v1/client-portal/privacy-notice"))).GetProperty("accepted").GetBoolean());

        var status = await BodyOf(await heb.PostAsJsonAsync("/v1/client-portal/privacy-notice", Accept(1, clientTransfer: true, talentPool: true)));

        Assert.True(status.GetProperty("accepted").GetBoolean());
        Assert.Equal("client", status.GetProperty("current").GetProperty("audience").GetString());
        Assert.False(status.GetProperty("clientTransfer").GetBoolean());
        Assert.False(status.GetProperty("talentPool").GetBoolean());
        // Each portal reaches only its own route.
        Assert.Equal(HttpStatusCode.Forbidden, (await heb.GetAsync("/v1/candidate-portal/privacy-notice")).StatusCode);
    }

    private static async Task<JsonElement> Seen(HttpClient heb, Guid opening, Guid candidate)
    {
        // The client's own aviso first (PLAN D128); accepting again is harmless.
        await heb.PostAsJsonAsync("/v1/client-portal/privacy-notice", Accept(1));
        return (await BodyOf(await heb.GetAsync($"/v1/client-portal/openings/{opening}"))).GetProperty("candidates").EnumerateArray()
            .Single(c => c.GetProperty("id").GetGuid() == candidate);
    }

    [Fact]
    public async Task A_cliente_user_gets_no_candidate_data_until_they_accept_the_current_aviso()
    {
        var (admin, _, _, _, opening, heb) = await Candidate();
        foreach (var url in new[] { "/v1/client-portal/openings", $"/v1/client-portal/openings/{opening}",
                     $"/v1/client-portal/openings/{opening}/comments", "/v1/client-portal/comments" })
        {
            var refused = await heb.GetAsync(url);
            Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
            Assert.Equal("Acepta el aviso de privacidad para continuar.", await DetailOf(refused));
        }
        Assert.Equal(HttpStatusCode.Forbidden,
            (await heb.PostAsJsonAsync($"/v1/client-portal/openings/{opening}/comments", new { body = "Hola" })).StatusCode);

        await heb.PostAsJsonAsync("/v1/client-portal/privacy-notice", Accept(1));
        Assert.Equal(HttpStatusCode.OK, (await heb.GetAsync($"/v1/client-portal/openings/{opening}")).StatusCode);

        // A new version closes the data routes again until it is accepted.
        await admin.PostAsJsonAsync("/v1/privacy-notices/client", new { body = "# Aviso v2" });
        Assert.Equal(HttpStatusCode.Forbidden, (await heb.GetAsync("/v1/client-portal/openings")).StatusCode);
        await heb.PostAsJsonAsync("/v1/client-portal/privacy-notice", Accept(2));
        Assert.Equal(HttpStatusCode.OK, (await heb.GetAsync("/v1/client-portal/openings")).StatusCode);
    }

    [Fact]
    public async Task The_candidate_portal_stays_open_before_the_aviso_because_it_is_their_own_data()
    {
        var (_, me, _, _, _, _) = await Candidate();
        Assert.Equal(HttpStatusCode.OK, (await me.GetAsync("/v1/candidate-portal/applications")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await me.GetAsync("/v1/candidate-portal/profile")).StatusCode);
    }

    [Fact]
    public async Task A_candidate_stamped_under_the_old_summary_has_no_acceptance_nor_transfer_consent()
    {
        // PLAN D128: the migration made no synthetic consents; such a candidate accepts version 1 at the next sign-in.
        var (admin, me, person, candidate, opening, heb) = await Candidate();
        await WithDb(async db =>
        {
            var p = await db.Set<Person>().SingleAsync(x => x.Uid == person);
            p.PrivacyNoticeAcceptedAt = DateTimeOffset.UtcNow.AddMonths(-2);
            await db.SaveChangesAsync();
        });
        await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "suitable" });

        var status = await BodyOf(await me.GetAsync("/v1/candidate-portal/privacy-notice"));
        Assert.False(status.GetProperty("accepted").GetBoolean());
        Assert.Equal(JsonValueKind.Null, status.GetProperty("acceptedVersion").ValueKind);
        Assert.False(status.GetProperty("clientTransfer").GetBoolean());
        Assert.True((await Seen(heb, opening, candidate)).GetProperty("pendingAuthorization").GetBoolean());
    }

    [Fact]
    public async Task At_apto_the_client_sees_initials_until_the_candidate_authorizes_the_transfer()
    {
        var (admin, me, _, candidate, opening, heb) = await Candidate();
        await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "suitable" });

        var hidden = await Seen(heb, opening, candidate);
        Assert.False(hidden.GetProperty("isIdentified").GetBoolean());
        Assert.True(hidden.GetProperty("pendingAuthorization").GetBoolean());
        Assert.Equal("J. R.", hidden.GetProperty("name").GetString());
        Assert.Equal(JsonValueKind.Null, hidden.GetProperty("offeredSalary").ValueKind);
        Assert.Equal(JsonValueKind.Null, hidden.GetProperty("documentsCompleteness").ValueKind);
        // Staff see the chip's data.
        Assert.False((await BodyOf(await admin.GetAsync($"/v1/candidates/{candidate}"))).GetProperty("clientTransferAuthorized").GetBoolean());
        var card = (await BodyOf(await admin.GetAsync($"/v1/candidates?openingId={opening}"))).EnumerateArray().Single();
        Assert.False(card.GetProperty("clientTransferAuthorized").GetBoolean());

        // Accepting without the transfer keeps it hidden.
        await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1));
        Assert.True((await Seen(heb, opening, candidate)).GetProperty("pendingAuthorization").GetBoolean());

        await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, clientTransfer: true));
        var shown = await Seen(heb, opening, candidate);
        Assert.True(shown.GetProperty("isIdentified").GetBoolean());
        Assert.False(shown.GetProperty("pendingAuthorization").GetBoolean());
        Assert.Equal("Juan Ramírez Soto", shown.GetProperty("name").GetString());
        Assert.NotEqual(JsonValueKind.Null, shown.GetProperty("offeredSalary").ValueKind);
        Assert.True((await BodyOf(await admin.GetAsync($"/v1/candidates/{candidate}"))).GetProperty("clientTransferAuthorized").GetBoolean());
    }

    [Fact]
    public async Task A_consent_given_stays_while_a_new_version_is_pending_and_a_withdrawal_hides_the_name()
    {
        var (admin, me, _, candidate, opening, heb) = await Candidate();
        await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(1, clientTransfer: true));
        await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "suitable" });
        await admin.PostAsJsonAsync("/v1/privacy-notices/candidate", new { body = "# Aviso v2" });

        Assert.True((await Seen(heb, opening, candidate)).GetProperty("isIdentified").GetBoolean());

        await me.PostAsJsonAsync("/v1/candidate-portal/privacy-notice", Accept(2, clientTransfer: false));
        Assert.True((await Seen(heb, opening, candidate)).GetProperty("pendingAuthorization").GetBoolean());
    }

    [Fact]
    public async Task A_hire_without_the_transfer_shows_initials_and_the_fecha_de_ingreso_only()
    {
        var (admin, _, _, candidate, opening, heb) = await Candidate();
        await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "suitable" });
        var start = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(1)).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        var hire = await admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage", new { stage = "hired", hiredAt = start });
        Assert.Equal(HttpStatusCode.OK, hire.StatusCode);

        var hired = await Seen(heb, opening, candidate);

        Assert.False(hired.GetProperty("isIdentified").GetBoolean());
        Assert.True(hired.GetProperty("pendingAuthorization").GetBoolean());
        Assert.Equal(start, hired.GetProperty("hiredAt").GetString());
        Assert.Equal(JsonValueKind.Null, hired.GetProperty("offeredSalary").ValueKind);
    }
}
