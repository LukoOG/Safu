import { createPublicClient, erc20Abi, http, type Address } from "viem";
import { bsc } from "viem/chains";
import { config } from "../config.js";

export const bscClient = createPublicClient({ chain: bsc, transport: http(config.bscRpcUrl) });

export type TokenMeta = { isContract: boolean; symbol?: string; name?: string; decimals?: number };

export async function fetchTokenMeta(token: Address): Promise<TokenMeta> {
  const code = await bscClient.getCode({ address: token });
  if (!code || code === "0x") return { isContract: false };
  const [symbol, name, decimals] = await Promise.allSettled([
    bscClient.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }),
    bscClient.readContract({ address: token, abi: erc20Abi, functionName: "name" }),
    bscClient.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }),
  ]);
  return {
    isContract: true,
    symbol: symbol.status === "fulfilled" ? symbol.value : undefined,
    name: name.status === "fulfilled" ? name.value : undefined,
    decimals: decimals.status === "fulfilled" ? decimals.value : undefined,
  };
}

/**
 * Age of the token contract in hours, via the Etherscan v2 multichain API (covers BscScan).
 * Returns null when no API key is configured or the lookup fails: age is a soft signal.
 */
let etherscanUnsupported = false;

export async function fetchContractAgeHours(token: Address): Promise<number | null> {
  if (!config.etherscanApiKey || etherscanUnsupported) return null;
  try {
    const url = new URL("https://api.etherscan.io/v2/api");
    url.search = new URLSearchParams({
      chainid: "56",
      module: "contract",
      action: "getcontractcreation",
      contractaddresses: token,
      apikey: config.etherscanApiKey,
    }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    const json: any = await res.json();
    const entry = Array.isArray(json?.result) ? json.result[0] : undefined;
    if (!entry) {
      // Free Etherscan keys don't cover BNB Chain: stop asking and let the trading-age fallback run.
      if (typeof json?.result === "string" && /not supported for this chain/i.test(json.result)) etherscanUnsupported = true;
      console.warn(`contract age lookup failed: ${json?.message ?? "no message"} / ${typeof json?.result === "string" ? json.result : "no result"}`);
      return null;
    }
    let ts = entry.timestamp ? Number(entry.timestamp) : NaN;
    if (!Number.isFinite(ts) && entry.txHash) {
      const receipt = await bscClient.getTransactionReceipt({ hash: entry.txHash });
      const block = await bscClient.getBlock({ blockNumber: receipt.blockNumber });
      ts = Number(block.timestamp);
    }
    if (!Number.isFinite(ts)) return null;
    return (Date.now() / 1000 - ts) / 3600;
  } catch (err) {
    console.warn(`contract age lookup error: ${(err as Error).message}`);
    return null;
  }
}
