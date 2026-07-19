# API contract

This v1 contract freezes only the behavior required to test `quick-app`-style
consumers. JSON requests use `content-type: application/json`.

## Authentication

Graph routes require `Authorization: Bearer <access-token>`. Simulation routes
require the simulator bearer; operator routes require a distinct control bearer.
Only the simulator WebSocket upgrade accepts `?token=<sim-token>`. Unauthorized
simulation and operator routes deliberately return an opaque 404. A credential
for one plane MUST NOT authorize another plane.

## Open routes

- `GET /healthz` → `200 {"status":"ok","service":"wapp-clone"}`
- `GET /build-info` → 200
  `{"service":"wapp-clone","commit":"<non-empty string>","ts":<unix milliseconds integer>,"conformance_stage":"<numeric stage string>"}`.
  `conformance_stage` is the highest fully completed numeric stage encoded as a
  string; optional later features do not advance it past an incomplete gate.

Unknown routes beneath `/sim`, `/__twin`, `/media`, or `/vN.N` return JSON 404.
At the root, `POST /<one-segment>/messages` and `GET /<10-or-more-digits>` are
the only Graph resource patterns; unsupported methods on them return JSON 404.
A GET outside those namespaces/patterns with
`Accept: text/html` serves the SPA as 200 `text/html`; other unknown requests
return JSON 404 `{"error":"not_found"}`.

## Graph compatibility plane

`/:pnid/messages`, `/vN.N/:pnid/messages`, `/:mediaId`, and
`/vN.N/:mediaId` MUST work. `/media/download` is never version-prefixed.

### `POST /:pnid/messages`

Accept these outbound shapes:

```json
{"messaging_product":"whatsapp","recipient_type":"individual","to":"15551234567","type":"text","text":{"preview_url":true,"body":"hello"}}
```

```json
{"messaging_product":"whatsapp","recipient_type":"individual","to":"15551234567","type":"interactive","interactive":{"type":"button","body":{"text":"choose"},"action":{"buttons":[{"type":"reply","reply":{"id":"a","title":"A"}}]}}}
```

```json
{"messaging_product":"whatsapp","recipient_type":"individual","to":"15551234567","type":"interactive","interactive":{"type":"cta_url","body":{"text":"open"},"action":{"name":"cta_url","parameters":{"display_text":"Open","url":"https://example.test"}}}}
```

```json
{"messaging_product":"whatsapp","status":"read","message_id":"wamid.example","typing_indicator":{"type":"text"}}
```

Send success is HTTP 200 and returns a Meta-shaped `messaging_product`, `contacts`, and
`messages[0].id`; read/typing is HTTP 200 and returns `{"success":true}` even
for an unknown message ID. It creates no simulator event. The compatibility
consumer checks status more strongly than the success body, so optional realistic
fields are twin contract—not claims about every Meta API version.

### `GET /:mediaId`

Returns `messaging_product`, `url`, `mime_type`, `sha256`, `file_size`, and `id`.
Raw JSON field order is a recommended snapshot invariant, not a consumer
compatibility requirement. The URL is temporary
and points at `/media/download`. The configured public base URL is an intentional
proxy/container seam; when absent, use the request origin.

### `GET /media/download?mid=&ext=&hash=`

Requires the Graph bearer and a valid, unexpired HMAC. Returns raw bytes with the
stored MIME type. Reject tampering, expiry, unknown IDs, and traversal attempts.

## Simulation driver (`/sim`)

Required operations and exact common envelopes:

- `PUT /sim/contacts/:wa_id` with
  `{"profile_name":"Test User","on_whatsapp":true}` → 200
  `{"wa_id":"...","profile_name":"Test User","on_whatsapp":true}`.
  Upsert is idempotent and creates neither an event nor a thread until a message exists.
- `GET /sim/threads` → 200 `{"threads":[Thread],"latest_seq":N}`
- `GET /sim/threads/:wa_id/events?after=N` → 200
  `{"events":[Event],"latest_seq":N}`; `after` is exclusive
- `POST /sim/threads/:wa_id/inject` with an `Inject` body → 202
  `{"accepted":true,"event":Event,"delivery_attempt_id":N|null}`
- `GET /sim/threads/:wa_id/wait-outbound?after=N&timeout_ms=M` → 200
  `{"events":[Event],"latest_seq":N,"timed_out":boolean}`
- `POST /sim/media` with JSON
  `{"mime_type":"image/png","filename":"x.png","bytes_base64":"...","voice":false,"declared_file_size":null}`
  → 201 `{"media_id":"<10+ digits>","mime_type":"...","file_size":N,"sha256":"base64"}`
- `GET /sim/ws?wa_id=&after=&token=` — live events; query token only here

`Thread` includes `wa_id`, `profile_name`, `last_event_seq`, `last_message_at_ms`,
and `unread_count`. Unread count is the number of inbound message events since
the most recent successful read/typing request referencing an inbound wamid;
it starts at zero and never becomes negative. `Event` is:

```json
{"seq":17,"wa_id":"15551234567","kind":"message","direction":"outbound","wamid":"wamid.opaque","message_type":"text","payload":{},"at_ms":1750000000123}
```

`kind` is `message`, `status`, or `delivery`. `direction` is `inbound`,
`outbound`, or `system`. Sequence is global per clone instance. Empty catch-up
and timeout responses still return the current global `latest_seq`. Within one
transaction, persist the message event before its delivery event; later outbound
and status events use increasing sequence values.

WebSocket server frames are `{"type":"hello","latest_seq":N}`,
`{"type":"event","event":Event}`, and `{"type":"error","error":"..."}`.
The client sends no frames. To close the subscribe/replay race, register the
socket, read events after the requested sequence, send replay in sequence order,
then deliver only live events with a greater sequence; clients deduplicate by
global `seq`.

Message-event payloads preserve the documented message fragment: text uses
`{"text":{"body":"..."}}`; interactive events use `{"interactive":{...}}`;
media events use the provider-shaped media object under their type key. Status
events use `{"status":"sent|delivered|read|failed","errors":[]}`. Delivery
events use `{"attempt_id":N,"http_status":N|null,"ok":boolean}`.

`Inject` is discriminated by `kind`. Text uses `{"kind":"text","text":"..."}`;
reply kinds add `id`, `title`, and optional `context_wamid`; media kinds add
`media_id`, optional `caption`, and `allow_missing_media` (default false).
Unknown required media returns 400 `{"error":"unknown_media"}`.

Injection kinds required by the target consumer: `text`, `button_reply`,
`list_reply`, template-button reply, `image`, `audio` with `voice`, `document`,
`video`, `sticker`, `unsupported`, and `status_only`. Media injection MUST reject
unknown media IDs unless an explicit `allow_missing_media: true` negative-test
flag is present.

`status_only` uses
`{"kind":"status_only","wamid":"wamid.opaque","status":"sent|delivered|read|failed","recipient_id":"1555...","errors":[]}`.
It delivers a status webhook, persists a status event, and contains no contacts
or messages array. `errors` is required only for `failed`.

The upload endpoint MUST reject malformed base64 and enforce a configurable
request limit. Multipart MAY be offered as an additional encoding.

## Operator control (`/__twin`)

- `GET|PUT /__twin/webhook` — read/partially update callback, identity, signing,
  statuses, status delays, and bounded retry configuration
- `POST /__twin/webhook/verify` — perform and report challenge verification
- `GET|POST|DELETE /__twin/faults[/:id]` — deterministic scripted faults
- `POST /__twin/faults/reset` — reset match cursors
- `GET /__twin/requests` — query redacted immutable request evidence
- `POST /__twin/deliveries/:id/redeliver` — exact-body redelivery
- `POST /__twin/webhooks/raw` — guarded raw/batch fixture delivery

Webhook PUT accepts a partial object containing `callback_url`, `verify_token`,
`app_secret`, `waba_id`, `phone_number_id`, `display_phone_number`,
`statuses_enabled`, `status_delays_ms`, `retry_count`, and `retry_delay_ms`, and
returns the full redacted config. Defaults are status delays 0/2000/4000 ms,
one webhook retry, and 250 ms retry delay. Retry network failures, timeouts, and
5xx; do not retry 2xx or 4xx. Injection returns after the configured bounded
attempts finish. Status delays MUST satisfy `sent <= delivered <= read`; use a
separate fault action for out-of-order status testing.

The full config response uses all fields above. `app_secret` and `verify_token`
are returned as `null` when unset and `"[redacted]"` when set. Bearer tokens are
never part of this response. When `callback_url` is null, injection succeeds
with `delivery_attempt_id:null` and no delivery event. When configured delivery
exhausts attempts, injection still returns 202 because the user action was
accepted; it returns the last attempt ID and records a failed delivery event.
Exact-byte HMAC is required in Stage 1 whenever `app_secret` is configured.

Verification returns 200
`{"ok":boolean,"status":N,"challenge_sent":"...","challenge_echoed":"...","matched":boolean}`.
Redelivery returns 202 `{"accepted":true,"delivery_attempt_id":N}`.

Fault creation accepts:

```json
{"match":{"method":"POST","path_glob":"/*/messages","body_contains":{"type":"text"}},"sequence":[{"action":"status","status":500,"count":1},{"action":"passthrough"}]}
```

It returns 201 with an opaque `id`, match, sequence, and cursor. Supported Graph
middleware actions are `status`, `delay`, `malformed_json`, and `passthrough`.
Media metadata actions additionally support `declared_size`; download actions
support `replace_bytes` and `invalid_signature`. `duplicate_webhook` and
`terminal_status` are delivery/lifecycle actions, not Graph middleware faults.
Sequences stop on their final element; they do not loop. `DELETE
/__twin/faults/:id` removes only that fault; reset sets all cursors to zero and
MUST be used only on an isolated instance.

`GET /__twin/requests?after_id=&method=&path_glob=&pnid=&status=&limit=` returns
`{"requests":[RequestEvidence],"latest_id":N}` in ascending ID order. Evidence
includes `id`, time, method, redacted path, selected non-secret headers
(`content-type`, `content-length`, `user-agent`), parsed/redacted body,
response_status, fault_id, and duration_ms. Default/max limits are 100/1000.
Bearer, signature, cookie, and `token` query values MUST never appear. Retention
is operator-configured; rows are immutable until whole-row expiry.

Faults match method/path and advance atomically once per matching request. They
support status error, response delay/timeout approximation, malformed body,
declared-size override, actual-size override, invalid media signature, duplicate
delivery, and status failure. A 500-once script must yield exactly two consumer
requests; a 400/429 script exactly one.

## Inbound webhook envelope

Emit representative singleton Meta-shaped envelopes by default:

```json
{
  "object": "whatsapp_business_account",
  "entry": [{
    "id": "configured-waba-id",
    "changes": [{
      "field": "messages",
      "value": {
        "messaging_product": "whatsapp",
        "metadata": {"display_phone_number":"configured","phone_number_id":"configured-pnid"},
        "contacts": [{"profile":{"name":"Test User"},"wa_id":"15551234567"}],
        "messages": [{"from":"15551234567","id":"wamid.opaque","timestamp":"1750000000","type":"text","text":{"body":"hello"}}]
      }
    }]
  }]
}
```

Raw/batch injection is a required harness fixture for parser coverage; normal
simulator events remain singleton and deterministic.

## Error contract

Graph validation/fault errors use a representative Meta envelope with `message`,
`code`, and `fbtrace_id`; conditional realistic fields may include `type`,
`error_subcode`, and `error_data`. Compatibility scenarios use codes 190, 100,
33, 131030, 131047, 130429, and 131000. Do not claim this is an exhaustive or
version-current Meta error catalog.
