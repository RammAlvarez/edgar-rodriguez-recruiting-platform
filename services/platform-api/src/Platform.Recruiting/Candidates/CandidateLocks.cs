using Microsoft.EntityFrameworkCore;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// Row locks for the writes that read a candidate (or a vacante's candidates) and then decide (PLAN D150, review rounds 1 and 2): a
/// stage move (and the hire's closing of the person's other applications, D148), «¿Se presentó?», «Cerrar a los demás», the
/// client's answer on a candidate (D145) and the claim of «Recordar documentos pendientes» (D134). Each runs inside its
/// transaction and locks in one global order — vacantes first, then candidates, each set by uid — so two of them never deadlock;
/// a second click waits for the first to commit and then reads what it wrote (the move is already made: 409), instead of
/// repeating the Historial rows, bells and emails. The locks are <c>FOR NO KEY UPDATE</c> (review round 2): they serialise the
/// lockers but do not block the foreign-key checks of inserts that reference the rows (an interview, a note, a client visit).
/// </summary>
internal static class CandidateLocks
{
    /// <summary>The vacante's row (the headcount check and its status), then the candidate's.</summary>
    public static Task LockAsync(DbContext db, Guid openingId, Guid candidateId, CancellationToken ct) =>
        LockManyAsync(db, [openingId], [candidateId], ct);

    /// <summary>One vacante's row («Cerrar a los demás»).</summary>
    public static Task OpeningAsync(DbContext db, Guid openingId, CancellationToken ct) => LockManyAsync(db, [openingId], [], ct);

    /// <summary>One candidate's row alone (the reminder's claim: it decides nothing about the vacante).</summary>
    public static Task CandidateAsync(DbContext db, Guid candidateId, CancellationToken ct) => LockManyAsync(db, [], [candidateId], ct);

    /// <summary>The vacantes' rows by uid, then the candidates' rows by uid (the global order).</summary>
    public static async Task LockManyAsync(DbContext db, IReadOnlyCollection<Guid> openingIds, IReadOnlyCollection<Guid> candidateIds,
        CancellationToken ct)
    {
        if (openingIds.Count > 0)
        {
            var openings = openingIds.Distinct().ToArray();
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM platform.job_openings WHERE uid = ANY({openings}) ORDER BY uid FOR NO KEY UPDATE", ct);
        }
        if (candidateIds.Count > 0)
        {
            var candidates = candidateIds.Distinct().ToArray();
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM platform.candidates WHERE uid = ANY({candidates}) ORDER BY uid FOR NO KEY UPDATE", ct);
        }
    }
}
