using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Core.Persistence;

namespace Platform.Core.Http;

public static class ProblemResponseExtensions
{
    public const string UnreadableTitle = "Solicitud no válida";
    public const string UnreadableDetail = "Un valor no tiene el formato esperado; revisa los campos e inténtalo de nuevo.";

    /// <summary>
    /// Problem-details errors, with an unreadable body (malformed JSON, a number where a decimal string is expected)
    /// answered 400 in every environment: minimal APIs always throw <see cref="BadHttpRequestException"/> and the
    /// exception handler keeps its status code instead of turning it into 500 (D-004). The framework's titles are English
    /// («Bad Request»), so those answers carry a Spanish title and detail the apps can show (D-023). A save that lost a race on a
    /// row version (<see cref="DbUpdateConcurrencyException"/>) answers the stale-edit 409 of PLAN D121, from any route; a
    /// transaction Postgres aborted against a concurrent one (deadlock 40P01, serialization failure 40001) answers 409
    /// «Alguien más hizo un cambio al mismo tiempo» (PLAN D122, review round 2).
    /// </summary>
    public static IServiceCollection AddPlatformProblemDetails(this IServiceCollection services)
    {
        services.AddProblemDetails(o => o.CustomizeProblemDetails = c =>
        {
            var error = c.HttpContext.Features.Get<IExceptionHandlerFeature>()?.Error;
            if (error is BadHttpRequestException)
            {
                c.ProblemDetails.Title = UnreadableTitle;
                c.ProblemDetails.Detail = UnreadableDetail;
            }
            else if (error is DbUpdateConcurrencyException)
            {
                c.ProblemDetails.Title = "Conflicto";
                c.ProblemDetails.Detail = ApiResults.StaleMessage;
                c.ProblemDetails.Type = ApiResults.StaleType;
            }
            else if (DbErrors.IsConcurrencyAbort(error))
            {
                c.ProblemDetails.Title = "Conflicto";
                c.ProblemDetails.Detail = ApiResults.ConcurrentMessage;
            }
            else if (c.ProblemDetails.Status == StatusCodes.Status500InternalServerError)
            {
                c.ProblemDetails.Title = "Error del servidor";
                c.ProblemDetails.Detail ??= "Ocurrió un error inesperado. Inténtalo de nuevo.";
            }
        });
        services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);
        services.Configure<ExceptionHandlerOptions>(o => o.StatusCodeSelector = e =>
            e switch
            {
                BadHttpRequestException bad => bad.StatusCode,
                DbUpdateConcurrencyException => StatusCodes.Status409Conflict,
                _ when DbErrors.IsConcurrencyAbort(e) => StatusCodes.Status409Conflict,
                _ => StatusCodes.Status500InternalServerError,
            });
        return services;
    }
}
