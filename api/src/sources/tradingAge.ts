/**
 * Token age from its trading history: the first candle in Binance Web3's k-line data, the same
 * source Binance's `query-token-info` skill uses. Free, needs no key, and works on BNB Chain,
 * where Etherscan's free tier doesn't. "First traded" is what matters for scams anyway: rugs are
 * usually promoted within hours of their first trade.
 */
const KLINE_URL = "https://dquery.sintral.io/u-kline/v1/k-line/candles";
const MAX = 500;

type Candle = [number, number, number, number, number, number, number]; // [o,h,l,c,vol,tsMs,count]

async function candles(token: string, interval: "1h" | "1d"): Promise<Candle[] | null> {
  const url = `${KLINE_URL}?platform=bsc&address=${token}&interval=${interval}&limit=${MAX}`;
  const res = await fetch(url, {
    headers: { "Accept-Encoding": "identity", "User-Agent": "agent-safu/0.1" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return null;
  const json: any = await res.json().catch(() => null);
  if (!json || json.status?.error_code !== "0") return null;
  return Array.isArray(json.data) ? (json.data as Candle[]) : null;
}

/**
 * Hours since the token's first trade, from the most recent 500 hourly candles (~20 days) and,
 * if those are all full, 500 daily candles (~16 months). Beyond that, a lower bound is returned.
 * Returns null when there's no trading history or the lookup fails.
 */
export async function fetchTradingAgeHours(token: string, now = Date.now()): Promise<number | null> {
  try {
    const hourly = await candles(token, "1h");
    if (!hourly || hourly.length === 0) return null;
    let first = hourly[0][5];
    if (hourly.length >= MAX) {
      const daily = await candles(token, "1d");
      if (daily && daily.length > 0) first = Math.min(first, daily[0][5]);
    }
    return Math.max(0, (now - first) / 3_600_000);
  } catch {
    return null;
  }
}
