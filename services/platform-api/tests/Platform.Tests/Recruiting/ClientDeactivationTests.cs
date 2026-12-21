using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Access;
using Platform.Core.Audit;
using Platform.Core.Clients;
using Platform.Core.Users;
using Platform.Payroll.Groups;
using Platform.Payroll.Staff;
using Platform.Recruiting.Openings;
using Platform.Tests.Support;

namespace Platform.Tests.Recruiting;

/// <summary>
/// Deactivating a client (audit §9 #28: A-17; PLAN D152): what it leaves behind, and the optional pause of its open vacantes (D118
/// effects) and deactivation of its portal users — nothing else enforced, everything audited.
/// </summary>
public sealed class ClientDeactivationTests(ApiFactory factory) : ApiTest(factory)
{
    private HttpClient _admin = null!;
    private Client _heb = null!;
    private User _monica = null!;
    private User _gabriela = null!;
    private Guid _open;
    private Guid _paused;

    private async Task Arrange()
    {
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        _heb = await WithDb(db => db.AddClient("HEB"));
        _monica = await WithDb(db => db.AddUser(UserRole.Recruiter, "Mónica Soto"));
        _gabriela = await WithDb(db => db.AddUser(UserRole.Client, "Gabriela Ruiz", clientId: _heb.Uid));
        _admin = await AsOwner();
        _open = await Opening("Cajero");
        _paused = await Opening("Auxiliar");
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/openings/{_paused}/status",
            new { status = "paused", reason = "El cliente lo pidió" })).StatusCode);
    }

    private async Task<Guid> Opening(string position) =>
        (await BodyOf(await _admin.PostAsJsonAsync("/v1/openings", OpeningTests.NewOpening(_heb.Uid, _monica.Uid, position))))
            .GetProperty("id").GetGuid();

    private async Task<OpeningStatus> StatusOf(Guid opening) =>
        await WithDb(db => db.Set<JobOpening>().Where(o => o.Uid == opening).Select(o => o.Status).SingleAsync());

    [Fact]
    public async Task The_impact_lists_the_open_vacantes_and_the_active_portal_users()
    {
        await Arrange();
        var impact = await BodyOf(await _admin.GetAsync($"/v1/clients/{_heb.Uid}/deactivation-impact"));
        Assert.True(impact.GetProperty("isActive").GetBoolean());
        Assert.Equal(["HEB – Cajero"], impact.GetProperty("openOpenings").EnumerateArray().Select(o => o.GetProperty("name").GetString()));
        Assert.Equal(["Gabriela Ruiz"], impact.GetProperty("portalUsers").EnumerateArray().Select(u => u.GetProperty("displayName").GetString()));
        Assert.True(impact.GetProperty("canDeactivatePortalUsers").GetBoolean());
        Assert.Equal(1, impact.GetProperty("portalUserCount").GetInt32());
        Assert.Equal((0, 0), (impact.GetProperty("payrollGroups").GetInt32(), impact.GetProperty("payrollEmployees").GetInt32()));

        // Without Usuarios: how many portal users, never who (review round 1).
        var recruitingOnly = await As(UserRole.Administrator, PermissionModule.Recruiting);
        var limited = await BodyOf(await recruitingOnly.GetAsync($"/v1/clients/{_heb.Uid}/deactivation-impact"));
        Assert.False(limited.GetProperty("canDeactivatePortalUsers").GetBoolean());
        Assert.Empty(limited.GetProperty("portalUsers").EnumerateArray());
        Assert.Equal(1, limited.GetProperty("portalUserCount").GetInt32());
        Assert.DoesNotContain(_gabriela.Email, limited.GetRawText(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal(HttpStatusCode.Forbidden, (await Client(_monica.AuthUid).GetAsync($"/v1/clients/{_heb.Uid}/deactivation-impact")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _admin.GetAsync($"/v1/clients/{Guid.NewGuid()}/deactivation-impact")).StatusCode);
    }

    [Fact]
    public async Task The_impact_counts_the_clients_Nomina_side_and_deactivating_leaves_it_alone()
    {
        await Arrange();
        var group = (await BodyOf(await _admin.PostAsJsonAsync("/v1/payroll/groups", Payroll.PayrollGroupTests.NewGroup(_heb.Uid))))
            .GetProperty("id").GetGuid();
        var position = (await BodyOf(await _admin.PostAsJsonAsync($"/v1/payroll/groups/{group}/positions",
            Payroll.PayrollGroupTests.NewPosition(validFrom: "2020-01-01")))).GetProperty("positions")[0].GetProperty("id").GetGuid();
        await WithDb(async db =>
        {
            foreach (var (name, status) in new[] { ("ANA", EmployeeStatus.Active), ("BETO", EmployeeStatus.Vacation), ("CARO", EmployeeStatus.Terminated) })
            {
                var p = await db.AddPerson(firstNames: name);
                db.Add(new Employee
                {
                    PersonId = p.Uid,
                    PayrollGroupId = group,
                    PositionId = position,
                    Shift = "C/DÍA",
                    HiredAt = new DateOnly(2026, 1, 1),
                    Status = status
                });
            }
            await db.SaveChangesAsync();
        });

        var impact = await BodyOf(await _admin.GetAsync($"/v1/clients/{_heb.Uid}/deactivation-impact"));
        Assert.Equal((1, 2), (impact.GetProperty("payrollGroups").GetInt32(), impact.GetProperty("payrollEmployees").GetInt32()));
        Assert.Equal(HttpStatusCode.OK, (await _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = true, deactivatePortalUsers = false })).StatusCode);
        Assert.True(await WithDb(db => db.Set<PayrollGroup>().Where(g => g.Uid == group).Select(g => g.IsActive).SingleAsync()));
    }

    [Fact]
    public async Task With_no_option_only_the_client_goes_inactive()
    {
        await Arrange();
        var result = await BodyOf(await _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = false, deactivatePortalUsers = false }));
        Assert.Equal((0, 0), (result.GetProperty("openingsPaused").GetInt32(), result.GetProperty("portalUsersDeactivated").GetInt32()));
        Assert.False(await WithDb(db => db.Set<Client>().Where(c => c.Uid == _heb.Uid).Select(c => c.IsActive).SingleAsync()));
        Assert.Equal(OpeningStatus.Open, await StatusOf(_open));
        Assert.True(await WithDb(db => db.Set<User>().Where(u => u.Uid == _gabriela.Uid).Select(u => u.IsActive).SingleAsync()));
        Assert.Equal(ClientDeactivation.AlreadyInactive, await DetailOf(await _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = true, deactivatePortalUsers = false })));
    }

    [Fact]
    public async Task The_options_pause_the_open_vacantes_and_deactivate_the_portal_users_audited()
    {
        await Arrange();
        var result = await BodyOf(await _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = true, deactivatePortalUsers = true, reason = (string?)null }));
        Assert.Equal((1, 1), (result.GetProperty("openingsPaused").GetInt32(), result.GetProperty("portalUsersDeactivated").GetInt32()));
        Assert.Equal(OpeningStatus.Paused, await StatusOf(_open));
        var events = await WithDb(db => db.Set<JobOpeningEvent>().Where(e => e.JobOpeningId == _open).ToListAsync());
        Assert.Contains(events, e => e.Kind == OpeningEventKind.StatusChanged && e.ToStatus == OpeningStatus.Paused && e.Reason == "Cliente inactivo");
        Assert.False(await WithDb(db => db.Set<User>().Where(u => u.Uid == _gabriela.Uid).Select(u => u.IsActive).SingleAsync()));
        var audit = await WithDb(db => db.Set<AuditEntry>().AsNoTracking().Where(a => a.Action == AuditAction.Update
            && (a.RowId == _heb.Uid || a.RowId == _gabriela.Uid || a.RowId == _open)).Select(a => a.TableName).ToListAsync());
        Assert.Contains("clients", audit);
        Assert.Contains("users", audit);
        Assert.Contains("job_openings", audit);
    }

    [Fact]
    public async Task Two_submits_at_once_or_one_after_the_other_pause_and_bell_once()
    {
        // Review round 2: the client's row is locked and read under the lock.
        await Arrange();
        var submits = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = true, deactivatePortalUsers = false })));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], submits.Select(r => r.StatusCode).Order());
        var again = await _admin.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate", new { pauseOpenings = true, deactivatePortalUsers = false });
        Assert.Equal(ClientDeactivation.AlreadyInactive, await DetailOf(again));
        Assert.Equal(1, await WithDb(db => db.Set<JobOpeningEvent>().CountAsync(e => e.JobOpeningId == _open
            && e.Kind == OpeningEventKind.StatusChanged && e.ToStatus == OpeningStatus.Paused)));
        Assert.Equal(1, await WithDb(db => db.Set<Platform.Core.Notifications.Notification>().CountAsync(n => n.UserId == _monica.Uid
            && n.Kind == Platform.Core.Notifications.NotificationKind.OpeningStatusChanged && n.Title.Contains("Cajero"))));
    }

    [Fact]
    public async Task Deactivating_portal_users_needs_the_Usuarios_grant()
    {
        await Arrange();
        var recruitingOnly = await As(UserRole.Administrator, PermissionModule.Recruiting);
        var response = await recruitingOnly.PostAsJsonAsync($"/v1/clients/{_heb.Uid}/deactivate",
            new { pauseOpenings = false, deactivatePortalUsers = true });
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ClientDeactivation.UsersGrantRequired, await DetailOf(response));
        Assert.True(await WithDb(db => db.Set<Client>().Where(c => c.Uid == _heb.Uid).Select(c => c.IsActive).SingleAsync()));
    }
}
