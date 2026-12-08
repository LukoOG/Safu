import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { getAddress, isAddress, type Address } from "viem";
import { z } from "zod";
import { checkToken } from "./check.js";
import { config } from "./config.js";
import { nameOf, resolveAgent } from "./names.js";
import { leaderboard, recentChecks, reputationOf, stats } from "./registry.js";
import { signerAddress } from "./signer.js";

const app = new Hono();
app.use("*", cors());

const address = z.string().refine(isAddress, "not a valid 0x address").transform((a) => getAddress(a) as Address);

const CheckBody = z.object({
  token: address,
  agent: address.optional(),
  policy: z
    .object({
      maxTaxPct: z.number().min(0).max(100),
      warnTaxPct: z.number().min(0).max(100),
      minAgeHours: z.number().min(0),
      requireVerified: z.boolean(),
      blockOnAuditUnavailable: z.boolean(),
    })
    .partial()
    .optional(),
});

app.get("/health", (c) =>
  c.json({ ok: true, signer: signerAddress ?? null, registry: config.registryAddress ?? null }),
);

/** Check a token before buying. Pass `agent` (the agent wallet) to get a signed, ready-to-send log transaction. */
app.post("/v1/check", async (c) => {
  const parsed = CheckBody.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, 400);
  try {
    return c.json(await checkToken(parsed.data));
  } catch (err) {
    console.error(err);
    return c.json({ error: "check failed", detail: (err as Error).message }, 502);
  }
});

/** Accepts a 0x address or an Agent ID name ("alice" / "alice.ai"). */
async function agentParam(raw: string) {
  return resolveAgent(decodeURIComponent(raw));
}

/** Public reputation of an agent, read straight from SafuRegistry. Accepts 0x… or name.ai. */
app.get("/v1/reputation/:agent", async (c) => {
  const agent = await agentParam(c.req.param("agent"));
  if (!agent) return c.json({ error: "not a valid 0x address or claimed .ai name" }, 400);
  if (!config.registryAddress) return c.json({ error: "registry not deployed yet" }, 503);
  try {
    const [rep, agentName] = await Promise.all([reputationOf(agent), nameOf(agent)]);
    return c.json({ agent: getAddress(agent), agentName, ...rep });
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry" }, 502);
  }
});

/** Profile for the web app: on-chain reputation + recent checks. */
app.get("/v1/agents/:agent", async (c) => {
  const agent = await agentParam(c.req.param("agent"));
  if (!agent) return c.json({ error: "not a valid 0x address or claimed .ai name" }, 404);
  if (!config.registryAddress) return c.json({ error: "registry not deployed yet" }, 503);
  try {
    const [rep, agentName, checks] = await Promise.all([reputationOf(agent), nameOf(agent), recentChecks(50, agent)]);
    return c.json({ agent: getAddress(agent), agentName, ...rep, recentChecks: checks });
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry" }, 502);
  }
});

app.get("/v1/leaderboard", async (c) => {
  if (!config.registryAddress) return c.json({ error: "registry not deployed yet" }, 503);
  try {
    return c.json({ agents: await leaderboard(Math.min(Number(c.req.query("limit") ?? 50) || 50, 200)) });
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry events" }, 502);
  }
});

app.get("/v1/stats", async (c) => {
  if (!config.registryAddress) return c.json({ checks: 0, agents: 0, scamsFlagged: 0, tokensChecked: 0 });
  try {
    return c.json(await stats());
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry events" }, 502);
  }
});

app.get("/v1/checks/recent", async (c) => {
  if (!config.registryAddress) return c.json({ checks: [] });
  try {
    return c.json({ checks: await recentChecks(Math.min(Number(c.req.query("limit") ?? 20) || 20, 100)) });
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry events" }, 502);
  }
});

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`SAFU API listening on http://localhost:${info.port}`);
});
