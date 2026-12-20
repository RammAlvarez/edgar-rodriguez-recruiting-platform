using Microsoft.EntityFrameworkCore;

namespace Platform.Core.Users;

/// <summary>
/// Row locks on <c>users</c> for PLAN D122. Deactivating a Reclutador locks her row <c>FOR UPDATE</c> before reading her
/// workload; a write that gives work to a recruiter (líder, apoyo, entrevistador) takes <see cref="ShareAsync"/> on that
/// recruiter's row, inside its transaction, before checking that she is active. Either the write commits first and the
/// handover sees (and moves) the work, or the deactivation commits first and the write finds her inactive.
/// </summary>
public static class UserLocks
{
    /// <summary>
    /// <c>FOR SHARE</c> on the rows of <paramref name="userIds"/>, in uid order (the same order Postgres and <see cref="Guid"/>
    /// sort uuids in), so writers locking several users cannot deadlock with each other or with a handover. Run inside a
    /// transaction.
    /// </summary>
    public static Task ShareAsync(DbContext db, IEnumerable<Guid> userIds, CancellationToken ct)
    {
        var ids = userIds.Distinct().Order().ToArray();
        return ids.Length == 0
            ? Task.CompletedTask
            : db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM platform.users WHERE uid = ANY({ids}) ORDER BY uid FOR SHARE", ct);
    }

    /// <summary><c>FOR UPDATE</c> on one user's row (the Reclutador being deactivated, D122). Run inside a transaction.</summary>
    public static Task UpdateAsync(DbContext db, Guid userId, CancellationToken ct) =>
        db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM platform.users WHERE uid = {userId} FOR UPDATE", ct);
}
