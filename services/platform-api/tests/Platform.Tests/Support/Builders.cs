using Microsoft.EntityFrameworkCore;
using Platform.Core.Clients;
using Platform.Core.People;
using Platform.Core.Privacy;
using Platform.Core.Users;
using Platform.Infrastructure.Persistence;

namespace Platform.Tests.Support;

public static class Builders
{
    public static async Task<User> AddUser(this PlatformDbContext db, UserRole role, string name = "Usuario",
        bool active = true, Guid? clientId = null, IEnumerable<UserPermission>? grants = null)
    {
        var user = new User
        {
            AuthUid = $"auth-{Guid.NewGuid():N}",
            Email = $"{Guid.NewGuid():N}@example.test",
            DisplayName = name,
            Role = role,
            IsActive = active,
            ClientId = clientId,
            Permissions = grants?.ToList() ?? [],
        };
        db.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    public static async Task<Client> AddClient(this PlatformDbContext db, string shortName = "ECOVIA")
    {
        var client = new Client { ShortName = shortName };
        db.Add(client);
        await db.SaveChangesAsync();
        return client;
    }

    public static async Task<Person> AddPerson(this PlatformDbContext db, string firstNames = "ANA", string lastNamePaternal = "PÉREZ",
        string? lastNameMaternal = "LÓPEZ")
    {
        var person = new Person { FirstNames = firstNames, LastNamePaternal = lastNamePaternal, LastNameMaternal = lastNameMaternal };
        db.Add(person);
        await db.SaveChangesAsync();
        return person;
    }

    /// <summary>
    /// The person accepted the current candidate aviso with these consents (PLAN D129), as the Candidates app would record it;
    /// the client portal shows their name from Apto only with <paramref name="clientTransfer"/>.
    /// </summary>
    public static async Task AcceptCandidateNotice(this PlatformDbContext db, Guid personId, bool clientTransfer = true,
        bool talentPool = false, DateTimeOffset? at = null)
    {
        var notice = await db.Set<PrivacyNotice>().Where(n => n.Audience == PrivacyAudience.Candidate)
            .OrderByDescending(n => n.Version).Select(n => n.Uid).FirstAsync();
        db.Add(new PrivacyNoticeAcceptance
        {
            NoticeId = notice,
            PersonId = personId,
            AcceptedAt = at ?? DateTimeOffset.UtcNow,
            DataUse = true,
            ClientTransfer = clientTransfer,
            TalentPool = talentPool,
        });
        await db.SaveChangesAsync();
    }

    /// <summary>The Cliente user accepted the current client aviso (PLAN D128): without it the portal's data routes answer 403.</summary>
    public static async Task AcceptClientNotice(this PlatformDbContext db, Guid userId)
    {
        var notice = await db.Set<PrivacyNotice>().Where(n => n.Audience == PrivacyAudience.Client)
            .OrderByDescending(n => n.Version).Select(n => n.Uid).FirstAsync();
        db.Add(new PrivacyNoticeAcceptance { NoticeId = notice, UserId = userId, AcceptedAt = DateTimeOffset.UtcNow, DataUse = true });
        await db.SaveChangesAsync();
    }
}
