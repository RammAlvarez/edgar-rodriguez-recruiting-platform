using System.Globalization;
using System.Text.RegularExpressions;

namespace Platform.Core.People;

/// <summary>
/// The one definition of the Mexican identifiers (DATA_MODEL §3.6): the people validators, the database CHECKs and the
/// bank layouts (<c>BankText</c>) all use it. Values are expected trimmed and uppercase.
/// </summary>
public static partial class MexicanIds
{
    /// <summary>The DATA_MODEL §3.6 CHECK pattern; <c>ck_people_curp</c> uses the same text.</summary>
    public const string CurpPatternText = @"^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$";

    /// <summary>RFC of a person (13) or a company (12, clients).</summary>
    public const string PersonRfcPatternText = @"^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$";

    public const string CompanyRfcPatternText = @"^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$";

    /// <summary>Structure plus a real birth date (no 31 de febrero).</summary>
    public static bool IsCurp(string? value) => value is not null && CurpPattern().IsMatch(value) && CurpBirthDate(value) is not null;

    /// <summary>
    /// PLAN D136 (UX inspection §4): the birth state in positions 12–13, the RENAPO code. Null for an unknown code and for «NE»
    /// (born abroad, <see cref="CurpIsForeignBorn"/>): no state is filled in for it (review round 1). As the registry stores
    /// names: uppercase.
    /// </summary>
    public static string? CurpBirthState(string curp) =>
        curp.Length == 18 && BirthStates.TryGetValue(curp.Substring(11, 2), out var state) ? state.ToUpperInvariant() : null;

    public static readonly IReadOnlyDictionary<string, string> BirthStates = new Dictionary<string, string>
    {
        ["AS"] = "Aguascalientes",
        ["BC"] = "Baja California",
        ["BS"] = "Baja California Sur",
        ["CC"] = "Campeche",
        ["CL"] = "Coahuila",
        ["CM"] = "Colima",
        ["CS"] = "Chiapas",
        ["CH"] = "Chihuahua",
        ["DF"] = "Ciudad de México",
        ["DG"] = "Durango",
        ["GT"] = "Guanajuato",
        ["GR"] = "Guerrero",
        ["HG"] = "Hidalgo",
        ["JC"] = "Jalisco",
        ["MC"] = "Estado de México",
        ["MN"] = "Michoacán",
        ["MS"] = "Morelos",
        ["NT"] = "Nayarit",
        ["NL"] = "Nuevo León",
        ["OC"] = "Oaxaca",
        ["PL"] = "Puebla",
        ["QT"] = "Querétaro",
        ["QR"] = "Quintana Roo",
        ["SP"] = "San Luis Potosí",
        ["SL"] = "Sinaloa",
        ["SR"] = "Sonora",
        ["TC"] = "Tabasco",
        ["TS"] = "Tamaulipas",
        ["TL"] = "Tlaxcala",
        ["VZ"] = "Veracruz",
        ["YN"] = "Yucatán",
        ["ZS"] = "Zacatecas",
    };

    /// <summary>Birth date in positions 5–10 (YYMMDD); position 17 is a digit before 2000 and a letter from 2000.</summary>
    public static DateOnly? CurpBirthDate(string curp)
    {
        if (curp.Length != 18)
            return null;
        var century = char.IsDigit(curp[16]) ? 1900 : 2000;
        return int.TryParse(curp.AsSpan(4, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var yy)
            && int.TryParse(curp.AsSpan(6, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var mm)
            && int.TryParse(curp.AsSpan(8, 2), NumberStyles.None, CultureInfo.InvariantCulture, out var dd)
            && mm is >= 1 and <= 12 && dd >= 1 && dd <= DateTime.DaysInMonth(century + yy, mm)
                ? new DateOnly(century + yy, mm, dd)
                : null;
    }

    /// <summary>Positions 12–13 are the birth state; <c>NE</c> means born abroad.</summary>
    public static bool CurpIsForeignBorn(string curp) => curp.Length == 18 && curp.AsSpan(11, 2) is "NE";

    public static bool IsPersonRfc(string? value) => value is not null && PersonRfcPattern().IsMatch(value);

    public static bool IsCompanyRfc(string? value) => value is not null && CompanyRfcPattern().IsMatch(value);

    [GeneratedRegex(CurpPatternText)]
    private static partial Regex CurpPattern();

    [GeneratedRegex(PersonRfcPatternText)]
    private static partial Regex PersonRfcPattern();

    [GeneratedRegex(CompanyRfcPatternText)]
    private static partial Regex CompanyRfcPattern();
}
