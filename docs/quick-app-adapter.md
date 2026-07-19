# Direct quick-app adapter contract

Contract replay is necessary but not sufficient. This adapter defines how a
conformance run finds and exercises the actual target consumer without baking a
developer's absolute filesystem path into the specification.

## Locate the source

Use `QUICK_APP_DIR` when set. Otherwise look for a sibling checkout at
`../quick-app` relative to the directory containing this specification
repository's `README.md`. If neither exists, report the direct
gate as unavailable; never relabel replay results as direct integration.

The expected checkout contains:

- `services/builder-ui/lib/whatsapp/client.ts`
- `services/builder-ui/lib/whatsapp/media.ts`
- `services/builder-ui/app/v1/api/incoming/route.ts`
- `services/builder-ui/package.json`

Source layout may change. An adapter MAY accept an explicit manifest mapping
these roles to paths, but must record the commit and mapping in its result.

## Configure quick-app

Set the builder-ui process environment:

```bash
WHATSAPP_API_BASE_URL=http://127.0.0.1:3010
WHATSAPP_ACCESS_TOKEN=<TWIN_ACCESS_TOKEN>
WHATSAPP_PHONE_NUMBER_ID=<configured clone phone_number_id>
WHATSAPP_VERIFY_TOKEN=<clone webhook verify_token>
WHATSAPP_APP_SECRET=<clone webhook app_secret>
WHATSAPP_CLOUD_API_TIMEOUT_MS=15000
WHATSAPP_MEDIA_MAX_BYTES=5242880
```

The API base is the bare clone origin; do not append `/v20.0`. The quick-app
callback is `GET|POST /v1/api/incoming`.

## Dependency profiles

Three gates are distinct and must be reported separately:

1. **Module tests:** from the quick-app root, run `npm ci`, then from
   `services/builder-ui` run
   `npx vitest run lib/whatsapp/client.test.ts lib/whatsapp/media.test.ts lib/whatsapp/bot.test.ts lib/whatsapp/internal-api.test.ts`.
   These use quick-app's real modules but may mock network calls.
2. **Webhook verify/ack:** run builder-ui and exercise GET challenge plus a
   signed minimal POST. This path does not prove a generated reply.
3. **Full inject-to-reply:** run builder-ui with builder-api and openai-proxy, or
   documented deterministic stubs for message-seen/planner dependencies. Inject
   through `/sim`, require webhook 2xx, then observe a Graph reply through the
   simulator transcript.

The full gate must say whether upstreams were real or stubbed and name the
deterministic trigger/reply expectation. A standalone import of client modules
may fail because Next's `server-only` marker is resolved by the Next/Vitest
environment; use the project test runner or running service rather than patching
production imports solely for the harness.

This repository does not yet ship a deterministic builder-api/openai-proxy stub
or a versioned full-loop adapter manifest. Until one exists, the full profile is
an environment-specific integration gate, not a portable one-command conformance
assertion. Record this as unavailable or adapter-specific; do not improvise a
planner reply and call it universal compatibility.

## Minimum retained evidence

- quick-app commit and dependency profile;
- clone build info and highest claimed conformance stage;
- sanitized environment mapping;
- raw webhook status/signature validation result;
- Graph request evidence and transcript sequence;
- exact test commands and pass/fail totals.
