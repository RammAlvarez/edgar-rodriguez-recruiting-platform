using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Platform.Core.Http;

namespace Platform.Core.Catalogs;

/// <summary>
/// The reason catalogs at work (PLAN D147, audit R-8): a dialog sends the chosen motivo (<c>reasonId</c>) and, for «Otro», the
/// text; the record keeps the text that was shown, so later edits in Catálogos never rewrite history. A call with a text and no
/// <c>reasonId</c> (an older client, the Excel import) keeps that text as it is.
/// </summary>
public static class Reasons
{
    public const string NotInList = "Elige un motivo de la lista.";
    public const string OtherTextRequired = "Escribe el motivo.";
    public const string SystemFixed = "Este motivo lo usa la plataforma: su nombre no cambia y siempre está activo.";
    public const string Duplicate = "Ya existe un motivo con ese nombre en esta lista.";

    /// <summary>The text a chosen motivo is stored as.</summary>
    public sealed record Choice(Guid? ReasonId, string Text, string? Code = null);

    /// <summary>
    /// Resolves the chosen motivo of <paramref name="kind"/>: an active row of that list, «Otro» with its text («Otro: …», or the
    /// bare text when <paramref name="otherPrefix"/> is false — what a candidate reads), else the free <paramref name="text"/>.
    /// A problem (400) on <paramref name="idField"/> / <paramref name="textField"/> otherwise; <c>(null, null)</c> when neither was
    /// given (the caller's validator decides whether that is allowed).
    /// </summary>
    public static async Task<(Choice? Choice, IResult? Problem)> ResolveAsync(DbContext db, ReasonKind kind, Guid? reasonId, string? text,
        CancellationToken ct, bool otherPrefix = true, string idField = "reasonId", string textField = "reason")
    {
        var typed = text.Clean();
        if (reasonId is not { } id)
            return (typed is null ? null : new Choice(null, typed), null);
        var row = await db.Set<Reason>().AsNoTracking().SingleOrDefaultAsync(r => r.Uid == id && r.Kind == kind && r.IsActive, ct);
        if (row is null)
            return (null, ApiResults.Validation(new Dictionary<string, string[]> { [idField] = [NotInList] }));
        if (!row.IsOther)
            return (new Choice(row.Uid, row.NameEs, row.Code), null);
        if (typed is null)
            return (null, ApiResults.Validation(new Dictionary<string, string[]> { [textField] = [OtherTextRequired] }));
        return (new Choice(row.Uid, otherPrefix ? $"{row.NameEs}: {typed}" : typed, row.Code), null);
    }

    /// <summary>A row the platform writes on its own (<see cref="Reason.HiredElsewhereCode"/>, …), always present (seeded).</summary>
    public static async Task<Choice> SystemAsync(DbContext db, ReasonKind kind, string code, CancellationToken ct)
    {
        var row = await db.Set<Reason>().AsNoTracking().SingleAsync(r => r.Kind == kind && r.Code == code, ct);
        return new Choice(row.Uid, row.NameEs, row.Code);
    }

    /// <summary>The active motivos of a list, in order (the portal's «No me interesa», PLAN D145).</summary>
    public static Task<List<Reason>> ActiveAsync(DbContext db, ReasonKind kind, CancellationToken ct) =>
        db.Set<Reason>().AsNoTracking().Where(r => r.Kind == kind && r.IsActive).OrderBy(r => r.SortOrder).ThenBy(r => r.NameEs)
            .ToListAsync(ct);
}
