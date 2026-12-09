// Local API in `vite dev`, the hosted API in production builds. VITE_SAFU_API_URL overrides both.
export const API_URL = (
  import.meta.env.VITE_SAFU_API_URL ?? (import.meta.env.DEV ? "http://localhost:8787" : "https://agent-safu-api.vercel.app")
).replace(/\/$/, "");
export const EXPLORER_URL = (import.meta.env.VITE_EXPLORER_URL ?? "https://bscscan.com").replace(/\/$/, "");

export type Verdict = "GREEN" | "YELLOW" | "RED";
export type BadgeName = "None" | "Rookie" | "Careful Trader" | "Guardian";

export type Finding = { level: Verdict; code: string; message: string };

export type CheckResult = {
  id: string;
  verdict: Verdict;
  action: "PROCEED" | "ASK_OWNER" | "REFUSE";
  riskScore: number;
  token: { address: string; symbol: string | null; name: string | null };
  findings: Finding[];
  signals: {
    buyTaxPct: number | null;
    sellTaxPct: number | null;
    verified: boolean | null;
    auditSource: "binance" | "goplus" | null;
    contractAgeHours: number | null;
  };
  disclaimer: string;
};

export type LoggedCheck = {
  agent: string;
  agentName: string | null;
  token: string;
  tokenSymbol: string | null;
  verdict: Verdict;
  riskScore: number;
  txHash: string;
  blockNumber: number;
  at: string | null;
};

export type Reputation = {
  agent: string;
  agentName: string | null;
  badge: BadgeName;
  checks: number;
  uniqueTokens: number;
  green: number;
  yellow: number;
  scamsFlagged: number;
  firstCheckAt: string | null;
  lastCheckAt: string | null;
};

export type LeaderboardRow = Omit<Reputation, "firstCheckAt"> & { rank: number };

export type Stats = { checks: number; agents: number; scamsFlagged: number; tokensChecked: number };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  check: (token: string) =>
    request<CheckResult>("/v1/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    }),
  stats: () => request<Stats>("/v1/stats"),
  recent: (limit = 12) => request<{ checks: LoggedCheck[] }>(`/v1/checks/recent?limit=${limit}`).then((r) => r.checks),
  leaderboard: () => request<{ agents: LeaderboardRow[] }>("/v1/leaderboard").then((r) => r.agents),
  agent: (id: string) => request<Reputation & { recentChecks: LoggedCheck[] }>(`/v1/agents/${encodeURIComponent(id)}`),
};

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
