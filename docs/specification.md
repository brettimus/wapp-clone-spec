# Normative Node.js specification

Status: implementation-ready specification. Normative words MUST, SHOULD, and
MAY have their usual RFC-style meanings.

## 1. Scope and compatibility target

Build a deterministic WhatsApp Cloud API test twin for the behavior exercised
by `quick-app`. The twin MUST accept quick-app's outbound calls, produce inbound
webhooks its parser consumes, and expose separate driver and operator APIs for
tests. Full WhatsApp, WhatsApp Web, and Meta Graph fidelity are non-goals.

The reference runtime is Node.js 20 or newer, TypeScript compiled before start,
a single process, one SQLite file, and filesystem-backed media. An implementation
using built-in `node:sqlite` MUST declare Node.js 22.5 or newer; a Node 20
implementation MUST select and declare a compatible SQLite package. Default application origin:
`http://127.0.0.1:3010`.

## 2. Plane model

### 2.1 Graph compatibility plane

This is the only surface presented to the application as Meta. It contains
message send/read and two-step media retrieval. It uses a Graph bearer token and
Meta-shaped errors. It MUST NOT expose test controls.

### 2.2 Simulation driver plane

`/sim` lets a human, script, or agent act as an end user: create a contact,
inject a message, click a reply, upload a fixture, read transcript events, wait
for an outbound reply, or subscribe to live events. It is a test-only driver,
not a Meta API. It uses a simulator credential with no operator capability and
is conceptually distinct from operator control.

### 2.3 Operator control plane

`/__twin` configures callback delivery, faults, request evidence, identities,
and redelivery. The WhatsApp-like UI MUST NOT call it. The application under
test MUST never receive this credential. On a non-loopback deployment it SHOULD
be disabled or bound to a separate protected origin/listener.

### 2.4 UI

The UI is a thin, WhatsApp-like client over `/sim`. Visual fidelity is loose;
interaction fidelity and deterministic observability are strict. It MUST have
accessible names, keyboard operation, stable semantic selectors, explicit
connection state, and transcript ordering. It MUST NOT contain operator fault
or webhook configuration controls.

## 3. Architecture

- Use a routing framework or Node's HTTP server; behavior is normative, library
  choice is not.
- Run numbered, immutable SQLite migrations transactionally at boot. Refuse
  migration gaps or a database newer than the code.
- Persist contacts, messages, statuses, media metadata, delivery attempts,
  ordered simulator events, request evidence, fault state, webhook config, and
  pending alarms.
- Store media bytes below a configured directory using generated opaque keys;
  never derive a filesystem path directly from user input.
- Assign each simulator event a strictly increasing `seq`. Reconnect clients
  request events after their last observed sequence and deduplicate by `seq`.
- Persist scheduled status work and rescan it at boot. Status MUST NOT regress.
- Handle graceful shutdown: stop accepting traffic, close live streams, flush
  synchronous writes, and close SQLite.

## 4. Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `TWIN_HOST` | `127.0.0.1` | product/simulation listener host |
| `TWIN_PORT` | `3010` | product/simulation listener port |
| `TWIN_CONTROL_HOST` | unset | bind host used only when control port is set |
| `TWIN_CONTROL_PORT` | unset | when set, move `/__twin` to this separate listener |
| `NODE_ENV` | `development` | `development`, `test`, or `production` behavior |
| `TWIN_ACCESS_TOKEN` | `dev-graph-token` in development only | Graph bearer |
| `TWIN_SIM_TOKEN` | `dev-sim-token` in development only | simulator and UI bearer |
| `TWIN_CONTROL_TOKEN` | `dev-control-token` in development only | operator-only bearer |
| `TWIN_DB_PATH` | `./data/twin.sqlite3` | SQLite database |
| `TWIN_MEDIA_DIR` | `./data/media` | media byte store |
| `TWIN_PUBLIC_BASE_URL` | request origin | externally reachable origin used in media URLs |
| `TWIN_STRICT_RECIPIENTS` | `false` | reject unknown recipients |
| `TWIN_VALIDATE_LIMITS` | `false` | enforce supported Meta-like limits |

All three tokens MUST be present, non-empty, and pairwise distinct. Production
MUST refuse development defaults. `TWIN_PORT` must be an integer from 1 through
65535. Real secrets MUST have no defaults outside development mode. Logs and build
metadata MUST redact all tokens, signatures, and URL query credentials.
When `TWIN_CONTROL_PORT` is unset, `/__twin` shares the main listener. When set,
the main listener returns opaque 404 for `/__twin`; the control listener serves
only `/__twin`, `/healthz`, and `/build-info`. `TWIN_CONTROL_HOST` defaults to
`127.0.0.1` in that mode. `/sim` always remains on the main listener.

## 5. State and identity

- `wamid` values are opaque, unique strings beginning `wamid.`. Consumers MUST
  not parse their encoding.
- Timestamps in webhook envelopes are Unix seconds encoded as strings.
- Simulator event time MAY use integer milliseconds, but its field must be
  named distinctly.
- The configured phone-number ID, display number, and business-account ID MUST
  be used consistently in inbound metadata and status payloads. Defaults are
  allowed, hard-coded global identities are not.
- Redelivery MUST preserve the original raw body and message identity.
- Request evidence MUST record order, route, method, selected redacted headers,
  request body, result/fault, and time. Never record access, simulator, or
  control bearer values.

## 6. Message lifecycle

The first useful loop is mandatory:

1. A driver injects a text message for a `wa_id`.
2. The twin persists it and emits a singleton Meta-shaped webhook.
3. The application acknowledges the webhook and may send a reply to the Graph
   messages route.
4. The twin persists the reply and emits an outbound simulator event.
5. A human or agent observes both messages in sequence.

Accepted outbound messages progress through `sent`, `delivered`, then `read`
using configurable deterministic delays. Nondecreasing delays are accepted, and
equal due times are processed in lifecycle order. Decreasing delays are rejected
unless explicitly enabled as an out-of-order fault scenario. A configured
terminal `failed` scenario MUST suppress later success statuses.

## 7. Delivery behavior

- Sign webhooks as `sha256=<lowercase hex HMAC-SHA256(raw bytes)>` when an app
  secret is configured. Omit the signature only in explicit unsigned-dev mode.
- Verification MUST call the configured callback using `hub.mode=subscribe`,
  verify token, and challenge, then compare the raw challenge response.
- Record every delivery attempt. Basic conformance requires bounded redelivery;
  it does not claim Meta's long-horizon retry schedule.
- Operator-configured callback URLs are an SSRF capability. Default to loopback
  development, document allowlisting, bound timeouts/body sizes, and protect the
  operator credential.

## 8. Auth and routing invariants

- Graph auth failure: HTTP 401 and a Meta-shaped error with `code: 190`.
- Simulation/control auth failure: opaque HTTP 404 `{"error":"not_found"}`.
- Simulator and operator tokens MUST differ. Neither token authorizes the other
  plane; the Graph token authorizes neither.
- Bearer auth is required for every authenticated HTTP request.
- Query-string simulator auth is allowed only for an actual `GET /sim/ws` WebSocket
  upgrade because browser WebSockets cannot set Authorization headers.
- Unknown API paths return JSON 404. Non-API navigation may fall back to the SPA.
- A reverse proxy MAY map different external origins to the three planes, but
  route behavior must remain identical.

## 9. UI interaction contract

The UI MUST provide token setup, thread list, new conversation, chat history,
text composer, reply-button activation, attachment representation, delivery
ticks, reconnect state, and deterministic error feedback. A browser agent must
be able to complete workflows using roles and accessible names rather than
coordinates. Rendering arbitrary message text MUST not execute markup or URLs.
The simulator credential field MUST be labeled “Simulator token”, never “Admin
token” or “Control token”.

## 10. Distribution contract

Every implementation MUST provide `npm run build`, `npm start`, and `npm test`.
`npm start` starts the compiled production entrypoint and honors the environment
table. `npm test` builds as needed and runs without Bun. Readiness is established
only by a successful `/healthz`, with a recommended 10-second harness timeout.
On SIGTERM the direct server process MUST stop accepting requests, close storage,
release its port, and exit within five seconds. Harnesses launched through a
package manager SHOULD terminate the process group rather than assuming the
package-manager parent owns the listening socket.

## 11. Conformance rule

The stable contract is [api-contract.md](api-contract.md). The known limits are
[fidelity-gaps.md](fidelity-gaps.md). Every implementation slice ships with unit
tests, black-box HTTP tests, one end-to-end behavior, documentation, and an
updated gap register. If implementation and this specification disagree, treat
it as a defect or explicitly amend the specification; do not silently let source
become the contract.
