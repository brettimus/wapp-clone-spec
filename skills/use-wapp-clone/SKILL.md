---
name: use-wapp-clone
description: Drive and evaluate an application against the Wapp Clone WhatsApp Cloud API test twin. Use when an AI agent needs to configure a clone callback, simulate a WhatsApp user, test replies/retries/media/webhooks through the UI or API, diagnose a failed clone integration, or collect deterministic evidence without confusing simulation with operator control.
---

# Use Wapp Clone

Use the clone as three separate actors:

- Let the application under test call only the Graph compatibility plane.
- Use `/sim` to act as a WhatsApp user and observe conversation events.
- Use `/__twin` only to configure the harness, create faults, or inspect evidence.

Read [references/workflows.md](references/workflows.md) before driving a test.
Read [references/contract.md](references/contract.md) when constructing payloads
or diagnosing auth, media, retry, or topology failures.
Read [references/recipes.md](references/recipes.md) for exact retry, media, and
remote-clone/local-application commands.

## Run a test

1. Discover the clone origin and probe `/healthz`. Never print credentials.
2. Read `/build-info`, then determine whether the callback is reachable from the clone runtime. Remember
   that `localhost` names the caller's own network namespace.
3. Configure and verify the callback through `/__twin` with bearer admin auth.
4. Create a unique test `wa_id`; read its current maximum event `seq`.
5. Inject one typed user action through `/sim`.
6. Wait for outbound after the saved sequence with a bounded timeout. Prefer
   wait-outbound or WebSocket plus catch-up over busy polling.
7. Assert content, direction, correlation identity, and relevant request count.
   An HTTP 200 alone is not proof of the tested behavior.
8. Query redacted request/delivery evidence only for assertions or diagnosis.
9. Delete faults by their returned ID. Use global reset only on an isolated
   instance; leave append-only fixtures under unique IDs or use a fresh database.

## Use the UI

Act only through accessible roles and names. Create a conversation, enter the
message, activate Send, and wait for explicit transcript/connection state. Avoid
coordinate clicks and arbitrary sleeps. Preserve the observed `seq` or wamid as
evidence. Confirm reconnect does not duplicate events.

## Handle credentials

Use the Graph token only in the application configuration and Graph requests.
Use the simulator token for `/sim` and the distinct control token for
`/__twin`. Permit the simulator token in a URL only for an actual `/sim/ws`
WebSocket handshake; redact the URL.
Never store real credentials in repository files, screenshots, plans, logs, or
test reports.

## Report results

Report the topology, clone build identifier, scenario, observable evidence, and
pass/fail reason. Distinguish application behavior from harness behavior. State
when a result uses a simulator/replay rather than the real application modules.
Call fidelity gaps out explicitly; do not describe this twin as exhaustive Meta
or WhatsApp conformance.
