using System.Globalization;
using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Core.Abstractions;
using Platform.Core.Clients;
using Platform.Core.People;
using Platform.Core.Persistence;
using Platform.Core.Privacy;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Portal;

/// <summary>
/// DATA_MODEL §4.6c <c>client_opening_visits</c> (PLAN D146): when a Cliente user last opened a vacante in the portal, for the
/// «nuevos» badges. One row per user and vacante, moved forward on each visit. System-made, so not audited.
/// </summary>
public sealed class ClientOpeningVisit : IDerived
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid UserId { get; set; }
    public Guid JobOpeningId { get; set; }
    public DateTimeOffset SeenAt { get; set; }
}

internal sealed class ClientOpeningVisitConfiguration : IEntityTypeConfiguration<ClientOpeningVisit>
{
    public void Configure(EntityTypeBuilder<ClientOpeningVisit> b)
    {
        b.ToTable("client_opening_visits");
        b.HasIdentityAndUid();
        b.HasIndex(v => new { v.UserId, v.JobOpeningId }).IsUnique();
        b.HasIndex(v => v.JobOpeningId);
        b.HasOne<User>().WithMany().HasForeignKey(v => v.UserId).HasPrincipalKey(u => u.Uid).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<JobOpening>().WithMany().HasForeignKey(v => v.JobOpeningId).HasPrincipalKey(o => o.Uid).OnDelete(DeleteBehavior.Cascade);
    }
}

/// <summary>A vacante's news in one client digest (PLAN D146).</summary>
public sealed record ClientDigestOpening(Guid OpeningId, string Name, IReadOnlyList<string> Presented, int Replies,
    IReadOnlyList<ClientDigestHire> Hires, OpeningStatus? Status, string? StatusReason, IReadOnlyList<string>? NoShows = null);

public sealed record ClientDigestHire(string Name, DateOnly? StartsAt);

/// <summary>
/// What is new for the client (audit §9 #14: R-10, C-2, C-7; PLAN D146): candidates newly presented (identified: Apto or Contratado
/// with the transfer consent, D129), the team's messages, hires and the pausa / cancelada / cubierta of their visible vacantes —
/// for the portal's badges and the daily email.
/// </summary>
public static class ClientDigest
{
    /// <summary>The daily email covers at most this far back (a long opt-out or outage does not bring up old news).</summary>
    public static readonly TimeSpan MaxWindow = TimeSpan.FromDays(7);

    /// <summary>A user covered less than this long ago is skipped: the email goes at most once a day, even if the job runs twice.</summary>
    public static readonly TimeSpan MinGap = TimeSpan.FromHours(20);

    private static readonly OpeningStatus[] Told = [OpeningStatus.Paused, OpeningStatus.Cancelled, OpeningStatus.Filled];

    /// <summary>
    /// The Cliente users the digest reaches: active, of an active client, with «Recibir resumen diario» on and the current client
    /// aviso accepted (D128 — the portal shows them nothing before). <paramref name="clientId"/> limits it to one client.
    /// </summary>
    public static async Task<IQueryable<User>> RecipientsAsync(DbContext db, Guid? clientId, CancellationToken ct)
    {
        var notice = (await PrivacyNotices.CurrentAsync(db, PrivacyAudience.Client, ct))?.Uid;
        var activeClients = db.Set<Client>().Where(c => c.IsActive).Select(c => c.Uid);
        var q = db.Set<User>().Where(u => u.Role == UserRole.Client && u.IsActive && u.ClientDailyDigest && u.ClientId != null
            && activeClients.Contains(u.ClientId!.Value)
            && db.Set<PrivacyNoticeAcceptance>().Any(a => a.UserId == u.Uid && a.NoticeId == notice));
        return clientId is { } c ? q.Where(u => u.ClientId == c) : q;
    }

    /// <summary>
    /// When each identified candidate became visible by name to the client: the later of their latest move into Apto (else into
    /// Contratado) and their latest acceptance of the aviso (the one that gave the transfer consent). Candidates not identified
    /// are left out.
    /// </summary>
    public static async Task<Dictionary<Guid, DateTimeOffset>> PresentedAtAsync(DbContext db, IReadOnlyCollection<Guid> openingIds,
        CancellationToken ct)
    {
        if (openingIds.Count == 0)
            return [];
        var rows = await db.Set<Candidate>().AsNoTracking()
            .Where(c => openingIds.Contains(c.JobOpeningId) && (c.Stage == CandidateStage.Suitable || c.Stage == CandidateStage.Hired))
            .Select(c => new
            {
                c.Uid,
                c.PersonId,
                Suitable = db.Set<CandidateStageChange>().Where(h => h.CandidateId == c.Uid && h.ToStage == CandidateStage.Suitable)
                    .Max(h => (DateTimeOffset?)h.ChangedAt),
                Hired = db.Set<CandidateStageChange>().Where(h => h.CandidateId == c.Uid && h.ToStage == CandidateStage.Hired)
                    .Max(h => (DateTimeOffset?)h.ChangedAt),
            })
            .ToListAsync(ct);
        var persons = rows.Select(r => r.PersonId).Distinct().ToList();
        // The consent in force since: the first acceptance of the latest unbroken run with the transfer authorized (accepting a
        // new aviso version again is not news). None when the latest acceptance does not authorize it (D129).
        var consentSince = (await db.Set<PrivacyNoticeAcceptance>().AsNoTracking()
                .Where(a => a.PersonId != null && persons.Contains(a.PersonId.Value))
                .Select(a => new { PersonId = a.PersonId!.Value, a.AcceptedAt, a.Id, a.ClientTransfer }).ToListAsync(ct))
            .GroupBy(a => a.PersonId)
            .Select(g =>
            {
                var run = g.OrderByDescending(a => a.AcceptedAt).ThenByDescending(a => a.Id).TakeWhile(a => a.ClientTransfer).ToList();
                return (g.Key, Since: run.Count > 0 ? run[^1].AcceptedAt : (DateTimeOffset?)null);
            })
            .Where(x => x.Since is not null).ToDictionary(x => x.Key, x => x.Since!.Value);
        var result = new Dictionary<Guid, DateTimeOffset>();
        foreach (var r in rows)
        {
            if (!consentSince.TryGetValue(r.PersonId, out var consent) || (r.Suitable ?? r.Hired) is not { } entered)
                continue;
            result[r.Uid] = consent > entered ? consent : entered;
        }
        return result;
    }

    /// <summary>The team's messages the client can read: visible to the client and not written by a Cliente user.</summary>
    public static IQueryable<OpeningComment> TeamMessages(DbContext db) =>
        db.Set<OpeningComment>().Where(c => c.VisibleToClient
            && !db.Set<User>().Any(u => u.Uid == c.AuthorUserId && u.Role == UserRole.Client));

    /// <summary>The news of one client's visible vacantes in (<paramref name="since"/>, <paramref name="until"/>].</summary>
    public static async Task<List<ClientDigestOpening>> NewsAsync(DbContext db, Guid clientId, DateTimeOffset since, DateTimeOffset until,
        CancellationToken ct)
    {
        var openings = await db.Set<JobOpening>().AsNoTracking().Where(o => o.ClientId == clientId && o.VisibleToClient)
            .Select(o => new { o.Uid, o.PositionName, o.Status }).ToListAsync(ct);
        if (openings.Count == 0)
            return [];
        var ids = openings.Select(o => o.Uid).ToList();
        var presentedAt = await PresentedAtAsync(db, ids, ct);
        var fresh = presentedAt.Where(p => p.Value > since && p.Value <= until).Select(p => p.Key).ToList();
        var replies = await TeamMessages(db).Where(c => ids.Contains(c.JobOpeningId) && c.CreatedAt > since && c.CreatedAt <= until)
            .GroupBy(c => c.JobOpeningId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        var hireEvents = await db.Set<JobOpeningEvent>().AsNoTracking()
            .Where(e => ids.Contains(e.JobOpeningId) && e.Kind == OpeningEventKind.CandidateHired && e.CandidateId != null
                && e.OccurredAt > since && e.OccurredAt <= until)
            .Select(e => e.CandidateId!.Value).Distinct().ToListAsync(ct);
        var statusEvents = await db.Set<JobOpeningEvent>().AsNoTracking()
            .Where(e => ids.Contains(e.JobOpeningId) && e.Kind == OpeningEventKind.StatusChanged && e.ToStatus != null
                && Told.Contains(e.ToStatus!.Value) && e.OccurredAt > since && e.OccurredAt <= until)
            .OrderByDescending(e => e.OccurredAt).ThenByDescending(e => e.Id)
            .Select(e => new { e.JobOpeningId, e.ToStatus, e.Reason }).ToListAsync(ct);

        // PLAN D150: a hire who did not show up on the fecha de ingreso; the plaza is open again.
        var noShowEvents = await db.Set<JobOpeningEvent>().AsNoTracking()
            .Where(e => ids.Contains(e.JobOpeningId) && e.Kind == OpeningEventKind.StartNoShow && e.CandidateId != null
                && e.OccurredAt > since && e.OccurredAt <= until)
            .Select(e => e.CandidateId!.Value).Distinct().ToListAsync(ct);

        var people = await db.Set<Candidate>().AsNoTracking()
            .Where(c => fresh.Contains(c.Uid) || hireEvents.Contains(c.Uid) || noShowEvents.Contains(c.Uid))
            .Join(db.Set<Person>(), c => c.PersonId, p => p.Uid,
                (c, p) => new { c.Uid, c.PersonId, c.JobOpeningId, c.Stage, c.HiredAt, p.FirstNames, p.LastNamePaternal, p.LastNameMaternal })
            .ToListAsync(ct);
        var authorized = await PrivacyNotices.TransferAuthorizedAsync(db,
            people.Where(p => noShowEvents.Contains(p.Uid)).Select(p => p.PersonId).Distinct().ToList(), ct);
        string NameOf(Guid id)
        {
            var p = people.Single(x => x.Uid == id);
            return presentedAt.ContainsKey(id) || (noShowEvents.Contains(id) && authorized.Contains(p.PersonId))
                ? PersonText.Prose(p.FirstNames, p.LastNamePaternal, p.LastNameMaternal)
                : ClientPortalEndpoints.Initials(p.FirstNames, p.LastNamePaternal);
        }

        var result = new List<ClientDigestOpening>();
        foreach (var o in openings.OrderBy(o => o.PositionName, StringComparer.CurrentCulture))
        {
            var presented = people.Where(p => p.JobOpeningId == o.Uid && fresh.Contains(p.Uid)).Select(p => NameOf(p.Uid))
                .Order(StringComparer.CurrentCulture).ToList();
            var hires = people.Where(p => p.JobOpeningId == o.Uid && hireEvents.Contains(p.Uid) && p.Stage == CandidateStage.Hired)
                .Select(p => new ClientDigestHire(NameOf(p.Uid), p.HiredAt)).OrderBy(h => h.Name, StringComparer.CurrentCulture).ToList();
            // Only the status the vacante still has: a pause undone the same day is no news.
            var status = statusEvents.FirstOrDefault(e => e.JobOpeningId == o.Uid);
            var told = status is not null && status.ToStatus == o.Status ? status : null;
            var count = replies.GetValueOrDefault(o.Uid);
            var noShows = people.Where(p => p.JobOpeningId == o.Uid && noShowEvents.Contains(p.Uid) && p.Stage == CandidateStage.Discarded)
                .Select(p => NameOf(p.Uid)).Order(StringComparer.CurrentCulture).ToList();
            if (presented.Count == 0 && hires.Count == 0 && count == 0 && told is null && noShows.Count == 0)
                continue;
            result.Add(new ClientDigestOpening(o.Uid, o.PositionName, presented, count, hires, told?.ToStatus,
                told?.ToStatus == OpeningStatus.Filled ? null : told?.Reason, noShows));
        }
        return result;
    }

    /// <summary>The «nuevos» of the portal's cards for one user: candidates presented and team messages since their last visit.</summary>
    public static async Task<Dictionary<Guid, (int Candidates, int Replies)>> BadgesAsync(DbContext db, Guid userId,
        IReadOnlyCollection<Guid> openingIds, CancellationToken ct)
    {
        if (openingIds.Count == 0)
            return [];
        var seen = await db.Set<ClientOpeningVisit>().Where(v => v.UserId == userId && openingIds.Contains(v.JobOpeningId))
            .ToDictionaryAsync(v => v.JobOpeningId, v => v.SeenAt, ct);
        var presentedAt = await PresentedAtAsync(db, openingIds, ct);
        var keys = presentedAt.Keys.ToList();
        var candidates = await db.Set<Candidate>().Where(c => keys.Contains(c.Uid)).Select(c => new { c.Uid, c.JobOpeningId }).ToListAsync(ct);
        var messages = await TeamMessages(db).Where(c => openingIds.Contains(c.JobOpeningId))
            .Select(c => new { c.JobOpeningId, c.CreatedAt }).ToListAsync(ct);
        return openingIds.ToDictionary(id => id, id =>
        {
            var since = seen.TryGetValue(id, out var at) ? at : DateTimeOffset.MinValue;
            return (candidates.Count(c => c.JobOpeningId == id && presentedAt[c.Uid] > since),
                messages.Count(m => m.JobOpeningId == id && m.CreatedAt > since));
        });
    }

    /// <summary>The «Nuevo» chip of a candidate card: presented after the user's last visit to the vacante (before the first, all).</summary>
    public static async Task<HashSet<Guid>> NewCandidatesAsync(DbContext db, Guid userId, Guid openingId, CancellationToken ct)
    {
        var seen = await db.Set<ClientOpeningVisit>().Where(v => v.UserId == userId && v.JobOpeningId == openingId)
            .Select(v => (DateTimeOffset?)v.SeenAt).SingleOrDefaultAsync(ct);
        return (await PresentedAtAsync(db, [openingId], ct)).Where(p => seen is null || p.Value > seen).Select(p => p.Key).ToHashSet();
    }

    public static EmailMessage Build(string to, string name, IReadOnlyList<ClientDigestOpening> openings, string portalUrl)
    {
        static string e(string value) => WebUtility.HtmlEncode(value);
        var url = portalUrl.TrimEnd('/');
        var es = CultureInfo.GetCultureInfo("es-MX");
        var subject = openings.Count == 1 ? $"Novedades en tu vacante {openings[0].Name}" : $"Novedades en {openings.Count} de tus vacantes";
        static string People(int n, string one, string many) => n == 1 ? one : many;
        List<string> Lines(ClientDigestOpening o)
        {
            var lines = new List<string>();
            if (o.Presented.Count > 0)
                lines.Add($"{o.Presented.Count} {People(o.Presented.Count, "candidato nuevo presentado", "candidatos nuevos presentados")}: {string.Join(", ", o.Presented)}");
            if (o.Replies > 0)
                lines.Add($"{o.Replies} {People(o.Replies, "mensaje nuevo del equipo", "mensajes nuevos del equipo")} en Comentarios");
            foreach (var h in o.Hires)
                lines.Add(h.StartsAt is { } d ? $"Contratado: {h.Name}, ingresa el {d.ToString("dd/MM/yyyy", es)}" : $"Contratado: {h.Name}");
            foreach (var n in o.NoShows ?? [])
                lines.Add($"No se presentó a su ingreso: {n}. La plaza vuelve a estar en proceso; seguimos buscando.");
            if (o.Status is { } s)
                lines.Add((s switch
                {
                    OpeningStatus.Paused => "La vacante está en pausa",
                    OpeningStatus.Cancelled => "La vacante se canceló",
                    _ => "La vacante quedó cubierta",
                }) + (o.StatusReason is { } r ? $". Motivo: {r}" : ""));
            return lines;
        }
        const string footer = "Recibes este resumen una vez al día, solo cuando hay novedades. Puedes desactivarlo en el Portal de clientes, en el menú de tu cuenta («Recibir resumen diario»).";
        var text = $"Hola {name}:\n\nEsto pasó en tus vacantes desde el último resumen:\n\n"
            + string.Join("\n\n", openings.Select(o => $"{o.Name}\n" + string.Join("\n", Lines(o).Select(l => $"- {l}")) + $"\nVer la vacante: {url}/vacantes/{o.OpeningId}"))
            + $"\n\n{footer}";
        var html = $"<p>Hola {e(name)}:</p><p>Esto pasó en tus vacantes desde el último resumen:</p>"
            + string.Join("", openings.Select(o => $"<h3 style=\"margin:16px 0 4px\"><a href=\"{e($"{url}/vacantes/{o.OpeningId}")}\">{e(o.Name)}</a></h3><ul>"
                + string.Join("", Lines(o).Select(l => $"<li>{e(l)}</li>")) + "</ul>"))
            + $"<p style=\"color:#555\">{e(footer)}</p>";
        return new EmailMessage(to, subject, html, text);
    }
}
