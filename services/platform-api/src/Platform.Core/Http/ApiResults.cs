using Microsoft.AspNetCore.Http;

namespace Platform.Core.Http;

/// <summary>Error shapes the api-client understands: 400 → field issues, 401/403/404/409 → one user-facing message in <c>detail</c>.</summary>
public static class ApiResults
{
    public static IResult Unauthorized(string message) =>
        TypedResults.Problem(title: "No autenticado", detail: message, statusCode: StatusCodes.Status401Unauthorized);

    public static IResult Forbidden(string message) =>
        TypedResults.Problem(title: "Sin permiso", detail: message, statusCode: StatusCodes.Status403Forbidden);

    public static IResult NotFound(string message) =>
        TypedResults.Problem(title: "No encontrado", detail: message, statusCode: StatusCodes.Status404NotFound);

    public static IResult Conflict(string message) =>
        TypedResults.Problem(title: "Conflicto", detail: message, statusCode: StatusCodes.Status409Conflict);

    /// <summary>The problem-details <c>type</c> of a stale edit (PLAN D121): the apps show the message and reload.</summary>
    public const string StaleType = "https://platform.local/problems/stale";

    public const string StaleMessage = "Alguien más cambió estos datos. Recarga para ver la versión actual.";

    /// <summary>409 for an edit made on an older version of the record (PLAN D121).</summary>
    public static IResult Stale() =>
        TypedResults.Problem(title: "Conflicto", detail: StaleMessage, statusCode: StatusCodes.Status409Conflict, type: StaleType);

    /// <summary>
    /// The 409 of a transaction Postgres aborted against a concurrent one (a deadlock, 40P01, or a serialization failure,
    /// 40001): nothing was saved, and trying again works. Mapped centrally, from any route.
    /// </summary>
    public const string ConcurrentMessage = "Alguien más hizo un cambio al mismo tiempo. Inténtalo de nuevo.";

    public static IResult Validation(IDictionary<string, string[]> errors) =>
        TypedResults.ValidationProblem(errors, title: "Revisa los campos marcados");
}
