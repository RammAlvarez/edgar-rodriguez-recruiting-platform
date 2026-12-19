using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Users;
using Platform.Tests.Support;

namespace Platform.Tests.Users;

/// <summary>The staff celular (PLAN D104): «Mi perfil», the user panel, and never for a Cliente.</summary>
public sealed class StaffPhoneTests(ApiFactory factory) : ApiTest(factory)
{
    private static UserPermission[] AllGrants => [.. PermissionModules.All.Select(m => new UserPermission { Module = m })];

    [Fact]
    public async Task A_recruiter_sets_their_own_celular_in_mi_perfil_and_me_returns_it()
    {
        var (user, recruiter) = await SignedIn(UserRole.Recruiter);

        var response = await recruiter.PutAsJsonAsync("/v1/me/profile", new { phone = "8115550142" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("me", response.Headers.GetValues("X-Invalidates").Single(), StringComparison.Ordinal);
        Assert.Equal("8115550142", (await BodyOf(await recruiter.GetAsync("/v1/me"))).GetProperty("phone").GetString());
        Assert.Equal("8115550142", await WithDb(db => db.Set<User>().Where(u => u.Uid == user.Uid).Select(u => u.Phone).SingleAsync()));

        var cleared = await recruiter.PutAsJsonAsync("/v1/me/profile", new { phone = (string?)null });
        Assert.Equal(HttpStatusCode.OK, cleared.StatusCode);
        Assert.Null(await WithDb(db => db.Set<User>().Where(u => u.Uid == user.Uid).Select(u => u.Phone).SingleAsync()));
    }

    [Fact]
    public async Task A_celular_that_is_not_10_digits_is_refused_and_a_client_cannot_use_mi_perfil()
    {
        var (_, recruiter) = await SignedIn(UserRole.Recruiter);
        var bad = await recruiter.PutAsJsonAsync("/v1/me/profile", new { phone = "81-1555" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.True((await BodyOf(bad)).GetProperty("errors").TryGetProperty("phone", out _));

        var client = await As(UserRole.Client);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/v1/me/profile", new { phone = "8115550142" })).StatusCode);
    }

    [Fact]
    public async Task The_user_panel_saves_a_staff_celular_and_editing_a_cliente_leaves_its_phone_alone()
    {
        var (_, owner) = await SignedIn(UserRole.Administrator, AllGrants);
        var email = $"{Guid.NewGuid():N}@example.test";
        var invited = await BodyOf(await owner.PostAsJsonAsync("/v1/users",
            new { email, displayName = "Mónica Soto", role = "recruiter", phone = "8115550142" }));
        var user = invited.GetProperty("user");
        Assert.Equal("8115550142", user.GetProperty("phone").GetString());
        Assert.False(user.GetProperty("mfaEnabled").GetBoolean());

        var client = await WithDb(async db =>
        {
            var c = await db.AddClient($"CLIENTE-{Guid.NewGuid():N}");
            var u = await db.AddUser(UserRole.Client, "Gabriela Villarreal", clientId: c.Uid);
            u.Phone = "8110000000";
            await db.SaveChangesAsync();
            return u;
        });
        var edit = await owner.PutAsJsonAsync($"/v1/users/{client.Uid}", new
        {
            email = client.Email,
            displayName = client.DisplayName,
            role = "client",
            clientId = client.ClientId,
            isActive = true,
            mfaRequired = false,
            grants = (object?)null,
        });
        Assert.Equal(HttpStatusCode.OK, edit.StatusCode);
        Assert.Equal("8110000000", await WithDb(db => db.Set<User>().Where(u => u.Uid == client.Uid).Select(u => u.Phone).SingleAsync()));
    }
}
