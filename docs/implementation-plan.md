# Vertically sliced implementation plan

Each stage produces an end-to-end demonstrable behavior. All earlier acceptance
gates remain green. Definition of done per stage: implementation, unit test,
black-box HTTP test, human/agent workflow, docs, and gap-register review.

## Stage 0 — executable shell and contract harness

Deliver Node 20+ TypeScript service with an explicit compatible SQLite choice,
standard `npm run build`/`npm start`/`npm test` scripts, isolated test launch helper, health/build
routes, JSON API 404, static SPA fallback, env validation, and stable schema
fixtures. Ensure clean start/stop and no secrets in logs. `npm test` must work on
Node without requiring Bun.

## Stage 1 — first useful conversation loop

Deliver SQLite migration/state, text and read/typing Graph sends, contacts,
threads, text injection, ordered events, basic webhook config, configured HMAC,
and both auth
contracts. Demonstrate: inject → Meta-shaped webhook → real/stub consumer Graph
reply → ordered transcript. Include a direct loop with `quick-app`'s webhook and
client modules or running service, not only a reimplemented simulator.

## Stage 2 — minimal human/agent UI

Deliver credential setup, thread rail, new conversation, chat pane, composer,
polling catch-up, accessible names, deterministic DOM, and clear errors. A
Playwright journey creates a contact, sends text, and sees the reply. Include
mobile viewport and invalid-token checks.

## Stage 3 — reliable real time

Deliver simulator WebSocket, monotonic event sequence, reconnect/catch-up,
deduplication, long-poll outbound wait, optimistic reconciliation, persisted
status alarms, and status progression. Test disconnect/reconnect with exactly-
once rendering and process restart with overdue alarms.

This is the first stage that must implement `GET /sim/ws`, wait-outbound, and
automatic status progression. Their schemas are stable earlier so clients can
be written ahead of availability; a Stage 1 or 2 implementation may return the
normal opaque/JSON 404 for these not-yet-implemented routes and must declare its
highest completed stage.

## Stage 4 — interaction and retry observability

Deliver interactive button/CTA Graph shapes, representative validation/errors,
UI rendering/replies with context wamid, immutable request evidence, and atomic
fault scripts. Acceptance scenarios: `happy-text`, `retry-5xx` (2 requests),
`no-retry-429` (1), `retry-timeout`, `no-retry-4xx` (1),
`fallback-interactive`, and `fallback-cta`.

## Stage 5 — media loop

Deliver fixture upload, image/audio/document plus explicit unsupported media,
ordered metadata fields, signed expiring download, two bearer checks, filesystem
bytes, and safe UI rendering. Acceptance: `media-ok`,
`media-oversize-declared`, `media-oversize-actual`, `media-bad-signature`,
restart persistence, expiry/tamper/traversal, and browser upload loop.

## Stage 6 — webhook operations

Preserve and re-test Stage 1 exact-byte HMAC. Deliver broader operator webhook
config/verify, delivery ledger,
bounded retry/redelivery, configurable identities, status-only/failed paths, and
optional guarded raw/batch fixtures. Acceptance: `webhook-roundtrip`,
`webhook-hmac`, `webhook-hub-challenge`, `dedup-redelivery`, `status-only`,
batch-parser fixture, and 4xx/5xx/timeout accounting.

## Stage 7 — quick-app and topology gate

Deliver clean-machine setup, callback reachability preflight, local/container/
private/tunnel/staging recipes, and exact credentials map. Run every named
scenario plus a real `quick-app` GET verify, POST ack, inject-to-reply loop with
its dependent services or explicit stubs. Check reverse-proxy body limits.
Use `QUICK_APP_DIR` when set and otherwise probe a sibling `../quick-app`; the
adapter contract and required environment are in `docs/quick-app-adapter.md`.

## Stage 8 — hardening and distribution

Deliver immutable migrations, graceful shutdown, WAL/backup guidance, bounded
bodies/timeouts, callback SSRF guidance, token redaction, `.env.example`, lock
file, CI Node matrix, license, secrets scan, and release checklist. Acceptance:
fresh install, database upgrade fixture, SIGTERM under traffic, concurrency soak,
and clone-to-green CI with no tracked environment/database/media artifacts.

## Mandatory final compatibility matrix

| Area | Scenarios |
| --- | --- |
| send/retry | happy-text, retry-5xx, retry-timeout, no-retry-4xx, no-retry-429 |
| interactions | fallback-interactive, fallback-cta, button context |
| media | media-ok, oversize-declared, oversize-actual, bad-signature |
| webhook | roundtrip, HMAC, challenge, dedup-redelivery, status-only, batch fixture |
| runtime | reconnect catch-up, alarm restart, migration upgrade, secret redaction |

Contract replay tools are valuable evidence, but the final gate MUST also execute
the actual target consumer path.
