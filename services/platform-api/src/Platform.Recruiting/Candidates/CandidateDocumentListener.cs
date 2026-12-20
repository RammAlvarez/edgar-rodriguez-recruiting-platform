using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Core.Abstractions;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Candidates;

/// <summary>
/// A candidate uploaded a document: the recruiter, líder and apoyo of each of their applications are told (SPEC §3.5, PLAN D141). Staff rejected one: the candidate
/// is emailed the reason (PLAN D107).
/// </summary>
public sealed class CandidateDocumentListener(IEmailSender email, AppLinks links, ILoggerFactory logs) : ICandidateDocumentListener
{
    public async Task UploadedAsync(DbContext db, Guid personId, Guid documentId, string documentName, bool replacedValidated,
        DateTimeOffset now, CancellationToken ct)
    {
        var person = await db.Set<Person>().Where(p => p.Uid == personId)
            .Select(p => new { p.FirstNames, p.LastNamePaternal, p.LastNameMaternal }).SingleAsync(ct);
        var name = PersonText.Prose(person.FirstNames, person.LastNamePaternal, person.LastNameMaternal);
        // PLAN D141 (audit R-18): a new file after a rejection is news of its own.
        var replacedRejected = await db.Set<PersonDocument>().AnyAsync(d => d.SupersededBy == documentId && d.Status == DocumentStatus.Rejected, ct);
        // A validated document replaced goes back to review (PLAN D116): the bell says so, it is no routine upload.
        var title = replacedValidated ? $"{name} reemplazó {documentName}, que ya estaba validado"
            : replacedRejected ? $"{name} volvió a subir {documentName} (antes rechazado)"
            : $"{name} subió {documentName}";
        // PLAN D141 (audit A-10): the application's recruiter and the vacante's líder and apoyo; open applications first, so
        // the link of someone on two of them opens the one still in process.
        var applications = await db.Set<Candidate>().Where(c => c.PersonId == personId)
            .OrderBy(c => c.Stage == CandidateStage.Hired || c.Stage == CandidateStage.NotSuitable || c.Stage == CandidateStage.Discarded)
            .ThenByDescending(c => c.CapturedAt)
            .Select(c => new { c.Uid, c.RecruiterId, c.JobOpeningId }).ToListAsync(ct);
        foreach (var a in applications)
        {
            var team = await db.Set<JobOpeningRecruiter>().Where(r => r.JobOpeningId == a.JobOpeningId).Select(r => r.UserId).ToListAsync(ct);
            if (a.RecruiterId is { } recruiter)
                team.Add(recruiter);
            var roles = await db.Set<User>().Where(u => team.Contains(u.Uid)).ToDictionaryAsync(u => u.Uid, u => u.Role, ct);
            foreach (var user in team.Distinct())
                await Notifier.NotifyAsync(db, [user], new NotificationDraft(NotificationKind.DocumentUploaded, $"doc-uploaded:{documentId}",
                    title, "Revísalo y valídalo o recházalo.", CandidateLink(roles.GetValueOrDefault(user), a.Uid, "documentos")), now, ct);
        }
    }

    /// <summary>
    /// PLAN D141 (audit R-4): a bell opens the candidate on the tab it is about (<c>?tab=documentos</c>); a Reclutador's in
    /// «Mis candidatos», anyone else's in «Candidatos».
    /// </summary>
    public static string CandidateLink(UserRole role, Guid candidateId, string? tab = null) =>
        (role == UserRole.Recruiter ? $"/mis-candidatos/{candidateId}" : $"/candidatos/{candidateId}") + (tab is null ? "" : $"?tab={tab}");

    public Task<bool> RejectedAsync(DbContext db, Guid personId, Guid documentTypeId, string reason, CancellationToken ct) =>
        CandidateEmails.DocumentRejectedAsync(db, email, links, logs, personId, documentTypeId, reason, ct);
}
