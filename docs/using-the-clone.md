# Using the clone

## Human via UI

1. Open the clone origin and enter the “Simulator token” credential.
2. Create a conversation with a test `wa_id` and optional profile name.
3. Send text or activate a displayed reply button.
4. Observe connection state, ordered inbound/outbound bubbles, and delivery ticks.
5. Use a separate operator session or CLI for webhook/fault configuration.

The UI represents the end-user side. It never needs the Graph access token and
must not expose callback, raw delivery, fault, or request-log administration.

## Browser agent via UI

Use roles and accessible names: “Simulator token”, “Connect”, “New conversation”,
“Phone number”, “Message”, “Send”, and button titles. Wait for explicit
connection/transcript state, not animation delays. Record the observed `seq` or
wamid as evidence. After reconnect, confirm no duplicate event appears.

## Human via API

Configure the webhook with the operator plane, verify it, then drive conversation
behavior only through `/sim`. Example placeholders:

```bash
export CLONE=http://127.0.0.1:3010
export CONTROL='<development control token>'
export SIM='<development simulator token>'

curl -X PUT "$CLONE/__twin/webhook" \
  -H "Authorization: Bearer $CONTROL" -H 'content-type: application/json' \
  -d '{"callback_url":"http://127.0.0.1:3000/v1/api/incoming","verify_token":"local-verify"}'
curl -X POST "$CLONE/__twin/webhook/verify" -H "Authorization: Bearer $CONTROL"
curl -X POST "$CLONE/sim/threads/15551234567/inject" \
  -H "Authorization: Bearer $SIM" -H 'content-type: application/json' \
  -d '{"kind":"text","text":"Build me a tiny app"}'
curl "$CLONE/sim/threads/15551234567/wait-outbound?after=0&timeout_ms=30000" \
  -H "Authorization: Bearer $SIM"
```

## API agent workflow

1. Probe health and store build info.
2. Configure and verify callback using operator auth.
3. Upsert a unique test contact.
4. Read the last event sequence.
5. Inject exactly one typed user event.
6. Wait for outbound after that sequence; do not busy-poll.
7. Assert payload semantics and correlation identity.
8. Query redacted request evidence only when diagnosing.
9. Reset only faults and fixtures created by the run.

Agents must not infer success from HTTP 200 alone: retain event/request evidence.
Use unique phone IDs per parallel test, bound all waits, and never print tokens.

## Simulation versus administration

Use `/sim` to behave like a user. Use `/__twin` to create test conditions or
inspect evidence. The app under test uses only the Graph plane and receives
webhooks. Keeping those roles separate prevents a test from passing by reaching
around the application behavior it intends to verify.
