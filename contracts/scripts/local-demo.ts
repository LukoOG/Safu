// LOCAL DEVELOPMENT ONLY. Spins up a SafuRegistry on a local Hardhat node with a mock Agent ID
// contract and fills it with sample checks, so the web app has something to show before mainnet.
// None of this touches BNB Chain.
//
//   pnpm --filter contracts node          # terminal 1
//   pnpm --filter contracts demo:local    # terminal 2, then start the API with the printed env
import { network } from "hardhat";
import { getAddress, keccak256, toHex, type Address } from "viem";

// Hardhat's well-known test account #1. Public key material, local use only.
const SIGNER_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";

const { viem } = await network.create();
const publicClient = await viem.getPublicClient();
const [owner, signer, ...agents] = await viem.getWalletClients();
const chainId = await publicClient.getChainId();
if (chainId !== 31337) throw new Error(`local-demo refuses to run on chain ${chainId}`);

const agentId = await viem.deployContract("MockAgentID");
const registry = await viem.deployContract("SafuRegistry", [agentId.address, signer.account.address, owner.account.address]);

// Real BNB Chain token addresses, so the web app shows real symbols.
const tokens: Address[] = [
  "0xfb5B838b6cfEEdC2873aB27866079AC55363D37E", // FLOKI
  "0xc748673057861a797275CD8A068AbB95A902e8de", // BABYDOGE
  "0xD41FDb03Ba84762dD66a0af1a6C8540FF1ba5dfb", // SFP
  "0xCC42724C6683B7E57334c4E856f4c9965ED682bD", // MATIC
  "0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47", // ADA
  "0xbA2aE424d960c26247Dd6c32edC70B295c744C43", // DOGE
  "0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE", // XRP
  "0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD", // LINK
  "0x4B0F1812e5Df2A09796481Ff14017e6005508003", // TWT
  "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82", // CAKE
  "0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402", // DOT
  "0xBf5140A22578168FD562DCcF235E5D43A02ce9B1", // UNI
];
// Made-up addresses standing in for scam tokens in the demo.
const scams: Address[] = [1, 2, 3, 4, 5, 6].map((i) => getAddress(`0x${"5ca".padEnd(37, "0")}${i.toString().padStart(3, "0")}`));

let n = 0;
async function log(agent: (typeof agents)[number], token: Address, verdict: 0 | 1 | 2) {
  const riskScore = verdict === 0 ? 0 : verdict === 1 ? 15 : 80;
  const reportHash = keccak256(toHex(`local-demo-${n++}`));
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const signature = await signer.signTypedData({
    domain: { name: "AgentSAFU", version: "1", chainId, verifyingContract: registry.address },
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
    message: { agent: agent.account.address, token, verdict, riskScore, reportHash, deadline },
  });
  await registry.write.logCheck([token, verdict, riskScore, reportHash, deadline, signature], { account: agent.account });
}

// One Careful Trader (10+ distinct tokens, a scam flagged) and a few Rookies.
const plan: { agent: number; green: number; yellow: number; red: number }[] = [
  { agent: 0, green: 10, yellow: 1, red: 3 }, // Careful Trader
  { agent: 1, green: 6, yellow: 2, red: 1 },
  { agent: 2, green: 3, yellow: 1, red: 0 },
  { agent: 3, green: 1, yellow: 0, red: 1 },
  { agent: 4, green: 2, yellow: 0, red: 0 },
];

for (const p of plan) {
  const a = agents[p.agent];
  await agentId.write.mint([a.account.address]);
  for (let i = 0; i < p.green; i++) await log(a, tokens[i % tokens.length], 0);
  for (let i = 0; i < p.yellow; i++) await log(a, tokens[1], 1); // BABYDOGE: owner can change tax
  for (let i = 0; i < p.red; i++) await log(a, scams[(i + p.agent) % scams.length], 2);
}
// One more Agent ID holder with no checks yet: handy for testing the web flow from scratch.
await agentId.write.mint([agents[5].account.address]);

const block = await publicClient.getBlockNumber();
console.log(`Local demo ready: ${n} checks from ${plan.length} agents.\n`);
console.log("Start the API with:\n");
console.log(
  [
    `REGISTRY_RPC_URL=http://127.0.0.1:8545`,
    `CHAIN_ID=31337`,
    `SAFU_REGISTRY_ADDRESS=${registry.address}`,
    `SAFU_REGISTRY_DEPLOY_BLOCK=0`,
    `SAFU_SIGNER_PRIVATE_KEY=${SIGNER_KEY}`,
    `pnpm --filter api dev`,
  ].join(" \\\n  "),
);
console.log(`\nAgents: ${plan.map((p) => agents[p.agent].account.address).join(", ")}`);
console.log(`Fresh Agent ID holder (no checks): ${agents[5].account.address}`);
console.log(`(head block ${block})`);
