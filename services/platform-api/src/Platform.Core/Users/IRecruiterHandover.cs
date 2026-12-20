namespace Platform.Core.Users;

/// <summary>
/// What a Reclutador still carries (PLAN D122): vacantes she leads or supports that are not closed (open, in process or
/// paused) and her candidates still in process on them. Filled and cancelled vacantes and closed applications are history.
/// </summary>
public sealed record RecruiterWorkload(int LeadOpenings, int SupportOpenings, int OpenCandidates)
{
    public bool IsEmpty => LeadOpenings == 0 && SupportOpenings == 0 && OpenCandidates == 0;
}

/// <summary>
/// Hands a leaving recruiter's work to another one when an Administrador deactivates her or changes her role (PLAN D122).
/// Usuarios is Core; vacantes and candidates are the Recruiting module's, which implements this (like <c>IPersonScope</c>, D45).
/// </summary>
public interface IRecruiterHandover
{
    Task<RecruiterWorkload> WorkloadAsync(Guid recruiterId, CancellationToken ct);

    /// <summary>The apoyo of the vacantes she leads, when exactly one active Reclutador supports them.</summary>
    Task<Guid?> SuggestedReplacementAsync(Guid recruiterId, CancellationToken ct);

    /// <summary>
    /// Inside the caller's transaction, and saved: líder → <paramref name="replacementId"/>; her apoyo slots removed (or given to
    /// the replacement when the vacante would have nobody left); her open applications' recruiter → the replacement; one bell
    /// to the replacement summarising it. Closed applications and closed vacantes keep her.
    /// </summary>
    Task HandOverAsync(Guid recruiterId, string recruiterName, Guid replacementId, CancellationToken ct);
}
