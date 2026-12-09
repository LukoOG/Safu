import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTradingAgeHours } from "../src/sources/tradingAge.js";

const NOW = Date.UTC(2026, 11, 8, 12);
const HOUR = 3_600_000;
const candle = (ts: number) => [1, 1, 1, 1, 100, ts, 5];

function mockKline(byInterval: Record<string, unknown[]>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const interval = new URL(url).searchParams.get("interval")!;
      return new Response(JSON.stringify({ data: byInterval[interval] ?? [], status: { error_code: "0" } }));
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchTradingAgeHours", () => {
  it("dates a brand-new token from its first hourly candle", async () => {
    mockKline({ "1h": [candle(NOW - 3 * HOUR), candle(NOW - 2 * HOUR), candle(NOW - HOUR)] });
    expect(await fetchTradingAgeHours("0xabc", NOW)).toBe(3);
  });

  it("falls back to daily candles when hourly history is full", async () => {
    const hourly = Array.from({ length: 500 }, (_, i) => candle(NOW - (500 - i) * HOUR));
    mockKline({ "1h": hourly, "1d": [candle(NOW - 90 * 24 * HOUR)] });
    expect(await fetchTradingAgeHours("0xabc", NOW)).toBe(90 * 24);
  });

  it("returns null when the token has never traded", async () => {
    mockKline({ "1h": [] });
    expect(await fetchTradingAgeHours("0xabc", NOW)).toBeNull();
  });

  it("returns null on upstream errors instead of guessing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: { error_code: "500" } }))));
    expect(await fetchTradingAgeHours("0xabc", NOW)).toBeNull();
  });
});
