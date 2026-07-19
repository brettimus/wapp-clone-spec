# Connectivity topologies

Choose topology by tracing two independent network directions. This is the key
to using the clone from a laptop, container stack, private agent environment, or
staging service.

## The two directions

| Flow | Caller → receiver | Configuration | Common problem |
| --- | --- | --- | --- |
| outbound/Graph | application → clone | application's WhatsApp API base URL and access token | base URL or container DNS |
| inbound/webhook | clone → application | clone callback URL, verify token, optional app secret | callback is not reachable from clone |

The Graph flow does not require inbound access to the application: the
application only needs to dial the clone. A remote application may still need a
private ingress or tunnel to reach a laptop-hosted clone. The webhook flow is
the opposite reachability problem because the clone must dial the application.
`localhost` is always relative to the calling process/container.

## Values that must align

- Application API base is the clone's bare origin, unless that application
  explicitly requires a version segment. For `quick-app`, use the bare origin.
- Application access token equals `TWIN_ACCESS_TOKEN`.
- UI/test-driver token equals `TWIN_SIM_TOKEN`; operator tooling uses the
  distinct `TWIN_CONTROL_TOKEN`.
- Clone callback verify token equals the application's webhook verify token.
- If signature checking is enabled, clone app secret equals the application's
  app secret byte-for-byte.
- Phone-number ID is consistently configured on both sides.
- `quick-app` receives verification and webhook POSTs at `/v1/api/incoming`;
  another compatible consumer may configure a different callback path.

## Topology A: same host

Run clone on `127.0.0.1:3010` and application on another port. Configure the
application API base as `http://127.0.0.1:3010`; configure the clone callback as
the application's loopback URL. This is the simplest full round trip.

## Topology B: containers on one network

Use service DNS names, not localhost. If services are `wapp-clone` and `app`,
the app calls `http://wapp-clone:3010`, while clone calls
`http://app:<port>/v1/api/incoming`. If only one side is containerized, use the
runtime's host-gateway name or an explicit host address. Test both URLs from
inside the actual callers before debugging credentials.

## Topology C: private agent/sandbox network

An agent environment may expose services over a private mesh or forwarded HTTPS
origin. Give the application the clone's reachable private origin, and give the
clone the application's reachable webhook origin. This enables an agent to run
the clone in its workspace while a developer or another agent drives `/sim`.
Do not expose `/__twin` merely because the Graph origin is shared; prefer a
separate protected control listener.

## Topology D: remote clone, local application

The application can call a public or private remote clone directly. For the
reverse webhook path, publish only the application's webhook endpoint through a
tunnel, tailnet ingress, or reverse proxy, then configure that URL as callback.
Restrict ingress to `/v1/api/incoming` where possible. Treat the tunnel URL and
signing secret as sensitive test configuration.

This topology is useful when an externally hosted agent owns the clone but a
developer wants to exercise a local application. The agent should first run the
verification handshake, then inject one text message and wait for an outbound
reply before attempting richer scenarios.

## Topology E: local clone, remote application

No tunnel is needed when the local clone can reach the application's public or
private webhook URL and the remote application can reach the clone through an
approved private ingress. If the remote application cannot dial the laptop,
publish only the Graph compatibility origin; keep control on loopback/private
mesh.

## Topology F: staging to staging

Use stable HTTPS origins, independent non-production credentials, callback
allowlists, and a separate control origin. Confirm proxy body limits and timeouts.
Never reuse production Meta tokens. Run health, verification, happy text, retry,
media, and redelivery gates before enabling automated suites.

## Reachability checklist

From the application runtime:

1. `GET <clone>/healthz` succeeds.
2. Graph request with the configured bearer reaches the clone.

From the clone runtime:

1. callback verification URL resolves and returns the challenge.
2. a signed minimal POST receives a timely 2xx.

Only after both directions work should you debug message behavior. A 401/190 is
Graph token mismatch; opaque 404 is admin auth failure; webhook 401 usually
means HMAC mismatch; verification 403 means verify-token mismatch.

## Control-plane rule

The callback, fault, request-log, raw-delivery, and redelivery endpoints are
operator capabilities. Do not point an application at them, embed their token in
the UI, or expose them through the same public ingress without an explicit
security boundary. Query-string tokens are allowed solely for `/sim/ws` and
must be redacted from access logs.
