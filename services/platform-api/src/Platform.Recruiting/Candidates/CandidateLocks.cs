using Microsoft.EntityFrameworkCore;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// Row locks for the writes that read a candidate (or a vacante's candidates) and then decide (PLAN D150, review round 1): a stage
/// move, «¿Se presentó?», «Cerrar a los demás» and «Recordar documentos pendientes». Each runs inside its transaction and locks
/// the vacante's row first, then the candidate's, so two of them never deadlock; a second click waits for the first to commit and
/// then reads what it wrote (the move is already made: 409), instead of repeating the Historial rows, bells and emails.
/// </summary>
internal static class CandidateLocks
{
    /// <summary><c>FOR UPDATE</c> on the vacante's row (the headcount check and its status) and then the candidate's.</summary>
    public static async Task LockAsync(DbContext db, Guid openingId, Guid candidateId, CancellationToken ct)
    {
        await OpeningAsync(db, openingId, ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM platform.candidates WHERE uid = {candidateId} FOR UPDATE", ct);
    }

    /// <summary><c>FOR UPDATE</c> on one vacante's row («Cerrar a los demás», a hire's headcount check).</summary>
    public static Task OpeningAsync(DbContext db, Guid openingId, CancellationToken ct) =>
        db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM platform.job_openings WHERE uid = {openingId} FOR UPDATE", ct);
}
