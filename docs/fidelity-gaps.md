# Fidelity and scope register

Compatibility means fidelity to the WhatsApp behavior exercised by `quick-app`,
not the full product or Cloud API.

## Normative v1 requirements

- Outbound text, interactive reply buttons, CTA URL, and read/typing shapes.
- Graph bearer behavior and representative Meta error responses.
- Evidence for quick-app outbound behavior: one retry on network/timeout/5xx,
  none on 4xx/429. Clone webhook retry is a different bounded mechanism.
- Client-side interactive-to-text fallback observation.
- Two-step bearer-protected media and both declared/actual size guard fixtures.
- Inbound text, button/list/template replies, image, audio with voice true/false,
  document, explicit video/sticker unsupported handling, and status-only shapes.
- Exact-raw-body HMAC, verification challenge, status progression, and redelivery.
- Separate Graph, simulator, and operator credentials with opaque private-plane
  auth failure.
- Deterministic transcript, catch-up, live events, and outbound waits.

## Intentional simplifications

- Normal webhooks contain one entry/change/message or status. Use guarded raw
  fixtures to test consumer batching.
- Webhook retry is bounded and accelerated, not Meta's production schedule.
- Status times are deterministic and configurable, without production jitter.
- Phone-number IDs are configured test identities; recipient auto-registration
  and lax limits are capture-friendly defaults.
- Unknown outbound types may be captured in lax mode. Compatibility claims cover
  only the documented shapes.
- Synthetic wamids, conversations, pricing, and trace IDs are shape fixtures.
- Temporary media links reproduce required behavior, not Meta host/query format.
- The simulator and WebSocket are testing abstractions, not Meta APIs.
- The UI is a deterministic test console with WhatsApp-like affordances, not a
  pixel-perfect WhatsApp Web reproduction.

## Known gaps to keep visible

- Normal batch emission is absent; the required raw fixture seam covers parser tests.
- Long-horizon webhook retry/backoff and production retention are not modeled.
- A timeout fault cannot guarantee a real TCP reset; assert elapsed timeout and
  retry rather than relying only on request-log cardinality.
- The basic single-process runtime does not model multi-tenant scale, crash-time
  timer precision, or production durability.
- Browser media rendering needs a safe authenticated fetch/object-URL flow;
  direct `<img src>` cannot add the Graph bearer.
- Provider policies such as templates, conversation windows, quality ratings,
  throughput, and frequency limits are not inferred from history.
- Unicode limit units remain an uncertainty; do not claim exact Meta limit
  parity without multibyte boundary captures.
- Exact Meta optional error/status fields vary by API version. Tests should pin
  fields the consumer uses and treat the rest as realistic fixtures.

## Explicitly out of scope

Groups, communities, channels, calls, presence, typing sync, contact sync,
blocks, reactions, edits, deletes, forwarding, disappearing messages, polls,
locations, catalogs, payments, template approval, end-to-end encryption, device
protocols, Meta provisioning/token lifecycle/billing, and production hosting.

## Gap-management rule

Every release MUST review this document. A new consumer dependency becomes a
required compatibility scenario. A realism improvement that is not consumer-
required remains optional and MUST NOT weaken determinism or plane isolation.
