import type { BinanceAudit } from "./sources/binanceAudit.js";
import type { TokenMeta } from "./sources/onchain.js";

export type Verdict = "GREEN" | "YELLOW" | "RED";
export const VERDICT_CODE: Record<Verdict, number> = { GREEN: 0, YELLOW: 1, RED: 2 };

/** Owner-set rules. Agents may pass their own; anything left out uses these defaults. */
export type Policy = {
  maxTaxPct: number; // above this buy/sell tax → RED
  warnTaxPct: number; // above this → YELLOW
  minAgeHours: number; // younger contracts → YELLOW
  requireVerified: boolean; // unverified source → YELLOW
  blockOnAuditUnavailable: boolean; // no audit data → RED instead of YELLOW
};

export const DEFAULT_POLICY: Policy = {
  maxTaxPct: 10,
  warnTaxPct: 5,
  minAgeHours: 24,
  requireVerified: true,
  blockOnAuditUnavailable: false,
};

export type Finding = { level: Verdict; code: string; message: string };

export type VerdictInput = {
  meta: TokenMeta;
  known?: { symbol: string; address: string };
  impersonates?: { symbol: string; address: string };
  audit: BinanceAudit;
  ageHours: number | null;
  policy: Policy;
};

export type VerdictResult = { verdict: Verdict; riskScore: number; findings: Finding[] };

const HONEYPOT = /honeypot|cannot sell|can't sell|unable to sell/i;

export function decide(input: VerdictInput): VerdictResult {
  const { meta, known, impersonates, audit, ageHours, policy } = input;
  const findings: Finding[] = [];
  const add = (level: Verdict, code: string, message: string) => findings.push({ level, code, message });

  if (!meta.isContract) {
    add("RED", "NOT_A_CONTRACT", "There is no token contract at this address.");
    return finish(findings);
  }

  if (known) {
    add("GREEN", "KNOWN_TOKEN", `This is the canonical ${known.symbol} contract on BNB Chain.`);
    return finish(findings);
  }

  if (impersonates) {
    add(
      "RED",
      "COPYCAT",
      `Calls itself "${meta.symbol ?? meta.name}" but the real ${impersonates.symbol} lives at ${impersonates.address}. This is an impostor.`,
    );
  }

  if (!audit.available) {
    add(
      policy.blockOnAuditUnavailable ? "RED" : "YELLOW",
      "AUDIT_UNAVAILABLE",
      `No security audit data for this token (${audit.reason}).`,
    );
  } else {
    const before = findings.length;
    for (const hit of audit.hits) {
      if (HONEYPOT.test(hit.title) || HONEYPOT.test(hit.description)) {
        add("RED", "HONEYPOT", `${hit.title}: you may be able to buy but never sell.`);
      } else if (hit.riskType === "RISK") {
        add("RED", `AUDIT_RISK`, `${hit.title}. ${hit.description}`.trim());
      } else {
        add("YELLOW", `AUDIT_CAUTION`, `${hit.title}. ${hit.description}`.trim());
      }
    }
    // The overall level only adds a finding when no specific risk item already explains it.
    const explained = findings.length > before;
    if (explained) {
      // already covered by the specific findings above
    } else if (audit.riskLevel >= 4) add("RED", "AUDIT_HIGH_RISK", `${auditName(audit.source)} rates this token high risk (level ${audit.riskLevel}/5).`);
    else if (audit.riskLevel >= 2) add("YELLOW", "AUDIT_MEDIUM_RISK", `${auditName(audit.source)} rates this token medium risk (level ${audit.riskLevel}/5).`);

    for (const [side, tax] of [["Buy", audit.buyTax], ["Sell", audit.sellTax]] as const) {
      if (tax === null) continue;
      if (tax > policy.maxTaxPct) add("RED", `HIGH_${side.toUpperCase()}_TAX`, `${side} tax is ${tax}%, above your ${policy.maxTaxPct}% limit.`);
      else if (tax > policy.warnTaxPct) add("YELLOW", `${side.toUpperCase()}_TAX`, `${side} tax is ${tax}%.`);
    }

    if (audit.isVerified === false && policy.requireVerified) {
      add("YELLOW", "UNVERIFIED", "Contract source code is not verified, so nobody can read what it does.");
    }
  }

  if (ageHours !== null && ageHours < policy.minAgeHours) {
    const age = ageHours < 1 ? `${Math.round(ageHours * 60)} minutes` : `${Math.round(ageHours)} hours`;
    add("YELLOW", "NEW_TOKEN", `Contract is only ${age} old.`);
  }

  return finish(findings);
}

function finish(findings: Finding[]): VerdictResult {
  const reds = findings.filter((f) => f.level === "RED").length;
  const yellows = findings.filter((f) => f.level === "YELLOW").length;
  const verdict: Verdict = reds ? "RED" : yellows ? "YELLOW" : "GREEN";
  if (verdict === "GREEN" && findings.length === 0) {
    findings.push({ level: "GREEN", code: "NO_ISSUES", message: "No red flags found. Still not a guarantee: do your own research." });
  }
  // 0-100: rough, monotonic, and only used for display + the on-chain log.
  const riskScore = Math.min(100, reds * 40 + yellows * 15 + (verdict === "RED" ? 20 : 0));
  return { verdict, riskScore, findings };
}

const auditName = (source: "binance" | "goplus") => (source === "binance" ? "Binance security audit" : "GoPlus security audit");
