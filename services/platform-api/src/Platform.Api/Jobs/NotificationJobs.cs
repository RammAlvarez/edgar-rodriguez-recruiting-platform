using System.Net;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Internal;
using Platform.Core.Abstractions;
using Platform.Core.Catalogs;
using Platform.Core.Clients;
using Platform.Core.Notifications;
using Platform.Core.People;
using Platform.Core.Users;
using Platform.Payroll.Groups;
using Platform.Payroll.Staff;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Api.Jobs;

/// <summary>
/// <c>document-expiry</c>, daily (SPEC §3.5, PLAN D88): a document whose expiry is 30 days away or less is told once at 30 and
/// once at 7 — to the recruiters of the person's applications and, for a current employee, to whoever has Personal for that
/// client —, and an open vacante with no activity for more than <see cref="IdleDays"/> days (D80's rule) to its líder, once per
/// idle stretch.
/// </summary>
public sealed class DocumentExpiryJob(DbContext db, IClock clock) : IJob
{
    public const int IdleDays = 7;

    public string Name => "document-expiry";

    private sealed record IdleOpening(Guid Id, Guid ClientId, string PositionName, Guid? LeadRecruiterId, DateTimeOffset LastActivityAt);

    public async Task<object> RunAsync(CancellationToken cancellationToken)
    {
        var ct = cancellationToken;
        var now = clock.UtcNow;
        var today = clock.Today();
        var documents = await db.Set<PersonDocument>().AsNoTracking()
            .Where(d => d.SupersededBy == null && d.Status != DocumentStatus.Rejected && d.ExpiresAt != null && d.ExpiresAt >= today
                && d.ExpiresAt <= today.AddDays(30))
            .Join(db.Set<DocumentType>(), d => d.DocumentTypeId, t => t.Uid, (d, t) => new { d.Uid, d.PersonId, d.ExpiresAt, Type = t.NameEs })
            .Join(db.Set<Person>(), x => x.PersonId, p => p.Uid, (x, p) => new { x.Uid, x.PersonId, x.ExpiresAt, x.Type, p.FullName })
            .ToListAsync(ct);
        var told = 0;
        foreach (var d in documents)
        {
            var threshold = d.ExpiresAt!.Value <= today.AddDays(7) ? 7 : 30;
            var key = $"doc-expiring:{d.Uid}:{threshold}";
            var title = $"{d.Type} de {d.FullName} vence el {d.ExpiresAt:dd/MM/yyyy}";
            const string body = "Pide el documento vigente y súbelo antes de que venza.";
            foreach (var c in await db.Set<Candidate>().Where(c => c.PersonId == d.PersonId && c.RecruiterId != null)
                         .Select(c => new { c.Uid, Recruiter = c.RecruiterId!.Value }).ToListAsync(ct))
                told += await Notifier.NotifyAsync(db, [c.Recruiter],
                    new NotificationDraft(NotificationKind.DocumentExpiring, key, title, body, await CandidateLinkAsync(c.Recruiter, c.Uid, ct) + "?tab=documentos"), now, ct);
            foreach (var e in await db.Set<Employee>().Where(e => e.PersonId == d.PersonId && (e.TerminatedAt == null || e.TerminatedAt > today))
                         .Join(db.Set<PayrollGroup>(), e => e.PayrollGroupId, g => g.Uid, (e, g) => new { e.Uid, g.ClientId }).ToListAsync(ct))
                told += await Notifier.NotifyAsync(db, await Notifier.Holders(db, PermissionModule.PayrollStaff, e.ClientId).ToListAsync(ct),
                    new NotificationDraft(NotificationKind.DocumentExpiring, key, title, body, $"/personal/{e.Uid}"), now, ct);
        }

        var idleBefore = now.AddDays(-IdleDays);
        var idle = await db.Database.SqlQuery<IdleOpening>($"""
                SELECT id, client_id, position_name, lead_recruiter_id, last_activity_at
                FROM platform.open_openings_aging WHERE lead_recruiter_id IS NOT NULL AND last_activity_at < {idleBefore}
                """).ToListAsync(ct);
        var clients = await db.Set<Client>().ToDictionaryAsync(c => c.Uid, c => c.ShortName, ct);
        var idleTold = 0;
        foreach (var o in idle)
        {
            var days = (int)(now - o.LastActivityAt).TotalDays;
            idleTold += await Notifier.NotifyAsync(db, [o.LeadRecruiterId!.Value],
                new NotificationDraft(NotificationKind.OpeningIdle, $"opening-idle:{o.Id}:{o.LastActivityAt:yyyy-MM-dd}",
                    $"{clients.GetValueOrDefault(o.ClientId)} – {o.PositionName}: {days} días sin actividad",
                    "Nadie movió candidatos ni editó la vacante en más de una semana.", await OpeningLinkAsync(o.LeadRecruiterId.Value, o.Id, ct)), now, ct);
        }
        // PLAN D150: «¿Se presentó …?» the day after a hire's fecha de ingreso with no start recorded — once per hire and fecha
        // de ingreso (an undone and repeated hire asks again), to the application's recruiter and the vacante's líder.
        var starts = await AfterHire.ToConfirm(db, db.Set<Candidate>(), today)
            .Join(db.Set<JobOpening>(), c => c.JobOpeningId, o => o.Uid, (c, o) => new { c.Uid, c.PersonId, c.RecruiterId, o.LeadRecruiterId, c.HiredAt })
            .Join(db.Set<Person>(), x => x.PersonId, p => p.Uid, (x, p) => new { x.Uid, x.RecruiterId, x.LeadRecruiterId, x.HiredAt, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal })
            .AsNoTracking().ToListAsync(ct);
        var startsTold = 0;
        foreach (var c in starts)
            foreach (var user in new[] { c.RecruiterId, c.LeadRecruiterId }.OfType<Guid>().Distinct())
                startsTold += await Notifier.NotifyAsync(db, [user],
                    new NotificationDraft(NotificationKind.StartToConfirm, $"start-to-confirm:{c.Uid}:{c.HiredAt:yyyy-MM-dd}",
                        $"¿Se presentó {PersonText.Prose(c.FirstNames, c.LastNamePaternal, c.LastNameMaternal)}?", $"Su fecha de ingreso fue el {c.HiredAt:dd/MM/yyyy}. Registra si ingresó o no se presentó.",
                        await CandidateLinkAsync(user, c.Uid, ct)), now, ct);
        await db.SaveChangesAsync(ct);
        return new { documentsTold = told, idleOpeningsTold = idleTold, startsTold };
    }

    private async Task<string> CandidateLinkAsync(Guid userId, Guid candidateId, CancellationToken ct) =>
        await IsRecruiterAsync(userId, ct) ? $"/mis-candidatos/{candidateId}" : $"/candidatos/{candidateId}";

    private async Task<string> OpeningLinkAsync(Guid userId, Guid openingId, CancellationToken ct) =>
        await IsRecruiterAsync(userId, ct) ? $"/mis-vacantes/{openingId}" : $"/vacantes/{openingId}";

    private Task<bool> IsRecruiterAsync(Guid userId, CancellationToken ct) =>
        db.Set<User>().AnyAsync(u => u.Uid == userId && u.Role == UserRole.Recruiter, ct);
}

/// <summary>
/// <c>notifications-digest</c>, daily (SPEC §3.5 «email only»): one email per user with the notifications of the last week
/// they have not read and that no digest has sent yet; each is emailed once.
/// </summary>
public sealed partial class NotificationsDigestJob(DbContext db, IClock clock, IEmailSender email, AppLinks links, ILogger<NotificationsDigestJob> log) : IJob
{
    public string Name => "notifications-digest";

    public async Task<object> RunAsync(CancellationToken cancellationToken)
    {
        var ct = cancellationToken;
        var now = clock.UtcNow;
        var unanswered = await TellUnansweredCommentsAsync(now, ct);
        var since = now.AddDays(-7);
        var pending = await db.Set<Notification>()
            .Where(n => n.ReadAt == null && n.EmailedAt == null && n.CreatedAt >= since)
            .Join(db.Set<User>().Where(u => u.IsActive), n => n.UserId, u => u.Uid, (n, u) => new { n, u.Email, u.DisplayName })
            .ToListAsync(ct);
        var sent = 0;
        foreach (var user in pending.GroupBy(x => (x.Email, x.DisplayName)))
        {
            var items = user.Select(x => x.n).OrderByDescending(n => n.CreatedAt).ToList();
            try
            {
                await email.SendAsync(Build(user.Key.Email, user.Key.DisplayName, items, links.Admin), ct);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                // One failed address does not stop the others; its items go in tomorrow's digest.
                DigestNotSent(log, e);
                continue;
            }
            foreach (var n in items)
                n.EmailedAt = now;
            await db.SaveChangesAsync(ct);
            sent++;
        }
        return new { emailsSent = sent, unansweredCommentsTold = unanswered };
    }

    /// <summary>
    /// PLAN D141 (audit A-10): each active Administrador who opted in (<see cref="User.UnansweredCommentsDigest"/>) and holds
    /// Reclutamiento gets one line a day — in the bell and so in this digest — naming the vacantes of their clients whose last
    /// client comment has no reply. Nothing when there are none.
    /// </summary>
    private async Task<int> TellUnansweredCommentsAsync(DateTimeOffset now, CancellationToken ct)
    {
        var admins = await db.Set<User>().AsNoTracking().Include(u => u.Permissions)
            .Where(u => u.IsActive && u.Role == UserRole.Administrator && u.UnansweredCommentsDigest)
            .ToListAsync(ct);
        var told = 0;
        foreach (var admin in admins)
        {
            var grants = admin.Permissions.Where(p => p.Module == PermissionModule.Recruiting).ToList();
            if (grants.Count == 0)
                continue;
            var openings = db.Set<JobOpening>().Where(o => o.Status != OpeningStatus.Cancelled);
            if (grants.All(g => g.ClientId is not null))
            {
                var clients = grants.Select(g => g.ClientId!.Value).ToList();
                openings = openings.Where(o => clients.Contains(o.ClientId));
            }
            var pending = await ClientComments.UnansweredAsync(db, openings, ct);
            if (pending.Count == 0)
                continue;
            var names = await OpeningQueries.DisplayNames(db, pending.Select(p => p.OpeningId).ToList(), ct);
            var title = pending.Count == 1
                ? $"{names[pending[0].OpeningId]}: comentario del cliente sin responder"
                : $"{pending.Count} vacantes con comentarios del cliente sin responder";
            var body = string.Join("; ", pending.Select(p => names[p.OpeningId]));
            var link = pending.Count == 1 ? $"/vacantes/{pending[0].OpeningId}?tab=comentarios" : "/vacantes";
            told += await Notifier.NotifyAsync(db, [admin.Uid], new NotificationDraft(NotificationKind.UnansweredComments,
                $"unanswered-comments:{clock.Today():yyyy-MM-dd}", title, body, link), now, ct);
        }
        await db.SaveChangesAsync(ct);
        return told;
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Digest not sent to a user")]
    private static partial void DigestNotSent(ILogger logger, Exception exception);

    public static EmailMessage Build(string to, string name, IReadOnlyList<Notification> items, string appUrl)
    {
        static string e(string value) => WebUtility.HtmlEncode(value);
        var url = appUrl.TrimEnd('/');
        var subject = items.Count == 1 ? $"Tienes 1 aviso: {items[0].Title}" : $"Tienes {items.Count} avisos en la plataforma";
        var text = $"Hola {name}:\n\n" + string.Join("\n", items.Select(n => $"- {n.Title}{(n.Body is null ? "" : $". {n.Body}")} {url}{n.Link}"))
            + $"\n\nEntra a {url} para verlos.";
        var html = $"<p>Hola {e(name)}:</p><ul>"
            + string.Join("", items.Select(n => $"<li><a href=\"{e(url + (n.Link ?? "/"))}\">{e(n.Title)}</a>{(n.Body is null ? "" : $"<br><span style=\"color:#555\">{e(n.Body)}</span>")}</li>"))
            + $"</ul><p style=\"color:#555\">Recibes este resumen una vez al día cuando tienes avisos sin leer.</p>";
        return new EmailMessage(to, subject, html, text);
    }
}
