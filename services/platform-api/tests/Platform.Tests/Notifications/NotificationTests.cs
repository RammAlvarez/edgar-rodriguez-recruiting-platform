using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Payroll.Staff;
using Platform.Recruiting.Openings;
using Platform.Tests.Payroll;
using Platform.Tests.Recruiting;
using Platform.Tests.Support;

namespace Platform.Tests.Notifications;

/// <summary>
/// The bell and the digest (S12, SPEC §3.5, PLAN D88): each trigger once, nothing repeated when a job runs again, a user sees
/// only their own items, and the daily email sends each item once.
/// </summary>
public sealed class NotificationTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _owner = null!;
    private User _monica = null!;
    private Guid _opening;
    private Guid _heb;

    private async Task ArrangeRecruiting()
    {
        var heb = await WithDb(db => db.AddClient("HEB"));
        _heb = heb.Uid;
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _owner = await AsOwner();
        _opening = (await BodyOf(await _owner.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, _monica.Uid)))).GetProperty("id").GetGuid();
        // Being made líder told her (covered by its own test); start each test from an empty bell.
        await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).ExecuteDeleteAsync());
    }

    private async Task<(Guid Candidate, Guid Person, string Email)> Capture()
    {
        var email = $"cand-{Guid.NewGuid():N}@example.test";
        var c = await BodyOf(await _owner.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(_opening, new
        {
            firstNames = "Rosa",
            lastNamePaternal = "Leal",
            lastNameMaternal = "Garza",
            curp = (string?)null,
            isForeign = false,
            email,
            source = "whatsapp",
            notes = (string?)null,
        })));
        return (c.GetProperty("id").GetGuid(), c.GetProperty("person").GetProperty("id").GetGuid(), email);
    }

    private async Task<Dictionary<string, Guid>> DocumentTypes() =>
        (await BodyOf(await _owner.GetAsync("/v1/catalogs"))).GetProperty("documentTypes").EnumerateArray()
            .ToDictionary(t => t.GetProperty("code").GetString()!, t => t.GetProperty("id").GetGuid());

    private async Task Upload(HttpClient http, Guid personId, Guid typeId, string? expiresAt = "2030-01-01")
    {
        var presign = await http.PostAsJsonAsync("/v1/files/presign-upload",
            new { personId, documentTypeId = typeId, fileName = "INE.jpg", contentType = "image/jpeg", sizeBytes = 2000 });
        Assert.Equal(HttpStatusCode.OK, presign.StatusCode);
        var key = (await BodyOf(presign)).GetProperty("storageKey").GetString()!;
        Factory.Storage.Put(key, 2000, "image/jpeg");
        var confirm = await http.PostAsJsonAsync($"/v1/people/{personId}/documents",
            new { documentTypeId = typeId, storageKey = key, originalFilename = "INE.jpg", issuedAt = (string?)null, expiresAt });
        Assert.True(confirm.IsSuccessStatusCode, await confirm.Content.ReadAsStringAsync());
    }

    private async Task Job(string name)
    {
        var http = Client();
        http.DefaultRequestHeaders.Add(InternalEndpoints.SecretHeader, ApiFactory.InternalSecret);
        var response = await http.PostAsync($"/internal/jobs/{name}", null);
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
    }

    private Task<List<Notification>> Of(Guid userId) =>
        WithDb(db => db.Set<Notification>().Where(n => n.UserId == userId).OrderBy(n => n.Id).ToListAsync());

    [Fact]
    public async Task Assigning_a_vacante_tells_the_recruiter_as_lider_or_apoyo()
    {
        var heb = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        var pricila = await WithDb(db => db.AddUser(UserRole.Recruiter, "Pricila de León"));
        var adminHttp = await AsOwner();
        var opening = (await BodyOf(await adminHttp.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(heb.Uid, _monica.Uid))))
            .GetProperty("id").GetGuid();

        var lead = Assert.Single(await Of(_monica.Uid));
        Assert.Equal(NotificationKind.OpeningAssigned, lead.Kind);
        Assert.Equal($"/mis-vacantes/{opening}", lead.Link);
        Assert.EndsWith("como líder", lead.Title, StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.OK, (await adminHttp.PostAsJsonAsync($"/v1/recruiters/{pricila.Uid}/openings",
            new { openingIds = new[] { opening }, role = "support" })).StatusCode);
        Assert.EndsWith("como apoyo", Assert.Single(await Of(pricila.Uid)).Title, StringComparison.Ordinal);

        // Assigning her again is not news.
        await adminHttp.PostAsJsonAsync($"/v1/recruiters/{pricila.Uid}/openings", new { openingIds = new[] { opening }, role = "support" });
        Assert.Single(await Of(pricila.Uid));
    }

    [Fact]
    public async Task A_candidates_upload_tells_their_recruiter_and_the_bell_reads_and_clears()
    {
        await ArrangeRecruiting();
        var (candidate, person, email) = await Capture();
        var types = await DocumentTypes();

        // The recruiter's own upload tells nobody; the candidate's does.
        await Upload(_owner, person, types["CURP"]);
        Assert.Empty(await Of(_monica.Uid));
        var me = AsEmail(email);
        Assert.Equal(HttpStatusCode.OK, (await me.PostAsync("/v1/me/sessions", null)).StatusCode);
        await me.PostAsync("/v1/candidate-portal/privacy-notice", null);
        await Upload(me, person, types["INE"]);
        var told = Assert.Single(await Of(_monica.Uid));
        Assert.Equal((NotificationKind.DocumentUploaded, $"/mis-candidatos/{candidate}?tab=documentos"), (told.Kind, told.Link));
        Assert.StartsWith("Rosa Leal Garza subió", told.Title, StringComparison.Ordinal);

        var monica = Client(_monica.AuthUid);
        var bell = await BodyOf(await monica.GetAsync("/v1/notifications"));
        Assert.Equal(1, bell.GetProperty("unread").GetInt32());
        var id = bell.GetProperty("items")[0].GetProperty("id").GetGuid();
        // Someone else's item does not exist for them.
        Assert.Equal(HttpStatusCode.NotFound, (await _owner.PostAsync($"/v1/notifications/{id}/read", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await monica.PostAsync($"/v1/notifications/{id}/read", null)).StatusCode);
        Assert.Equal(0, (await BodyOf(await monica.GetAsync("/v1/notifications"))).GetProperty("unread").GetInt32());
        Assert.Equal(HttpStatusCode.NoContent, (await monica.PostAsync("/v1/notifications/read-all", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await me.GetAsync("/v1/notifications")).StatusCode);
    }

    [Fact]
    public async Task A_candidate_replacing_a_validated_document_is_told_apart_from_an_upload()
    {
        // Audit A-6: the validated INE was replaced by a 391-byte PNG and the bell read like any upload (PLAN D116).
        await ArrangeRecruiting();
        var (_, person, email) = await Capture();
        var types = await DocumentTypes();
        await Upload(_owner, person, types["CURP"]);
        var curp = await WithDb(db => db.Set<PersonDocument>().Where(d => d.PersonId == person).Select(d => d.Uid).SingleAsync());
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/documents/{curp}/validate", new { seenStatus = "delivered" })).StatusCode);

        var me = AsEmail(email);
        Assert.Equal(HttpStatusCode.OK, (await me.PostAsync("/v1/me/sessions", null)).StatusCode);
        await me.PostAsync("/v1/candidate-portal/privacy-notice", null);
        await Upload(me, person, types["CURP"]);

        var told = Assert.Single(await Of(_monica.Uid));
        Assert.Equal("Rosa Leal Garza reemplazó CURP, que ya estaba validado", told.Title);
    }

    private async Task<HttpClient> AsCandidate(string email)
    {
        var me = AsEmail(email);
        Assert.Equal(HttpStatusCode.OK, (await me.PostAsync("/v1/me/sessions", null)).StatusCode);
        await me.PostAsync("/v1/candidate-portal/privacy-notice", null);
        return me;
    }

    [Fact]
    public async Task An_upload_tells_the_lider_the_apoyo_and_the_applications_recruiter_on_the_documents_tab()
    {
        // PLAN D141 (audit A-10): the apoyo used to get nothing.
        await ArrangeRecruiting();
        var pricila = await WithDb(db => db.AddUser(UserRole.Recruiter, "Pricila de León"));
        var laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/recruiters",
            new { userIds = new[] { pricila.Uid }, role = "support" })).StatusCode);
        var (candidate, person, email) = await Capture();
        // Captured by Laura in cover of nobody: she is the application's recruiter without being on the vacante.
        await WithDb(db => db.Set<Platform.Recruiting.Candidates.Candidate>().Where(c => c.Uid == candidate)
            .ExecuteUpdateAsync(u => u.SetProperty(c => c.RecruiterId, laura.Uid)));
        await WithDb(db => db.Set<Notification>().ExecuteDeleteAsync());
        var types = await DocumentTypes();

        await Upload(await AsCandidate(email), person, types["INE"]);

        foreach (var user in new[] { _monica.Uid, pricila.Uid, laura.Uid })
        {
            var n = Assert.Single(await Of(user));
            Assert.Equal(NotificationKind.DocumentUploaded, n.Kind);
            Assert.Equal($"/mis-candidatos/{candidate}?tab=documentos", n.Link);
        }
    }

    [Fact]
    public async Task A_new_file_after_a_rejection_says_volvio_a_subir()
    {
        await ArrangeRecruiting();
        var (_, person, email) = await Capture();
        var types = await DocumentTypes();
        var me = await AsCandidate(email);
        await Upload(me, person, types["CURP"]);
        var curp = await WithDb(db => db.Set<PersonDocument>().Where(d => d.PersonId == person).Select(d => d.Uid).SingleAsync());
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/documents/{curp}/reject",
            new { reason = "Ilegible", seenStatus = "delivered" })).StatusCode);

        await Upload(me, person, types["CURP"]);

        Assert.Equal(["Rosa Leal Garza subió CURP", "Rosa Leal Garza volvió a subir CURP (antes rechazado)"],
            (await Of(_monica.Uid)).Select(n => n.Title));
    }

    [Fact]
    public async Task Deciding_a_document_reads_its_upload_notice_and_a_motivo_may_carry_a_note()
    {
        await ArrangeRecruiting();
        var (_, person, email) = await Capture();
        var types = await DocumentTypes();
        var me = await AsCandidate(email);
        await Upload(me, person, types["CURP"]);
        Assert.Null(Assert.Single(await Of(_monica.Uid)).ReadAt);
        var curp = await WithDb(db => db.Set<PersonDocument>().Where(d => d.PersonId == person).Select(d => d.Uid).SingleAsync());
        var expired = (await BodyOf(await _owner.GetAsync("/v1/catalogs"))).GetProperty("reasons").EnumerateArray()
            .Single(r => r.GetProperty("kind").GetString() == "document_rejection" && r.GetProperty("nameEs").GetString() == "Vencido")
            .GetProperty("id").GetGuid();

        // PLAN D155 (UX inspection R22, R24): the person reads «Vencido: …»; the bell's «subió CURP» is done.
        var rejected = await _owner.PostAsJsonAsync($"/v1/documents/{curp}/reject",
            new { reasonId = expired, reason = (string?)null, note = "tiene más de 3 meses", seenStatus = "delivered" });
        Assert.Equal(HttpStatusCode.OK, rejected.StatusCode);
        Assert.Contains("notifications", rejected.Headers.GetValues("X-Invalidates").Single().Split(','));
        Assert.Equal("Vencido: tiene más de 3 meses", (await BodyOf(rejected)).GetProperty("rejectionReason").GetString());
        Assert.NotNull(Assert.Single(await Of(_monica.Uid)).ReadAt);

        // The new file is news again until someone validates it.
        await Upload(me, person, types["CURP"]);
        var again = (await Of(_monica.Uid)).Last();
        Assert.Null(again.ReadAt);
        var second = await WithDb(db => db.Set<PersonDocument>().Where(d => d.PersonId == person).OrderByDescending(d => d.Id).Select(d => d.Uid).FirstAsync());
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/documents/{second}/validate",
            new { seenStatus = "delivered", issuedAt = (string?)null, expiresAt = (string?)null })).StatusCode);
        Assert.All(await Of(_monica.Uid), n => Assert.NotNull(n.ReadAt));
    }

    [Fact]
    public async Task A_visible_reply_reads_the_client_comment_notices_of_that_vacante()
    {
        await ArrangeRecruiting();
        var laura = await WithDb(db => db.AddUser(UserRole.Client, "Laura (HEB)", clientId: _heb));
        await WithDb(db => db.AcceptClientNotice(laura.Uid));
        var heb = Client(laura.AuthUid);
        Assert.Equal(HttpStatusCode.OK, (await heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "¿Cómo vamos?" })).StatusCode);
        Assert.Null(Assert.Single(await Of(_monica.Uid)).ReadAt);

        // An internal note answers nobody; a reply the client sees does (PLAN D155, UX inspection R24).
        await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Revisar con Mónica", visibleToClient = false });
        Assert.Null(Assert.Single(await Of(_monica.Uid)).ReadAt);
        // A reply «Sobre» a candidate answers only the comments about that candidate (review rounds 1–2).
        var (other, _, _) = await Capture();
        await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Rosa ya hizo entrevista.", visibleToClient = true, candidateId = other });
        Assert.Null(Assert.Single(await Of(_monica.Uid)).ReadAt);
        var reply = await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Mañana le presentamos a dos.", visibleToClient = true });
        Assert.Contains("notifications", reply.Headers.GetValues("X-Invalidates").Single().Split(','));
        Assert.NotNull(Assert.Single(await Of(_monica.Uid)).ReadAt);
    }

    [Fact]
    public async Task A_reply_about_a_candidate_reads_the_clients_comment_about_that_candidate()
    {
        await ArrangeRecruiting();
        var laura = await WithDb(db => db.AddUser(UserRole.Client, "Laura (HEB)", clientId: _heb));
        await WithDb(db => db.AcceptClientNotice(laura.Uid));
        var heb = Client(laura.AuthUid);
        var (rosa, person, _) = await Capture();
        await WithDb(db => db.AcceptCandidateNotice(person));
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/candidates/{rosa}/stage", new { stage = "suitable" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await heb.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments",
            new { body = "¿Rosa puede el lunes?", candidateId = rosa })).StatusCode);
        Assert.Null(Assert.Single(await Of(_monica.Uid), n => n.Kind == NotificationKind.ClientComment).ReadAt);

        await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Sí, a las 10.", visibleToClient = true, candidateId = rosa });
        Assert.NotNull(Assert.Single(await Of(_monica.Uid), n => n.Kind == NotificationKind.ClientComment).ReadAt);
    }

    [Fact]
    public async Task In_cover_mode_the_bell_is_the_covered_recruiters_and_read_only()
    {
        await ArrangeRecruiting();
        var (_, person, email) = await Capture();
        await Upload(await AsCandidate(email), person, (await DocumentTypes())["INE"]);
        var (admin, _) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.Recruiting });
        var covering = Client(admin.AuthUid, actingFor: _monica.Uid.ToString());

        var bell = await BodyOf(await covering.GetAsync("/v1/notifications"));
        Assert.Equal(1, bell.GetProperty("unread").GetInt32());
        var id = bell.GetProperty("items")[0].GetProperty("id").GetGuid();
        foreach (var refused in new[] { await covering.PostAsync($"/v1/notifications/{id}/read", null), await covering.PostAsync("/v1/notifications/read-all", null) })
        {
            Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
            Assert.Equal("En «Ver como reclutador» los avisos son de solo lectura.", await DetailOf(refused));
        }
        Assert.Equal(1, (await BodyOf(await Client(_monica.AuthUid).GetAsync("/v1/notifications"))).GetProperty("unread").GetInt32());
        // Outside cover mode the Administrador sees only her own.
        Assert.Equal(0, (await BodyOf(await Client(admin.AuthUid).GetAsync("/v1/notifications"))).GetProperty("items").GetArrayLength());
    }

    [Fact]
    public async Task An_Administrador_who_opts_in_gets_the_unanswered_client_comments_in_the_digest()
    {
        await ArrangeRecruiting();
        var (admin, adminHttp) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.Recruiting });
        var (other, _) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.Recruiting });
        var gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela Villarreal", clientId: _heb));
        await WithDb(db => db.AcceptClientNotice(gabriela.Uid));
        var portal = Client(gabriela.AuthUid);

        // Only an Administrador may opt in; «me» says so.
        var monica = Client(_monica.AuthUid);
        Assert.Equal(HttpStatusCode.BadRequest, (await monica.PutAsJsonAsync("/v1/me/profile", new { phone = (string?)null, unansweredCommentsDigest = true })).StatusCode);
        var me = await BodyOf(await adminHttp.PutAsJsonAsync("/v1/me/profile", new { phone = (string?)null, unansweredCommentsDigest = true }));
        Assert.True(me.GetProperty("unansweredCommentsDigest").GetBoolean());
        Assert.True((await BodyOf(await adminHttp.GetAsync("/v1/me"))).GetProperty("unansweredCommentsDigest").GetBoolean());
        // Saving the phone alone leaves the choice as it is.
        Assert.True((await BodyOf(await adminHttp.PutAsJsonAsync("/v1/me/profile", new { phone = (string?)null }))).GetProperty("unansweredCommentsDigest").GetBoolean());

        Assert.Equal(HttpStatusCode.OK, (await portal.PostAsJsonAsync($"/v1/client-portal/openings/{_opening}/comments", new { body = "¿Hay avances?" })).StatusCode);
        await Job("notifications-digest");

        var line = Assert.Single(await Of(admin.Uid));
        Assert.Equal(NotificationKind.UnansweredComments, line.Kind);
        Assert.Equal("HEB – Auxiliar de limpieza: comentario del cliente sin responder", line.Title);
        Assert.Equal($"/vacantes/{_opening}?tab=comentarios", line.Link);
        Assert.Contains("comentario del cliente sin responder", Assert.Single(Factory.Email.To(admin.Email)).Subject, StringComparison.Ordinal);
        Assert.Empty(await Of(other.Uid));

        // An internal note answers nothing; a reply to the client does, and the next day there is no line.
        await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Revisar", visibleToClient = false });
        Factory.Clock.Now = DateTimeOffset.UtcNow.AddDays(1);
        await Job("notifications-digest");
        Assert.Equal(2, (await Of(admin.Uid)).Count);
        await _owner.PostAsJsonAsync($"/v1/openings/{_opening}/comments", new { body = "Sí, mañana", visibleToClient = true });
        Factory.Clock.Now = DateTimeOffset.UtcNow.AddDays(2);
        await Job("notifications-digest");
        Assert.Equal(2, (await Of(admin.Uid)).Count);
    }

    [Fact]
    public async Task Document_expiry_tells_at_30_and_at_7_days_and_an_idle_vacante_tells_its_lider_once()
    {
        await ArrangeRecruiting();
        var (_, person, _) = await Capture();
        var types = await DocumentTypes();
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-6));
        await Upload(_owner, person, types["INE"], today.AddDays(20).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
        // The vacante's last move was 10 days ago.
        await WithDb(async db =>
        {
            await db.Set<JobOpening>().Where(o => o.Uid == _opening).ExecuteUpdateAsync(s => s.SetProperty(o => o.UpdatedAt, DateTimeOffset.UtcNow.AddDays(-10)));
            await db.Database.ExecuteSqlAsync($"UPDATE platform.candidate_stage_history SET changed_at = now() - interval '10 days'");
        });

        await Job("document-expiry");
        await Job("document-expiry");
        var items = await Of(_monica.Uid);
        Assert.Equal([NotificationKind.DocumentExpiring, NotificationKind.OpeningIdle], items.Select(n => n.Kind).Order());
        Assert.Contains("10 días sin actividad", items.Single(n => n.Kind == NotificationKind.OpeningIdle).Title, StringComparison.Ordinal);

        await WithDb(db => db.Set<PersonDocument>().Where(d => d.PersonId == person)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.ExpiresAt, today.AddDays(5))));
        await Job("document-expiry");
        Assert.Equal(2, (await Of(_monica.Uid)).Count(n => n.Kind == NotificationKind.DocumentExpiring));

        // The digest emails her unread items once.
        await Job("notifications-digest");
        await Job("notifications-digest");
        var mail = Assert.Single(Factory.Email.To(_monica.Email));
        Assert.Equal("Tienes 3 avisos en la plataforma", mail.Subject);
        Assert.Contains("/mis-vacantes/", mail.Html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_period_in_review_tells_prenomina_holders_of_that_client_and_an_invitation_welcomes_the_user()
    {
        var owner = await WithDb(db => db.AddUser(UserRole.Administrator, "Dueño", grants: PermissionModules.All.Select(m => new UserPermission { Module = m })));
        _owner = Client(owner.AuthUid);
        var ecovia = await WithDb(db => db.AddClient("ECOVIA"));
        var other = await WithDb(db => db.AddClient("HEB"));
        var (hebOnly, _) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.PayrollPrepayroll, ClientId = other.Uid });
        var group = (await BodyOf(await _owner.PostAsJsonAsync("/v1/payroll/groups", PayrollGroupTests.NewGroup(ecovia.Uid)))).GetProperty("id").GetGuid();
        await _owner.PostAsJsonAsync($"/v1/payroll/groups/{group}/positions", PayrollGroupTests.NewPosition(validFrom: "2020-01-01"));
        var period = (await BodyOf(await _owner.PostAsJsonAsync($"/v1/payroll/groups/{group}/periods", new { date = "2026-09-14" }))).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsync($"/v1/payroll/periods/{period}/close-capture", null)).StatusCode);
        var told = Assert.Single(await Of(owner.Uid));
        Assert.Equal((NotificationKind.PeriodInReview, $"/prenomina?period={period}"), (told.Kind, told.Link));
        Assert.Empty(await Of(hebOnly.Uid));

        var invited = await BodyOf(await _owner.PostAsJsonAsync("/v1/users", new
        {
            displayName = "Nueva Reclutadora",
            email = $"nueva-{Guid.NewGuid():N}@example.test",
            role = "recruiter",
            clientId = (Guid?)null,
            clientContactId = (Guid?)null,
            mfaRequired = false,
            grants = (object?)null,
        }));
        var newUser = invited.GetProperty("user").GetProperty("id").GetGuid();
        Assert.Equal(NotificationKind.UserInvited, Assert.Single(await Of(newUser)).Kind);
    }

    [Fact]
    public async Task A_day_that_closes_without_the_expected_capture_tells_who_captures_for_that_client_once()
    {
        _owner = await AsOwner();
        var ecovia = await WithDb(db => db.AddClient("ECOVIA"));
        var group = (await BodyOf(await _owner.PostAsJsonAsync("/v1/payroll/groups", PayrollGroupTests.NewGroup(ecovia.Uid)))).GetProperty("id").GetGuid();
        var position = (await BodyOf(await _owner.PostAsJsonAsync($"/v1/payroll/groups/{group}/positions", PayrollGroupTests.NewPosition(validFrom: "2020-01-01"))))
            .GetProperty("positions")[0].GetProperty("id").GetGuid();
        var site = (await BodyOf(await _owner.PostAsJsonAsync($"/v1/clients/{ecovia.Uid}/sites", new { name = "Estación Centro", zoneId = (Guid?)null })))
            .GetProperty("sites")[0].GetProperty("id").GetGuid();
        var employee = await WithDb(async db =>
        {
            var p = await db.AddPerson("ANA", "PÉREZ", "LÓPEZ");
            var e = new Employee { PersonId = p.Uid, PayrollGroupId = group, PositionId = position, Shift = "C/DÍA", HiredAt = new DateOnly(2026, 1, 1) };
            db.Add(e);
            await db.SaveChangesAsync();
            return e.Uid;
        });
        var schedule = await _owner.PostAsJsonAsync($"/v1/employees/{employee}/schedules", new
        {
            clientSiteId = site,
            weekdays = new[] { 1, 2, 3, 4, 5, 6, 7 },
            oneOffDate = (string?)null,
            startTime = "07:00:00",
            endTime = "19:00:00",
            validFrom = "2026-10-01",
            validTo = (string?)null,
            jobDescription = (string?)null,
        });
        Assert.True(schedule.IsSuccessStatusCode, await schedule.Content.ReadAsStringAsync());
        var (supervisor, _) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.PayrollAttendance, ClientId = ecovia.Uid });

        Factory.Clock.SetMonterrey(new DateTime(2026, 10, 14, 10, 0, 0));
        await Job("attendance-lock");
        await Job("attendance-lock");
        var told = Assert.Single(await Of(supervisor.Uid));
        Assert.Equal((NotificationKind.AttendanceMissing, "ECOVIA · VALIDADORES 12 HRS: 1 sin captura el 13/10/2026"), (told.Kind, told.Title));
    }
}
