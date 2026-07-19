# Executable recipes

Set `CLONE`, `ACCESS`, `SIM`, `CONTROL`, and a unique numeric `PNID`. Never echo
the token variables. For remote clone/local quick-app, expose the local callback
as HTTPS through a tunnel/private ingress that preserves the raw body and
`X-Hub-Signature-256`; set callback to `<ingress>/v1/api/incoming`. The local
application calls the remote `CLONE` directly.

## Configure and verify

```bash
curl -fsS -X PUT "$CLONE/__twin/webhook" \
  -H "Authorization: Bearer $CONTROL" -H 'content-type: application/json' \
  -d "{\"callback_url\":\"$CALLBACK/v1/api/incoming\",\"verify_token\":\"$VERIFY\",\"app_secret\":\"$APP_SECRET\",\"phone_number_id\":\"$PNID\"}"
curl -fsS -X POST "$CLONE/__twin/webhook/verify" \
  -H "Authorization: Bearer $CONTROL"
```

## One-shot 500 and quick-app retry

Create a fault and retain its returned `id`:

```bash
FAULT_JSON=$(curl -fsS -X POST "$CLONE/__twin/faults" \
  -H "Authorization: Bearer $CONTROL" -H 'content-type: application/json' \
  -d "{\"match\":{\"method\":\"POST\",\"path_glob\":\"/$PNID/messages\",\"body_contains\":{\"type\":\"text\"}},\"sequence\":[{\"action\":\"status\",\"status\":500,\"count\":1},{\"action\":\"passthrough\"}]}" )
FAULT_ID=$(printf '%s' "$FAULT_JSON" | jq -r .id)
```

Record the request `latest_id`, trigger exactly one application send (normally
by injecting one user text), then query evidence after the baseline:

```bash
BASE=$(curl -fsS "$CLONE/__twin/requests?limit=1" \
  -H "Authorization: Bearer $CONTROL" | jq -r .latest_id)
curl -fsS -X POST "$CLONE/sim/threads/15551234567/inject" \
  -H "Authorization: Bearer $SIM" -H 'content-type: application/json' \
  -d '{"kind":"text","text":"reply once"}'
curl -fsS "$CLONE/__twin/requests?after_id=$BASE&method=POST&path_glob=/$PNID/messages&limit=10" \
  -H "Authorization: Bearer $CONTROL"
curl -fsS -X DELETE "$CLONE/__twin/faults/$FAULT_ID" \
  -H "Authorization: Bearer $CONTROL"
```

Pass requires exactly two target requests in ascending order: 500 with the
fault ID, then 2xx, and one final outbound event. The expected retry belongs to
quick-app's client. Run serially on a shared clone; unique `wa_id` alone does not
isolate a phone-number-path fault.

## Media binary failure

Choose the failure deliberately: binary 5xx, bad signature, declared oversize,
actual oversize, or public-origin mismatch are separate scenarios. For binary
5xx, create a one-shot `status:500` fault matching `GET /media/download`, upload
bytes, and inject its returned media ID:

```bash
MEDIA=$(curl -fsS -X POST "$CLONE/sim/media" \
  -H "Authorization: Bearer $SIM" -H 'content-type: application/json' \
  -d '{"mime_type":"image/png","filename":"fixture.png","bytes_base64":"iVBORw0KGgo="}')
MID=$(printf '%s' "$MEDIA" | jq -r .media_id)
curl -fsS -X POST "$CLONE/sim/threads/15551234567/inject" \
  -H "Authorization: Bearer $SIM" -H 'content-type: application/json' \
  -d "{\"kind\":\"image\",\"media_id\":\"$MID\",\"caption\":\"fixture\"}"
```

Evidence must show metadata GET success followed by the selected binary failure,
both with Graph auth. Pass/fail for application recovery depends on its declared
behavior; for quick-app, assert no successful media side effect and a controlled
handler failure/log. Delete the owned fault by ID.
