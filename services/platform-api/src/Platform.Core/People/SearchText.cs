using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Platform.Core.People;

/// <summary>
/// The one search normaliser (PLAN D131, audit §9 #19), the same rules as <c>@platform/shared</c> <c>search.ts</c>:
/// names lowercase without accents, every word of the query found in any order («juan perez» finds «PÉREZ GARCÍA JUAN»);
/// phones by digits («811-000-0101»); CURP / RFC by a prefix of 4 characters or more; an email by its text.
/// </summary>
public static partial class SearchText
{
    /// <summary>
    /// <c>people.search_key</c>: the names lowercased with the Spanish accents and «ñ» folded, so a <c>LIKE</c> on it is
    /// accent-insensitive. <c>lower</c> and <c>translate</c> are immutable, so the column is a stored generated one; both
    /// cases are folded in case <c>lower</c> leaves an accented capital alone under the database's collation.
    /// </summary>
    public const string PersonKeySql =
        "translate(lower(first_names || ' ' || last_name_paternal || ' ' || COALESCE(last_name_maternal, '')), "
        + "'ÁÉÍÓÚÜÑÀÈÌÒÙáéíóúüñàèìòù', 'aeiouunaeiouaeiouunaeiou')";

    /// <summary>Lowercase, no accents, single spaces.</summary>
    public static string Key(string? value)
    {
        var decomposed = (value ?? "").Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(ch);
        }
        return Spaces().Replace(sb.ToString().ToLowerInvariant(), " ").Trim();
    }

    public static string[] Words(string? query) =>
        Key(query) is { Length: > 0 } k ? k.Split(' ') : [];

    /// <summary>The digits of a query that reads as a phone (digits, spaces, dashes, dots, parentheses, «+»); 3 or more.</summary>
    public static string? Digits(string? query)
    {
        var q = (query ?? "").Trim();
        if (!PhoneLike().IsMatch(q))
            return null;
        var digits = new string(q.Where(char.IsAsciiDigit).ToArray());
        return digits.Length >= 3 ? digits : null;
    }

    /// <summary>A CURP / RFC prefix: one alphanumeric word of 4 characters or more with a letter, uppercase.</summary>
    public static string? IdPrefix(string? query)
    {
        var q = (query ?? "").Replace(" ", "", StringComparison.Ordinal).ToUpperInvariant();
        return IdLike().IsMatch(q) && q.Any(char.IsAsciiLetter) ? q : null;
    }

    /// <summary>The people a query finds: all its words in the names, or the phone, the CURP / RFC prefix or the email.</summary>
    public static IQueryable<Person> Matching(IQueryable<Person> people, string query)
    {
        var byName = people;
        foreach (var w in Words(query))
            byName = byName.Where(p => p.SearchKey.Contains(w));
        var digits = Digits(query);
        var id = IdPrefix(query);
        var email = query.Contains('@', StringComparison.Ordinal) ? query.Trim().ToLowerInvariant() : null;
        return people.Where(p => byName.Any(n => n.Id == p.Id)
            || (digits != null && p.MobilePhone != null && p.MobilePhone.Contains(digits))
            || (id != null && ((p.Curp != null && p.Curp.StartsWith(id)) || (p.Rfc != null && p.Rfc.StartsWith(id))))
            || (email != null && p.Email != null && p.Email.Contains(email)));
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"^[\d\s\-().+]+$")]
    private static partial Regex PhoneLike();

    [GeneratedRegex(@"^[A-ZÑ&0-9]{4,}$")]
    private static partial Regex IdLike();
}
