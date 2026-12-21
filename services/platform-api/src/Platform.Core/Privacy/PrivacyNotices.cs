using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.Extensions.DependencyInjection;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Persistence;
using Platform.Core.Users;

namespace Platform.Core.Privacy;

/// <summary>Postgres enum <c>privacy_audience</c>: who an aviso de privacidad is for (PLAN D128).</summary>
public enum PrivacyAudience
{
    /// <summary>Candidates (the Candidates app).</summary>
    Candidate,
    /// <summary>Cliente users (the Clients app).</summary>
    Client,
}

/// <summary>
/// DATA_MODEL §3.12 <c>privacy_notices</c> (PLAN D128): one immutable version of an aviso de privacidad. The highest
/// <see cref="Version"/> of an audience is the current one; publishing never edits a row (a trigger refuses UPDATE and DELETE).
/// <see cref="PublishedBy"/> is null for the versions the migrations seed.
/// </summary>
public sealed class PrivacyNotice
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public PrivacyAudience Audience { get; set; }
    public int Version { get; set; }
    public required string Body { get; set; }
    public DateTimeOffset PublishedAt { get; set; }
    public Guid? PublishedBy { get; set; }
}

/// <summary>
/// DATA_MODEL §3.12 <c>privacy_notice_acceptances</c> (PLAN D128, D129): append-only. A candidate's rows carry
/// <see cref="PersonId"/>, a Cliente user's <see cref="UserId"/> (exactly one). The latest row of a person or user holds their
/// consents in force: changing «Mis autorizaciones» adds a row for the current version.
/// </summary>
public sealed class PrivacyNoticeAcceptance
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public Guid NoticeId { get; set; }
    public Guid? PersonId { get; set; }
    public Guid? UserId { get; set; }
    public DateTimeOffset AcceptedAt { get; set; }
    /// <summary>The finalidades necesarias (required, always true; the sueldo ofrecido is patrimonial: art. 7 LFPDPPP).</summary>
    public bool DataUse { get; set; }
    /// <summary>Candidates: the vacante's company may see the name, sueldo, interview and documents % at Apto (PLAN D129).</summary>
    public bool ClientTransfer { get; set; }
    /// <summary>Candidates: keep the profile for other vacantes (bolsa de talento), optional.</summary>
    public bool TalentPool { get; set; }
}

internal sealed class PrivacyNoticeConfiguration : IEntityTypeConfiguration<PrivacyNotice>
{
    public void Configure(EntityTypeBuilder<PrivacyNotice> b)
    {
        b.ToTable("privacy_notices", t => t.HasCheckConstraint("ck_privacy_notices_version", "version >= 1"));
        b.HasIdentityAndUid();
        b.HasIndex(n => new { n.Audience, n.Version }).IsUnique();
        b.HasOne<User>().WithMany().HasForeignKey(n => n.PublishedBy).HasPrincipalKey(u => u.Uid).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class PrivacyNoticeAcceptanceConfiguration : IEntityTypeConfiguration<PrivacyNoticeAcceptance>
{
    public void Configure(EntityTypeBuilder<PrivacyNoticeAcceptance> b)
    {
        b.ToTable("privacy_notice_acceptances", t =>
        {
            t.HasCheckConstraint("ck_privacy_notice_acceptances_one_holder", "num_nonnulls(person_id, user_id) = 1");
            t.HasCheckConstraint("ck_privacy_notice_acceptances_data_use", "data_use");
        });
        b.HasIdentityAndUid();
        b.HasIndex(a => new { a.PersonId, a.AcceptedAt });
        b.HasIndex(a => new { a.UserId, a.AcceptedAt });
        b.HasIndex(a => a.NoticeId);
        b.HasOne<PrivacyNotice>().WithMany().HasForeignKey(a => a.NoticeId).HasPrincipalKey(n => n.Uid).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Person>().WithMany().HasForeignKey(a => a.PersonId).HasPrincipalKey(p => p.Uid).OnDelete(DeleteBehavior.Cascade);
        b.HasOne<User>().WithMany().HasForeignKey(a => a.UserId).HasPrincipalKey(u => u.Uid).OnDelete(DeleteBehavior.Cascade);
    }
}

/// <summary>Route metadata: the route answers only after the current client aviso is accepted (a convention test reads it).</summary>
public sealed class ClientNoticeRequired
{
    public static ClientNoticeRequired Instance { get; } = new();
}

/// <summary>The current aviso as anyone may read it (the public page, the acceptance screen).</summary>
public sealed record PrivacyNoticeDto(PrivacyAudience Audience, int Version, DateTimeOffset PublishedAt, string Body);

/// <summary>A version in Catálogos → Avisos de privacidad; <see cref="PublishedByName"/> null for the seeded versions.</summary>
public sealed record PrivacyNoticeVersionDto(Guid Id, PrivacyAudience Audience, int Version, DateTimeOffset PublishedAt,
    string? PublishedByName, string Body);

public sealed record PublishPrivacyNoticeRequest(string Body);

/// <summary>
/// What a signed-in candidate or Cliente user has accepted (PLAN D128, D129). <see cref="Accepted"/>: the current version is.
/// The consents are those of their latest acceptance, of any version (false when there is none).
/// </summary>
public sealed record PrivacyStatusDto(PrivacyNoticeDto Current, bool Accepted, int? AcceptedVersion, DateTimeOffset? AcceptedAt,
    bool ClientTransfer, bool TalentPool);

/// <summary>
/// Accepting the version the screen showed (<see cref="Version"/>); <see cref="DataUse"/> must be true. A Cliente user's
/// <see cref="ClientTransfer"/> and <see cref="TalentPool"/> are ignored (stored false).
/// </summary>
public sealed record AcceptPrivacyNoticeRequest(int Version, bool DataUse, bool ClientTransfer, bool TalentPool);

internal sealed class PublishPrivacyNoticeRequestValidator : AbstractValidator<PublishPrivacyNoticeRequest>
{
    public PublishPrivacyNoticeRequestValidator() =>
        RuleFor(r => r.Body)
            .Must(b => !string.IsNullOrWhiteSpace(b)).WithMessage("Escribe el texto del aviso.")
            .MaximumLength(PrivacyNotices.MaxBodyLength).WithMessage($"Admite hasta {PrivacyNotices.MaxBodyLength:N0} caracteres.");
}

internal sealed class AcceptPrivacyNoticeRequestValidator : AbstractValidator<AcceptPrivacyNoticeRequest>
{
    public AcceptPrivacyNoticeRequestValidator()
    {
        RuleFor(r => r.Version).GreaterThan(0).WithMessage("Falta la versión del aviso; recarga la página.");
        RuleFor(r => r.DataUse).Equal(true).WithMessage("Para continuar, acepta el aviso de privacidad.");
    }
}

/// <summary>
/// Avisos de privacidad (PLAN D128–D130): the public current version, the staff history and publishing (Catálogos, the
/// Reclutamiento grant like the other catalog edits), and the helpers the two portals use to accept.
/// </summary>
public static class PrivacyNotices
{
    public const string Tag = "privacy-notices";

    public const int MaxBodyLength = 50_000;

    public const string NotFound = "No hay aviso de privacidad publicado.";

    public const string StaleVersion = "Hay una versión nueva del aviso; recarga la página.";

    /// <summary>PLAN D128: a Cliente user's data routes until they accept the current client aviso (403).</summary>
    public const string AcceptFirst = "Acepta el aviso de privacidad para continuar.";

    /// <summary>The problem-details <c>type</c> of <see cref="AcceptFirst"/>: the portal sends the user to the aviso.</summary>
    public const string AcceptFirstType = "https://platform.local/problems/privacy-notice";

    public const string PublishConflict = "Alguien más publicó una versión al mismo tiempo. Recarga la página.";

    /// <summary>Catálogos (PLAN D69): an Administrador with Reclutamiento.</summary>
    public static readonly AccessRule Edit = AccessRule.Administrator(PermissionModule.Recruiting);

    /// <summary>The portals' cache tags: a new version sends both back to the acceptance screen.</summary>
    public const string CandidatePortalTag = "candidate-portal";
    public const string ClientPortalTag = "client-portal";

    public static IEndpointRouteBuilder MapPrivacyNoticeEndpoints(this IEndpointRouteBuilder v1)
    {
        var g = v1.MapGroup("/privacy-notices").WithTags("Privacy notices");

        // Public: the page «Aviso de privacidad» of both portals, readable before signing in (LFPDPPP art. 15–16).
        g.MapGet("/{audience}/current", async (string audience, DbContext db, CancellationToken ct) =>
                Parse(audience) is { } a && await CurrentAsync(db, a, ct) is { } n
                    ? TypedResults.Ok(ToDto(n))
                    : ApiResults.NotFound(NotFound))
            .WithName("GetCurrentPrivacyNotice").Produces<PrivacyNoticeDto>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(AccessRule.Anonymous);

        g.MapGet("/{audience}", async (string audience, DbContext db, CancellationToken ct) =>
            {
                if (Parse(audience) is not { } a)
                    return ApiResults.NotFound(NotFound);
                var rows = await db.Set<PrivacyNotice>().AsNoTracking().Where(n => n.Audience == a).OrderByDescending(n => n.Version)
                    .Select(n => new
                    {
                        n,
                        By = db.Set<User>().Where(u => u.Uid == n.PublishedBy).Select(u => u.DisplayName).FirstOrDefault(),
                    })
                    .ToListAsync(ct);
                return TypedResults.Ok(rows.Select(r => new PrivacyNoticeVersionDto(r.n.Uid, r.n.Audience, r.n.Version, r.n.PublishedAt,
                    r.By, r.n.Body)).ToList());
            })
            .WithName("ListPrivacyNoticeVersions").Produces<List<PrivacyNoticeVersionDto>>().ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAccess(Edit);

        g.MapPost("/{audience}", async (string audience, PublishPrivacyNoticeRequest r, DbContext db, RequestContext ctx, IClock clock,
                CancellationToken ct) =>
            {
                if (Parse(audience) is not { } a)
                    return ApiResults.NotFound(NotFound);
                var last = await db.Set<PrivacyNotice>().Where(n => n.Audience == a).MaxAsync(n => (int?)n.Version, ct) ?? 0;
                var notice = new PrivacyNotice
                {
                    Audience = a,
                    Version = last + 1,
                    Body = r.Body.Trim(),
                    PublishedAt = clock.UtcNow,
                    PublishedBy = ctx.RequiredPrincipal.UserId,
                };
                db.Add(notice);
                // Two publishes at once: the unique (audience, version) lets one through.
                return await db.SaveOrConflictAsync(() => TypedResults.Ok(new PrivacyNoticeVersionDto(notice.Uid, a, notice.Version,
                    notice.PublishedAt, ctx.RequiredPrincipal.DisplayName, notice.Body)), PublishConflict, ct);
            })
            .WithName("PublishPrivacyNotice").Validate<PublishPrivacyNoticeRequest>().Produces<PrivacyNoticeVersionDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAccess(Edit).Invalidates(Tag, CandidatePortalTag, ClientPortalTag);

        return v1;
    }

    /// <summary>The public page of each portal (route <c>/aviso-de-privacidad</c>, no sign-in).</summary>
    public static string PublicUrl(string appUrl) => $"{appUrl.TrimEnd('/')}/aviso-de-privacidad";

    /// <summary>
    /// PLAN D130: the aviso simplificado (LFPDPPP art. 16) that the invitation emails carry: who is responsible, what for, and
    /// where the full one is. Plain text; the HTML builders encode it.
    /// </summary>
    public static string Simplified(PrivacyAudience audience) => audience == PrivacyAudience.Candidate
        ? "Aviso de privacidad: Workforce Solutions es responsable de tus datos personales y los usa para tu proceso de reclutamiento (evaluar tu perfil, contactarte, programar tus entrevistas y revisar tus documentos)."
        : "Aviso de privacidad: Workforce Solutions es responsable de tus datos personales y los usa para darte acceso al Portal de clientes y mostrarte el avance de las vacantes de tu empresa.";

    public const string SimplifiedLinkLabel = "Consulta el aviso de privacidad completo en";

    private static PrivacyAudience? Parse(string audience) =>
        WireEnum.TryParse<PrivacyAudience>(audience, out var a) ? a : null;

    public static PrivacyNoticeDto ToDto(PrivacyNotice n) => new(n.Audience, n.Version, n.PublishedAt, n.Body);

    public static Task<PrivacyNotice?> CurrentAsync(DbContext db, PrivacyAudience audience, CancellationToken ct) =>
        db.Set<PrivacyNotice>().AsNoTracking().Where(n => n.Audience == audience).OrderByDescending(n => n.Version)
            .FirstOrDefaultAsync(ct);

    private static IQueryable<PrivacyNoticeAcceptance> Of(DbContext db, Guid? personId, Guid? userId) =>
        personId is { } p
            ? db.Set<PrivacyNoticeAcceptance>().Where(x => x.PersonId == p)
            : db.Set<PrivacyNoticeAcceptance>().Where(x => x.UserId == userId);

    /// <summary>A candidate's (<paramref name="personId"/>) or a Cliente user's (<paramref name="userId"/>) status.</summary>
    public static async Task<PrivacyStatusDto?> StatusAsync(DbContext db, PrivacyAudience audience, Guid? personId, Guid? userId,
        CancellationToken ct)
    {
        if (await CurrentAsync(db, audience, ct) is not { } current)
            return null;
        var latest = await Of(db, personId, userId).AsNoTracking()
            .Join(db.Set<PrivacyNotice>(), x => x.NoticeId, n => n.Uid, (x, n) => new { x, n.Version })
            .OrderByDescending(r => r.x.AcceptedAt).ThenByDescending(r => r.x.Id).FirstOrDefaultAsync(ct);
        var acceptedCurrent = await Of(db, personId, userId).AnyAsync(x => x.NoticeId == current.Uid, ct);
        return new PrivacyStatusDto(ToDto(current), acceptedCurrent, latest?.Version, latest?.x.AcceptedAt,
            latest?.x.ClientTransfer ?? false, latest?.x.TalentPool ?? false);
    }

    /// <summary>Whether this person or user accepted the current version of the audience's aviso.</summary>
    public static async Task<bool> AcceptedCurrentAsync(DbContext db, PrivacyAudience audience, Guid? personId, Guid? userId,
        CancellationToken ct) =>
        await CurrentAsync(db, audience, ct) is { } current && await Of(db, personId, userId).AnyAsync(x => x.NoticeId == current.Uid, ct);

    /// <summary>
    /// PLAN D128: the Clients app's data routes answer 403 <see cref="AcceptFirst"/> to a Cliente user who has not accepted the
    /// current client aviso (the aviso routes themselves stay open). The candidate portal's routes are not gated: they serve the
    /// candidate's own data.
    /// </summary>
    public static TBuilder RequireClientNoticeAccepted<TBuilder>(this TBuilder builder) where TBuilder : IEndpointConventionBuilder =>
        builder.WithMetadata(ClientNoticeRequired.Instance).AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            var ctx = http.RequestServices.GetRequiredService<RequestContext>();
            if (ctx.Principal is { Role: UserRole.Client } principal)
            {
                var db = http.RequestServices.GetRequiredService<DbContext>();
                if (!await AcceptedCurrentAsync(db, PrivacyAudience.Client, null, principal.UserId, http.RequestAborted))
                    return TypedResults.Problem(title: "Sin permiso", detail: AcceptFirst, statusCode: StatusCodes.Status403Forbidden,
                        type: AcceptFirstType);
            }
            return await next(context);
        });

    /// <summary>
    /// Adds an acceptance of the current version, or answers 409 <see cref="StaleVersion"/> when the screen showed another one
    /// (a version was published meanwhile). Not saved: the caller saves it with its own changes.
    /// </summary>
    public static async Task<IResult?> AcceptAsync(DbContext db, PrivacyAudience audience, Guid? personId, Guid? userId,
        AcceptPrivacyNoticeRequest r, DateTimeOffset now, CancellationToken ct)
    {
        if (await CurrentAsync(db, audience, ct) is not { } current)
            return ApiResults.NotFound(NotFound);
        if (current.Version != r.Version)
            return ApiResults.Conflict(StaleVersion);
        var candidate = audience == PrivacyAudience.Candidate;
        db.Add(new PrivacyNoticeAcceptance
        {
            NoticeId = current.Uid,
            PersonId = personId,
            UserId = userId,
            AcceptedAt = now,
            DataUse = true,
            ClientTransfer = candidate && r.ClientTransfer,
            TalentPool = candidate && r.TalentPool,
        });
        return null;
    }

    /// <summary>
    /// PLAN D151: whether the person's latest acceptance (any version) keeps them in the bolsa de talento (D128), for the closing
    /// email's wording.
    /// </summary>
    public static async Task<bool> TalentPoolAsync(DbContext db, Guid personId, CancellationToken ct) =>
        await db.Set<PrivacyNoticeAcceptance>().AsNoTracking().Where(x => x.PersonId == personId)
            .OrderByDescending(x => x.AcceptedAt).ThenByDescending(x => x.Id).Select(x => (bool?)x.TalentPool).FirstOrDefaultAsync(ct) == true;

    /// <summary>
    /// PLAN D129: of <paramref name="personIds"/>, those whose latest acceptance (any version) authorizes the transfer to the
    /// vacante's company. A consent once given stays while a newer version is pending; only one never given or withdrawn hides.
    /// </summary>
    public static async Task<HashSet<Guid>> TransferAuthorizedAsync(DbContext db, IReadOnlyCollection<Guid> personIds, CancellationToken ct)
    {
        if (personIds.Count == 0)
            return [];
        var rows = await db.Set<PrivacyNoticeAcceptance>().AsNoTracking()
            .Where(x => x.PersonId != null && personIds.Contains(x.PersonId.Value))
            .Select(x => new { PersonId = x.PersonId!.Value, x.AcceptedAt, x.Id, x.ClientTransfer })
            .ToListAsync(ct);
        return rows.GroupBy(x => x.PersonId)
            .Where(g => g.OrderByDescending(x => x.AcceptedAt).ThenByDescending(x => x.Id).First().ClientTransfer)
            .Select(g => g.Key).ToHashSet();
    }
}
