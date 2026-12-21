using Platform.Core.Abstractions;

namespace Platform.Core.Catalogs;

/// <summary>Postgres enum <c>registration_bank</c>: banks whose alta masiva layout the platform writes.</summary>
public enum RegistrationBank
{
    Banorte,
    Banregio,
}

/// <summary>Postgres enum <c>document_template_scope</c> (DATA_MODEL §3.9).</summary>
public enum DocumentTemplateScope
{
    Candidate,
    Employee,
}

/// <summary>
/// Which checklists a document type belongs in (PLAN D135, audit A-13): a candidate template lists only <see cref="Both"/> and
/// <see cref="Candidate"/> types, an employee one only <see cref="Both"/> and <see cref="Employee"/> (the bank statement and the
/// signed contract are payroll's, D101/D102).
/// </summary>
public enum DocumentTypeScope
{
    Both,
    Candidate,
    Employee,
}

/// <summary>DATA_MODEL §3.11 <c>zones</c>: municipios de Nuevo León (seeded) plus custom ones.</summary>
public sealed class Zone : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public required string State { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.11 <c>positions_catalog</c>: puestos on the recruiting side (payroll positions are per group, §5.2).</summary>
public sealed class CatalogPosition : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.11 <c>education_levels</c>.</summary>
public sealed class EducationLevel : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.11 <c>benefits</c> (prestaciones of a vacante).</summary>
public sealed class Benefit : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.11 <c>holidays</c>: the festivo of the pre-payroll engine is attendance on one of these dates (D51).</summary>
public sealed class Holiday : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public DateOnly Date { get; set; }
    public required string NameEs { get; set; }
    public bool IsMandatory { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.8 <c>banks</c>, keyed by the Banxico SPEI code.</summary>
public sealed class Bank : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string Name { get; set; }
    public required string SpeiCode { get; set; }
    public RegistrationBank? SupportsRegistration { get; set; }
    public bool SupportsMassivePayment { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.9 <c>document_types</c>; <see cref="Code"/> is the stable key (INE, CURP, …).</summary>
public sealed class DocumentType : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string Code { get; set; }
    public required string NameEs { get; set; }
    public bool HasExpiry { get; set; }
    public int? DefaultValidityDays { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public DocumentTypeScope Scope { get; set; } = DocumentTypeScope.Both;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }

    /// <summary>Whether a template of <paramref name="scope"/> may list this type (PLAN D135).</summary>
    public static bool Fits(DocumentTypeScope type, DocumentTemplateScope scope) =>
        type == DocumentTypeScope.Both
        || (type == DocumentTypeScope.Candidate && scope == DocumentTemplateScope.Candidate)
        || (type == DocumentTypeScope.Employee && scope == DocumentTemplateScope.Employee);
}

/// <summary>DATA_MODEL §3.9 <c>document_templates</c>: the checklist a vacante or a position asks for.</summary>
public sealed class DocumentTemplate : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public DocumentTemplateScope Scope { get; set; }
    public bool IsDefault { get; set; }

    public List<DocumentTemplateItem> Items { get; set; } = [];

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>DATA_MODEL §3.9 <c>document_template_items</c>: one document type in a template, required or optional.</summary>
public sealed class DocumentTemplateItem : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid TemplateId { get; set; }
    public Guid DocumentTypeId { get; set; }
    public bool IsRequired { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }
}

/// <summary>
/// Postgres enum <c>reason_kind</c> (PLAN D147, audit R-8): which closing or rejection a <see cref="Reason"/> explains.
/// </summary>
public enum ReasonKind
{
    /// <summary>«Motivos de No apto».</summary>
    NotSuitable,

    /// <summary>«Motivos de Descartado».</summary>
    Discarded,

    /// <summary>«Motivos de rechazo de documento» (the candidate reads it in the rejection email).</summary>
    DocumentRejection,

    /// <summary>«Motivos de No me interesa» of the client portal (PLAN D145).</summary>
    ClientDecline,
}

/// <summary>
/// DATA_MODEL §3.11 <c>reasons</c> (PLAN D147): the short lists the No apto / Descartado dialogs, «Rechazar documento» and the
/// portal's «No me interesa» offer, edited in Catálogos. <see cref="Code"/> marks the rows the platform itself uses («Otro», which
/// asks for a text, and the motivos it writes on its own — «Contratado en otra vacante», «Vacante cubierta», «No se presentó a su
/// ingreso»); those keep their name and stay active. The chosen name is stored as text where it is used, so renaming or
/// deactivating a row never changes past records.
/// </summary>
public sealed class Reason : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public ReasonKind Kind { get; set; }
    public required string NameEs { get; set; }
    public string? Code { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }

    /// <summary>«Otro»: the free text is required (PLAN D147).</summary>
    public const string OtherCode = "OTHER";

    /// <summary>Descartado when the person was hired in another vacante (PLAN D148).</summary>
    public const string HiredElsewhereCode = "HIRED_ELSEWHERE";

    /// <summary>Descartado by «Cerrar a los demás» on a Cubierta vacante (PLAN D150).</summary>
    public const string OpeningFilledCode = "OPENING_FILLED";

    /// <summary>Descartado when a hire did not show up on the fecha de ingreso (PLAN D150).</summary>
    public const string NoShowCode = "NO_SHOW";

    public bool IsOther => Code == OtherCode;
}
