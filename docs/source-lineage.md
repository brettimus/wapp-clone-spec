# Source lineage and review record

This standalone specification was extracted from the `whatsapp-clone` working
repository, principally:

- `docs/spec/local-node-twin.md`
- `docs/spec/connectivity-topologies.md`
- `docs/API.md`
- `docs/quick-app-integration.md`
- `docs/research/quick-app-consumer.md`
- `plan/00-architecture.md` through `plan/08-docs-e2e.md`

It was then checked against the adjacent `quick-app` source, especially its
WhatsApp client, media fetcher, signature verifier, webhook route/parser, and
tests. The standalone text intentionally replaces environment/person-specific
topology details with reusable network classes and replaces Cloudflare-specific
implementation assumptions with a Node.js contract.

Independent review passes covered:

1. exact quick-app API and webhook compatibility;
2. supported behavior, fidelity gaps, uncertainties, and non-goals;
3. vertically sliced end-to-end implementation stages;
4. a fresh API precision and security-boundary review; and
5. forward-testing of the included Agent Skill on retry and media failures.

A later blind-build evaluation commissioned two fresh-context implementations
and a third independently derived black-box harness. See
[build-evaluation.md](build-evaluation.md) for results and backported changes.

The resulting spec makes one intentional compatibility-breaking improvement to
the current test harness design: simulator and operator capabilities use
separate tokens. An implementation porting existing code must enforce that split
before claiming conformance.
