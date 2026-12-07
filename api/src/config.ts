import type { Address, Hex } from "viem";

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 8787),
  bscRpcUrl: env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org",
  etherscanApiKey: env.ETHERSCAN_API_KEY,
  /** Key that signs verdicts. Its address must match `signer` on the SafuRegistry contract. */
  signerPrivateKey: env.SAFU_SIGNER_PRIVATE_KEY as Hex | undefined,
  registryAddress: env.SAFU_REGISTRY_ADDRESS as Address | undefined,
  /** SPACE ID Agent ID contract on BNB Chain, per Binance's hackathon announcement. */
  agentIdAddress: (env.AGENT_ID_ADDRESS ?? "0x60b9262456de011f7d15a54cdd8c48baaa8b022f") as Address,
  chainId: Number(env.CHAIN_ID ?? 56),
  /** How long a signed verdict stays valid for logging. */
  verdictTtlSeconds: 15 * 60,
};
