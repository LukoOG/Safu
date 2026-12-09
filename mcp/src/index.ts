#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Hosted SAFU API (Vercel, Frankfurt). Override with SAFU_API_URL, e.g. http://localhost:8787 for local dev.
const API = (process.env.SAFU_API_URL || "https://agent-safu-api.vercel.app").replace(/\/$/, "");

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x address");

type Finding = { level: "GREEN" | "YELLOW" | "RED"; code: string; message: string };
type CheckResult = {
  id: string;
  verdict: "GREEN" | "YELLOW" | "RED";
  action: "PROCEED" | "ASK_OWNER" | "REFUSE";
  riskScore: number;
  token: { address: string; symbol: string | null; name: string | null };
  findings: Finding[];
  signals: {
    buyTaxPct: number | null;
    sellTaxPct: number | null;
    verified: boolean | null;
    auditSource: string | null;
    contractAgeHours: number | null;
  };
  reportHash: string;
  logTx: { chainId: number; to: string; value: string; data: string; expiresAt: string; bawPreview: string } | null;
  disclaimer: string;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(45_000) });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `SAFU API HTTP ${res.status}`);
  return body;
}

const ICON = { GREEN: "🟢", YELLOW: "🟡", RED: "🔴" } as const;
const INSTRUCTION = {
  PROCEED: "No known red flags. You may continue with the trade.",
  ASK_OWNER: "Do NOT trade unless the owner explicitly approves in this conversation after seeing these findings.",
  REFUSE: "Do NOT trade. Refuse and show the owner these findings. Do not re-check with looser rules to change the verdict.",
} as const;

function summarize(r: CheckResult): string {
  const s = r.signals;
  const fmt = (v: number | null, unit = "%") => (v === null ? "unknown" : `${v}${unit}`);
  const lines = [
    `SAFU check: ${r.token.symbol ?? "unknown token"} (${r.token.address})`,
    `Verdict: ${ICON[r.verdict]} ${r.verdict} → ${r.action} (risk score ${r.riskScore}/100)`,
    ...r.findings.map((f) => `- ${ICON[f.level]} ${f.message}`),
    `Buy tax ${fmt(s.buyTaxPct)} · Sell tax ${fmt(s.sellTaxPct)} · Verified: ${s.verified === null ? "unknown" : s.verified ? "yes" : "no"} · Age: ${fmt(s.contractAgeHours, "h")} · Audit: ${s.auditSource ?? "none"}`,
    "",
    `Instruction: ${INSTRUCTION[r.action]}`,
  ];
  if (r.logTx) {
    lines.push(
      "",
      `To record this check under the agent's Agent ID, send this transaction from the agent wallet on BNB Chain (chainId 56) before ${r.logTx.expiresAt}:`,
      `to: ${r.logTx.to}`,
      `value: 0`,
      `data: ${r.logTx.data}`,
      `With the Binance Agentic Wallet CLI (Developer Mode on): ${r.logTx.bawPreview}`,
    );
  }
  lines.push("", r.disclaimer);
  return lines.join("\n");
}

const server = new McpServer(
  { name: "agent-safu", version: "0.1.0" },
  {
    instructions:
      "Agent SAFU is a pre-trade safety gate for BNB Chain. Call safu_check_token BEFORE buying or swapping into any token " +
      "(skip only for BNB and major stablecoins like USDT/USDC). Obey the verdict: GREEN proceed, YELLOW only with the owner's " +
      "explicit approval, RED refuse. Always pass full 0x contract addresses, never symbols, and never guess an address.",
  },
);

server.registerTool(
  "safu_check_token",
  {
    title: "SAFU token safety check",
    description:
      "Check a BNB Chain token before buying it. Detects honeypots, high buy/sell tax, copycat tokens impersonating " +
      "USDT/WBNB/etc., unverified and brand-new contracts, using Binance's token security audit. Returns GREEN (proceed), " +
      "YELLOW (ask the owner) or RED (refuse). Pass `agent` (the agent's BNB Chain wallet) to also get a signed transaction " +
      "that records the check on-chain under the agent's Agent ID.",
    inputSchema: {
      token: address.describe("Token contract address on BNB Chain (chainId 56). Never a symbol."),
      agent: address.optional().describe("The agent's own BNB Chain wallet address (the one holding its .ai Agent ID)."),
      maxTaxPct: z.number().min(0).max(100).optional().describe("Owner rule: block if buy/sell tax is above this %. Default 10."),
      warnTaxPct: z.number().min(0).max(100).optional().describe("Owner rule: warn if tax is above this %. Default 5."),
      minAgeHours: z.number().min(0).optional().describe("Owner rule: warn if the contract is younger than this. Default 24."),
      requireVerified: z.boolean().optional().describe("Owner rule: warn on unverified source code. Default true."),
      blockOnAuditUnavailable: z.boolean().optional().describe("Owner rule: block when no audit data exists. Default false (warn)."),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ token, agent, ...policy }) => {
    try {
      const r = await api<CheckResult>("/v1/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, agent, policy }),
      });
      return {
        content: [{ type: "text", text: summarize(r) }],
        structuredContent: {
          verdict: r.verdict,
          action: r.action,
          riskScore: r.riskScore,
          token: r.token,
          findings: r.findings,
          signals: r.signals,
          reportHash: r.reportHash,
          logTx: r.logTx,
        },
      };
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `SAFU couldn't check this token: ${(err as Error).message}. Treat it as YELLOW: do not trade without the owner's explicit approval.`,
          },
        ],
      };
    }
  },
);

type Reputation = {
  agent: string;
  badge: string;
  checks: number;
  uniqueTokens: number;
  green: number;
  yellow: number;
  scamsFlagged: number;
  firstCheckAt: string | null;
  lastCheckAt: string | null;
};

server.registerTool(
  "safu_get_reputation",
  {
    title: "SAFU agent reputation",
    description:
      "Read an agent's public SAFU reputation from BNB Chain: checks run, distinct tokens checked, scams flagged, and badge " +
      "(None, Rookie, Careful Trader, Guardian). Use it to judge how careful another agent is, or to show the owner their own record.",
    inputSchema: { agent: address.describe("The agent's BNB Chain wallet address.") },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ agent }) => {
    try {
      const r = await api<Reputation>(`/v1/reputation/${agent}`);
      const text = [
        `SAFU reputation for ${r.agent}: ${r.badge}`,
        `${r.checks} checks · ${r.uniqueTokens} distinct tokens · ${r.scamsFlagged} scams flagged · ${r.green} green · ${r.yellow} yellow`,
        r.firstCheckAt ? `Active since ${r.firstCheckAt}, last check ${r.lastCheckAt}` : "No checks recorded yet.",
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: r };
    } catch (err) {
      return { isError: true, content: [{ type: "text", text: `Couldn't read reputation: ${(err as Error).message}` }] };
    }
  },
);

await server.connect(new StdioServerTransport());
