# Wapp Clone specification

An implementation specification for a local, Node.js WhatsApp Cloud API test
twin. Its compatibility target is the WhatsApp integration in `quick-app`;
it is not a clone of the WhatsApp client protocol or the complete Meta API.

The repository defines four deliberately separate surfaces:

| Surface | Audience | Purpose |
| --- | --- | --- |
| Graph compatibility plane | application under test | Meta-shaped sends and media retrieval |
| Simulation driver (`/sim`) | human or test agent | act as a WhatsApp user and observe a conversation |
| Operator control (`/__twin`) | test administrator | configure callbacks, faults, logs, and redelivery |
| WhatsApp-like UI | human or browser agent | drive `/sim` without control-plane access |

Start with [the normative specification](docs/specification.md), then implement
the [vertical slices](docs/implementation-plan.md). The exact HTTP and event
contract is in [API contract](docs/api-contract.md). [Connectivity](docs/connectivity-topologies.md)
explains local, container, private-network, tunnel, and staging arrangements.

## Core goals

- Run as one TypeScript Node.js process with one SQLite database and filesystem
  media. Node 20 requires a compatible SQLite package; built-in `node:sqlite`
  requires Node 22.5 or newer.
- Exercise quick-app's send, retry, media, webhook, and dedup behavior with
  deterministic fixtures and evidence.
- Be deterministic and observable enough for both human and autonomous testing.
- Keep test administration inaccessible to the application under test.
- State every intentional fidelity gap instead of implying full Meta parity.

## Recommended implementation order

Implement one end-to-end behavior at a time. Stage 1 already supports the most
important loop: simulator injects text → application receives a Meta-shaped
webhook → application replies through the Graph plane → reply appears in the
thread. Every later stage preserves that gate.

## Repository contents

- `docs/specification.md` — architecture and behavioral requirements
- `docs/api-contract.md` — stable v1 routes, auth, and wire shapes
- `docs/fidelity-gaps.md` — supported behavior, simplifications, gaps, non-goals
- `docs/implementation-plan.md` — vertically sliced, testable delivery plan
- `docs/connectivity-topologies.md` — generalized deployment and reachability guide
- `docs/using-the-clone.md` — human and agent workflows
- `docs/source-lineage.md` — source documents and independent review record
- `docs/build-evaluation.md` — findings from two blind independent implementations
- `evaluation/stage1-blackbox.mjs` — common cross-implementation Stage 1 harness
- `skills/use-wapp-clone/` — installable Agent Skill for testing with the clone

## Conformance

An implementation is conformant only when the mandatory compatibility scenarios
in the implementation plan pass on Node.js. Passing a reimplementation of a
consumer is useful but insufficient: the release gate includes a direct local
loop with `quick-app` or its real WhatsApp client modules.

## Security

Use development-only credentials. Bind control surfaces to loopback by default.
Never commit `.env`, tokens, callback secrets, databases, uploaded media, or
request logs. A public deployment should disable the control plane or expose it
on a separately protected listener.

## License

[MIT](LICENSE)
