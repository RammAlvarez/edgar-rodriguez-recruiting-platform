using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Catalogs;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// «Mi día» (PLAN D142, audit §9 #12: R-3, R-23): today's and tomorrow's interviews, those waiting for a result, uploads to
/// review, unanswered client comments, candidates stalled for 5 days or more and Apto without the transfer consent — all in the
/// caller's scope; and the lists' stage age and «Última actividad».
/// </summary>
public sealed class MyDayTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private User _monica = null!;
    private User _laura = null!;
    private Guid _heb;
    private Guid _mine;
    private Guid _theirs;

    private async Task Arrange()
    {
        // Monday 4 January 2027, 9:00 in Monterrey.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _heb = (await WithDb(db => db.AddClient("HEB"))).Uid;
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _laura = await WithDb(db => db.AddUser(UserRole.Recruiter, "Laura Treviño"));
        _admin = await AsOwner();
        _mine = await Opening(_monica.Uid, "Cajero");
        _theirs = await Opening(_laura.Uid, "Almacenista");
    }

    private async Task<Guid> Opening(Guid lead, string position) =>
        (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb, lead, position)))).GetProperty("id").GetGuid();

    private async Task<(Guid Candidate, Guid Person)> Capture(Guid opening, string first)
    {
        var c = await BodyOf(await _admin.PostAsJsonAsync("/v1/candidates", CandidateTests.NewCandidate(opening,
            new { firstNames = first, lastNamePaternal = "Leal", lastNameMaternal = "Garza", isForeign = false })));
        return (c.GetProperty("id").GetGuid(), c.GetProperty("person").GetProperty("id").GetGuid());
    }

    private async Task Schedule(Guid candidate, string at) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/interviews",
            new { scheduledAt = at, interviewerId = _monica.Uid, location = "Sucursal Centro", outcome = "pending", notes = (string?)null })).StatusCode);

    private async Task Move(Guid candidate, string stage) =>
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/candidates/{candidate}/stage",
            new { stage, reason = (string?)null, hiredAt = (string?)null })).StatusCode);

    private static async Task<JsonElement> MyDay(HttpClient http)
    {
        var response = await http.GetAsync("/v1/my-day");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await BodyOf(response);
    }

    private static List<string> Names(JsonElement day, string list) =>
        day.GetProperty(list).EnumerateArray().Select(x => x.GetProperty("candidateName").GetString()!).ToList();

    [Fact]
    public async Task A_long_backlog_of_past_interviews_never_pushes_todays_out()
    {
        // Review round 1: the upcoming and the awaiting-result lists are read apart, each with its own limit.
        await Arrange();
        var (ana, _) = await Capture(_mine, "Ana");
        var start = new DateTimeOffset(2027, 1, 1, 15, 0, 0, TimeSpan.Zero);
        await WithDb(async db =>
        {
            for (var i = 0; i < 2 * Platform.Recruiting.Dashboard.MyDayEndpoints.Limit + 5; i++)
                db.Add(new Interview { CandidateId = ana, ScheduledAt = start.AddMinutes(i), InterviewerId = _monica.Uid });
            await db.SaveChangesAsync();
        });
        await Schedule(ana, "2027-01-04T22:00:00Z");
        await Schedule(ana, "2027-01-05T16:00:00Z");

        var day = await MyDay(Client(_monica.AuthUid));
        Assert.Equal(2, day.GetProperty("interviews").GetArrayLength());
        Assert.Equal(Platform.Recruiting.Dashboard.MyDayEndpoints.Limit, day.GetProperty("awaitingResult").GetArrayLength());
    }

    [Fact]
    public async Task Interviews_today_and_tomorrow_and_those_waiting_for_a_result_in_her_scope_only()
    {
        await Arrange();
        var (rosa, _) = await Capture(_mine, "Rosa");
        var (ana, _) = await Capture(_mine, "Ana");
        var (eva, _) = await Capture(_mine, "Eva");
        var (luis, _) = await Capture(_mine, "Luis");
        var (otra, _) = await Capture(_theirs, "Otra");
        await Schedule(rosa, "2027-01-04T21:00:00Z"); // today 15:00
        await Schedule(ana, "2027-01-05T16:00:00Z"); // tomorrow 10:00
        await Schedule(eva, "2027-01-01T16:00:00Z"); // three days ago, no result yet
        await Schedule(luis, "2027-01-07T16:00:00Z"); // later this week: not today's work
        await Schedule(otra, "2027-01-04T22:00:00Z"); // Laura's vacante

        var day = await MyDay(Client(_monica.AuthUid));

        var interviews = day.GetProperty("interviews").EnumerateArray().ToList();
        Assert.Equal(["Rosa Leal Garza", "Ana Leal Garza"], interviews.Select(i => i.GetProperty("candidateName").GetString()));
        Assert.Equal([false, true], interviews.Select(i => i.GetProperty("tomorrow").GetBoolean()));
        Assert.Equal("Mónica Soto", interviews[0].GetProperty("interviewer").GetString());
        Assert.Equal("HEB – Cajero", interviews[0].GetProperty("openingName").GetString());
        Assert.Equal(["Eva Leal Garza"], Names(day, "awaitingResult"));

        // Cover mode is the covered recruiter's day.
        var (admin, _) = await SignedIn(UserRole.Administrator, new UserPermission { Module = PermissionModule.Recruiting });
        var covering = await MyDay(Client(admin.AuthUid, actingFor: _laura.Uid.ToString()));
        Assert.Equal(["Otra Leal Garza"], Names(covering, "interviews"));
    }

    [Fact]
    public async Task Uploads_waiting_for_review_one_row_per_candidate_with_the_documents_named()
    {
        await Arrange();
        var (rosa, person) = await Capture(_mine, "Rosa");
        var (_, other) = await Capture(_theirs, "Otra");
        await WithDb(async db =>
        {
            var types = await db.Set<DocumentType>().Where(t => t.Code == "INE" || t.Code == "CURP" || t.Code == "RFC")
                .ToDictionaryAsync(t => t.Code, t => t.Uid);
            PersonDocument Doc(Guid p, string code, DocumentStatus status) => new()
            {
                PersonId = p,
                DocumentTypeId = types[code],
                Status = status,
                StorageKey = $"k/{Guid.NewGuid():N}",
                OriginalFilename = "a.pdf",
                ContentType = "application/pdf",
                SizeBytes = 10,
            };
            db.AddRange(Doc(person, "INE", DocumentStatus.Delivered), Doc(person, "CURP", DocumentStatus.Delivered),
                Doc(person, "RFC", DocumentStatus.Validated), Doc(other, "INE", DocumentStatus.Delivered));
            await db.SaveChangesAsync();
        });

        var row = Assert.Single((await MyDay(Client(_monica.AuthUid))).GetProperty("documentsToReview").EnumerateArray());
        Assert.Equal(rosa, row.GetProperty("candidateId").GetGuid());
        Assert.Equal(2, row.GetProperty("documents").GetArrayLength());
        Assert.Contains("CURP", row.GetProperty("documents").EnumerateArray().Select(d => d.GetString()));

        // A closed application has nothing to review.
        await _admin.PostAsJsonAsync($"/v1/candidates/{rosa}/stage", new { stage = "discarded", reason = "No contesta", hiredAt = (string?)null });
        Assert.Empty((await MyDay(Client(_monica.AuthUid))).GetProperty("documentsToReview").EnumerateArray());
    }

    [Fact]
    public async Task A_client_comment_is_unanswered_until_a_reply_the_client_can_read()
    {
        await Arrange();
        var gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela Villarreal", clientId: _heb));
        await WithDb(db => db.AcceptClientNotice(gabriela.Uid));
        var portal = Client(gabriela.AuthUid);
        Assert.Equal(HttpStatusCode.OK, (await portal.PostAsJsonAsync($"/v1/client-portal/openings/{_mine}/comments", new { body = "¿Avances?" })).StatusCode);
        await portal.PostAsJsonAsync($"/v1/client-portal/openings/{_theirs}/comments", new { body = "¿Y aquí?" });
        var monica = Client(_monica.AuthUid);

        var comment = Assert.Single((await MyDay(monica)).GetProperty("unansweredComments").EnumerateArray());
        Assert.Equal(_mine, comment.GetProperty("openingId").GetGuid());
        Assert.Equal("¿Avances?", comment.GetProperty("body").GetString());

        await monica.PostAsJsonAsync($"/v1/openings/{_mine}/comments", new { body = "Nota", visibleToClient = false });
        Assert.Single((await MyDay(monica)).GetProperty("unansweredComments").EnumerateArray());
        await monica.PostAsJsonAsync($"/v1/openings/{_mine}/comments", new { body = "Mañana le cuento", visibleToClient = true });
        Assert.Empty((await MyDay(monica)).GetProperty("unansweredComments").EnumerateArray());
    }

    [Fact]
    public async Task Stalled_after_five_days_in_a_stage_and_Apto_without_the_transfer_consent()
    {
        await Arrange();
        var (rosa, _) = await Capture(_mine, "Rosa");
        var (ana, anaPerson) = await Capture(_mine, "Ana");
        var (eva, evaPerson) = await Capture(_mine, "Eva");
        await Move(ana, "suitable");
        await Move(eva, "suitable");
        await WithDb(db => db.AcceptCandidateNotice(evaPerson));
        // Rosa's capture was six days ago; Ana moved today.
        await WithDb(db => db.Set<CandidateStageChange>().Where(h => h.CandidateId == rosa)
            .ExecuteUpdateAsync(u => u.SetProperty(h => h.ChangedAt, h => h.ChangedAt.AddDays(-6))));

        var day = await MyDay(Client(_monica.AuthUid));

        var stalled = Assert.Single(day.GetProperty("stalled").EnumerateArray());
        Assert.Equal(("Rosa Leal Garza", "new", 6), (stalled.GetProperty("candidateName").GetString(), stalled.GetProperty("stage").GetString(),
            stalled.GetProperty("daysInStage").GetInt32()));
        Assert.Equal(5, day.GetProperty("stalledDays").GetInt32());
        Assert.Equal(["Ana Leal Garza"], Names(day, "pendingAuthorization"));
        Assert.NotEqual(Guid.Empty, anaPerson);
    }

    [Fact]
    public async Task The_lists_carry_the_stage_age_and_the_last_activity()
    {
        await Arrange();
        var (rosa, _) = await Capture(_mine, "Rosa");
        await Move(rosa, "contacted");
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 6, 9, 0, 0));
        await _admin.PostAsJsonAsync($"/v1/candidates/{rosa}/notes", new { contentHtml = "<p>Llamar</p>", contentJson = (string?)null });

        var row = Assert.Single((await BodyOf(await Client(_monica.AuthUid).GetAsync("/v1/candidates"))).EnumerateArray());
        Assert.Equal(new DateTimeOffset(2027, 1, 4, 15, 0, 0, TimeSpan.Zero), row.GetProperty("stageSince").GetDateTimeOffset());
        Assert.True(row.GetProperty("lastActivityAt").GetDateTimeOffset() >= row.GetProperty("stageSince").GetDateTimeOffset());

        var opening = (await BodyOf(await Client(_monica.AuthUid).GetAsync("/v1/openings"))).EnumerateArray().Single();
        Assert.Equal(JsonValueKind.String, opening.GetProperty("lastActivityAt").ValueKind);
    }

    [Fact]
    public async Task Only_staff_with_recruiting_open_it()
    {
        await Arrange();
        Assert.Equal(HttpStatusCode.OK, (await Client(_monica.AuthUid).GetAsync("/v1/my-day")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await As(UserRole.Administrator, PermissionModule.Users)).GetAsync("/v1/my-day")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await As(UserRole.Client)).GetAsync("/v1/my-day")).StatusCode);
    }
}
