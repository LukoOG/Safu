import { encodeFunctionData, keccak256, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { config } from "./config.js";

export const registryAbi = [
  {
    type: "function",
    name: "logCheck",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "verdict", type: "uint8" },
      { name: "riskScore", type: "uint8" },
      { name: "reportHash", type: "bytes32" },
      { name: "deadline", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getReputation",
    stateMutability: "view",
    inputs: [{ name: "agent", type: "address" }],
    outputs: [
      {
        name: "stats",
        type: "tuple",
        components: [
          { name: "checks", type: "uint32" },
          { name: "uniqueTokens", type: "uint32" },
          { name: "green", type: "uint32" },
          { name: "yellow", type: "uint32" },
          { name: "red", type: "uint32" },
          { name: "firstCheckAt", type: "uint64" },
          { name: "lastCheckAt", type: "uint64" },
        ],
      },
      { name: "badge", type: "uint8" },
    ],
  },
] as const;

const account = config.signerPrivateKey ? privateKeyToAccount(config.signerPrivateKey) : undefined;

export const signerAddress = account?.address;

/** Stable fingerprint of the report the agent saw, stored on-chain with the check. */
export function hashReport(report: unknown): Hex {
  return keccak256(toHex(JSON.stringify(report)));
}

/**
 * Sign a verdict for `agent` and build the calldata the agent's wallet sends to SafuRegistry.
 * Returns undefined when signing isn't configured (no key or no registry yet).
 */
export async function buildLogTx(p: { agent: Address; token: Address; verdictCode: number; riskScore: number; reportHash: Hex }) {
  if (!account || !config.registryAddress) return undefined;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + config.verdictTtlSeconds);
  const signature = await account.signTypedData({
    domain: { name: "AgentSAFU", version: "1", chainId: config.chainId, verifyingContract: config.registryAddress },
    types: {
      Check: [
        { name: "agent", type: "address" },
        { name: "token", type: "address" },
        { name: "verdict", type: "uint8" },
        { name: "riskScore", type: "uint8" },
        { name: "reportHash", type: "bytes32" },
        { name: "deadline", type: "uint256" },
      ],
    },
    primaryType: "Check",
    message: { agent: p.agent, token: p.token, verdict: p.verdictCode, riskScore: p.riskScore, reportHash: p.reportHash, deadline },
  });
  const data = encodeFunctionData({
    abi: registryAbi,
    functionName: "logCheck",
    args: [p.token, p.verdictCode, p.riskScore, p.reportHash, deadline, signature],
  });
  return {
    chainId: config.chainId,
    to: config.registryAddress,
    value: "0",
    data,
    expiresAt: new Date(Number(deadline) * 1000).toISOString(),
    // Ready-made command for the Binance Agentic Wallet CLI (needs Developer Mode on).
    bawPreview: `baw contract-call preview --binanceChainId 56 --from ${p.agent} --to ${config.registryAddress} --value 0 --inputData ${data} --json`,
  };
}
