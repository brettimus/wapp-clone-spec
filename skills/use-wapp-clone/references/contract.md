# Compact contract reference

| Plane | Prefix | Credential | Unauthorized result |
| --- | --- | --- | --- |
| Graph | `/:pnid/messages`, `/:mediaId`, `/media/download` | access bearer | 401, Meta code 190 |
| simulator | `/sim` | simulator bearer | opaque 404 |
| operator | `/__twin` | control bearer | opaque 404 |

Only an actual `GET /sim/ws` upgrade may use `?token=`.

Target outbound shapes: text, interactive button, interactive CTA URL, and
read/typing. Target inbound shapes: text, button/list/template replies, image,
audio/voice, document, explicit unsupported video/sticker, and status-only.

Common diagnosis:

- Graph 401/code 190: access-token mismatch.
- Simulator/operator 404: missing or wrong plane-specific bearer.
- Challenge 403: verify-token mismatch.
- Webhook 401: app-secret or raw-body HMAC mismatch.
- Graph works but webhook does not: callback is unreachable from clone runtime.
- Media metadata works but bytes fail: missing bearer, expired/tampered URL, or
  public-base/proxy mismatch.
- Timeout scenario lacks a request-log row: assert elapsed timeout and successful
  retry; a simulated hang may outlive the disconnected client.

The clone normally emits singleton webhook envelopes. Use a guarded raw fixture
for batching/malformed parser tests. Its IDs, timings, error details, and retry
schedule are deterministic test fixtures, not exhaustive current Meta fidelity.
