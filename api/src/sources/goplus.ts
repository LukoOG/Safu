import type { AuditRiskDetail, BinanceAudit } from "./binanceAudit.js";

/**
 * GoPlus token security API: free, no key. Fallback for when the Binance audit
 * can't be reached (e.g. networks where Binance domains are blocked). Mapped into
 * the same shape as the Binance audit so the verdict engine doesn't care which ran.
 */
const FLAGS: { key: string; title: string; description: string; riskType: "RISK" | "CAUTION" }[] = [
  { key: "is_honeypot", title: "Honeypot Risk Found", description: "Can be bought but not sold.", riskType: "RISK" },
  { key: "cannot_sell_all", title: "Cannot Sell All", description: "Holders cannot sell their full balance.", riskType: "RISK" },
  { key: "owner_change_balance", title: "Owner Can Change Balances", description: "The owner can edit anyone's balance.", riskType: "RISK" },
  { key: "hidden_owner", title: "Hidden Owner", description: "The contract keeps owner powers after appearing to renounce them.", riskType: "RISK" },
  { key: "honeypot_with_same_creator", title: "Creator Made Honeypots Before", description: "The deployer has launched honeypot tokens before.", riskType: "RISK" },
  { key: "selfdestruct", title: "Self-Destruct", description: "The contract can destroy itself.", riskType: "RISK" },
  { key: "is_blacklisted", title: "Blacklist Function", description: "The owner can block addresses from trading.", riskType: "CAUTION" },
  { key: "transfer_pausable", title: "Trading Can Be Paused", description: "The owner can freeze all transfers.", riskType: "CAUTION" },
  { key: "slippage_modifiable", title: "Tax Can Be Changed", description: "The owner can raise buy/sell tax at any time.", riskType: "CAUTION" },
];

const pct = (v: unknown) => (v === undefined || v === null || v === "" ? null : Math.round(Number(v) * 10000) / 100);

export async function fetchGoPlusAudit(contractAddress: string): Promise<BinanceAudit> {
  try {
    const url = `https://api.gopluslabs.io/api/v1/token_security/56?contract_addresses=${contractAddress}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { available: false, reason: `GoPlus HTTP ${res.status}` };
    const json: any = await res.json();
    const r = json?.result?.[contractAddress.toLowerCase()];
    if (json?.code !== 1 || !r) return { available: false, reason: "no GoPlus data for this token" };

    const hits: (AuditRiskDetail & { category: string })[] = FLAGS.filter((f) => r[f.key] === "1").map((f) => ({
      category: "GOPLUS",
      title: f.title,
      description: f.description,
      isHit: true,
      riskType: f.riskType,
    }));
    const risks = hits.filter((h) => h.riskType === "RISK").length;
    const cautions = hits.length - risks;
    const riskLevel = risks >= 2 ? 5 : risks === 1 ? 4 : cautions >= 3 ? 3 : cautions >= 1 ? 2 : 1;

    return {
      available: true,
      source: "goplus",
      riskLevel,
      riskLevelEnum: riskLevel >= 4 ? "HIGH" : riskLevel >= 2 ? "MEDIUM" : "LOW",
      buyTax: pct(r.buy_tax),
      sellTax: pct(r.sell_tax),
      isVerified: r.is_open_source === undefined ? null : r.is_open_source === "1",
      hits,
    };
  } catch (err) {
    return { available: false, reason: `GoPlus unreachable: ${(err as Error).message}` };
  }
}
