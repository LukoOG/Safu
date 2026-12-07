import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { getAddress, isAddress, type Address } from "viem";
import { z } from "zod";
import { checkToken } from "./check.js";
import { config } from "./config.js";
import { bscClient } from "./sources/onchain.js";
import { registryAbi, signerAddress } from "./signer.js";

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

const BADGES = ["None", "Rookie", "Careful Trader", "Guardian"] as const;

/** Public reputation of an agent wallet, read straight from SafuRegistry. */
app.get("/v1/reputation/:agent", async (c) => {
  const agent = address.safeParse(c.req.param("agent"));
  if (!agent.success) return c.json({ error: "not a valid 0x address" }, 400);
  if (!config.registryAddress) return c.json({ error: "registry not deployed yet" }, 503);
  let stats, badge;
  try {
    [stats, badge] = await bscClient.readContract({
      address: config.registryAddress,
      abi: registryAbi,
      functionName: "getReputation",
      args: [agent.data],
    });
  } catch (err) {
    console.error(err);
    return c.json({ error: "could not read SafuRegistry on BNB Chain" }, 502);
  }
  return c.json({
    agent: agent.data,
    badge: BADGES[badge] ?? "None",
    checks: stats.checks,
    uniqueTokens: stats.uniqueTokens,
    green: stats.green,
    yellow: stats.yellow,
    scamsFlagged: stats.red,
    firstCheckAt: stats.firstCheckAt ? new Date(Number(stats.firstCheckAt) * 1000).toISOString() : null,
    lastCheckAt: stats.lastCheckAt ? new Date(Number(stats.lastCheckAt) * 1000).toISOString() : null,
  });
});

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`SAFU API listening on http://localhost:${info.port}`);
});
