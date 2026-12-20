using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Platform.Core.Access;
using Platform.Core.Http;
using Platform.Tests.Support;

namespace Platform.Tests.Access;

/// <summary>Every /v1 route declares its permission-matrix row; every mutating /v1 route declares its cache tags.</summary>
[Collection(ApiCollection.Name)]
public sealed class RouteConventionTests(ApiFactory factory)
{
    private IEnumerable<RouteEndpoint> V1Endpoints()
    {
        _ = factory.Server; // build the host
        return factory.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(e => e.RoutePattern.RawText?.StartsWith("/v1", StringComparison.Ordinal) == true);
    }

    [Fact]
    public void Every_v1_route_has_exactly_one_access_rule()
    {
        var endpoints = V1Endpoints().ToList();
        Assert.NotEmpty(endpoints);
        Assert.All(endpoints, e => Assert.Single(e.Metadata.GetOrderedMetadata<AccessRule>()));
    }

    [Fact]
    public void Only_the_public_privacy_notice_is_open_without_a_session()
    {
        // PLAN D130: an anonymous route is a deliberate exception, never a forgotten rule.
        var open = V1Endpoints().Where(e => e.Metadata.GetMetadata<AccessRule>()?.AllowsAnonymous == true)
            .Select(e => e.RoutePattern.RawText).ToList();
        Assert.Equal(["/v1/privacy-notices/{audience}/current"], open);
    }

    [Fact]
    public void Every_client_portal_data_route_needs_the_current_aviso_accepted()
    {
        // PLAN D128: only the aviso routes themselves answer before the acceptance.
        var routes = V1Endpoints().Where(e => e.RoutePattern.RawText!.StartsWith("/v1/client-portal", StringComparison.Ordinal)).ToList();
        Assert.NotEmpty(routes);
        foreach (var e in routes)
        {
            var gated = e.Metadata.GetMetadata<Platform.Core.Privacy.ClientNoticeRequired>() is not null;
            Assert.True(gated != e.RoutePattern.RawText!.EndsWith("/privacy-notice", StringComparison.Ordinal), e.RoutePattern.RawText);
        }
    }

    [Fact]
    public void Every_mutating_v1_route_declares_invalidated_tags()
    {
        var mutating = V1Endpoints().Where(e => e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods
            .Any(m => m is "POST" or "PUT" or "PATCH" or "DELETE") == true);
        Assert.All(mutating, e => Assert.NotEmpty(Assert.IsType<InvalidatesMetadata>(e.Metadata.GetMetadata<InvalidatesMetadata>()).Tags));
    }
}
