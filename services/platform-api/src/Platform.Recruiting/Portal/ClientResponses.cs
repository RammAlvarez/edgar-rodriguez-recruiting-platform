using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Core.Abstractions;
using Platform.Core.Http;
using Platform.Core.Notifications;
using Platform.Core.Persistence;
using Platform.Core.Users;
using Platform.Recruiting.Candidates;
using Platform.Recruiting.Openings;

namespace Platform.Recruiting.Portal;

/// <summary>Postgres enum <c>client_response_kind</c>: what the client answered about a presented candidate (PLAN D145).</summary>
public enum ClientResponseKind
{
    /// <summary>«Me interesa».</summary>
    Interested,

    /// <summary>«Agendar entrevista», with optional preferred dates and notes.</summary>
    InterviewRequested,

    /// <summary>«No me interesa», with a motivo of the «No me interesa» catalog (PLAN D147).</summary>
    NotInterested,
}

/// <summary>
/// DATA_MODEL §4.6b <c>client_candidate_responses</c> (audit R-11, C-1; PLAN D145): one answer of a Cliente user about a candidate
/// presented to them (Apto with the transfer consent). Append-only: the client may change their answer, and the latest row of the
/// candidate is the one in force; the earlier ones stay as history.
/// </summary>
public sealed class ClientCandidateResponse : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid CandidateId { get; set; }
    public Guid ClientUserId { get; set; }
    public ClientResponseKind Kind { get; set; }

    /// <summary>«No me interesa»: the name of a motivo of the catalog when it was given (PLAN D147).</summary>
    public string? Reason { get; set; }

    /// <summary>The text of «Otro».</summary>
    public string? OtherReason { get; set; }

    /// <summary>«Agendar entrevista»: the days or times the client prefers, as typed.</summary>
    public string? PreferredDates { get; set; }
    public string? Notes { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

internal sealed class ClientCandidateResponseConfiguration : IEntityTypeConfiguration<ClientCandidateResponse>
{
    public void Configure(EntityTypeBuilder<ClientCandidateResponse> b)
    {
        b.ToTable("client_candidate_responses", t =>
        {
            t.HasCheckConstraint("ck_client_candidate_responses_reason", "(kind = 'not_interested') = (reason IS NOT NULL)");
            t.HasCheckConstraint("ck_client_candidate_responses_other", "other_reason IS NULL OR reason = 'Otro'");
        });
        b.HasIdentityAndUid();
        b.HasStamps();
        b.Property(r => r.Reason).HasMaxLength(80);
        b.Property(r => r.OtherReason).HasMaxLength(300);
        b.Property(r => r.PreferredDates).HasMaxLength(300);
        b.Property(r => r.Notes).HasMaxLength(1000);
        b.HasIndex(r => new { r.CandidateId, r.CreatedAt });
        b.HasOne<Candidate>().WithMany().HasForeignKey(r => r.CandidateId).HasPrincipalKey(c => c.Uid).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<User>().WithMany().HasForeignKey(r => r.ClientUserId).HasPrincipalKey(u => u.Uid).OnDelete(DeleteBehavior.Restrict);
    }
}

/// <summary>
/// A client's answer as both sides read it. <see cref="Reason"/> is the motivo as shown («Otro: …» carries the typed text in
/// <see cref="OtherReason"/>); <see cref="By"/> the Cliente user's name.
/// </summary>
public sealed record ClientResponseDto(Guid Id, ClientResponseKind Kind, string? Reason, string? OtherReason, string? PreferredDates,
    string? Notes, string By, DateTimeOffset At);

/// <summary>«Me interesa · Agendar entrevista · No me interesa (motivo)» from the portal (PLAN D145).</summary>
public sealed record ClientResponseRequest(ClientResponseKind Kind, string? Reason, string? OtherReason, string? PreferredDates,
    string? Notes);

internal sealed class ClientResponseRequestValidator : AbstractValidator<ClientResponseRequest>
{
    public ClientResponseRequestValidator()
    {
        RuleFor(r => r.Kind).IsInEnum().WithMessage("Elige una respuesta.");
        When(r => r.Kind == ClientResponseKind.NotInterested, () =>
        {
            // Checked against the active catalog by the endpoint (PLAN D147).
            RuleFor(r => r.Reason).Must(x => x.Clean() is not null).WithMessage("Elige el motivo.");
            RuleFor(r => r.OtherReason).Must(x => x.Clean() is not null).When(r => r.Reason?.Trim() == ClientResponses.Other)
                .WithMessage("Escribe el motivo.");
        });
        RuleFor(r => r.OtherReason).MaximumLength(300).WithMessage("Admite hasta 300 caracteres.");
        RuleFor(r => r.PreferredDates).MaximumLength(300).WithMessage("Admite hasta 300 caracteres.");
        RuleFor(r => r.Notes).MaximumLength(1000).WithMessage("Admite hasta 1000 caracteres.");
    }
}

/// <summary>
/// The client's answers per candidate (audit §9 #15, PLAN D145): saving one from the portal, the bell to the recruiters, and the
/// reads staff and the portal share.
/// </summary>
public static class ClientResponses
{
    /// <summary>The «Otro» motivo's name (a platform row of the catalog, PLAN D147: its name never changes).</summary>
    public const string Other = "Otro";

    /// <summary>A candidate the client may answer about: identified (Apto) with the transfer consent, on a vacante not cancelled.</summary>
    public const string NotAvailable = "El candidato no está disponible para responder.";

    /// <summary>«Otro: no habla inglés» — how a motivo is shown and counted.</summary>
    public static string? ReasonText(string? reason, string? other) =>
        reason is null ? null : reason == Other && other is { Length: > 0 } ? $"{Other}: {other}" : reason;

    /// <summary>Every answer of these candidates, newest first per candidate.</summary>
    public static async Task<ILookup<Guid, ClientResponseDto>> OfAsync(DbContext db, IReadOnlyCollection<Guid> candidateIds,
        CancellationToken ct)
    {
        if (candidateIds.Count == 0)
            return Array.Empty<ClientResponseDto>().ToLookup(_ => Guid.Empty);
        var rows = await db.Set<ClientCandidateResponse>().AsNoTracking().Where(r => candidateIds.Contains(r.CandidateId))
            .OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id).ToListAsync(ct);
        var names = await UserNames.Of(db, rows.Select(r => (Guid?)r.ClientUserId), ct);
        return rows.ToLookup(r => r.CandidateId, r => new ClientResponseDto(r.Uid, r.Kind, r.Reason, r.OtherReason, r.PreferredDates,
            r.Notes, names.GetValueOrDefault(r.ClientUserId) ?? "", r.CreatedAt));
    }

    /// <summary>Two answers that say the same: kind, motivo, preferred dates and notes (review round 1: a repeat is ignored).</summary>
    public static bool SameAnswer(ClientCandidateResponse a, ClientCandidateResponse b) =>
        a.Kind == b.Kind && a.Reason == b.Reason && a.OtherReason == b.OtherReason && a.PreferredDates == b.PreferredDates
        && a.Notes == b.Notes;

    /// <summary>The answer in force (the latest) of each candidate that has one.</summary>
    public static IQueryable<ClientCandidateResponse> Current(DbContext db) =>
        db.Set<ClientCandidateResponse>().Where(r => !db.Set<ClientCandidateResponse>()
            .Any(x => x.CandidateId == r.CandidateId && (x.CreatedAt > r.CreatedAt || (x.CreatedAt == r.CreatedAt && x.Id > r.Id))));

    /// <summary>
    /// The bell (PLAN D145): the vacante's líder and apoyo and the application's recruiter hear of the answer, each with the
    /// candidate's profile in their own workspace. Saved with the answer.
    /// </summary>
    public static async Task NotifyAsync(DbContext db, DateTimeOffset now, Candidate candidate, string candidateName,
        ClientCandidateResponse response, CancellationToken ct)
    {
        var team = await db.Set<JobOpeningRecruiter>().Where(x => x.JobOpeningId == candidate.JobOpeningId).Select(x => x.UserId)
            .ToListAsync(ct);
        if (candidate.RecruiterId is { } owner)
            team.Add(owner);
        var people = await db.Set<User>().Where(u => team.Contains(u.Uid)).Select(u => new { u.Uid, u.Role }).ToListAsync(ct);
        if (people.Count == 0)
            return;
        var opening = (await OpeningQueries.DisplayNames(db, [candidate.JobOpeningId], ct)).GetValueOrDefault(candidate.JobOpeningId)
            ?? "una vacante";
        var (title, body) = response.Kind switch
        {
            ClientResponseKind.Interested => ($"Al cliente le interesa {candidateName}", Join(opening, response.Notes)),
            ClientResponseKind.InterviewRequested => ($"El cliente pide entrevista con {candidateName}",
                Join(opening, response.PreferredDates is { } d ? $"Prefiere: {d}" : null, response.Notes)),
            _ => ($"Al cliente no le interesa {candidateName}",
                Join(opening, $"Motivo: {ReasonText(response.Reason, response.OtherReason)}", response.Notes)),
        };
        var key = $"client-response:{response.Uid}";
        foreach (var group in people.GroupBy(p => p.Role == UserRole.Recruiter))
            await Notifier.NotifyAsync(db, group.Select(p => p.Uid), new NotificationDraft(NotificationKind.ClientResponse, key, title, body,
                $"{(group.Key ? "/mis-candidatos" : "/candidatos")}/{candidate.Uid}"), now, ct);
    }

    private static string Join(params string?[] parts) => string.Join(" · ", parts.Where(p => !string.IsNullOrWhiteSpace(p)));
}
