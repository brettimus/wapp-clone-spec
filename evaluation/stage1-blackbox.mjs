#!/usr/bin/env node
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const cwd = process.argv[2];
const port = Number(process.argv[3] || 34101);
if (!cwd) throw new Error("usage: node evaluation/stage1-blackbox.mjs <implementation-cwd> [port]");

const tokens = { graph: "graph-harness-token", sim: "sim-harness-token", control: "control-harness-token" };
const pnid = "123456789012345";
const waId = "15551234567";
const secret = "harness-signing-secret";
const root = await mkdtemp(join(tmpdir(), "wapp-stage1-"));
const base = `http://127.0.0.1:${port}`;
const observations = [];
let finalResult;
let callbackResolve;
let callbackReject;
const callbackSeen = new Promise((resolve, reject) => { callbackResolve = resolve; callbackReject = reject; });

function assert(value, message) { if (!value) throw new Error(message); }
async function json(path, init = {}) {
  const response = await fetch(base + path, init);
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { response, body };
}
function bearer(token) { return { authorization: `Bearer ${token}` }; }

const portProbe = createServer();
await new Promise((resolve, reject) => {
  portProbe.once("error", reject);
  portProbe.listen(port, "127.0.0.1", resolve);
});
await new Promise((resolve) => portProbe.close(resolve));

const callback = createServer(async (request, response) => {
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const signature = request.headers["x-hub-signature-256"];
    const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
    const envelope = JSON.parse(raw.toString("utf8"));
    observations.push({ signatureValid: signature === expected, envelope });
    const incoming = envelope.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const send = await fetch(`${base}/${pnid}/messages`, {
      method: "POST",
      headers: { ...bearer(tokens.graph), "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: incoming.from, type: "text", text: { preview_url: true, body: "reply from common harness" } }),
    });
    const replyText = await send.text();
    let replyBody;
    try { replyBody = JSON.parse(replyText); } catch { throw new Error(`Graph reply was not JSON: ${replyText}`); }
    observations.push({ replyStatus: send.status, replyBody });
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("EVENT_RECEIVED");
    callbackResolve();
  } catch (error) {
    response.writeHead(500, { "content-type": "text/plain" });
    response.end("HARNESS_ERROR");
    callbackReject(error);
  }
});
await new Promise((resolve) => callback.listen(0, "127.0.0.1", resolve));
const callbackPort = callback.address().port;

const child = spawn("npm", ["start"], {
  cwd,
  env: {
    ...process.env,
    TWIN_HOST: "127.0.0.1",
    TWIN_PORT: String(port),
    TWIN_ACCESS_TOKEN: tokens.graph,
    TWIN_SIM_TOKEN: tokens.sim,
    TWIN_CONTROL_TOKEN: tokens.control,
    TWIN_DB_PATH: join(root, "twin.sqlite3"),
    TWIN_MEDIA_DIR: join(root, "media"),
  },
  stdio: ["ignore", "pipe", "pipe"],
  detached: true,
});
let logs = "";
child.stdout.on("data", (chunk) => { logs += chunk; });
child.stderr.on("data", (chunk) => { logs += chunk; });

try {
  let healthy = false;
  for (let i = 0; i < 200; i++) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`service exited before readiness; logs:\n${logs}`);
    }
    try { const r = await json("/healthz"); if (r.response.status === 200) { healthy = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert(healthy, `service did not become healthy; logs:\n${logs}`);
  const health = await json("/healthz");
  assert(health.body.status === "ok" && health.body.service === "wapp-clone", "health shape mismatch");

  for (const [path, expected, wrongTokens] of [
    [`/${pnid}/messages`, 401, [tokens.sim, tokens.control]],
    ["/sim/threads", 404, [tokens.graph, tokens.control]],
    ["/__twin/webhook", 404, [tokens.graph, tokens.sim]],
  ]) {
    for (const token of [null, ...wrongTokens]) {
      const result = await json(path, { method: path.endsWith("messages") ? "POST" : "GET", headers: token ? { ...bearer(token), "content-type": "application/json" } : { "content-type": "application/json" }, body: path.endsWith("messages") ? "{}" : undefined });
      assert(result.response.status === expected, `plane isolation ${path}: expected ${expected}, got ${result.response.status}`);
      if (expected === 401) assert(result.body.error?.code === 190, "Graph auth error is not code 190");
      if (expected === 404) assert(result.body.error === "not_found", "private plane did not return opaque 404");
    }
  }

  const queryAuth = await json(`/sim/threads?token=${tokens.sim}`);
  assert(queryAuth.response.status === 404, "ordinary simulator HTTP accepted query token");

  const config = await json("/__twin/webhook", {
    method: "PUT", headers: { ...bearer(tokens.control), "content-type": "application/json" },
    body: JSON.stringify({ callback_url: `http://127.0.0.1:${callbackPort}/incoming`, verify_token: "verify-harness", app_secret: secret, waba_id: "waba-harness", phone_number_id: pnid, display_phone_number: "+1 555 123 4567", statuses_enabled: false, retry_count: 1, retry_delay_ms: 10 }),
  });
  assert(config.response.status === 200, `webhook config failed: ${config.response.status}`);
  assert(JSON.stringify(config.body).includes(secret) === false, "webhook config leaked app_secret");

  const contact = await json(`/sim/contacts/${waId}`, {
    method: "PUT", headers: { ...bearer(tokens.sim), "content-type": "application/json" },
    body: JSON.stringify({ profile_name: "Harness User", on_whatsapp: true }),
  });
  assert(contact.response.status === 200, "contact upsert failed");
  assert(contact.body.wa_id === waId && contact.body.profile_name === "Harness User", "contact shape mismatch");

  const before = await json(`/sim/threads/${waId}/events?after=0`, { headers: bearer(tokens.sim) });
  const baseline = before.body.latest_seq;
  const inject = await json(`/sim/threads/${waId}/inject`, {
    method: "POST", headers: { ...bearer(tokens.sim), "content-type": "application/json" },
    body: JSON.stringify({ kind: "text", text: "hello from common harness" }),
  });
  assert(inject.response.status === 202 && inject.body.accepted === true, `inject failed: ${inject.response.status}`);
  await Promise.race([callbackSeen, new Promise((_, reject) => setTimeout(() => reject(new Error("callback timeout")), 2000))]);
  assert(observations[0]?.signatureValid, "webhook HMAC did not match exact raw body");
  const inboundWire = observations[0].envelope.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  assert(inboundWire?.text?.body === "hello from common harness", "webhook text mismatch");
  const value = observations[0].envelope.entry?.[0]?.changes?.[0]?.value;
  assert(observations[0].envelope.entry?.[0]?.id === "waba-harness", "webhook WABA identity mismatch");
  assert(value?.metadata?.phone_number_id === pnid, "webhook phone-number ID mismatch");
  assert(value?.metadata?.display_phone_number === "+1 555 123 4567", "webhook display number mismatch");
  assert(inboundWire?.from === waId && value?.contacts?.[0]?.wa_id === waId, "webhook contact identity mismatch");
  assert(value?.contacts?.[0]?.profile?.name === "Harness User", "webhook profile mismatch");
  assert(/^\d+$/.test(inboundWire?.timestamp), "webhook timestamp is not Unix-seconds text");
  assert(inboundWire?.id === inject.body.event.wamid, "injected event and webhook wamids differ");
  assert(observations[1]?.replyStatus === 200, "callback Graph reply failed");

  const transcript = await json(`/sim/threads/${waId}/events?after=${baseline}`, { headers: bearer(tokens.sim) });
  const messages = transcript.body.events.filter((event) => event.kind === "message");
  assert(messages.length >= 2, `expected inbound and outbound message events, got ${messages.length}`);
  assert(messages[0].direction === "inbound" && messages[1].direction === "outbound", "message ordering mismatch");
  assert(messages[0].seq < messages[1].seq, "sequence did not increase");
  assert(messages[0].wamid.startsWith("wamid.") && messages[1].wamid.startsWith("wamid."), "wamid invariant failed");
  assert(messages[0].wamid !== messages[1].wamid, "inbound and outbound wamids are not distinct");
  assert(messages[1].wamid === observations[1].replyBody.messages?.[0]?.id, "Graph response and outbound event wamids differ");
  const seqs = transcript.body.events.map((event) => event.seq);
  assert(new Set(seqs).size === seqs.length && seqs.every((seq, i) => i === 0 || seq > seqs[i - 1]), "transcript is not globally unique and ordered");
  const exclusive = await json(`/sim/threads/${waId}/events?after=${messages[1].seq}`, { headers: bearer(tokens.sim) });
  assert(exclusive.body.events.every((event) => event.seq > messages[1].seq), "after cursor is not exclusive");

  for (const token of Object.values(tokens)) assert(!logs.includes(token), "process logs leaked a token");
  finalResult = { implementation: cwd, pass: true, subset: "stage1-conversation-loop", checks: ["health", "plane-isolation", "query-auth-rejection", "config-secret-nonleak", "contact", "signed-webhook", "identity-correlation", "Graph-reply", "wamid-correlation", "globally-ordered-transcript", "exclusive-cursor", "bounded-shutdown", "port-release"] };
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
  }
  callback.close();
  const stopped = await new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve(true);
    const timer = setTimeout(() => resolve(false), 5000);
    child.once("exit", () => { clearTimeout(timer); resolve(true); });
  });
  if (!stopped) {
    try { process.kill(-child.pid, "SIGKILL"); } catch {}
    throw new Error("implementation did not stop within five seconds of SIGTERM");
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    await fetch(base + "/healthz", { signal: AbortSignal.timeout(250) });
    throw new Error("implementation port remained reachable after shutdown");
  } catch (error) {
    if (error.message === "implementation port remained reachable after shutdown") throw error;
  }
  await rm(root, { recursive: true, force: true });
}
console.log(JSON.stringify(finalResult, null, 2));
