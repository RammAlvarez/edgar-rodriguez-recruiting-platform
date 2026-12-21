using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Catalogs;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Users;

namespace Platform.Recruiting.Dashboard;

/// <summary>
/// A current document of a person that expires within the window. <see cref="CandidateId"/>: the application it belongs to (audit
/// A-8, PLAN D148) — an open one whose checklist asks for the type, else any whose checklist does, else the latest — with its
/// vacante and stage; null when the person has no application (an employee only).
/// </summary>
public sealed record ExpiringDocumentDto(Guid DocumentId, Guid PersonId, string FullName, string DocumentTypeName, DateOnly ExpiresAt,
    Guid? CandidateId = null, string? OpeningName = null, Candidates.CandidateStage? Stage = null);

/// <summary>
/// Inicio (SPEC §4, PLAN D69): the counts come from the lists the screens already read; the documents about to expire have no
/// list of their own, so this is the one read the dashboard adds. Administrador with Reclutamiento, like Inicio itself.
/// </summary>
public static class DashboardEndpoints
{
    public static readonly AccessRule Access = AccessRule.Administrator(PermissionModule.Recruiting);

    /// <summary>The same 30-day window as the document-expiry notifications.</summary>
    public const int WindowDays = 30;

    public const int Limit = 10;

    public static IEndpointRouteBuilder MapDashboardEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/dashboard").WithTags("Dashboard");

        g.MapGet("/expiring-documents", async (DbContext db, IClock clock, CancellationToken ct) =>
            {
                var today = clock.Today();
                var until = today.AddDays(WindowDays);
                var rows = await db.Set<PersonDocument>().AsNoTracking()
                    .Where(d => d.SupersededBy == null && d.Status != DocumentStatus.Rejected && d.ExpiresAt != null && d.ExpiresAt >= today
                        && d.ExpiresAt <= until)
                    .Join(db.Set<DocumentType>(), d => d.DocumentTypeId, t => t.Uid, (d, t) => new { d.Uid, d.PersonId, d.ExpiresAt, d.DocumentTypeId, Type = t.NameEs })
                    .Join(db.Set<Person>(), x => x.PersonId, p => p.Uid, (x, p) => new { x.Uid, x.PersonId, p.FullName, x.Type, x.DocumentTypeId, x.ExpiresAt })
                    .OrderBy(x => x.ExpiresAt).ThenBy(x => x.FullName)
                    .Take(Limit)
                    .ToListAsync(ct);
                // PLAN D148 (audit A-8): link each row to the application whose checklist asks for the document.
                var people = rows.Select(r => r.PersonId).Distinct().ToList();
                var defaultTemplate = await db.Set<DocumentTemplate>()
                    .Where(t => t.Scope == DocumentTemplateScope.Candidate && t.IsDefault).Select(t => (Guid?)t.Uid).FirstOrDefaultAsync(ct);
                var applications = await db.Set<Candidates.Candidate>().AsNoTracking().Where(c => people.Contains(c.PersonId))
                    .Join(db.Set<Openings.JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => new
                    {
                        c.Uid,
                        c.PersonId,
                        c.JobOpeningId,
                        c.Stage,
                        c.CapturedAt,
                        c.Id,
                        o.Status,
                        Template = o.DocumentTemplateId ?? defaultTemplate,
                    })
                    .ToListAsync(ct);
                var templates = applications.Select(a => a.Template).OfType<Guid>().Distinct().ToList();
                var asks = (await db.Set<DocumentTemplateItem>().Where(i => templates.Contains(i.TemplateId))
                    .Select(i => new { i.TemplateId, i.DocumentTypeId }).ToListAsync(ct)).ToHashSet();
                var names = await Openings.OpeningQueries.DisplayNames(db, applications.Select(a => a.JobOpeningId).Distinct().ToList(), ct);
                return TypedResults.Ok(rows.Select(x =>
                {
                    var best = applications.Where(a => a.PersonId == x.PersonId)
                        .OrderByDescending(a => a.Template is { } t && asks.Contains(new { TemplateId = t, x.DocumentTypeId }))
                        .ThenByDescending(a => Candidates.OtherApplications.IsOpen(a.Stage, a.Status))
                        .ThenByDescending(a => a.CapturedAt).ThenByDescending(a => a.Id).FirstOrDefault();
                    return new ExpiringDocumentDto(x.Uid, x.PersonId, x.FullName, x.Type, x.ExpiresAt!.Value, best?.Uid,
                        best is null ? null : names[best.JobOpeningId], best?.Stage);
                }).ToList());
            })
            .WithName("GetExpiringDocuments").RequireAccess(Access);

        return v1;
    }
}
