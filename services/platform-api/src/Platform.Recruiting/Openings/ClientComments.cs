using Microsoft.EntityFrameworkCore;
using Platform.Core.Users;

namespace Platform.Recruiting.Openings;

/// <summary>A vacante whose latest client comment came after the team's latest reply to the client (PLAN D141).</summary>
public sealed record UnansweredComment(Guid OpeningId, DateTimeOffset At, string Body);

/// <summary>
/// «Comentarios del cliente sin responder» (audit R-3, A-10; PLAN D141, D142): the client wrote last. A reply is a staff comment
/// visible to the client; an internal note answers nothing.
/// </summary>
public static class ClientComments
{
    public static async Task<List<UnansweredComment>> UnansweredAsync(DbContext db, IQueryable<JobOpening> openings, CancellationToken ct)
    {
        var ids = openings.Select(o => o.Uid);
        var clients = db.Set<User>().Where(u => u.Role == UserRole.Client).Select(u => u.Uid);
        var asked = await db.Set<OpeningComment>().Where(c => ids.Contains(c.JobOpeningId) && clients.Contains(c.AuthorUserId))
            .GroupBy(c => c.JobOpeningId).Select(g => new { Id = g.Key, At = g.Max(c => c.CreatedAt) }).ToListAsync(ct);
        if (asked.Count == 0)
            return [];
        var askedIds = asked.Select(a => a.Id).ToList();
        var replied = await db.Set<OpeningComment>()
            .Where(c => askedIds.Contains(c.JobOpeningId) && c.VisibleToClient && !clients.Contains(c.AuthorUserId))
            .GroupBy(c => c.JobOpeningId).Select(g => new { Id = g.Key, At = g.Max(c => c.CreatedAt) })
            .ToDictionaryAsync(g => g.Id, g => g.At, ct);
        var open = asked.Where(a => !replied.TryGetValue(a.Id, out var at) || at < a.At).ToList();
        var result = new List<UnansweredComment>();
        foreach (var a in open.OrderBy(a => a.At))
        {
            var body = await db.Set<OpeningComment>().Where(c => c.JobOpeningId == a.Id && clients.Contains(c.AuthorUserId))
                .OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id).Select(c => c.Body).FirstAsync(ct);
            result.Add(new UnansweredComment(a.Id, a.At, body));
        }
        return result;
    }
}
