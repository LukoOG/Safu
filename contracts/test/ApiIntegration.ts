// End-to-end: a log transaction built and signed by the SAFU API is accepted by SafuRegistry.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress, keccak256, toHex } from "viem";

// Hardhat's default account #1 (public test key) plays the SAFU API signer.
const SIGNER_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";

const { viem } = await network.create();

describe("SAFU API → SafuRegistry", () => {
  it("accepts the API's signed logTx sent from the agent wallet", async () => {
    const [owner, signer, agent] = await viem.getWalletClients();
    const publicClient = await viem.getPublicClient();
    const agentId = await viem.deployContract("MockAgentID");
    await agentId.write.mint([agent.account.address]);
    const registry = await viem.deployContract("SafuRegistry", [
      agentId.address,
      signer.account.address,
      owner.account.address,
    ]);

    // Configure the API's signer module for this local chain, then load it.
    process.env.SAFU_SIGNER_PRIVATE_KEY = SIGNER_KEY;
    process.env.SAFU_REGISTRY_ADDRESS = registry.address;
    process.env.CHAIN_ID = String(await publicClient.getChainId());
    const { buildLogTx } = await import("../../api/src/signer.ts");

    const token = getAddress("0x00000000000000000000000000000000000000aa");
    const logTx = await buildLogTx({
      agent: agent.account.address,
      token,
      verdictCode: 2, // RED
      riskScore: 80,
      reportHash: keccak256(toHex("integration-report")),
    });
    assert.ok(logTx, "API should build a logTx when signer and registry are configured");
    assert.ok(logTx.bawPreview.includes(logTx.data));

    // The agent wallet sends exactly what the API returned.
    const hash = await agent.sendTransaction({ to: logTx.to, data: logTx.data, value: 0n });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, "success");

    const [stats, badge] = await registry.read.getReputation([agent.account.address]);
    assert.equal(stats.checks, 1);
    assert.equal(stats.red, 1);
    assert.equal(badge, 1); // Rookie
  });
});
