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

    [Fact]
    public async Task An_edit_without_phone_keeps_it_and_an_empty_one_clears_it()
    {
        var (_, owner) = await SignedIn(UserRole.Administrator, AllGrants);
        var recruiter = await WithDb(async db =>
        {
            var u = await db.AddUser(UserRole.Recruiter, "Laura Treviño");
            u.Phone = "8115550177";
            await db.SaveChangesAsync();
            return u;
        });
        object Edit(bool active, string? phone) => new
        {
            email = recruiter.Email,
            displayName = recruiter.DisplayName,
            role = "recruiter",
            clientId = (Guid?)null,
            isActive = active,
            mfaRequired = false,
            grants = (object?)null,
            phone,
        };
        Task<string?> Phone() => WithDb(db => db.Set<User>().Where(u => u.Uid == recruiter.Uid).Select(u => u.Phone).SingleAsync());

        // The «Activo» toggle of Reclutadores sends no phone (audit E-1).
        Assert.Equal(HttpStatusCode.OK, (await owner.PutAsJsonAsync($"/v1/users/{recruiter.Uid}", Edit(false, null))).StatusCode);
        Assert.Equal("8115550177", await Phone());
        Assert.Equal(HttpStatusCode.OK, (await owner.PutAsJsonAsync($"/v1/users/{recruiter.Uid}", Edit(true, ""))).StatusCode);
        Assert.Null(await Phone());
    }

    [Fact]
    public async Task Cambiar_contrasena_emails_the_define_tu_contrasena_link_to_the_signed_in_staff_user()
    {
        // PLAN D138.
        var (user, recruiter) = await SignedIn(UserRole.Recruiter);
        var response = await recruiter.PostAsync("/v1/me/password-email", null);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(user.Email, (await BodyOf(response)).GetProperty("email").GetString());
        var mail = Assert.Single(Factory.Email.To(user.Email));
        Assert.Equal("Cambia tu contraseña", mail.Subject);
        Assert.Contains("/entrar/contrasena?codigo=", mail.Text, StringComparison.Ordinal);

        var client = await As(UserRole.Client);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync("/v1/me/password-email", null)).StatusCode);
    }

    [Fact]
    public async Task Cambiar_contrasena_sends_at_most_one_email_a_minute()
    {
        // Review round 1: a small per-user throttle; a failed send gives the slot back.
        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 0, 0));
        var (user, recruiter) = await SignedIn(UserRole.Recruiter);
        Factory.Email.Fail = true;
        try
        {
            Assert.Equal(HttpStatusCode.Conflict, (await recruiter.PostAsync("/v1/me/password-email", null)).StatusCode);
        }
        finally
        {
            Factory.Email.Fail = false;
        }
        Assert.Equal(HttpStatusCode.OK, (await recruiter.PostAsync("/v1/me/password-email", null)).StatusCode);
        var again = await recruiter.PostAsync("/v1/me/password-email", null);
        Assert.Equal(HttpStatusCode.TooManyRequests, again.StatusCode);
        Assert.Equal(MeEndpoints.PasswordEmailTooSoon, await DetailOf(again));
        Assert.Single(Factory.Email.To(user.Email));

        Factory.Clock.SetMonterrey(new DateTime(2027, 1, 4, 9, 1, 1));
        Assert.Equal(HttpStatusCode.OK, (await recruiter.PostAsync("/v1/me/password-email", null)).StatusCode);
        Assert.Equal(2, Factory.Email.To(user.Email).Count);
    }
}
