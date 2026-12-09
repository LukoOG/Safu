import { describe, expect, it } from "vitest";
import { findImpersonated, findKnownByAddress, KNOWN_TOKENS } from "../src/knownTokens.js";
import { parseBinanceAudit, type BinanceAudit } from "../src/sources/binanceAudit.js";
import { decide, DEFAULT_POLICY, type VerdictInput } from "../src/verdict.js";

const FAKE = "0x1111111111111111111111111111111111111111";
const cleanAudit: BinanceAudit = { available: true, source: "binance", riskLevel: 1, riskLevelEnum: "LOW", buyTax: 0, sellTax: 0, isVerified: true, hits: [] };

const input = (over: Partial<VerdictInput> = {}): VerdictInput => ({
  meta: { isContract: true, symbol: "MOONCAT", name: "Moon Cat" },
  audit: cleanAudit,
  ageHours: 24 * 30,
  policy: DEFAULT_POLICY,
  ...over,
});

describe("decide", () => {
  it("passes a clean, established token", () => {
    expect(decide(input()).verdict).toBe("GREEN");
  });

  it("blocks honeypots", () => {
    const audit: BinanceAudit = {
      ...cleanAudit,
      hits: [{ category: "CONTRACT_RISK", title: "Honeypot Risk Found", description: "Can be bought but not sold", isHit: true, riskType: "RISK" }],
    };
    const r = decide(input({ audit }));
    expect(r.verdict).toBe("RED");
    expect(r.findings.map((f) => f.code)).toContain("HONEYPOT");
  });

  it("blocks a 30% sell tax and warns on 7%", () => {
    expect(decide(input({ audit: { ...cleanAudit, sellTax: 30 } })).verdict).toBe("RED");
    expect(decide(input({ audit: { ...cleanAudit, sellTax: 7 } })).verdict).toBe("YELLOW");
  });

  it("respects the owner's own tax limit", () => {
    const policy = { ...DEFAULT_POLICY, maxTaxPct: 5, warnTaxPct: 2 };
    expect(decide(input({ audit: { ...cleanAudit, sellTax: 7 }, policy })).verdict).toBe("RED");
  });

  it("flags brand-new and unverified tokens as risky", () => {
    expect(decide(input({ ageHours: 2 })).verdict).toBe("YELLOW");
    expect(decide(input({ audit: { ...cleanAudit, isVerified: false } })).verdict).toBe("YELLOW");
  });

  it("asks the owner when the audit has no data, or blocks if policy says so", () => {
    const audit: BinanceAudit = { available: false, reason: "no audit data" };
    expect(decide(input({ audit })).verdict).toBe("YELLOW");
    expect(decide(input({ audit, policy: { ...DEFAULT_POLICY, blockOnAuditUnavailable: true } })).verdict).toBe("RED");
  });

  it("follows Binance's high risk level", () => {
    expect(decide(input({ audit: { ...cleanAudit, riskLevel: 5 } })).verdict).toBe("RED");
  });

  it("blocks copycats even when the audit looks clean", () => {
    const usdt = KNOWN_TOKENS[0];
    const r = decide(input({ meta: { isContract: true, symbol: "USDT", name: "Tether USD" }, impersonates: usdt }));
    expect(r.verdict).toBe("RED");
    expect(r.findings[0].code).toBe("COPYCAT");
  });

  it("blocks addresses with no contract", () => {
    expect(decide(input({ meta: { isContract: false } })).verdict).toBe("RED");
  });
});

describe("copycat detection", () => {
  it("recognises the real USDT by address, in any case", () => {
    expect(findKnownByAddress("0x55d398326f99059ff775485246999027b3197955")?.symbol).toBe("USDT");
    expect(findImpersonated("0x55d398326f99059ff775485246999027b3197955", "USDT")).toBeUndefined();
  });

  it("catches look-alike tickers at other addresses", () => {
    for (const fake of ["USDT", "usdt", "U$DT", "USDТ" /* Cyrillic Т */, "WBNB", "BNB"]) {
      expect(findImpersonated(FAKE, fake), fake).toBeDefined();
    }
    expect(findImpersonated(FAKE, "XYZ", "Tether USD")?.symbol).toBe("USDT");
  });

  it("leaves unrelated tokens alone", () => {
    expect(findImpersonated(FAKE, "MOONCAT", "Moon Cat")).toBeUndefined();
  });
});

describe("Binance audit parsing", () => {
  const response = (buyTax: string, sellTax: string) => ({
    success: true,
    data: { hasResult: true, isSupported: true, riskLevel: 1, riskLevelEnum: "LOW", extraInfo: { buyTax, sellTax, isVerified: true }, riskItems: [] },
  });

  it("reads tax as a fraction: 0.003 → 0.3%, 0.3 → 30%", () => {
    const a = parseBinanceAudit(response("0.003", "0.3"));
    expect(a.available && [a.buyTax, a.sellTax]).toEqual([0.3, 30]);
  });

  it("so a 30% sell tax is blocked", () => {
    const audit = parseBinanceAudit(response("0", "0.3"));
    expect(decide(input({ audit })).verdict).toBe("RED");
  });

  it("ignores results Binance marks unsupported", () => {
    expect(parseBinanceAudit({ success: true, data: { hasResult: true, isSupported: false } }).available).toBe(false);
  });
});
