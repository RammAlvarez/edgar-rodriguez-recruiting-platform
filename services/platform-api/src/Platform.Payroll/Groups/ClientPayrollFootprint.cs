using Microsoft.EntityFrameworkCore;
using Platform.Core.Clients;
using Platform.Payroll.Staff;

namespace Platform.Payroll.Groups;

/// <summary>PLAN D152: the client's active payroll groups and their employees not dados de baja, for the deactivation dialog.</summary>
public sealed class PayrollClientFootprint(DbContext db) : IClientPayrollFootprint
{
    public async Task<ClientPayrollFootprint> CountAsync(Guid clientId, CancellationToken ct)
    {
        var groups = db.Set<PayrollGroup>().Where(g => g.ClientId == clientId && g.IsActive).Select(g => g.Uid);
        return new ClientPayrollFootprint(await groups.CountAsync(ct),
            await db.Set<Employee>().CountAsync(e => groups.Contains(e.PayrollGroupId) && e.Status != EmployeeStatus.Terminated, ct));
    }
}
