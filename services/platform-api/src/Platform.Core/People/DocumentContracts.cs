using System.Text;
using FluentValidation;

namespace Platform.Core.People;

public sealed record PresignUploadRequest(Guid PersonId, Guid DocumentTypeId, string FileName, string ContentType, long SizeBytes);

/// <summary>The browser PUTs the file to <see cref="Url"/> with <see cref="Headers"/>, then confirms with <see cref="StorageKey"/>.</summary>
public sealed record PresignUploadResponse(string StorageKey, string Url, IReadOnlyDictionary<string, string> Headers,
    DateTimeOffset ExpiresAt);

public sealed record ConfirmDocumentRequest(Guid DocumentTypeId, string StorageKey, string OriginalFilename, DateOnly? IssuedAt,
    DateOnly? ExpiresAt);

/// <summary>
/// «Validar» (PLAN D115, D116). <see cref="SeenStatus"/> is the status the reviewer saw, required (400 without it, checked by
/// the endpoint so a missing body gets the same Spanish message); a document decided since answers 409.
/// For a type that expires the date is asked: <see cref="ExpiresAt"/> («Vigente hasta») when the type has no fixed validity,
/// <see cref="IssuedAt"/> («Fecha de emisión») when it has one, the expiry being the issue date plus the type's days.
/// </summary>
public sealed record ValidateDocumentRequest(DocumentStatus? SeenStatus, DateOnly? IssuedAt, DateOnly? ExpiresAt);

/// <summary>«Rechazar»; <see cref="SeenStatus"/> as in <see cref="ValidateDocumentRequest"/>, required (PLAN D116).</summary>
/// <summary>
/// <see cref="ReasonId"/>: a motivo of «Motivos de rechazo de documento» (PLAN D147); with «Otro», <see cref="Reason"/> is the text the
/// person reads. Without <see cref="ReasonId"/> the text alone is kept, as before. <see cref="Note"/>: with any other motivo, an
/// optional line the person reads after it («Vencido: tiene más de 3 meses», PLAN D155).
/// </summary>
public sealed record RejectDocumentRequest(string? Reason, DocumentStatus? SeenStatus = null, Guid? ReasonId = null, string? Note = null);

/// <summary>
/// A document version. <see cref="Status"/> is the stored one, except that a delivered or validated document past its
/// <see cref="ExpiresAt"/> reads <c>expired</c> (PLAN D115). <see cref="ReviewedByName"/> names whoever validated or rejected
/// it, for staff only (D116). <see cref="CandidateEmailed"/> is set only on the answer to «Rechazar»: whether the candidate
/// was emailed the reason (D117).
/// </summary>
public sealed record PersonDocumentDto(
    Guid Id,
    Guid DocumentTypeId,
    DocumentStatus Status,
    string OriginalFilename,
    string ContentType,
    long SizeBytes,
    DateOnly? IssuedAt,
    DateOnly? ExpiresAt,
    Guid? ValidatedBy,
    DateTimeOffset? ValidatedAt,
    string? RejectionReason,
    int Version,
    DateTimeOffset UploadedAt,
    string? ReviewedByName = null,
    bool? CandidateEmailed = null)
{
    public static PersonDocumentDto From(PersonDocument d, DateOnly today, string? reviewedByName = null) => new(d.Uid,
        d.DocumentTypeId, EffectiveStatus(d, today), d.OriginalFilename, d.ContentType, d.SizeBytes, d.IssuedAt, d.ExpiresAt,
        d.ValidatedBy, d.ValidatedAt, d.RejectionReason, d.Version, d.CreatedAt, reviewedByName);

    /// <summary>Delivered or validated, past its expiry: <c>expired</c>; it then counts as missing (PLAN D115).</summary>
    public static DocumentStatus EffectiveStatus(PersonDocument d, DateOnly today) =>
        d.Status is DocumentStatus.Delivered or DocumentStatus.Validated && d.ExpiresAt is { } e && e < today
            ? DocumentStatus.Expired
            : d.Status;
}

/// <summary>
/// One line of the checklist: a template item with its current document, or a document outside the template.
/// <see cref="ValidityDays"/> is the type's fixed validity (null: «Vigente hasta» is asked when it expires).
/// </summary>
public sealed record ChecklistItemDto(Guid DocumentTypeId, string Code, string NameEs, bool HasExpiry, bool InTemplate,
    bool IsRequired, PersonDocumentDto? Current, int? ValidityDays = null);

/// <summary>
/// <see cref="Completeness"/>: required documents validated and unexpired (Reclutamiento, D114). <see cref="DeliveredCompleteness"/>:
/// delivered or validated (Nómina → Personal, D123; review round 1: the employee's checklist ring draws this one, like the list).
/// </summary>
public sealed record DocumentChecklistDto(Guid PersonId, Guid TemplateId, string TemplateName, decimal Completeness,
    IReadOnlyList<ChecklistItemDto> Items, decimal DeliveredCompleteness);

public sealed record DocumentUrlDto(string Url, DateTimeOffset ExpiresAt);

public static class DocumentFiles
{
    public const long MaxBytes = 10 * 1024 * 1024;

    public static readonly TimeSpan UrlLifetime = TimeSpan.FromMinutes(15);

    /// <summary>Accepted types (SPEC §3.2: PDF/JPG/PNG) and the extension the API gives the object key.</summary>
    public static readonly IReadOnlyDictionary<string, string> Extensions = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["application/pdf"] = "pdf",
        ["image/jpeg"] = "jpg",
        ["image/png"] = "png",
    };

    public const string NotAFile = "El archivo no es un PDF, JPG o PNG válido; vuelve a guardarlo o tómale una foto.";

    /// <summary>
    /// The first bytes of a PDF, JPG or PNG. The declared type is the browser's guess from the name; an executable renamed
    /// <c>.pdf</c> has the type but not the signature (D-027).
    /// </summary>
    public static bool HasSignature(string contentType, ReadOnlySpan<byte> head) => contentType switch
    {
        "application/pdf" => head.StartsWith("%PDF-"u8),
        "image/jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        "image/png" => head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        _ => false,
    };

    /// <summary><c>people/&lt;person uid&gt;/&lt;CODE&gt;/</c> (DATA_MODEL §3.10); the object name is a new uuid, never the user's file name.</summary>
    public static string KeyPrefix(Guid personId, string documentTypeCode) => $"people/{personId}/{documentTypeCode}/";

    /// <summary>
    /// The user's file name as shown and offered on download: no path, no control or reserved characters, at most 120
    /// characters, the extension of the actual type.
    /// </summary>
    public static string SanitizeFileName(string? name, string contentType)
    {
        var bare = (name ?? "").Replace('\\', '/').Split('/').Last().Normalize(NormalizationForm.FormC);
        var sb = new StringBuilder();
        foreach (var c in bare)
            sb.Append(char.IsLetterOrDigit(c) || c is ' ' or '-' or '_' or '.' or '(' or ')' ? c : '_');
        var cleaned = string.Join(' ', sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries)).Trim('.', ' ', '_');
        var ext = Extensions.GetValueOrDefault(contentType, "bin");
        var stem = cleaned.Contains('.') ? cleaned[..cleaned.LastIndexOf('.')].TrimEnd('.', ' ') : cleaned;
        if (stem.Length == 0)
            stem = "documento";
        if (stem.Length > 115)
            stem = stem[..115];
        return $"{stem}.{ext}";
    }
}

internal sealed class PresignUploadRequestValidator : AbstractValidator<PresignUploadRequest>
{
    public PresignUploadRequestValidator()
    {
        RuleFor(r => r.ContentType).Must(DocumentFiles.Extensions.ContainsKey)
            .WithMessage("Sube un PDF, JPG o PNG.");
        RuleFor(r => r.SizeBytes).InclusiveBetween(1, DocumentFiles.MaxBytes).WithMessage("El archivo debe pesar como máximo 10 MB.");
        RuleFor(r => r.FileName).NotEmpty().WithMessage("Falta el nombre del archivo.").MaximumLength(255).WithMessage("Admite hasta 255 caracteres.");
    }
}

internal sealed class ConfirmDocumentRequestValidator : AbstractValidator<ConfirmDocumentRequest>
{
    public ConfirmDocumentRequestValidator()
    {
        RuleFor(r => r.StorageKey).NotEmpty().WithMessage("Este campo es obligatorio.").MaximumLength(300).WithMessage("Admite hasta 300 caracteres.");
        RuleFor(r => r.OriginalFilename).NotEmpty().WithMessage("Falta el nombre del archivo.").MaximumLength(255).WithMessage("Admite hasta 255 caracteres.");
        RuleFor(r => r.ExpiresAt).GreaterThanOrEqualTo(r => r.IssuedAt).When(r => r.IssuedAt is not null && r.ExpiresAt is not null)
            .WithMessage("La fecha de vencimiento es anterior a la de expedición.");
    }
}

internal sealed class RejectDocumentRequestValidator : AbstractValidator<RejectDocumentRequest>
{
    public RejectDocumentRequestValidator()
    {
        RuleFor(r => r.Reason).NotEmpty().When(r => r.ReasonId is null).WithMessage("Indica el motivo del rechazo; la persona lo verá.");
        RuleFor(r => r.Reason).MaximumLength(300).WithMessage("Admite hasta 300 caracteres.");
        RuleFor(r => r.Note).MaximumLength(150).WithMessage("Admite hasta 150 caracteres.");
        RuleFor(r => r.SeenStatus).NotNull().WithMessage(DocumentEndpoints.SeenStatusRequired);
    }
}
