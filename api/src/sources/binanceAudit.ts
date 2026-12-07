import { randomUUID } from "node:crypto";

/** Binance Web3 token security audit (the API behind the `query-token-audit` skill). */
const AUDIT_URL = "https://web3.binance.com/bapi/defi/v1/public/wallet-direct/security/token/audit";

export type AuditRiskDetail = {
  title: string;
  description: string;
  isHit: boolean;
  riskType: "RISK" | "CAUTION" | string;
};

export type BinanceAudit =
  | {
      available: true;
      source: "binance" | "goplus";
      riskLevel: number; // 0-5
      riskLevelEnum: "LOW" | "MEDIUM" | "HIGH" | string;
      buyTax: number | null; // percent
      sellTax: number | null; // percent
      isVerified: boolean | null;
      hits: (AuditRiskDetail & { category: string })[];
    }
  | { available: false; reason: string };

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

export async function fetchBinanceAudit(contractAddress: string, chainId = "56"): Promise<BinanceAudit> {
  try {
    const res = await fetch(AUDIT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Encoding": "identity",
        source: "agent",
        "User-Agent": "agent-safu/0.1",
      },
      body: JSON.stringify({ binanceChainId: chainId, contractAddress, requestId: randomUUID() }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { available: false, reason: `audit HTTP ${res.status}` };
    const json: any = await res.json();
    const d = json?.data;
    // Per Binance's docs, results are only valid when both flags are true.
    if (!json?.success || !d?.hasResult || !d?.isSupported) {
      return { available: false, reason: "no audit data for this token" };
    }
    const hits = (d.riskItems ?? []).flatMap((item: any) =>
      (item.details ?? [])
        .filter((x: any) => x.isHit)
        .map((x: any) => ({ ...x, category: item.id as string })),
    );
    return {
      available: true,
      source: "binance",
      riskLevel: Number(d.riskLevel ?? 0),
      riskLevelEnum: d.riskLevelEnum,
      buyTax: num(d.extraInfo?.buyTax),
      sellTax: num(d.extraInfo?.sellTax),
      isVerified: d.extraInfo?.isVerified ?? null,
      hits,
    };
  } catch (err) {
    return { available: false, reason: `audit unreachable: ${(err as Error).message}` };
  }
}
