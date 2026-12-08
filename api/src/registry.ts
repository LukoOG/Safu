import { createPublicClient, erc20Abi, http, parseAbiItem, type Address, type Hex } from "viem";
import { config } from "./config.js";
import { namesOf } from "./names.js";
import { registryAbi } from "./signer.js";
import { bscClient } from "./sources/onchain.js";

/** Client for the chain SafuRegistry lives on (BSC in production, a Hardhat node in local demos). */
export const registryClient = createPublicClient({ transport: http(config.registryRpcUrl) });

const checkLoggedEvent = parseAbiItem(
  "event CheckLogged(address indexed agent, address indexed token, uint8 verdict, uint8 riskScore, bytes32 reportHash)",
);

const VERDICTS = ["GREEN", "YELLOW", "RED"] as const;
export const BADGES = ["None", "Rookie", "Careful Trader", "Guardian"] as const;

export type CheckEvent = {
  agent: Address;
  token: Address;
  verdict: (typeof VERDICTS)[number];
  riskScore: number;
  reportHash: Hex;
  txHash: Hex;
  blockNumber: bigint;
  timestamp: number | null;
};

// ---------------------------------------------------------------------------
// Event indexer: keeps every CheckLogged event in memory, scanning new blocks
// at most every few seconds. Fine for hackathon scale (thousands of checks).
// ---------------------------------------------------------------------------

const CHUNK = 5_000n;
const REFRESH_MS = 5_000;
const events: CheckEvent[] = [];
let nextBlock = config.registryDeployBlock;
let lastSync = 0;
let syncing: Promise<void> | null = null;
const blockTimes = new Map<bigint, number>();

async function blockTime(blockNumber: bigint): Promise<number | null> {
  const cached = blockTimes.get(blockNumber);
  if (cached !== undefined) return cached;
  try {
    const block = await registryClient.getBlock({ blockNumber });
    const ts = Number(block.timestamp);
    blockTimes.set(blockNumber, ts);
    return ts;
  } catch {
    return null;
  }
}

async function sync() {
  if (!config.registryAddress) return;
  const head = await registryClient.getBlockNumber();
  while (nextBlock <= head) {
    const to = nextBlock + CHUNK - 1n > head ? head : nextBlock + CHUNK - 1n;
    const logs = await registryClient.getLogs({
      address: config.registryAddress,
      event: checkLoggedEvent,
      fromBlock: nextBlock,
      toBlock: to,
    });
    for (const log of logs) {
      events.push({
        agent: log.args.agent!,
        token: log.args.token!,
        verdict: VERDICTS[log.args.verdict!] ?? "RED",
        riskScore: log.args.riskScore!,
        reportHash: log.args.reportHash!,
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
        timestamp: await blockTime(log.blockNumber),
      });
    }
    nextBlock = to + 1n;
  }
  lastSync = Date.now();
}

export async function getEvents(): Promise<CheckEvent[]> {
  if (Date.now() - lastSync > REFRESH_MS) {
    syncing ??= sync().finally(() => (syncing = null));
    await syncing;
  }
  return events;
}

// ---------------------------------------------------------------------------
// Token labels (symbol) for display, cached forever: symbols don't change.
// ---------------------------------------------------------------------------

const symbols = new Map<string, string | null>();
async function symbolOf(token: Address): Promise<string | null> {
  const key = token.toLowerCase();
  if (symbols.has(key)) return symbols.get(key)!;
  let symbol: string | null = null;
  try {
    symbol = await bscClient.readContract({ address: token, abi: erc20Abi, functionName: "symbol" });
  } catch {
    symbol = null;
  }
  symbols.set(key, symbol);
  return symbol;
}

async function present(list: CheckEvent[]) {
  const names = await namesOf(list.map((e) => e.agent));
  const syms = await Promise.all(list.map((e) => symbolOf(e.token)));
  return list.map((e, i) => ({
    agent: e.agent,
    agentName: names.get(e.agent.toLowerCase()) ?? null,
    token: e.token,
    tokenSymbol: syms[i],
    verdict: e.verdict,
    riskScore: e.riskScore,
    txHash: e.txHash,
    blockNumber: Number(e.blockNumber),
    at: e.timestamp ? new Date(e.timestamp * 1000).toISOString() : null,
  }));
}

// ---------------------------------------------------------------------------
// Aggregation. Mirrors SafuRegistry's counting rules so the leaderboard
// matches what getReputation returns on-chain.
// ---------------------------------------------------------------------------

type Agg = { agent: Address; checks: number; tokens: Set<string>; redTokens: Set<string>; green: number; yellow: number; last: number };

function badgeFor(uniqueTokens: number, red: number, checks: number): (typeof BADGES)[number] {
  if (uniqueTokens >= 50 && red >= 5) return "Guardian";
  if (uniqueTokens >= 10 && red >= 1) return "Careful Trader";
  if (checks >= 1) return "Rookie";
  return "None";
}

function aggregate(list: CheckEvent[]) {
  const byAgent = new Map<string, Agg>();
  for (const e of list) {
    const key = e.agent.toLowerCase();
    let a = byAgent.get(key);
    if (!a) byAgent.set(key, (a = { agent: e.agent, checks: 0, tokens: new Set(), redTokens: new Set(), green: 0, yellow: 0, last: 0 }));
    a.checks++;
    a.tokens.add(e.token.toLowerCase());
    if (e.verdict === "GREEN") a.green++;
    else if (e.verdict === "YELLOW") a.yellow++;
    else a.redTokens.add(e.token.toLowerCase());
    a.last = Math.max(a.last, e.timestamp ?? 0);
  }
  return [...byAgent.values()];
}

export async function leaderboard(limit = 50) {
  const aggs = aggregate(await getEvents())
    .map((a) => ({
      agent: a.agent,
      badge: badgeFor(a.tokens.size, a.redTokens.size, a.checks),
      checks: a.checks,
      uniqueTokens: a.tokens.size,
      scamsFlagged: a.redTokens.size,
      green: a.green,
      yellow: a.yellow,
      lastCheckAt: a.last ? new Date(a.last * 1000).toISOString() : null,
    }))
    .sort(
      (x, y) =>
        BADGES.indexOf(y.badge) - BADGES.indexOf(x.badge) ||
        y.scamsFlagged - x.scamsFlagged ||
        y.uniqueTokens - x.uniqueTokens ||
        y.checks - x.checks,
    )
    .slice(0, limit);
  const names = await namesOf(aggs.map((a) => a.agent));
  return aggs.map((a, i) => ({ rank: i + 1, ...a, agentName: names.get(a.agent.toLowerCase()) ?? null }));
}

export async function stats() {
  const list = await getEvents();
  const aggs = aggregate(list);
  return {
    checks: list.length,
    agents: aggs.length,
    scamsFlagged: aggs.reduce((n, a) => n + a.redTokens.size, 0),
    tokensChecked: new Set(list.map((e) => e.token.toLowerCase())).size,
  };
}

export async function recentChecks(limit = 20, agent?: Address) {
  const list = (await getEvents()).filter((e) => !agent || e.agent.toLowerCase() === agent.toLowerCase());
  return present(list.slice(-limit).reverse());
}

/** On-chain reputation, straight from the contract (source of truth). */
export async function reputationOf(agent: Address) {
  if (!config.registryAddress) throw new Error("registry not deployed yet");
  const [s, badge] = await registryClient.readContract({
    address: config.registryAddress,
    abi: registryAbi,
    functionName: "getReputation",
    args: [agent],
  });
  return {
    badge: BADGES[badge] ?? "None",
    checks: s.checks,
    uniqueTokens: s.uniqueTokens,
    green: s.green,
    yellow: s.yellow,
    scamsFlagged: s.red,
    firstCheckAt: s.firstCheckAt ? new Date(Number(s.firstCheckAt) * 1000).toISOString() : null,
    lastCheckAt: s.lastCheckAt ? new Date(Number(s.lastCheckAt) * 1000).toISOString() : null,
  };
}
