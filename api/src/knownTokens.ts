import { getAddress, type Address } from "viem";

/**
 * Canonical BNB Chain (chainId 56) addresses for widely used tokens.
 * Used two ways:
 *  1. A token on this list skips the scam checks (it's the real thing).
 *  2. A token whose symbol or name matches an entry here but whose address
 *     differs is a copycat and gets blocked ("check the address, not the name").
 */
export const KNOWN_TOKENS: { symbol: string; name: string; address: Address; aliases?: string[] }[] = [
  { symbol: "USDT", name: "Tether USD", address: "0x55d398326f99059fF775485246999027B3197955", aliases: ["TETHER"] },
  { symbol: "USDC", name: "USD Coin", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" },
  { symbol: "FDUSD", name: "First Digital USD", address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409" },
  { symbol: "BUSD", name: "Binance USD", address: "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56" },
  { symbol: "DAI", name: "Dai Token", address: "0x1AF3F329e8BE154074D8769D1FFa4eE058B1DBc3" },
  { symbol: "WBNB", name: "Wrapped BNB", address: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", aliases: ["BNB"] },
  { symbol: "BTCB", name: "Bitcoin BEP2", address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", aliases: ["BTC", "WBTC"] },
  { symbol: "ETH", name: "Ethereum Token", address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8", aliases: ["WETH"] },
  { symbol: "CAKE", name: "PancakeSwap Token", address: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82" },
  { symbol: "XRP", name: "XRP Token", address: "0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE" },
  { symbol: "DOGE", name: "Dogecoin", address: "0xbA2aE424d960c26247Dd6c32edC70B295c744C43" },
  { symbol: "ADA", name: "Cardano Token", address: "0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47" },
  { symbol: "LINK", name: "ChainLink Token", address: "0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD" },
  { symbol: "TWT", name: "Trust Wallet", address: "0x4B0F1812e5Df2A09796481Ff14017e6005508003" },
];

const byAddress = new Map(KNOWN_TOKENS.map((t) => [t.address.toLowerCase(), t]));

export function findKnownByAddress(address: string) {
  return byAddress.get(address.toLowerCase());
}

/** Fold look-alike characters scammers use ("USDТ" with a Cyrillic Т, "U$DT", "USDT0") to plain ASCII. */
export function normalizeTicker(s: string): string {
  const confusables: Record<string, string> = {
    "а": "A", "в": "B", "е": "E", "к": "K", "м": "M", "н": "H", "о": "O", "р": "P", "с": "C", "т": "T", "у": "Y", "х": "X",
    "$": "S", "0": "O", "1": "I", "₮": "T", "Ⓣ": "T",
  };
  return [...s.normalize("NFKC")]
    .map((ch) => confusables[ch.toLowerCase()] ?? ch)
    .join("")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

/**
 * If `symbol`/`name` impersonates a known token while living at a different address,
 * return the token it impersonates.
 */
export function findImpersonated(address: string, symbol?: string, name?: string) {
  if (findKnownByAddress(address)) return undefined;
  const sym = symbol ? normalizeTicker(symbol) : "";
  const nm = name ? normalizeTicker(name) : "";
  for (const t of KNOWN_TOKENS) {
    const tickers = [t.symbol, ...(t.aliases ?? [])].map(normalizeTicker);
    if (sym && tickers.includes(sym)) return t;
    if (nm && nm === normalizeTicker(t.name)) return t;
  }
  return undefined;
}

export function checksum(address: string): Address {
  return getAddress(address);
}
