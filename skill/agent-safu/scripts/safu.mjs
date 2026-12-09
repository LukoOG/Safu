#!/usr/bin/env node
// Agent SAFU CLI: zero dependencies, Node 22+.
//
//   node safu.mjs check --token <0x..> [--agent <0x..>] [--max-tax 10] [--warn-tax 5]
//                       [--min-age-hours 24] [--allow-unverified] [--block-unknown]
//   node safu.mjs reputation --agent <0x..>
//
// Prints JSON to stdout. Set SAFU_API_URL to point at a different SAFU server.

// Hosted SAFU API (Vercel, Frankfurt). Override with SAFU_API_URL, e.g. http://localhost:8787 for local dev.
const API = (process.env.SAFU_API_URL || "https://agent-safu-api.vercel.app").replace(/\/$/, "");

const [cmd, ...rest] = process.argv.slice(2);
const args = {};
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (!a.startsWith("--")) continue;
  const key = a.slice(2);
  const next = rest[i + 1];
  if (next === undefined || next.startsWith("--")) args[key] = true;
  else {
    args[key] = next;
    i++;
  }
}

const isAddr = (v) => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);

function fail(message, extra = {}) {
  console.log(JSON.stringify({ success: false, error: message, ...extra }, null, 2));
  process.exit(1);
}

async function call(path, init, onError = { action: "ASK_OWNER" }) {
  let res;
  try {
    res = await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(45_000) });
  } catch (err) {
    fail(`SAFU API unreachable at ${API}: ${err.message}`, onError);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) fail(body.error || `SAFU API HTTP ${res.status}`, onError);
  return body;
}

if (cmd === "check") {
  if (!isAddr(args.token)) fail("--token must be a 0x contract address (never a symbol)");
  if (args.agent !== undefined && !isAddr(args.agent)) fail("--agent must be a 0x wallet address");

  const policy = {};
  if (args["max-tax"] !== undefined) policy.maxTaxPct = Number(args["max-tax"]);
  if (args["warn-tax"] !== undefined) policy.warnTaxPct = Number(args["warn-tax"]);
  if (args["min-age-hours"] !== undefined) policy.minAgeHours = Number(args["min-age-hours"]);
  if (args["allow-unverified"]) policy.requireVerified = false;
  if (args["block-unknown"]) policy.blockOnAuditUnavailable = true;
  for (const [k, v] of Object.entries(policy)) if (typeof v === "number" && !Number.isFinite(v)) fail(`invalid number for ${k}`);

  const r = await call("/v1/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: args.token, agent: args.agent, policy }),
  });
  // Trim to what the agent needs; the full report hash is what goes on-chain.
  console.log(
    JSON.stringify(
      {
        success: true,
        verdict: r.verdict,
        action: r.action,
        riskScore: r.riskScore,
        token: r.token,
        findings: r.findings,
        signals: r.signals,
        reportId: r.id,
        reportHash: r.reportHash,
        logTx: r.logTx
          ? { to: r.logTx.to, inputData: r.logTx.data, expiresAt: r.logTx.expiresAt, bawPreview: r.logTx.bawPreview }
          : null,
        disclaimer: r.disclaimer,
      },
      null,
      2,
    ),
  );
} else if (cmd === "reputation") {
  if (!isAddr(args.agent)) fail("--agent must be a 0x wallet address");
  const r = await call(`/v1/reputation/${args.agent}`, undefined, {});
  console.log(JSON.stringify({ success: true, ...r }, null, 2));
} else {
  fail("usage: safu.mjs check --token <0x..> [--agent <0x..>] [policy flags] | safu.mjs reputation --agent <0x..>");
}
