import { isAddress, parseAbi, zeroAddress, type Address } from "viem";
import { config } from "./config.js";
import { bscClient } from "./sources/onchain.js";

/**
 * Agent ID (.ai) names via the SPACE ID HandleRegistry on BNB Chain.
 * Handles are stored without the ".ai" suffix.
 */
const handleAbi = parseAbi([
  "function handleOf(address owner) view returns (string)",
  "function ownerOfHandle(string handle) view returns (address)",
]);

const TTL_MS = 10 * 60_000;
const nameCache = new Map<string, { at: number; name: string | null }>();

/** "alice.ai" for an address holding an Agent ID, else null. */
export async function nameOf(address: Address): Promise<string | null> {
  const key = address.toLowerCase();
  const hit = nameCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.name;
  let name: string | null = null;
  try {
    const handle = await bscClient.readContract({
      address: config.agentIdAddress,
      abi: handleAbi,
      functionName: "handleOf",
      args: [address],
    });
    name = handle ? `${handle}.ai` : null;
  } catch {
    name = null;
  }
  nameCache.set(key, { at: Date.now(), name });
  return name;
}

export async function namesOf(addresses: Address[]): Promise<Map<string, string | null>> {
  const unique = [...new Set(addresses.map((a) => a.toLowerCase()))] as Address[];
  const names = await Promise.all(unique.map(nameOf));
  return new Map(unique.map((a, i) => [a, names[i]]));
}

/** Accepts "0x…", "alice" or "alice.ai"; returns the address, or null if the name isn't claimed. */
export async function resolveAgent(input: string): Promise<Address | null> {
  const value = input.trim();
  if (isAddress(value)) return value;
  const handle = value.toLowerCase().replace(/\.ai$/, "");
  if (!/^[a-z0-9-]{1,63}$/.test(handle)) return null;
  try {
    const owner = await bscClient.readContract({
      address: config.agentIdAddress,
      abi: handleAbi,
      functionName: "ownerOfHandle",
      args: [handle],
    });
    return owner === zeroAddress ? null : owner;
  } catch {
    return null;
  }
}
