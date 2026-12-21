using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Core.Abstractions;
using Platform.Core.Access;
using Platform.Core.Http;
using Platform.Core.People;
using Platform.Core.Persistence;

namespace Platform.Core.Catalogs;

/// <summary>
/// DATA_MODEL §3.12 <c>recruiting_sources</c> (PLAN D153, UX inspection R7): «Fuentes de reclutamiento», the list «Fuente» offers
/// when a candidate is captured, edited in Catálogos. <see cref="Code"/> marks the two rows the platform reads: «Referido»
/// (asks «Referido por») and «Otro» (asks for the fuente as text); those keep their name and stay active. The chosen name is
/// stored as text on the person and the application, so renaming or deactivating a row never changes past records.
/// </summary>
public sealed class RecruitingSource : IStamped
{
    public long Id { get; set; }
    public Guid Uid { get; set; } = Guid.CreateVersion7();
    public required string NameEs { get; set; }
    public string? Code { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
    public Guid? CreatedBy { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid? UpdatedBy { get; set; }

    public const string ReferralCode = "REFERRAL";
    public const string OtherCode = "OTHER";
}

internal sealed class RecruitingSourceConfiguration : IEntityTypeConfiguration<RecruitingSource>
{
    public void Configure(EntityTypeBuilder<RecruitingSource> b)
    {
        b.ToTable("recruiting_sources", t => t.HasCheckConstraint("ck_recruiting_sources_code", "code IS NULL OR code ~ '^[A-Z][A-Z0-9_]*$'"));
        b.HasIdentityAndUid();
        b.HasStamps();
        b.Property(x => x.NameEs).HasMaxLength(80);
        b.Property(x => x.Code).HasMaxLength(30);
        b.HasIndex(x => x.NameEs).IsUnique();
        b.HasIndex(x => x.Code).IsUnique().HasFilter("code IS NOT NULL");
        b.Property(x => x.IsActive).HasDefaultValue(true).HasSentinel(true);
    }
}

/// <summary>A fuente of the catalog. <see cref="IsReferral"/> asks «Referido por»; <see cref="IsOther"/> asks for a text.</summary>
public sealed record RecruitingSourceDto(Guid Id, string NameEs, int SortOrder, bool IsActive, bool IsReferral, bool IsOther, bool IsSystem)
{
    public static RecruitingSourceDto From(RecruitingSource s) => new(s.Uid, s.NameEs, s.SortOrder, s.IsActive,
        s.Code == RecruitingSource.ReferralCode, s.Code == RecruitingSource.OtherCode, s.Code is not null);
}

public sealed record RecruitingSourceRequest(string NameEs, int SortOrder, bool IsActive = true);

internal sealed class RecruitingSourceRequestValidator : AbstractValidator<RecruitingSourceRequest>
{
    public RecruitingSourceRequestValidator()
    {
        RuleFor(r => r.NameEs).Name(80);
        RuleFor(r => r.SortOrder).GreaterThanOrEqualTo(0).WithMessage("El orden no puede ser negativo.");
    }
}

/// <summary>
/// The fuente at work (PLAN D153): a form sends the chosen row (<c>sourceId</c>) and, for «Otro», the text
/// (<c>sourceDetail</c>); the record keeps the row's name. A call with only a text (<c>source</c>: the Excel import, the seeds,
/// an older client) keeps that text, the former codes (<c>facebook</c>, <c>job_board</c>…) read as their names.
/// </summary>
public static class RecruitingSources
{
    public const string NotInList = "Elige una fuente de la lista.";
    public const string Required = "Elige la fuente.";
    public const string OtherTextRequired = "Escribe cuál fue la fuente.";
    public const string SystemFixed = "Esta fuente la usa la plataforma: su nombre no cambia y siempre está activa.";
    public const string Duplicate = "Ya existe una fuente con ese nombre.";

    /// <summary>The names of the six fuentes before the catalog (the old Postgres enum <c>candidate_source</c>).</summary>
    private static readonly Dictionary<string, string> Legacy = new(StringComparer.OrdinalIgnoreCase)
    {
        ["facebook"] = "Facebook",
        ["linkedin"] = "LinkedIn",
        ["whatsapp"] = "WhatsApp",
        ["referral"] = "Referido",
        ["job_board"] = "Bolsa de trabajo",
        ["other"] = "Otro",
    };

    /// <summary>A text fuente as stored: a former code reads as its name; anything else as typed (trimmed, at most 80).</summary>
    public static string? Normalize(string? text)
    {
        var t = text.Clean();
        if (t is null)
            return null;
        return Legacy.TryGetValue(t, out var name) ? name : (t.Length > 80 ? t[..80] : t);
    }

    /// <summary>
    /// A text fuente as the record stores it (review rounds 1–2): a former code or a catalog name in any case or accents reads as the
    /// row's own name (deactivated rows too), anything else as typed. Used for the candidate and the person alike.
    /// </summary>
    public static async Task<string?> CanonicalAsync(DbContext db, string? text, CancellationToken ct) =>
        (await MatchAsync(db, Normalize(text), ct))?.Name;

    private static async Task<(string Name, bool IsReferral)?> MatchAsync(DbContext db, string? name, CancellationToken ct)
    {
        if (name is null)
            return null;
        var key = SearchText.Key(name);
        var rows = await db.Set<RecruitingSource>().AsNoTracking().Select(s => new { s.NameEs, s.Code }).ToListAsync(ct);
        var row = rows.FirstOrDefault(s => SearchText.Key(s.NameEs) == key);
        return row is null ? (name, false) : (row.NameEs, row.Code == RecruitingSource.ReferralCode);
    }

    /// <summary>What the record stores: the fuente's name, the «Otro» text, and whether it is «Referido».</summary>
    public sealed record Choice(string Name, string? Detail, bool IsReferral);

    /// <summary>
    /// Resolves the chosen fuente: an active row, «Otro» with its text, else the free <paramref name="text"/> (a former code or a
    /// catalog name in any case or accents reads as the row's name; anything else as typed). A problem (400) on <c>sourceId</c> / <c>sourceDetail</c> otherwise; <c>(null, null)</c> when nothing was
    /// given (the validator decides whether that is allowed).
    /// </summary>
    public static async Task<(Choice? Choice, IResult? Problem)> ResolveAsync(DbContext db, Guid? sourceId, string? text, string? detail,
        CancellationToken ct)
    {
        if (sourceId is not { } id)
        {
            var match = await MatchAsync(db, Normalize(text), ct);
            return match is null ? (null, null) : (new Choice(match.Value.Name, null, match.Value.IsReferral), null);
        }
        var row = await db.Set<RecruitingSource>().AsNoTracking().SingleOrDefaultAsync(s => s.Uid == id && s.IsActive, ct);
        if (row is null)
            return (null, ApiResults.Validation(new Dictionary<string, string[]> { ["sourceId"] = [NotInList] }));
        if (row.Code != RecruitingSource.OtherCode)
            return (new Choice(row.NameEs, null, row.Code == RecruitingSource.ReferralCode), null);
        var typed = detail.Clean();
        if (typed is null)
            return (null, ApiResults.Validation(new Dictionary<string, string[]> { ["sourceDetail"] = [OtherTextRequired] }));
        return (new Choice(row.NameEs, typed.Length > 200 ? typed[..200] : typed, false), null);
    }

    /// <summary>The active fuentes, in order (the report lists them even with no candidates).</summary>
    public static Task<List<string>> ActiveNamesAsync(DbContext db, CancellationToken ct) =>
        db.Set<RecruitingSource>().AsNoTracking().Where(s => s.IsActive).OrderBy(s => s.SortOrder).ThenBy(s => s.NameEs)
            .Select(s => s.NameEs).ToListAsync(ct);

    /// <summary>«Fuentes de reclutamiento» in Catálogos, like the reason catalogs (D147): unique names, fixed system rows.</summary>
    internal static void Map(RouteGroupBuilder g, AccessRule edit, string tag)
    {
        static async Task<IResult?> DuplicateName(DbContext db, string name, Guid? except, CancellationToken ct)
        {
            var key = SearchText.Key(name);
            var names = await db.Set<RecruitingSource>().Where(s => s.Uid != except).Select(s => s.NameEs).ToListAsync(ct);
            return names.Any(n => SearchText.Key(n) == key)
                ? ApiResults.Validation(new Dictionary<string, string[]> { ["nameEs"] = [Duplicate] })
                : null;
        }

        g.MapPost("/sources", async (RecruitingSourceRequest r, DbContext db, CancellationToken ct) =>
            {
                if (await DuplicateName(db, r.NameEs, null, ct) is { } duplicate)
                    return duplicate;
                var source = new RecruitingSource { NameEs = r.NameEs.Trim(), SortOrder = r.SortOrder, IsActive = r.IsActive };
                db.Add(source);
                return await db.SaveOrConflictAsync(() => TypedResults.Ok(RecruitingSourceDto.From(source)), Duplicate, ct);
            })
            .WithName("CreateRecruitingSource").Validate<RecruitingSourceRequest>().Produces<RecruitingSourceDto>()
            .ProducesProblem(StatusCodes.Status409Conflict).RequireAccess(edit).Invalidates(tag);

        g.MapPut("/sources/{id:guid}", async (Guid id, RecruitingSourceRequest r, DbContext db, CancellationToken ct) =>
            {
                if (await db.Set<RecruitingSource>().SingleOrDefaultAsync(x => x.Uid == id, ct) is not { } source)
                    return ApiResults.NotFound("La fuente no existe.");
                var name = r.NameEs.Trim();
                if (source.Code is not null && (name != source.NameEs || !r.IsActive))
                    return ApiResults.Validation(new Dictionary<string, string[]> { ["nameEs"] = [SystemFixed] });
                if (await DuplicateName(db, name, id, ct) is { } duplicate)
                    return duplicate;
                (source.NameEs, source.SortOrder, source.IsActive) = (name, r.SortOrder, r.IsActive);
                return await db.SaveOrConflictAsync(() => TypedResults.Ok(RecruitingSourceDto.From(source)), Duplicate, ct);
            })
            .WithName("UpdateRecruitingSource").Validate<RecruitingSourceRequest>().Produces<RecruitingSourceDto>()
            .ProducesProblem(StatusCodes.Status404NotFound).ProducesProblem(StatusCodes.Status409Conflict).RequireAccess(edit).Invalidates(tag);
    }
}
