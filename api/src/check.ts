import { randomUUID } from "node:crypto";
import type { Address } from "viem";
import { findImpersonated, findKnownByAddress } from "./knownTokens.js";
import { fetchBinanceAudit, type BinanceAudit } from "./sources/binanceAudit.js";
import { fetchGoPlusAudit } from "./sources/goplus.js";
import { fetchContractAgeHours, fetchTokenMeta } from "./sources/onchain.js";
import { fetchTradingAgeHours } from "./sources/tradingAge.js";
import { buildLogTx, hashReport } from "./signer.js";
import { DEFAULT_POLICY, VERDICT_CODE, decide, type Policy } from "./verdict.js";

const ACTION = {
  GREEN: "PROCEED",
  YELLOW: "ASK_OWNER",
  RED: "REFUSE",
} as const;

export async function checkToken(p: { token: Address; agent?: Address; policy?: Partial<Policy> }) {
  const policy = { ...DEFAULT_POLICY, ...p.policy };
  const known = findKnownByAddress(p.token);

  const meta = await fetchTokenMeta(p.token);
  const [audit, ageHours] =
    meta.isContract && !known
      ? await Promise.all([fetchAudit(p.token), fetchAgeHours(p.token)])
      : [{ available: false as const, reason: known ? "known token" : "not a contract" }, null];

  const impersonates = meta.isContract ? findImpersonated(p.token, meta.symbol, meta.name) : undefined;
  const result = decide({ meta, known, impersonates, audit, ageHours, policy });

  const report = {
    id: randomUUID(),
    checkedAt: new Date().toISOString(),
    chainId: 56,
    token: { address: p.token, symbol: meta.symbol ?? null, name: meta.name ?? null },
    agent: p.agent ?? null,
    verdict: result.verdict,
    action: ACTION[result.verdict],
    riskScore: result.riskScore,
    findings: result.findings,
    signals: {
      buyTaxPct: audit.available ? audit.buyTax : null,
      sellTaxPct: audit.available ? audit.sellTax : null,
      verified: audit.available ? audit.isVerified : null,
      auditSource: audit.available ? audit.source : null,
      auditRiskLevel: audit.available ? audit.riskLevel : null,
      contractAgeHours: ageHours === null ? null : Math.round(ageHours * 10) / 10,
    },
    policy,
    disclaimer: "SAFU flags known scam patterns. It is not investment advice and cannot guarantee a token is safe.",
  };

  const reportHash = hashReport(report);
  const logTx = p.agent
    ? await buildLogTx({
        agent: p.agent,
        token: p.token,
        verdictCode: VERDICT_CODE[result.verdict],
        riskScore: result.riskScore,
        reportHash,
      })
    : undefined;

  return { ...report, reportHash, logTx: logTx ?? null };
}

const AUDIT_TTL_MS = 5 * 60_000;
const auditCache = new Map<string, { at: number; audit: BinanceAudit }>();

/**
 * Binance's own audit is preferred; GoPlus covers networks where Binance is unreachable
 * or tokens Binance has no data for. Both run at once so a blocked Binance costs no extra time.
 * Successful results are cached for 5 minutes.
 */
async function fetchAudit(token: Address): Promise<BinanceAudit> {
  const key = token.toLowerCase();
  const hit = auditCache.get(key);
  if (hit && Date.now() - hit.at < AUDIT_TTL_MS) return hit.audit;

  const [binance, goplus] = await Promise.all([fetchBinanceAudit(token), fetchGoPlusAudit(token)]);
  const audit: BinanceAudit = binance.available
    ? binance
    : goplus.available
      ? goplus
      : { available: false, reason: `${binance.reason}; ${goplus.reason}` };
  if (audit.available) auditCache.set(key, { at: Date.now(), audit });
  return audit;
}

/** Contract creation time from Etherscan if a paid key is configured, else first-trade time. */
async function fetchAgeHours(token: Address): Promise<number | null> {
  return (await fetchContractAgeHours(token)) ?? (await fetchTradingAgeHours(token));
}
