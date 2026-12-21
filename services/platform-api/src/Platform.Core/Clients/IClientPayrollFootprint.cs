namespace Platform.Core.Clients;

/// <summary>A client's side in Nómina: its active payroll groups and the employees in them not dados de baja (PLAN D152).</summary>
public sealed record ClientPayrollFootprint(int ActiveGroups, int ActiveEmployees);

/// <summary>
/// What a client has in Nómina, counted for «Desactivar cliente» (PLAN D152, review round 1): deactivating it changes nothing there,
/// the dialog only says so. Clients are Core; payroll groups and employees are the Payroll module's, which implements this (like
/// <c>IRecruiterHandover</c>, D122).
/// </summary>
public interface IClientPayrollFootprint
{
    Task<ClientPayrollFootprint> CountAsync(Guid clientId, CancellationToken ct);
}
