using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Platform.Core.Http;

namespace Platform.Core.Access;

/// <summary>
/// Enforces the route's <see cref="AccessRule"/>. 401 without a principal, 403 with the user-facing message; a candidate passes
/// only routes that allow candidates (their data scope is checked by the route). An anonymous rule (PLAN D130) lets
/// everyone through.
/// </summary>
public sealed class AccessEndpointFilter(AccessRule rule) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        if (rule.AllowsAnonymous)
            return await next(context);
        var ctx = context.HttpContext.RequestServices.GetRequiredService<RequestContext>();
        if (ctx.Candidate is not null)
            return rule.AllowsCandidate ? await next(context) : ApiResults.Forbidden(AccessMessages.RoleNotAllowed);
        if (ctx.Principal is not { } principal)
            return ApiResults.Unauthorized(AccessMessages.NotSignedIn);
        if (!rule.Roles.Contains(principal.Role))
            return ApiResults.Forbidden(AccessMessages.RoleNotAllowed);
        if (rule.Grant is { } grant && principal.IsAdministrator && !principal.HasGrant(grant))
            return ApiResults.Forbidden(AccessMessages.MissingGrant(grant));
        return await next(context);
    }
}

public static class AccessEndpointExtensions
{
    public static TBuilder RequireAccess<TBuilder>(this TBuilder builder, AccessRule rule)
        where TBuilder : IEndpointConventionBuilder
    {
        builder.WithMetadata(rule);
        builder.AddEndpointFilter(new AccessEndpointFilter(rule));
        return builder;
    }
}
