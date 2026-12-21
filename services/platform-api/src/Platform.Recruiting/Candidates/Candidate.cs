using Platform.Core.Abstractions;
using Platform.Core.People;

namespace Platform.Recruiting.Candidates;

/// <summary>Postgres enum <c>candidate_stage</c> (SPEC §4.3).</summary>
public enum CandidateStage
{
    New,
    Contacted,
    Interview,
    Suitable,
    NotSuitable,
    Hired,
    Discarded,
}

/// <summary>Postgres enum <c>interview_outcome</c>.</summary>
public enum InterviewOutcome
{
    Pending,
    Attended,
    NoShow,
    /// <summary>Called off: by staff («Cancelada») or with its vacante (PLAN D118). Never shown to the candidate.</summary>
    Cancelled,
}

/// <summary>
/// DATA_MODEL §4.3: one application = person × vacante (<c>BD_CANDIDATOS</c>). <see cref="IsSuitable"/>, <see cref="IsHired"/>
/// and <see cref="HiredAt"/> follow <see cref="Stage"/> and are written only by the stage machine (PLAN D72).
/// </summary>
public sealed class Candidate : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public string? LegacyCode { get; set; }
    public DateOnly CapturedAt { get; set; }
    public Guid PersonId { get; set; }
    public Guid JobOpeningId { get; set; }
    public Guid? RecruiterId { get; set; }
    /// <summary>«Fuente»: a name of «Fuentes de reclutamiento» (PLAN D153), kept as text so later catalog edits never rewrite it.</summary>
    public string? Source { get; set; }

    /// <summary>What «Otro» was, as the recruiter typed it (PLAN D153).</summary>
    public string? SourceDetail { get; set; }

    /// <summary>
    /// «Resumen para el cliente» (PLAN D154, UX inspection CL2): a few lines the recruiter writes for the client about this
    /// candidate (experience, availability). The portal shows it only with the name: from Apto and with the candidate's consent.
    /// </summary>
    public string? ClientSummary { get; set; }
    public CandidateStage Stage { get; set; } = CandidateStage.New;
    public bool? IsSuitable { get; set; }
    public bool IsHired { get; set; }
    public DateOnly? HiredAt { get; set; }

    /// <summary>
    /// The day (Monterrey) the application moved to Contratado (PLAN D149): time-to-hire ends here, not at the fecha de ingreso
    /// (<see cref="HiredAt"/>), which is a separate figure. Cleared when the application leaves Contratado.
    /// </summary>
    public DateOnly? HireDecidedOn { get; set; }
    public decimal? OfferedSalary { get; set; }
    public string? Comments { get; set; }

    /// <summary>«Referido por» (audit R-25, PLAN D134): who referred the candidate, kept only when the fuente is Referido.</summary>
    public string? ReferredBy { get; set; }
    public string? DiscardReason { get; set; }

    /// <summary>
    /// «Ingreso confirmado» (PLAN D150, audit R-22): when staff recorded that the hire started on the fecha de ingreso, and who. A
    /// no-show is not stored here: the application becomes Descartado «No se presentó a su ingreso».
    /// </summary>
    public DateTimeOffset? StartConfirmedAt { get; set; }
    public Guid? StartConfirmedBy { get; set; }

    /// <summary>
    /// «¿Se presentó?» never asks about this hire (PLAN D150, review round 2): it was already Contratado when the feature shipped (set
    /// by the <c>HireFromHistory</c> migration; its <see cref="HireDecidedOn"/> came from the history), so it is history, not a
    /// backlog. Any later stage move clears it, so a re-hire asks again.
    /// </summary>
    public bool HireFromHistory { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }

    /// <summary>Días de proceso (PLAN D149): <c>(día de la contratación ?? hoy) − fecha de captura</c>.</summary>
    public int DaysInProcess(DateOnly today) => (HireDecidedOn ?? (IsHired ? HiredAt : null) ?? today).DayNumber - CapturedAt.DayNumber;
}

/// <summary>DATA_MODEL §4.4: every stage move, for the Historial, the Kanban audit and report 4.</summary>
public sealed class CandidateStageChange
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid CandidateId { get; set; }
    public CandidateStage? FromStage { get; set; }
    public CandidateStage ToStage { get; set; }
    public Guid? ChangedBy { get; set; }
    public Guid? ActingForUserId { get; set; }
    public DateTimeOffset ChangedAt { get; set; }
    public string? Note { get; set; }
}

/// <summary>
/// DATA_MODEL §4.4c (PLAN D134): an email the application's candidate was sent — the invitation, an interview notice, the hire,
/// a document rejection, a documents reminder… — for «Historial» and the reminder's 24-hour limit. Only the kind and the
/// address: never the body. Append-only.
/// </summary>
public sealed class CandidateEmail
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid CandidateId { get; set; }
    public required string Kind { get; set; }
    public required string SentTo { get; set; }
    public Guid? SentBy { get; set; }
    public Guid? ActingForUserId { get; set; }
    public DateTimeOffset SentAt { get; set; }
}

/// <summary>DATA_MODEL §4.4b: a rich-text note, sanitized on the server (PLAN D74). Internal only.</summary>
public sealed class CandidateNote : IStamped, ISoftDeletable
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid CandidateId { get; set; }
    public Guid AuthorUserId { get; set; }
    public Guid? ActingForUserId { get; set; }
    public required string ContentHtml { get; set; }
    public string? ContentJson { get; set; }
    public DateTimeOffset? EditedAt { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §4.5. An interview does not move the stage by itself (PLAN D75).</summary>
public sealed class Interview : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid CandidateId { get; set; }
    public DateTimeOffset ScheduledAt { get; set; }
    public Guid? InterviewerId { get; set; }

    /// <summary>
    /// «Con el cliente» (PLAN D142, audit R-7): the client's people interview; <see cref="InterviewerId"/> is then empty and
    /// <see cref="ClientContactId"/> may name one of that client's contacts.
    /// </summary>
    public bool WithClient { get; set; }

    /// <summary>A contact of the vacante's client who interviews (only with <see cref="WithClient"/>).</summary>
    public Guid? ClientContactId { get; set; }
    public string? Location { get; set; }
    public InterviewOutcome Outcome { get; set; } = InterviewOutcome.Pending;
    public string? Notes { get; set; }
    public Guid? ActingForUserId { get; set; }
    /// <summary>
    /// When the day-before reminder went to the candidate (PLAN D119, job <c>interview-reminders</c>); cleared when the date
    /// changes, so a rescheduled interview is reminded again.
    /// </summary>
    public DateTimeOffset? ReminderSentAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}
