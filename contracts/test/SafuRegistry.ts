import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress, keccak256, toHex, type Address, type Hex } from "viem";

const { viem, networkHelpers } = await network.create();

const GREEN = 0;
const YELLOW = 1;
const RED = 2;

async function deploy() {
  const [owner, signer, agent, stranger] = await viem.getWalletClients();
  const agentId = await viem.deployContract("MockAgentID");
  await agentId.write.mint([agent.account.address]);
  const registry = await viem.deployContract("SafuRegistry", [
    agentId.address,
    signer.account.address,
    owner.account.address,
  ]);
  const chainId = await (await viem.getPublicClient()).getChainId();

  let n = 0;
  async function sign(opts: {
    agent: Address;
    token: Address;
    verdict: number;
    riskScore?: number;
    reportHash?: Hex;
    deadline?: bigint;
    by?: typeof signer;
  }) {
    const reportHash = opts.reportHash ?? keccak256(toHex(`report-${n++}`));
    const deadline = opts.deadline ?? BigInt((await networkHelpers.time.latest()) + 600);
    const riskScore = opts.riskScore ?? 1;
    const signature = await (opts.by ?? signer).signTypedData({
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
      message: { agent: opts.agent, token: opts.token, verdict: opts.verdict, riskScore, reportHash, deadline },
    });
    return [opts.token, opts.verdict, riskScore, reportHash, deadline, signature] as const;
  }

  return { registry, agentId, owner, signer, agent, stranger, sign };
}

const token = (i: number) => getAddress(`0x${(i + 1).toString(16).padStart(40, "0")}`);

describe("SafuRegistry", () => {
  it("logs a signed check from an Agent ID holder and emits an event", async () => {
    const { registry, agent, sign } = await networkHelpers.loadFixture(deploy);
    const args = await sign({ agent: agent.account.address, token: token(0), verdict: GREEN });

    await viem.assertions.emitWithArgs(
      registry.write.logCheck(args, { account: agent.account }),
      registry,
      "CheckLogged",
      [getAddress(agent.account.address), token(0), GREEN, 1, args[3]],
    );

    const [stats, badge] = await registry.read.getReputation([agent.account.address]);
    assert.equal(stats.checks, 1);
    assert.equal(stats.uniqueTokens, 1);
    assert.equal(stats.green, 1);
    assert.equal(badge, 1); // Rookie
  });

  it("rejects wallets without an Agent ID", async () => {
    const { registry, stranger, sign } = await networkHelpers.loadFixture(deploy);
    const args = await sign({ agent: stranger.account.address, token: token(0), verdict: GREEN });
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck(args, { account: stranger.account }),
      registry,
      "NotAgentIdHolder",
    );
  });

  it("rejects verdicts not signed by the SAFU signer", async () => {
    const { registry, agent, stranger, sign } = await networkHelpers.loadFixture(deploy);
    const args = await sign({ agent: agent.account.address, token: token(0), verdict: RED, by: stranger });
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck(args, { account: agent.account }),
      registry,
      "InvalidSignature",
    );
  });

  it("rejects a verdict issued to a different agent", async () => {
    const { registry, agentId, agent, stranger, sign } = await networkHelpers.loadFixture(deploy);
    await agentId.write.mint([stranger.account.address]);
    const args = await sign({ agent: agent.account.address, token: token(0), verdict: RED });
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck(args, { account: stranger.account }),
      registry,
      "InvalidSignature",
    );
  });

  it("rejects tampered verdicts", async () => {
    const { registry, agent, sign } = await networkHelpers.loadFixture(deploy);
    const [t, , score, hash, deadline, sig] = await sign({ agent: agent.account.address, token: token(0), verdict: GREEN });
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck([t, RED, score, hash, deadline, sig], { account: agent.account }),
      registry,
      "InvalidSignature",
    );
  });

  it("rejects replays and expired signatures", async () => {
    const { registry, agent, sign } = await networkHelpers.loadFixture(deploy);
    const args = await sign({ agent: agent.account.address, token: token(0), verdict: GREEN });
    await registry.write.logCheck(args, { account: agent.account });
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck(args, { account: agent.account }),
      registry,
      "ReportAlreadyLogged",
    );

    const expired = await sign({ agent: agent.account.address, token: token(1), verdict: GREEN });
    await networkHelpers.time.increase(601);
    await viem.assertions.revertWithCustomError(
      registry.write.logCheck(expired, { account: agent.account }),
      registry,
      "SignatureExpired",
    );
  });

  it("counts each scam token once, so reputation can't be farmed", async () => {
    const { registry, agent, sign } = await networkHelpers.loadFixture(deploy);
    for (let i = 0; i < 3; i++) {
      await registry.write.logCheck(await sign({ agent: agent.account.address, token: token(0), verdict: RED }), {
        account: agent.account,
      });
    }
    const [stats] = await registry.read.getReputation([agent.account.address]);
    assert.equal(stats.checks, 3);
    assert.equal(stats.uniqueTokens, 1);
    assert.equal(stats.red, 1);
  });

  it("awards Careful Trader at 10 distinct tokens with a scam flagged", async () => {
    const { registry, agent, sign } = await networkHelpers.loadFixture(deploy);
    for (let i = 0; i < 9; i++) {
      await registry.write.logCheck(await sign({ agent: agent.account.address, token: token(i), verdict: GREEN }), {
        account: agent.account,
      });
    }
    assert.equal(await registry.read.badgeOf([agent.account.address]), 1);
    await registry.write.logCheck(await sign({ agent: agent.account.address, token: token(9), verdict: RED }), {
      account: agent.account,
    });
    assert.equal(await registry.read.badgeOf([agent.account.address]), 2);
    assert.equal(await registry.read.isTrusted([agent.account.address, 2]), true);
    assert.equal(await registry.read.isTrusted([agent.account.address, 3]), false);
  });

  it("lets only the owner rotate the signer", async () => {
    const { registry, owner, stranger } = await networkHelpers.loadFixture(deploy);
    await viem.assertions.revertWithCustomError(
      registry.write.setSigner([stranger.account.address], { account: stranger.account }),
      registry,
      "OwnableUnauthorizedAccount",
    );
    await registry.write.setSigner([stranger.account.address], { account: owner.account });
    assert.equal(await registry.read.signer(), getAddress(stranger.account.address));
  });
});
