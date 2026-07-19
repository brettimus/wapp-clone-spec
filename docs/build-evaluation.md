# Blind implementation evaluation

Two fresh-context agents independently implemented the specification in isolated
folders without reading the pre-existing Cloudflare implementation or each
other's work. A third fresh-context agent derived a common acceptance design
from the specification alone.

## Results

| Observation | Build A | Build B |
| --- | --- | --- |
| Runnable local process | yes | yes |
| Own black-box tests | 3/3 | 4/4 |
| Persisted inject → Graph reply → transcript | pass | pass |
| TypeScript | no, chose modern JS | yes |
| SQLite choice | built-in `node:sqlite` | built-in `node:sqlite` |
| Declared runtime | Node 22.5+ | claimed Node 20+, actually needs `node:sqlite` |
| Additional breadth | webhook/HMAC, wait, UI, evidence | webhook/HMAC, wait, media, UI, evidence |

Both then passed the repository's identical common Stage 1 conversation-loop
subset harness. It checked:

- exact health identity;
- wrong-plane credentials and opaque private-plane 404s;
- rejection of ordinary HTTP query-token auth;
- absence of the literal app secret from webhook configuration output;
- contact upsert;
- exact-raw-body webhook HMAC;
- callback-triggered Graph reply;
- inbound-before-outbound global event ordering; and
- exclusive catch-up cursor behavior.

After the first pass, the harness was hardened to correlate webhook identity and
wamids, require globally unique ordering, surface callback parse errors, allow a
10-second readiness window, enforce the five-second shutdown bound, and verify
port release. Both builds still passed this strengthened subset.

The subset does not check TypeScript/build scripts, full `/build-info`, SPA/API
routing, invalid startup configuration, contact-without-thread behavior, complete
thread/unread semantics, versioned/read Graph operations, exact full config
redaction, revised event payload nesting, failed delivery, persistence restart,
or direct quick-app integration. Build A and Build B must not advertise revised
Stage 1 conformance based on this result.

Run the same evaluation with:

```bash
node evaluation/stage1-blackbox.mjs /path/to/implementation 34101
```

The harness launches `npm start`, uses an isolated temporary database/media
directory, determines readiness from `/healthz`, and terminates the process
group so a package-manager grandchild cannot retain the listening port.

## What the builds taught us

### Runtime selection was contradictory

Both builders naturally chose built-in SQLite, but `node:sqlite` is unavailable
in early Node 20. One correctly raised its engine requirement; the other retained
the spec's Node 20 claim despite a newer runtime dependency. The spec now requires
an explicit compatible SQLite choice and makes the `node:sqlite` engine floor
explicit.

### “TypeScript” was easy to trade away

One builder used JavaScript to keep the service dependency-free. The distribution
contract now requires standard build/start/test scripts and compiled TypeScript
when claiming conformance.

### The target consumer was named but not operationally locatable

Both builders could reproduce the documented HTTP contract but could not find or
run quick-app from the standalone repo. The new adapter contract defines source
discovery, environment mapping, dependency profiles, and evidence requirements.

### Several assertions were not frozen

The fresh evaluator could not deterministically assert build-info fields,
development mode, API/SPA routing, contact side effects, event payload nesting,
webhook failure behavior/redaction, unread semantics, unknown read IDs, stage
availability, or shutdown. These are now explicit in the normative documents.

### Stage and stable API were easy to confuse

Both builders implemented selected later-stage features while leaving other
stable routes absent. The plan now requires implementations to declare their
highest completed stage and explains that stable schemas do not imply a route is
required before its delivery stage.

## Remaining evaluation limits

The exercise proves the specification can produce two interoperable
conversation-loop candidates. It does not prove full Stage 1 conformance:
neither ran the direct quick-app service loop, and Build A was JavaScript without
the required build script. Against the revised contract, both also differ in
some build-info, contact side-effect, event-payload, config-redaction, and unread
semantics. The common harness intentionally remains a reusable loop subset, not
a conformance badge. It also does not prove stages 2–8, real-time/status behavior,
or fault semantics. Those remain explicit gates, not inferred successes.
