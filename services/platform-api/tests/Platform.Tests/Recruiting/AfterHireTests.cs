using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// After the hire (audit §9 #26: R-22, C-5, A-12; PLAN D150): «¿Se presentó?» in «Mi día» and the bell once the fecha de ingreso
/// arrived, «Ingreso confirmado» / «No se presentó» (the plaza opens again and the client hears it in the digest), «Cerrar a los
/// demás» on a Cubierta vacante, and the missing documents' names on the client's card of a hire.
/// </summary>
public sealed class AfterHireTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private User _monica = null!;
    private Guid _client;
    private Guid _opening;

    // Monday 4 January 2027, 9:00 in Monterrey.
    private static readonly DateTime Monday = new(2027, 1, 4, 9, 0, 0);

    private async Task Arrange(int headcount = 1)
    {
        Factory.Clock.SetMonterrey(Monday);
        _client = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _admin = await AsOwner();
        _opening = (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings",
            OpeningTests.NewOpening(_client, _monica.Uid, "Cajero", headcount)))).GetProperty("id").GetGuid();
    }

    private async Task<(Guid Id, string Email)> Capture(string first, bool consent = true)
    {
        var email = $"c-{Guid.NewGuid():N}@example.test";
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening,
            new { firstNames = first, lastNamePaternal = "Ramírez", email, isForeign = false })));
        if (consent)
            await WithDb(db => db.AcceptCandidateNotice(c.GetProperty("person").GetProperty("id").GetGuid(), at: DateTimeOffset.UnixEpoch));
        return (c.GetProperty("id").GetGuid(), email);
    }

    private async Task Move(Guid candidate, string stage, string? hiredAt = null) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage, reason = (string?)null, hiredAt })).StatusCode);

    private static Task<HttpResponseMessage> Start(HttpClient http, Guid candidate, bool showedUp) =>
        http.PostAsJsonAsync($"/v1/candidates/{candidate}/start", new { showedUp });

    private async Task<JsonElement> Job(string name)
    {
        var http = Client();
        http.DefaultRequestHeaders.Add(InternalEndpoints.SecretHeader, ApiFactory.InternalSecret);
        var response = await http.PostAsync($"/internal/jobs/{name}", null);
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return await BodyOf(response);
    }

    private async Task<OpeningStatus> StatusOf(Guid opening) =>
        await WithDb(db => db.Set<JobOpening>().Where(o => o.Uid == opening).Select(o => o.Status).SingleAsync());

    [Fact]
    public async Task Se_presento_waits_for_the_fecha_de_ingreso_then_appears_in_Mi_dia_and_the_bell_once()
    {
        await Arrange(headcount: 2);
        var (ana, _) = await Capture("Ana");
        await Move(ana, "hired", hiredAt: "2027-01-06");
        var monica = Client(_monica.AuthUid);

        Assert.Equal(AfterHire.NotYet(new DateOnly(2027, 1, 6)), await DetailOf(await Start(monica, ana, true)));
        Assert.Empty((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray());
        await Job("document-expiry");
        Assert.DoesNotContain(await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).ToListAsync()),
            n => n.Kind == NotificationKind.StartToConfirm);

        // On the fecha de ingreso itself the result can be recorded, but «Mi día» and the bell ask only from the next day (review round 1).
        Factory.Clock.SetMonterrey(Monday.AddDays(2));
        Assert.Empty((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray());
        await Job("document-expiry");
        Assert.DoesNotContain(await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).ToListAsync()),
            n => n.Kind == NotificationKind.StartToConfirm);
        Factory.Clock.SetMonterrey(Monday.AddDays(3));
        var row = Assert.Single((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray());
        Assert.Equal("Ana Ramírez", row.GetProperty("candidateName").GetString());
        Assert.Equal("2027-01-06", row.GetProperty("startDate").GetString());
        await Job("document-expiry");
        await Job("document-expiry");
        var bell = Assert.Single(await WithDb(db => db.Set<Notification>()
            .Where(n => n.UserId == _monica.Uid && n.Kind == NotificationKind.StartToConfirm).ToListAsync()));
        Assert.Equal("¿Se presentó Ana Ramírez?", bell.Title);
        Assert.Equal($"/mis-candidatos/{ana}", bell.Link);

        // Review round 2: a body without «showedUp» is a 400, never a no-show.
        var empty = await monica.PostAsJsonAsync($"/v1/candidates/{ana}/start", new { });
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(CandidateStage.Hired, await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == ana).Select(c => c.Stage).SingleAsync()));

        var detail = await BodyOf(await Start(monica, ana, true));
        Assert.Equal("hired", detail.GetProperty("stage").GetString());
        Assert.NotEqual(JsonValueKind.Null, detail.GetProperty("startConfirmedAt").ValueKind);
        Assert.Equal(AfterHire.AlreadyRecorded, await DetailOf(await Start(monica, ana, false)));
        Assert.Empty((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray());
        Assert.Contains(await WithDb(db => db.Set<JobOpeningEvent>().Where(e => e.JobOpeningId == _opening).ToListAsync()),
            e => e.Kind == OpeningEventKind.StartConfirmed && e.CandidateId == ana);

        // Out of scope: 404; not a hire: 409.
        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        Assert.Equal(HttpStatusCode.NotFound, (await Start(Client(laura.AuthUid), ana, true)).StatusCode);
        var (beto, _) = await Capture("Beto");
        Assert.Equal(AfterHire.NotHired, await DetailOf(await Start(monica, beto, true)));
    }

    [Fact]
    public async Task Se_presento_skips_old_hires_and_paused_vacantes_and_asks_again_after_a_re_hire()
    {
        // Review round 1 (owner decisions in D150).
        await Arrange(headcount: 3);
        var (ana, _) = await Capture("Ana");
        var (beto, _) = await Capture("Beto");
        await Move(ana, "hired", hiredAt: "2027-01-04");
        await Move(beto, "hired", hiredAt: "2027-01-04");
        // Beto's hire was decided before the feature shipped: history, never a backlog (marked by the HireFromHistory migration's
        // backfill, review round 2: whatever the deploy date).
        await WithDb(async db =>
        {
            var b = await db.Set<Candidate>().SingleAsync(c => c.Uid == beto);
            b.HireDecidedOn = new DateOnly(2026, 6, 1);
            b.HireFromHistory = true;
            await db.SaveChangesAsync();
        });
        // Ana's hire, decided in the app, is not marked even though the migration's rule would match it today.
        Assert.False(await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == ana).Select(c => c.HireFromHistory).SingleAsync()));
        var monica = Client(_monica.AuthUid);
        Factory.Clock.SetMonterrey(Monday.AddDays(1));
        var rows = (await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray().ToList();
        Assert.Equal([ana], rows.Select(r => r.GetProperty("candidateId").GetGuid()));

        // A paused vacante asks nothing.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status",
            new { status = "paused", reason = "El cliente lo pidió" })).StatusCode);
        Assert.Empty((await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray());
        await Job("document-expiry");
        Assert.DoesNotContain(await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).ToListAsync()),
            n => n.Kind == NotificationKind.StartToConfirm);
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_opening}/status",
            new { status = "open", reason = (string?)null })).StatusCode);

        await Job("document-expiry");
        Task<int> Bells() => WithDb(db => db.Set<Notification>().CountAsync(n => n.UserId == _monica.Uid && n.Kind == NotificationKind.StartToConfirm));
        Assert.Equal(1, await Bells());
        // Undone and hired again with another fecha: it asks again.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{ana}/stage",
            new { stage = "suitable", reason = "Se capturó mal la fecha", hiredAt = (string?)null })).StatusCode);
        await Move(ana, "hired", hiredAt: "2027-01-05");
        Factory.Clock.SetMonterrey(Monday.AddDays(2));
        await Job("document-expiry");
        Assert.Equal(2, await Bells());

        // A hire from history that is undone and hired again in the app is asked about like any other.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{beto}/stage",
            new { stage = "suitable", reason = "Se capturó mal la fecha", hiredAt = (string?)null })).StatusCode);
        await Move(beto, "hired", hiredAt: "2027-01-05");
        Assert.False(await WithDb(db => db.Set<Candidate>().Where(c => c.Uid == beto).Select(c => c.HireFromHistory).SingleAsync()));
        Assert.Contains(beto, (await BodyOf(await monica.GetAsync("/v1/my-day"))).GetProperty("startsToConfirm").EnumerateArray()
            .Select(r => r.GetProperty("candidateId").GetGuid()));
    }

    [Fact]
    public async Task Double_clicks_record_the_start_close_the_rest_and_hire_once()
    {
        // Review round 1: the reads run under row locks, so two requests at once do the work once.
        await Arrange();
        var (ana, _) = await Capture("Ana");
        var (beto, betoEmail) = await Capture("Beto");
        var (caro, _) = await Capture("Caro");

        // Two hires at once on a vacante of one plaza: one passes the headcount check.
        var hires = await Task.WhenAll(new[] { ana, caro }.Select(c => _admin.PostAsJsonAsync($"/v1/candidates/{c}/stage",
            new { stage = "hired", reason = (string?)null, hiredAt = "2027-01-04" })));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], hires.Select(r => r.StatusCode).Order());
        var hired = await WithDb(db => db.Set<Candidate>().Where(c => c.JobOpeningId == _opening && c.IsHired).Select(c => c.Uid).ToListAsync());
        var winner = Assert.Single(hired);

        var closes = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => _admin.PostAsync($"/v1/openings/{_opening}/close-remaining", null)));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], closes.Select(r => r.StatusCode).Order());
        Assert.Single(Factory.Email.To(betoEmail), m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal));
        Assert.Equal(1, await WithDb(db => db.Set<CandidateStageChange>().CountAsync(h => h.CandidateId == beto && h.ToStage == CandidateStage.Discarded)));

        var starts = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Start(_admin, winner, false)));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], starts.Select(r => r.StatusCode).Order());
        Assert.Equal(1, await WithDb(db => db.Set<JobOpeningEvent>().CountAsync(e => e.JobOpeningId == _opening && e.Kind == OpeningEventKind.StartNoShow)));

        // Sequentially, the same: the second one is refused.
        var (dani, _) = await Capture("Dani");
        await Move(dani, "contacted");
        Assert.Equal(HttpStatusCode.Conflict, (await _admin.PostAsJsonAsync($"/v1/candidates/{dani}/stage",
            new { stage = "contacted", reason = (string?)null, hiredAt = (string?)null })).StatusCode);
    }

    [Fact]
    public async Task Cerrar_a_los_demas_is_404_out_of_scope_and_tells_each_interview_when_the_closing_email_fails()
    {
        await Arrange();
        var (ana, _) = await Capture("Ana");
        var (beto, betoEmail) = await Capture("Beto");
        await Move(ana, "hired", hiredAt: "2027-01-11");
        // An interview still on the calendar when «Cerrar a los demás» runs.
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{beto}/interviews",
            new { scheduledAt = "2027-01-09T16:00:00Z", interviewerId = _monica.Uid, location = "Sucursal", outcome = "pending", notes = (string?)null })).StatusCode);

        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        Assert.Equal(HttpStatusCode.NotFound, (await Client(laura.AuthUid).PostAsync($"/v1/openings/{_opening}/close-remaining", null)).StatusCode);

        var before = Factory.Email.To(betoEmail).Count;
        Factory.Email.FailIf = m => m.Subject.StartsWith("Gracias por tu interés", StringComparison.Ordinal);
        try
        {
            var result = await BodyOf(await _admin.PostAsync($"/v1/openings/{_opening}/close-remaining", null));
            Assert.Equal((1, 0), (result.GetProperty("closed").GetInt32(), result.GetProperty("emailed").GetInt32()));
        }
        finally
        {
            Factory.Email.FailIf = null;
        }
        var mails = Factory.Email.To(betoEmail).Skip(before).ToList();
        Assert.Contains(mails, m => m.Subject.StartsWith("Se canceló tu entrevista", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_no_show_reopens_the_plaza_records_it_and_the_client_hears_it_in_the_digest()
    {
        await Arrange();
        var gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela Ruiz", clientId: _client));
        await WithDb(db => db.AcceptClientNotice(gabriela.Uid));
        var (ana, email) = await Capture("Ana");
        await Move(ana, "hired", hiredAt: "2027-01-04");
        Assert.Equal(OpeningStatus.Filled, await StatusOf(_opening));
        await Job("client-digest");
        var mailsToAna = Factory.Email.To(email).Count;

        Factory.Clock.SetMonterrey(Monday.AddHours(3));
        var detail = await BodyOf(await Start(_admin, ana, false));
        Assert.Equal("discarded", detail.GetProperty("stage").GetString());
        Assert.Equal("No se presentó a su ingreso", detail.GetProperty("discardReason").GetString());
        Assert.Equal(JsonValueKind.Null, detail.GetProperty("hiredAt").ValueKind);
        Assert.Equal(OpeningStatus.InProgress, await StatusOf(_opening));
        var events = await WithDb(db => db.Set<JobOpeningEvent>().Where(e => e.JobOpeningId == _opening).ToListAsync());
        Assert.Contains(events, e => e.Kind == OpeningEventKind.StartNoShow && e.CandidateId == ana && e.Reason == "No se presentó a su ingreso");
        var history = (await BodyOf(await _admin.GetAsync($"/v1/candidates/{ana}/history"))).EnumerateArray().ToList();
        Assert.Contains(history, h => h.GetProperty("text").GetString()!.Contains("No se presentó a su ingreso (04/01/2027)", StringComparison.Ordinal));
        // The líder hears it; the person gets no email.
        Assert.Contains(await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).ToListAsync()),
            n => n.Title == "Ana Ramírez no se presentó a su ingreso");
        Assert.Equal(mailsToAna, Factory.Email.To(email).Count);

        Factory.Clock.SetMonterrey(Monday.AddDays(1));
        await Job("client-digest");
        var mail = Factory.Email.To(gabriela.Email)[^1];
        Assert.Contains("No se presentó a su ingreso: Ana Ramírez. La plaza vuelve a estar en proceso; seguimos buscando.", mail.Text,
            StringComparison.Ordinal);
    }

    [Fact]
    public async Task Cerrar_a_los_demas_closes_the_rest_of_a_cubierta_vacante_as_Vacante_cubierta_and_tells_them()
    {
        await Arrange();
        var (ana, _) = await Capture("Ana");
        var (beto, betoEmail) = await Capture("Beto");
        var (caro, caroEmail) = await Capture("Caro");
        await Move(caro, "suitable");

        Assert.Equal(AfterHire.NotFilled, await DetailOf(await _admin.PostAsync($"/v1/openings/{_opening}/close-remaining", null)));
        await Move(ana, "hired", hiredAt: "2027-01-11");
        Assert.Equal(OpeningStatus.Filled, await StatusOf(_opening));

        var result = await BodyOf(await _admin.PostAsync($"/v1/openings/{_opening}/close-remaining", null));
        Assert.Equal(2, result.GetProperty("closed").GetInt32());
        Assert.Equal(2, result.GetProperty("emailed").GetInt32());
        var rows = await WithDb(db => db.Set<Candidate>().Where(c => c.JobOpeningId == _opening).ToListAsync());
        Assert.All(rows.Where(c => c.Uid != ana), c =>
        {
            Assert.Equal(CandidateStage.Discarded, c.Stage);
            Assert.Equal("Vacante cubierta", c.DiscardReason);
        });
        Assert.Equal(CandidateStage.Hired, rows.Single(c => c.Uid == ana).Stage);
        foreach (var e in new[] { betoEmail, caroEmail })
        {
            var mail = Factory.Email.To(e)[^1];
            Assert.StartsWith("Gracias por tu interés", mail.Subject, StringComparison.Ordinal);
            Assert.DoesNotContain("cubierta", mail.Text, StringComparison.OrdinalIgnoreCase);
        }
        Assert.Equal(AfterHire.NothingToClose, await DetailOf(await _admin.PostAsync($"/v1/openings/{_opening}/close-remaining", null)));
        _ = beto;
    }

    [Fact]
    public async Task The_clients_card_of_a_hire_names_the_required_documents_still_missing()
    {
        await Arrange();
        var gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela Ruiz", clientId: _client));
        await WithDb(db => db.AcceptClientNotice(gabriela.Uid));
        await WithDb(async db =>
        {
            var o = await db.Set<JobOpening>().SingleAsync(x => x.Uid == _opening);
            o.VisibleToClient = true;
            await db.SaveChangesAsync();
        });
        var (ana, _) = await Capture("Ana");
        var (beto, _) = await Capture("Beto", consent: false);
        await Move(ana, "hired", hiredAt: "2027-01-11");
        await Move(beto, "suitable");

        var detail = await BodyOf(await Client(gabriela.AuthUid).GetAsync($"/v1/client-portal/openings/{_opening}"));
        var cards = detail.GetProperty("candidates").EnumerateArray().ToList();
        var hired = cards.Single(c => c.GetProperty("id").GetGuid() == ana);
        var missing = hired.GetProperty("missingDocuments").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.NotEmpty(missing);
        Assert.Contains("INE", string.Join(",", missing), StringComparison.Ordinal);
        // Not for a candidate shown by initials only.
        Assert.Equal(JsonValueKind.Null, cards.Single(c => c.GetProperty("id").GetGuid() == beto).GetProperty("missingDocuments").ValueKind);
    }
}
