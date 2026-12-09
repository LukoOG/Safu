import type { Address, Hex } from "viem";

const env = process.env;

function normalizeKey(raw: string | undefined): Hex | undefined {
  const key = raw?.trim();
  if (!key) return undefined;
  const hex = key.startsWith("0x") ? key : `0x${key}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) throw new Error("SAFU_SIGNER_PRIVATE_KEY must be 64 hex characters (with or without 0x)");
  return hex as Hex;
}

export const config = {
  port: Number(env.PORT ?? 8787),
  bscRpcUrl: env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org",
  etherscanApiKey: env.ETHERSCAN_API_KEY,
  /** Key that signs verdicts. Its address must match `signer` on the SafuRegistry contract. */
  // Accepts keys with or without the 0x prefix (wallets like MetaMask export them without).
  signerPrivateKey: normalizeKey(env.SAFU_SIGNER_PRIVATE_KEY),
  registryAddress: env.SAFU_REGISTRY_ADDRESS as Address | undefined,
  /** Block the registry was deployed in: the event indexer starts scanning here. */
  registryDeployBlock: BigInt(env.SAFU_REGISTRY_DEPLOY_BLOCK ?? 0),
  /** RPC for the chain the registry lives on. Defaults to BSC; point at a local Hardhat node for demos. */
  registryRpcUrl: env.REGISTRY_RPC_URL ?? env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org",
  /** SPACE ID Agent ID contract on BNB Chain, per Binance's hackathon announcement. */
  agentIdAddress: (env.AGENT_ID_ADDRESS ?? "0x60b9262456de011f7d15a54cdd8c48baaa8b022f") as Address,
  chainId: Number(env.CHAIN_ID ?? 56),
  /** How long a signed verdict stays valid for logging. */
  verdictTtlSeconds: 15 * 60,
};
