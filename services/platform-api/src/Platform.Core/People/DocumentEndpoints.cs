using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Audit;
using Platform.Core.Catalogs;
using Platform.Core.Http;
using Platform.Core.Users;

namespace Platform.Core.People;

/// <summary>
/// The document vault (SPEC §3.2, ARCHITECTURE §4 "Files"): presigned PUT with a key decided here → the browser uploads →
/// confirm records the metadata after checking the object; downloads are presigned GETs of 15 minutes, logged in
/// <c>data_access_log</c>. Administradores and Reclutadores, each person checked through <see cref="IPersonScope"/> (PLAN D73);
/// a candidate reads, uploads and views only their own documents and never validates or rejects (PLAN D77).
/// </summary>
public static class DocumentEndpoints
{
    public const string Tag = "documents";

    public const string NotFound = "El documento no existe.";

    private static readonly AccessRule Staff = AccessRule.ForRoles(UserRole.Administrator, UserRole.Recruiter);

    /// <summary>Staff, or the candidate on their own person (checked by <see cref="IPersonScope"/>).</summary>
    private static readonly AccessRule StaffOrCandidate = Staff with { AllowsCandidate = true };

    public static IEndpointRouteBuilder MapDocumentEndpoints(this IEndpointRouteBuilder v1)
    {
        v1.MapPost("/files/presign-upload", async (PresignUploadRequest r, DbContext db, IObjectStorage storage, IPersonScope scope,
                CancellationToken ct) =>
            {
                if (!await scope.CanAccessAsync(r.PersonId, ct) || !await db.Set<Person>().AnyAsync(p => p.Uid == r.PersonId && p.DeletedAt == null, ct))
                    return ApiResults.NotFound(PeopleEndpoints.NotFound);
                if (await db.Set<DocumentType>().SingleOrDefaultAsync(t => t.Uid == r.DocumentTypeId && t.IsActive, ct) is not { } type)
                    return ApiResults.NotFound("El tipo de documento no existe.");
                var key = $"{DocumentFiles.KeyPrefix(r.PersonId, type.Code)}{Guid.CreateVersion7()}.{DocumentFiles.Extensions[r.ContentType]}";
                var put = await storage.PresignUploadAsync(StorageBucket.Documents, key, r.ContentType.ToLowerInvariant(),
                    r.SizeBytes, DocumentFiles.UrlLifetime, ct);
                return TypedResults.Ok(new PresignUploadResponse(key, put.Url, put.Headers, put.ExpiresAt));
            })
            .WithName("PresignDocumentUpload").WithTags("Documents").Validate<PresignUploadRequest>()
            .Produces<PresignUploadResponse>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(StaffOrCandidate).Invalidates(Tag).RequireRateLimiting(RateLimitPolicies.Uploads);

        var people = v1.MapGroup("/people/{personId:guid}/documents").WithTags("Documents");

        people.MapGet("", async (Guid personId, Guid? templateId, DbContext db, IPersonScope scope, IClock clock, RequestContext ctx,
                CancellationToken ct) =>
                await scope.CanAccessAsync(personId, ct)
                && await Checklist(db, personId, templateId, clock.Today(), withReviewers: ctx.Candidate is null, ct) is { } list
                    ? TypedResults.Ok(list)
                    : ApiResults.NotFound(PeopleEndpoints.NotFound))
            .WithName("GetDocumentChecklist").Produces<DocumentChecklistDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(StaffOrCandidate);

        people.MapPost("", Confirm)
            .WithName("ConfirmDocumentUpload").Validate<ConfirmDocumentRequest>().Produces<PersonDocumentDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict).RequireAccess(StaffOrCandidate).Invalidates(Tag, PeopleEndpoints.Tag);

        var docs = v1.MapGroup("/documents/{id:guid}").WithTags("Documents");

        // The status the page showed is required (PLAN D116); a type that expires needs its date (PLAN D115).
        docs.MapPost("/validate", (Guid id, ValidateDocumentRequest? r, DbContext db, RequestContext ctx, IClock clock, IPersonScope scope,
                CancellationToken ct) =>
                Review(db, scope, clock, id, r?.SeenStatus, (d, type, today) =>
                {
                    if (ExpiryOnValidation(d, type, r, today) is { } error)
                        return error;
                    d.Status = DocumentStatus.Validated;
                    d.ValidatedBy = ctx.RequiredPrincipal.UserId;
                    d.ValidatedAt = clock.UtcNow;
                    d.RejectionReason = null;
                    return null;
                }, ct))
            .WithName("ValidateDocument").Produces<PersonDocumentDto>().ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(Staff).Invalidates(Tag, PeopleEndpoints.Tag, Notifications.NotificationEndpoints.Tag);

        docs.MapPost("/reject", async (Guid id, RejectDocumentRequest r, DbContext db, RequestContext ctx, IClock clock, IPersonScope scope,
                IEnumerable<Notifications.ICandidateDocumentListener> listeners, CancellationToken ct) =>
            {
                // PLAN D147: a motivo of the catalog; «Otro» keeps the typed text alone, which is what the person reads.
                var (choice, problem) = await Catalogs.Reasons.ResolveAsync(db, Catalogs.ReasonKind.DocumentRejection, r.ReasonId, r.Reason, ct,
                    otherPrefix: false);
                if (problem is not null)
                    return problem;
                // PLAN D155 (UX inspection R22): a motivo of the list may carry a short note, read after it.
                var note = r.Note.Clean();
                var text = note is not null && choice!.Code != Catalogs.Reason.OtherCode && choice.ReasonId is not null
                    ? $"{choice.Text}: {note}" : choice!.Text;
                return await Review(db, scope, clock, id, r.SeenStatus, (d, _, _) =>
                {
                    d.Status = DocumentStatus.Rejected;
                    d.RejectionReason = text;
                    d.ValidatedBy = ctx.RequiredPrincipal.UserId;
                    d.ValidatedAt = clock.UtcNow;
                    return null;
                }, ct, async d =>
                {
                    // After the save: the candidate is emailed the reason (PLAN D107) when an open application asks for the
                    // document; the answer says whether that happened, for the staff toast (D117). Listeners never throw.
                    var emailed = false;
                    foreach (var listener in listeners)
                        emailed |= await listener.RejectedAsync(db, d.PersonId, d.DocumentTypeId, d.RejectionReason!, ct);
                    return emailed;
                });
            })
            .WithName("RejectDocument").Validate<RejectDocumentRequest>().Produces<PersonDocumentDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(Staff).Invalidates(Tag, PeopleEndpoints.Tag, Notifications.NotificationEndpoints.Tag);

        // A GET that writes the read log: viewing (inline) or downloading (attachment) personal data is what is logged.
        docs.MapGet("/url", async (Guid id, bool? download, DbContext db, IObjectStorage storage, DataAccess log, IPersonScope scope,
                CancellationToken ct) =>
            {
                if (await db.Set<PersonDocument>().AsNoTracking().SingleOrDefaultAsync(d => d.Uid == id, ct) is not { } doc
                    || !await scope.CanAccessAsync(doc.PersonId, ct))
                    return ApiResults.NotFound(NotFound);
                var attachment = download == true;
                var url = await storage.PresignDownloadAsync(StorageBucket.Documents, doc.StorageKey,
                    attachment ? doc.OriginalFilename : null, DocumentFiles.UrlLifetime, ct);
                await log.RecordAsync(doc.PersonId, attachment ? DataAccessKind.DownloadDocument : DataAccessKind.ViewDocument, doc.Uid, ct);
                return TypedResults.Ok(new DocumentUrlDto(url.Url, url.ExpiresAt));
            })
            .WithName("GetDocumentUrl").Produces<DocumentUrlDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(StaffOrCandidate);

        return v1;
    }

    private static async Task<IResult> Confirm(Guid personId, ConfirmDocumentRequest r, DbContext db, IObjectStorage storage,
        IClock clock, IPersonScope scope, RequestContext ctx, IEnumerable<Notifications.ICandidateDocumentListener> listeners, CancellationToken ct)
    {
        if (!await scope.CanAccessAsync(personId, ct) || !await db.Set<Person>().AnyAsync(p => p.Uid == personId && p.DeletedAt == null, ct))
            return ApiResults.NotFound(PeopleEndpoints.NotFound);
        if (await db.Set<DocumentType>().SingleOrDefaultAsync(t => t.Uid == r.DocumentTypeId, ct) is not { } type)
            return ApiResults.NotFound("El tipo de documento no existe.");

        static IResult Field(string field, string message) =>
            ApiResults.Validation(new Dictionary<string, string[]> { [field] = [message] });

        // Only keys this API handed out for this person and type are accepted.
        var prefix = DocumentFiles.KeyPrefix(personId, type.Code);
        if (!r.StorageKey.StartsWith(prefix, StringComparison.Ordinal) || r.StorageKey.AsSpan(prefix.Length).ContainsAny("/\\"))
            return Field("storageKey", "El archivo no corresponde a esta persona o a este documento.");
        // One confirm per uploaded key at a time (a double-click, a retry): the second waits for the first to move the file and
        // commit, then finds nothing left to register instead of failing mid-copy or registering the same upload twice.
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtext({r.StorageKey}))", ct);
        if (await db.Set<PersonDocument>().AnyAsync(d => d.StorageKey == r.StorageKey, ct))
            return Field("storageKey", "Este archivo ya se registró.");
        var today = clock.Today();
        // A fixed validity runs from the document's issue date, never from the upload (PLAN D115): without one the expiry
        // stays empty until «Validar» asks for it.
        var expiresAt = type.HasExpiry
            ? r.ExpiresAt ?? (type.DefaultValidityDays is { } days && r.IssuedAt is { } issued ? issued.AddDays(days) : null)
            : null;
        if (expiresAt is { } e && e < today)
            return Field("expiresAt", "El documento ya está vencido; sube uno vigente.");

        if (await storage.HeadAsync(StorageBucket.Documents, r.StorageKey, ct) is not { } uploaded)
            return Field("storageKey", "No encontramos el archivo; vuelve a subirlo.");
        if (uploaded.SizeBytes is <= 0 or > DocumentFiles.MaxBytes)
        {
            await storage.DeleteAsync(StorageBucket.Documents, r.StorageKey, ct);
            return Field("storageKey", "Sube un PDF, JPG o PNG de máximo 10 MB.");
        }

        // The upload URL stays valid after this point, so the uploaded key could be overwritten with anything. Copy it
        // to a key nobody holds a URL for, check the copy, and keep only the copy (it is what staff later download).
        var contentType = (uploaded.ContentType ?? "").Split(';')[0].Trim().ToLowerInvariant();
        if (!DocumentFiles.Extensions.TryGetValue(contentType, out var extension))
        {
            await storage.DeleteAsync(StorageBucket.Documents, r.StorageKey, ct);
            return Field("storageKey", "Sube un PDF, JPG o PNG de máximo 10 MB.");
        }
        var finalKey = $"{prefix}stored/{Guid.CreateVersion7()}.{extension}";
        await storage.CopyAsync(StorageBucket.Documents, r.StorageKey, finalKey, ct);
        await storage.DeleteAsync(StorageBucket.Documents, r.StorageKey, ct);
        var stored = await storage.HeadAsync(StorageBucket.Documents, finalKey, ct);
        contentType = (stored?.ContentType ?? "").Split(';')[0].Trim().ToLowerInvariant();
        if (stored is null || stored.SizeBytes is <= 0 or > DocumentFiles.MaxBytes || !DocumentFiles.Extensions.ContainsKey(contentType))
        {
            await storage.DeleteAsync(StorageBucket.Documents, finalKey, ct);
            return Field("storageKey", "Sube un PDF, JPG o PNG de máximo 10 MB.");
        }
        if (!DocumentFiles.HasSignature(contentType, await storage.ReadPrefixAsync(StorageBucket.Documents, finalKey, 8, ct)))
        {
            await storage.DeleteAsync(StorageBucket.Documents, finalKey, ct);
            return Field("storageKey", DocumentFiles.NotAFile);
        }

        var previous = await db.Set<PersonDocument>()
            .SingleOrDefaultAsync(d => d.PersonId == personId && d.DocumentTypeId == type.Uid && d.SupersededBy == null, ct);
        var doc = new PersonDocument
        {
            PersonId = personId,
            DocumentTypeId = type.Uid,
            StorageKey = finalKey,
            OriginalFilename = DocumentFiles.SanitizeFileName(r.OriginalFilename, contentType),
            ContentType = contentType,
            SizeBytes = stored.SizeBytes,
            IssuedAt = r.IssuedAt,
            ExpiresAt = expiresAt,
            Version = (previous?.Version ?? 0) + 1,
        };
        if (!await SaveNewVersionAsync(db, previous, doc, ct))
        {
            // A review of the version it replaces committed meanwhile (D116): nothing is registered, so the copy goes too.
            try
            {
                await storage.DeleteAsync(StorageBucket.Documents, finalKey, CancellationToken.None);
            }
            catch (Exception cleanup) when (cleanup is not OperationCanceledException)
            {
                // Best-effort: an orphan in the private bucket is harmless; the answer is the same.
            }
            return ApiResults.Conflict(ChangedWhileUploading);
        }
        // A candidate's own upload tells their recruiters (SPEC §3.5).
        if (ctx.Candidate is not null)
        {
            var replacedValidated = previous is not null && PersonDocumentDto.EffectiveStatus(previous, today) == DocumentStatus.Validated;
            foreach (var listener in listeners)
                await listener.UploadedAsync(db, personId, doc.Uid, type.NameEs, replacedValidated, clock.UtcNow, ct);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return TypedResults.Ok(PersonDocumentDto.From(doc, today));
    }

    public const string AlreadyReviewed = "Alguien más ya revisó este documento.";

    public const string ChangedWhileUploading = "Tu documento cambió mientras lo subías; recarga la página e inténtalo de nuevo.";

    /// <summary>
    /// Registers <paramref name="doc"/> as the current version, superseding <paramref name="previous"/>. False when the previous
    /// version changed after it was read (a review committed meanwhile: the save is conditional on its <c>xmin</c>, D116);
    /// nothing is saved then and the caller answers 409.
    /// </summary>
    public static async Task<bool> SaveNewVersionAsync(DbContext db, PersonDocument? previous, PersonDocument doc, CancellationToken ct)
    {
        try
        {
            if (previous is not null)
            {
                // Free the "current" slot first (partial unique index); the superseded_by FK is deferred to the commit.
                previous.SupersededBy = doc.Uid;
                await db.SaveChangesAsync(ct);
            }
            db.Add(doc);
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            return false;
        }
    }

    public const string SeenStatusRequired = "Falta el estado que mostraba la página; recarga la página e inténtalo de nuevo.";

    /// <summary>
    /// Validate or reject the current version. <paramref name="seen"/> is the status the reviewer's page showed, required (400
    /// without it): a document decided since then answers 409 instead of silently overturning the other decision (PLAN D116).
    /// The check is atomic: the save is conditional on the row's <c>xmin</c> (<see cref="PersonDocument.RowVersion"/>), so a
    /// decision committed between the read and the save also answers 409, and the audit row goes in the same save.
    /// <paramref name="apply"/> returns a 400 to refuse the change; <paramref name="saved"/> runs after the save and says
    /// whether the candidate was emailed.
    /// </summary>
    private static async Task<IResult> Review(DbContext db, IPersonScope scope, IClock clock, Guid id, DocumentStatus? seen,
        Func<PersonDocument, DocumentType, DateOnly, IResult?> apply, CancellationToken ct, Func<PersonDocument, Task<bool>>? saved = null)
    {
        if (await db.Set<PersonDocument>().SingleOrDefaultAsync(d => d.Uid == id, ct) is not { } doc
            || !await scope.CanAccessAsync(doc.PersonId, ct))
            return ApiResults.NotFound(NotFound);
        if (doc.SupersededBy is not null)
            return ApiResults.Conflict("Hay una versión más reciente de este documento; revisa esa.");
        if (seen is not { } s)
            return ApiResults.Validation(new Dictionary<string, string[]> { ["seenStatus"] = [SeenStatusRequired] });
        var today = clock.Today();
        if (s != PersonDocumentDto.EffectiveStatus(doc, today))
            return ApiResults.Conflict(AlreadyReviewed);
        var type = await db.Set<DocumentType>().AsNoTracking().SingleAsync(t => t.Uid == doc.DocumentTypeId, ct);
        if (apply(doc, type, today) is { } refused)
            return refused;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Someone decided (or replaced) it between the read and this save.
            return ApiResults.Conflict(AlreadyReviewed);
        }
        // PLAN D155 (UX inspection R24): the bell's «… subió …» for this file is done once someone decided it, for everyone told.
        await db.Set<Notifications.Notification>().Where(n => n.DedupeKey == $"doc-uploaded:{doc.Uid}" && n.ReadAt == null)
            .ExecuteUpdateAsync(u => u.SetProperty(n => n.ReadAt, clock.UtcNow), ct);
        bool? emailed = saved is null ? null : await saved(doc);
        var reviewer = (await ReviewerNames(db, [doc], ct)).GetValueOrDefault(doc.ValidatedBy ?? Guid.Empty);
        var dto = PersonDocumentDto.From(doc, today, reviewer);
        return TypedResults.Ok(dto with { CandidateEmailed = emailed });
    }

    /// <summary>
    /// The dates «Validar» asks for a type that expires (PLAN D115): «Vigente hasta» without a fixed validity; «Fecha de
    /// emisión» with one, the expiry being issue + the type's days. A date already on the document stands when none is sent.
    /// </summary>
    private static IResult? ExpiryOnValidation(PersonDocument d, DocumentType type, ValidateDocumentRequest? r, DateOnly today)
    {
        static IResult Field(string field, string message) =>
            ApiResults.Validation(new Dictionary<string, string[]> { [field] = [message] });

        if (!type.HasExpiry)
            return null;
        if (type.DefaultValidityDays is { } days)
        {
            if ((r?.IssuedAt ?? d.IssuedAt) is not { } issued)
                return Field("issuedAt", "Indica la fecha de emisión del documento.");
            if (issued > today)
                return Field("issuedAt", "La fecha de emisión no puede ser posterior a hoy.");
            var expires = issued.AddDays(days);
            if (expires < today)
                return Field("issuedAt", $"Con esa fecha de emisión el documento venció el {expires:dd/MM/yyyy}; pide uno reciente.");
            d.IssuedAt = issued;
            d.ExpiresAt = expires;
            return null;
        }
        if ((r?.ExpiresAt ?? d.ExpiresAt) is not { } until)
            return Field("expiresAt", "Indica hasta cuándo está vigente el documento.");
        if (until < today)
            return Field("expiresAt", "El documento ya está vencido; pide uno vigente.");
        if (d.IssuedAt is { } i && until < i)
            return Field("expiresAt", "La fecha de vencimiento es anterior a la de expedición.");
        d.ExpiresAt = until;
        return null;
    }

    /// <summary>Who validated or rejected each document, by user id (staff screens only, PLAN D116).</summary>
    private static async Task<Dictionary<Guid, string>> ReviewerNames(DbContext db, IEnumerable<PersonDocument> docs, CancellationToken ct)
    {
        var ids = docs.Select(d => d.ValidatedBy).OfType<Guid>().Distinct().ToList();
        return ids.Count == 0
            ? []
            : await db.Set<User>().AsNoTracking().Where(u => ids.Contains(u.Uid)).ToDictionaryAsync(u => u.Uid, u => u.DisplayName, ct);
    }

    /// <summary>
    /// The person's checklist for a template (the default candidate one when none is given). <paramref name="withReviewers"/>
    /// adds who decided each document, for staff; the candidate's own checklist leaves it out.
    /// </summary>
    public static async Task<DocumentChecklistDto?> Checklist(DbContext db, Guid personId, Guid? templateId, DateOnly today,
        bool withReviewers, CancellationToken ct)
    {
        if (!await db.Set<Person>().AnyAsync(p => p.Uid == personId && p.DeletedAt == null, ct))
            return null;
        var template = await db.Set<DocumentTemplate>().AsNoTracking().Include(t => t.Items)
            .Where(t => templateId == null ? t.Scope == DocumentTemplateScope.Candidate && t.IsDefault : t.Uid == templateId)
            .SingleOrDefaultAsync(ct);
        if (template is null)
            return null;
        var types = await db.Set<DocumentType>().AsNoTracking().ToDictionaryAsync(t => t.Uid, ct);
        var current = await db.Set<PersonDocument>().AsNoTracking()
            .Where(d => d.PersonId == personId && d.SupersededBy == null).ToDictionaryAsync(d => d.DocumentTypeId, ct);
        var reviewers = withReviewers ? await ReviewerNames(db, current.Values, ct) : [];
        var completeness = await db.Database.SqlQuery<CompletenessRow>($"""
            SELECT completeness, delivered_completeness FROM platform.person_document_completeness
            WHERE person_id = {personId} AND template_id = {template.Uid}
            """).SingleAsync(ct);

        ChecklistItemDto Item(Guid typeId, bool inTemplate, bool required)
        {
            var t = types[typeId];
            return new ChecklistItemDto(typeId, t.Code, t.NameEs, t.HasExpiry, inTemplate, required,
                current.TryGetValue(typeId, out var d)
                    ? PersonDocumentDto.From(d, today, d.ValidatedBy is { } by ? reviewers.GetValueOrDefault(by) : null)
                    : null,
                t.HasExpiry ? t.DefaultValidityDays : null);
        }

        var inTemplate = template.Items.OrderBy(i => types[i.DocumentTypeId].SortOrder)
            .Select(i => Item(i.DocumentTypeId, true, i.IsRequired));
        var extra = current.Keys.Where(k => template.Items.All(i => i.DocumentTypeId != k)).OrderBy(k => types[k].SortOrder)
            .Select(k => Item(k, false, false));
        return new DocumentChecklistDto(personId, template.Uid, template.NameEs, completeness.Completeness, [.. inTemplate, .. extra],
            completeness.DeliveredCompleteness);
    }

    private sealed record CompletenessRow(decimal Completeness, decimal DeliveredCompleteness);

    /// <summary>
    /// From the view <c>person_document_completeness</c> (created by SQL in the migrations, read by both apps): the % of
    /// required documents validated and not expired (PLAN D114, D115).
    /// </summary>
    public static Task<decimal> Completeness(DbContext db, Guid personId, Guid templateId, CancellationToken ct) =>
        db.Database.SqlQuery<decimal>($"""
            SELECT completeness AS "Value" FROM platform.person_document_completeness
            WHERE person_id = {personId} AND template_id = {templateId}
            """).SingleAsync(ct);
}
