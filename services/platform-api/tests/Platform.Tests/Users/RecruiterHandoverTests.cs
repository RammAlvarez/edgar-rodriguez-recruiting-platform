using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Auth;
using Platform.Core.Access;
using Platform.Core.Audit;
using Platform.Core.Notifications;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;
using Platform.Tests.Recruiting;
using Platform.Tests.Support;

namespace Platform.Tests.Users;

/// <summary>
/// PLAN D122 (audit E-3): deactivating a Reclutador who still carries work needs a replacement, who receives her líder roles and
/// her candidates in process in the same transaction, with one bell; closed work stays hers; cover mode reads her history.
/// </summary>
public sealed class RecruiterHandoverTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _owner = null!;
    private User _laura = null!;
    private User _monica = null!;
    private User _pedro = null!;
    private Guid _heb;
    private Guid _ledWithApoyo;
    private Guid _ledAlone;
    private Guid _supported;
    private Guid _cancelled;
    private Guid _open1;
    private Guid _open2;
    private Guid _discarded;
    private Guid _onCancelled;
    private string _openEmail = null!;
    private string _discardedEmail = null!;

    private static async Task<Guid> IdOf(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await BodyOf(response)).GetProperty("id").GetGuid();
    }

    private async Task<User> Recruiter(string name) => await WithDb(async db =>
    {
        var u = await db.AddUser(UserRole.Recruiter, name);
        u.Phone = "8115550100";
        await db.SaveChangesAsync();
        return u;
    });

    private async Task<Guid> Capture(Guid opening, string email) =>
        await IdOf(await _owner.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening, new
        {
            firstNames = "Diana",
            lastNamePaternal = "Leal",
            isForeign = false,
            email,
        })));

    /// <summary>
    /// Laura leads two live vacantes (one with Mónica as apoyo) and a cancelled one, supports Pedro's; two candidates in process,
    /// one discarded, one on the cancelled vacante.
    /// </summary>
    private async Task Arrange()
    {
        _heb = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _laura = await Recruiter("Laura Treviño");
        _monica = await Recruiter("Mónica Soto");
        _pedro = await Recruiter("Pedro Ruiz");
        _owner = await AsOwner();
        _ledWithApoyo = await IdOf(await _owner.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, _laura.Uid)));
        _ledAlone = await IdOf(await _owner.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, _laura.Uid, "Cajero")));
        _supported = await IdOf(await _owner.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, _pedro.Uid, "Almacenista")));
        _cancelled = await IdOf(await _owner.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, _laura.Uid, "Chofer")));
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/recruiters/{_monica.Uid}/openings",
            new { openingIds = new[] { _ledWithApoyo }, role = "support" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/recruiters/{_laura.Uid}/openings",
            new { openingIds = new[] { _supported }, role = "support" })).StatusCode);

        _openEmail = $"cand-{Guid.NewGuid():N}@example.test";
        _discardedEmail = $"cand-{Guid.NewGuid():N}@example.test";
        _open1 = await Capture(_ledWithApoyo, _openEmail);
        _discarded = await Capture(_ledWithApoyo, _discardedEmail);
        _open2 = await Capture(_ledAlone, $"cand-{Guid.NewGuid():N}@example.test");
        _onCancelled = await Capture(_cancelled, $"cand-{Guid.NewGuid():N}@example.test");
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/candidates/{_discarded}/stage",
            new { stage = "discarded", reason = "No contesta" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _owner.PostAsJsonAsync($"/v1/openings/{_cancelled}/status",
            new { status = "cancelled", reason = "El cliente lo cubrió" })).StatusCode);
    }

    private static object Edit(User u, bool active, Guid? replacement = null) => new
    {
        email = u.Email,
        displayName = u.DisplayName,
        role = "recruiter",
        clientId = (Guid?)null,
        isActive = active,
        mfaRequired = false,
        grants = (object?)null,
        replacementRecruiterId = replacement,
    };

    private Task<List<JobOpeningRecruiter>> Slots(Guid opening) =>
        WithDb(db => db.Set<JobOpeningRecruiter>().AsNoTracking().Where(r => r.JobOpeningId == opening).ToListAsync());

    private Task<Guid?> RecruiterOf(Guid candidate) =>
        WithDb(db => db.Set<Candidate>().Where(c => c.Uid == candidate).Select(c => c.RecruiterId).SingleAsync());

    [Fact]
    public async Task The_workload_counts_her_live_work_and_suggests_the_only_apoyo()
    {
        await Arrange();
        var work = await BodyOf(await _owner.GetAsync($"/v1/users/{_laura.Uid}/workload"));

        Assert.Equal(2, work.GetProperty("leadOpenings").GetInt32());
        Assert.Equal(1, work.GetProperty("supportOpenings").GetInt32());
        Assert.Equal(2, work.GetProperty("openCandidates").GetInt32());
        Assert.Equal(_monica.Uid, work.GetProperty("suggestedReplacementId").GetGuid());
        var options = work.GetProperty("replacements").EnumerateArray().Select(o => o.GetProperty("id").GetGuid()).ToList();
        Assert.Contains(_monica.Uid, options);
        Assert.Contains(_pedro.Uid, options);
        Assert.DoesNotContain(_laura.Uid, options);
    }

    [Fact]
    public async Task Deactivating_her_without_a_replacement_answers_400_and_changes_nothing()
    {
        await Arrange();
        var response = await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false));

        Assert.Equal([UserMessages.ReplacementRequired], (await ErrorsOf(response))["replacementRecruiterId"]);
        Assert.True(await WithDb(db => db.Set<User>().Where(u => u.Uid == _laura.Uid).Select(u => u.IsActive).SingleAsync()));
        Assert.Equal(_laura.Uid, await RecruiterOf(_open1));

        var inactive = await WithDb(db => db.AddUser(UserRole.Recruiter, "Inactiva", active: false));
        foreach (var bad in new[] { _laura.Uid, inactive.Uid })
            Assert.Equal([UserMessages.ReplacementInvalid],
                (await ErrorsOf(await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, false, bad))))["replacementRecruiterId"]);
    }

    [Fact]
    public async Task With_a_replacement_her_live_work_moves_and_closed_work_stays_hers()
    {
        await Arrange();
        var response = await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False((await BodyOf(response)).GetProperty("isActive").GetBoolean());

        // Líder → Mónica (already apoyo there: promoted, one row), and on the vacante she led alone.
        foreach (var id in new[] { _ledWithApoyo, _ledAlone })
        {
            var slots = await Slots(id);
            var lead = Assert.Single(slots, s => s.IsLead);
            Assert.Equal(_monica.Uid, lead.UserId);
            Assert.DoesNotContain(slots, s => s.UserId == _laura.Uid);
            Assert.Equal(_monica.Uid, await WithDb(db => db.Set<JobOpening>().Where(o => o.Uid == id).Select(o => o.LeadRecruiterId).SingleAsync()));
        }
        Assert.Single(await Slots(_ledWithApoyo));
        // Her apoyo slot goes; Pedro still leads, Mónica is not added.
        var supported = await Slots(_supported);
        Assert.Equal(_pedro.Uid, Assert.Single(supported).UserId);
        // A cancelled vacante keeps her as its historical líder.
        Assert.Equal(_laura.Uid, Assert.Single(await Slots(_cancelled), s => s.IsLead).UserId);

        Assert.Equal(_monica.Uid, await RecruiterOf(_open1));
        Assert.Equal(_monica.Uid, await RecruiterOf(_open2));
        Assert.Equal(_laura.Uid, await RecruiterOf(_discarded));
        Assert.Equal(_laura.Uid, await RecruiterOf(_onCancelled));

        // Audited as usual, and the vacante's Actividad says who left and who leads.
        var audit = await WithDb(db => db.Set<AuditEntry>().AsNoTracking()
            .Where(a => a.TableName == "candidates" && a.RowId == _open1 && a.Action == AuditAction.Update).ToListAsync());
        Assert.Contains(audit, a => a.After!.Contains(_monica.Uid.ToString(), StringComparison.Ordinal));
        var events = await WithDb(db => db.Set<JobOpeningEvent>().Where(e => e.JobOpeningId == _ledWithApoyo).ToListAsync());
        Assert.Contains(events, e => e.Kind == OpeningEventKind.RecruiterRemoved && e.RecruiterUserId == _laura.Uid);
        Assert.Contains(events, e => e.Kind == OpeningEventKind.LeadChanged && e.RecruiterUserId == _monica.Uid);
    }

    [Fact]
    public async Task The_replacement_gets_one_bell_that_sums_it_up()
    {
        await Arrange();
        var before = await WithDb(db => db.Set<Notification>().CountAsync(n => n.UserId == _monica.Uid));
        Assert.Equal(HttpStatusCode.OK,
            (await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid))).StatusCode);

        var added = await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid).OrderBy(n => n.Id).Skip(before).ToListAsync());
        var bell = Assert.Single(added);
        Assert.Equal(NotificationKind.WorkReassigned, bell.Kind);
        Assert.Equal("Recibiste el trabajo de Laura Treviño", bell.Title);
        Assert.Equal("Ahora lideras 2 vacantes y llevas 2 candidatos en proceso.", bell.Body);
        Assert.Equal("/mis-vacantes", bell.Link);
    }

    [Fact]
    public async Task The_portals_never_show_an_inactive_recruiter_as_the_contact()
    {
        await Arrange();
        await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid));

        var open = Assert.Single((await BodyOf(await AsEmail(_openEmail).GetAsync("/v1/candidate-portal/applications"))).EnumerateArray());
        Assert.Equal("Mónica Soto", open.GetProperty("recruiterName").GetString());
        var closed = Assert.Single((await BodyOf(await AsEmail(_discardedEmail).GetAsync("/v1/candidate-portal/applications"))).EnumerateArray());
        Assert.Equal(JsonValueKind.Null, closed.GetProperty("recruiterName").ValueKind);
        Assert.Equal(JsonValueKind.Null, closed.GetProperty("recruiterPhone").ValueKind);

        var portalUser = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela", clientId: _heb));
        await WithDb(db => db.AcceptClientNotice(portalUser.Uid));
        var cards = (await BodyOf(await Client(portalUser.AuthUid).GetAsync("/v1/client-portal/openings"))).EnumerateArray()
            .ToDictionary(c => c.GetProperty("id").GetGuid());
        Assert.Equal("Mónica Soto", cards[_ledWithApoyo].GetProperty("leadRecruiterName").GetString());
        Assert.Equal(JsonValueKind.Null, cards[_cancelled].GetProperty("leadRecruiterName").ValueKind);
        Assert.Equal(JsonValueKind.Null, cards[_cancelled].GetProperty("leadRecruiterPhone").ValueKind);
    }

    [Fact]
    public async Task Her_pending_interviews_still_to_come_go_to_the_replacement_and_past_ones_stay_hers()
    {
        await Arrange();
        async Task<Guid> Schedule(Guid candidate, DateTimeOffset at, string outcome = "pending") =>
            await IdOf(await _owner.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews", new
            {
                scheduledAt = at,
                interviewerId = _laura.Uid,
                location = "Oficinas Mitras",
                outcome,
                notes = (string?)null,
            }));
        var now = Factory.Clock.UtcNow;
        var upcoming = await Schedule(_open1, now.AddDays(3));
        // On a candidate of Pedro's vacante: she interviews there although the application is not hers.
        var other = await Capture(_supported, $"cand-{Guid.NewGuid():N}@example.test");
        var upcomingElsewhere = await Schedule(other, now.AddDays(5));
        var past = await Schedule(_open2, now.AddDays(-3), "attended");

        var work = await BodyOf(await _owner.GetAsync($"/v1/users/{_laura.Uid}/workload"));
        Assert.Equal(2, work.GetProperty("pendingInterviews").GetInt32());

        Assert.Equal(HttpStatusCode.OK,
            (await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid))).StatusCode);

        Task<Guid?> InterviewerOf(Guid id) =>
            WithDb(db => db.Set<Interview>().Where(i => i.Uid == id).Select(i => i.InterviewerId).SingleAsync());
        Assert.Equal(_monica.Uid, await InterviewerOf(upcoming));
        Assert.Equal(_monica.Uid, await InterviewerOf(upcomingElsewhere));
        Assert.Equal(_laura.Uid, await InterviewerOf(past));
        var bell = await WithDb(db => db.Set<Notification>().Where(n => n.UserId == _monica.Uid && n.Kind == NotificationKind.WorkReassigned)
            .OrderByDescending(n => n.Id).FirstAsync());
        Assert.EndsWith("y tienes 2 entrevistas pendientes.", bell.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_result_of_a_past_interview_of_a_deactivated_interviewer_can_still_be_recorded()
    {
        await Arrange();
        object Body(Guid interviewer, string outcome) => new
        {
            scheduledAt = Factory.Clock.UtcNow.AddDays(-1),
            interviewerId = interviewer,
            location = "Oficinas Mitras",
            outcome,
            notes = (string?)null,
        };
        var past = await IdOf(await _owner.PostAsJsonAsync($"/v1/candidates/{_open1}/interviews", Body(_laura.Uid, "pending")));
        Assert.Equal(HttpStatusCode.OK,
            (await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid))).StatusCode);

        // «Asistió» on her past interview sends her back unchanged: only a new entrevistador must be active (D122).
        var saved = await _owner.PutAsJsonAsync($"/v1/candidates/{_open1}/interviews/{past}", Body(_laura.Uid, "attended"));
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var interview = await WithDb(db => db.Set<Interview>().AsNoTracking().SingleAsync(i => i.Uid == past));
        Assert.Equal(_laura.Uid, interview.InterviewerId);
        Assert.Equal(InterviewOutcome.Attended, interview.Outcome);

        // Choosing her for another interview is still refused.
        Assert.Equal(["Elige un entrevistador del equipo."], (await ErrorsOf(await _owner.PostAsJsonAsync(
            $"/v1/candidates/{_open2}/interviews", Body(_laura.Uid, "pending"))))["interviewerId"]);
    }

    [Fact]
    public async Task Two_crossed_deactivations_at_once_hand_over_once_without_a_deadlock()
    {
        await Arrange();
        // Mónica is apoyo of one of Laura's vacantes, so both carry work: each is the other's replacement.
        var results = await Task.WhenAll(
            _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid)),
            _owner.PutAsJsonAsync($"/v1/users/{_monica.Uid}", Edit(_monica, active: false, _laura.Uid)));

        // Locked in uid order: one goes through, the other then finds its replacement inactive (400), never a 500 or a 409.
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.BadRequest], results.Select(r => r.StatusCode).Order());
        var active = await WithDb(db => db.Set<User>().Where(u => u.Uid == _laura.Uid || u.Uid == _monica.Uid)
            .Select(u => u.IsActive).ToListAsync());
        Assert.Single(active, a => a);
    }

    [Fact]
    public async Task An_interviewer_with_only_pending_interviews_needs_a_replacement()
    {
        await Arrange();
        var sofia = await Recruiter("Sofía Garza");
        await IdOf(await _owner.PostAsJsonAsync($"/v1/candidates/{_open1}/interviews", new
        {
            scheduledAt = Factory.Clock.UtcNow.AddDays(2),
            interviewerId = sofia.Uid,
            location = (string?)null,
            outcome = "pending",
            notes = (string?)null,
        }));

        Assert.Equal([UserMessages.ReplacementRequired],
            (await ErrorsOf(await _owner.PutAsJsonAsync($"/v1/users/{sofia.Uid}", Edit(sofia, active: false))))["replacementRecruiterId"]);
        Assert.Equal(HttpStatusCode.OK,
            (await _owner.PutAsJsonAsync($"/v1/users/{sofia.Uid}", Edit(sofia, active: false, _monica.Uid))).StatusCode);
    }

    [Fact]
    public async Task Deactivating_a_recruiter_with_no_work_needs_no_replacement()
    {
        var owner = await AsOwner();
        var sofia = await Recruiter("Sofía Garza");
        var response = await owner.PutAsJsonAsync($"/v1/users/{sofia.Uid}", Edit(sofia, active: false));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var work = await BodyOf(await owner.GetAsync($"/v1/users/{sofia.Uid}/workload"));
        Assert.Equal(0, work.GetProperty("leadOpenings").GetInt32() + work.GetProperty("openCandidates").GetInt32());
    }

    [Fact]
    public async Task Cover_mode_of_an_inactive_recruiter_reads_her_history_and_writes_nothing()
    {
        await Arrange();
        await _owner.PutAsJsonAsync($"/v1/users/{_laura.Uid}", Edit(_laura, active: false, _monica.Uid));
        var edgar = await WithDb(db => db.AddUser(UserRole.Administrator, "Edgar",
            grants: PermissionModules.All.Select(m => new UserPermission { Module = m })));
        var covering = Client(edgar.AuthUid, actingFor: _laura.Uid.ToString());

        var me = await BodyOf(await covering.GetAsync("/v1/me"));
        Assert.Equal("Laura Treviño", me.GetProperty("actingFor").GetProperty("displayName").GetString());
        var openings = (await BodyOf(await covering.GetAsync("/v1/openings"))).EnumerateArray().Select(o => o.GetProperty("id").GetGuid()).ToList();
        Assert.Equal([_cancelled], openings);

        var write = await covering.PostAsJsonAsync($"/v1/openings/{_cancelled}/comments", new { body = "Hola", visibleToClient = false });
        Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
        Assert.Equal(AccessMessages.CoverModeReadOnly, await DetailOf(write));

        // An export reads: it goes through (it writes only its audit row).
        var export = await covering.PostAsJsonAsync("/v1/recruiting-reports/exports", new { report = "open_openings", format = "xlsx" });
        Assert.Equal(HttpStatusCode.OK, export.StatusCode);
    }

    [Theory]
    [InlineData("POST", "/v1/recruiting-reports/exports", true)]
    [InlineData("POST", "/v1/payroll-reports/exports", true)]
    [InlineData("POST", "/v1/payroll/periods/0193a8f0-0000-7000-8000-000000000001/exports", true)]
    [InlineData("POST", "/v1/payroll/payment-batches/0193a8f0-0000-7000-8000-000000000001/download", true)]
    [InlineData("POST", "/v1/card-batches/0193a8f0-0000-7000-8000-000000000001/download", true)]
    [InlineData("GET", "/v1/openings", true)]
    [InlineData("PUT", "/v1/recruiting-reports/exports", false)]
    [InlineData("POST", "/v1/recruiting-reports/exports/extra", false)]
    [InlineData("POST", "/v1/payroll/periods/not-a-guid/exports", false)]
    [InlineData("POST", "/v1/payroll/periods/0193a8f0-0000-7000-8000-000000000001/close", false)]
    [InlineData("POST", "/v1/payroll/payment-batches/0193a8f0-0000-7000-8000-000000000001/uploaded", false)]
    [InlineData("POST", "/v1/openings/0193a8f0-0000-7000-8000-000000000001/comments", false)]
    public void Cover_mode_of_an_inactive_recruiter_allows_only_reads_and_the_listed_exports(string method, string path, bool allowed)
    {
        var http = new DefaultHttpContext();
        http.Request.Method = method;
        http.Request.Path = path;
        Assert.Equal(allowed, AuthenticationMiddleware.ReadsOnly(http.Request));
    }
}
