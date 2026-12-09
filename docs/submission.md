# Agent ID Hackathon submission: Agent SAFU

Fill in the repository `TODO` once the repo is public.

| Field | Value |
|---|---|
| Project name | Agent SAFU |
| Website | https://agent-safu.vercel.app |
| API | https://agent-safu-api.vercel.app |
| Repository | TODO: public GitHub URL |
| Contract (BNB Chain) | SafuRegistry [`0x4e6a50c30f0c45f7e68568caca39f4f2cb9943e7`](https://bscscan.com/address/0x4e6a50c30f0c45f7e68568caca39f4f2cb9943e7), source verified on [Sourcify](https://repo.sourcify.dev/56/0x4e6a50c30f0c45f7e68568caca39f4f2cb9943e7) (exact match) |
| Agent ID contract used | `0x60b9262456de011f7d15a54cdd8c48baaa8b022f` (SPACE ID Agent ID) |

---

## One-liner

A pre-trade safety check for AI agents: before an agent buys a token, SAFU inspects it and says
go, careful or stop, and every check builds an on-chain reputation for the agent's Agent ID.

## Description (short, ~80 words)

AI agents now trade on BNB Chain, and honeypots, hidden sell taxes and copycat tokens are built to
fool exactly that kind of buyer. Agent SAFU is the check an agent runs before it buys. It combines
Binance's token security audit with copycat detection, token age and the owner's own limits, and
returns a firm verdict: 🟢 proceed, 🟡 ask the owner, 🔴 refuse. Each check is logged on-chain
under the agent's Agent ID, building a "careful trader" reputation any dApp can read.

## Description (long)

**The problem.** Binance's Agentic Wallet lets AI agents swap tokens on their owner's behalf. The
scams that already catch people (honeypots you can buy but never sell, 30% hidden sell taxes, a
fake "USDT" at the wrong address) work even better against an agent that acts fast and overnight.
Binance's own audit shows the risks, but leaves the decision to the user.

**What SAFU does.** Before any swap or limit-order buy, the agent asks SAFU about the token. SAFU:

- pulls Binance's token security audit (honeypot, buy/sell tax, verification, malicious functions),
  with GoPlus as a fallback;
- checks the address against canonical BNB Chain tokens, so a token *named* USDT at another address
  is blocked, including look-alike tickers like `U$DT` or a Cyrillic `Т`;
- checks how long the token has been trading;
- applies the owner's own rules ("never above 3% tax", "nothing younger than a week");
- returns a firm verdict the agent must obey: 🟢 proceed, 🟡 only with the owner's explicit yes,
  🔴 refuse.

**Reputation under Agent ID.** The agent's wallet then records the check on BNB Chain. The
SafuRegistry contract keeps a public record per Agent ID: checks run, distinct tokens checked and
scams flagged, with badges (Rookie → Careful Trader → Guardian). Any dApp can read it, for example
to give careful agents better P2P limits or lower collateral.

**Where it runs.** As a Binance Skills Hub skill for the Binance Wallet Agent (and OpenClaw /
Claude Code), as an MCP server for Claude, Cursor and other MCP agents, and as a website with a
token checker, live check feed, leaderboard and agent profiles searchable by `.ai` name.

## How SAFU uses Agent ID

1. **Only Agent ID holders can build a SAFU record.** `SafuRegistry.logCheck` requires
   `AgentID.balanceOf(msg.sender) > 0` on the SPACE ID Agent ID contract. Agent IDs are
   non-transferable, so a record can't be bought or borrowed.
2. **The agent's own wallet writes the record.** The Agent ID holder's Agentic Wallet sends the log
   transaction itself (`baw contract-call`), so every check is an on-chain interaction from an
   Agent ID address.
3. **Reputation is keyed to the Agent ID.** Each Agent ID accumulates checks, distinct tokens and
   scams flagged, with a badge. `getReputation(address)` and `isTrusted(address, minBadge)` let any
   other contract or dApp gate on it.
4. **The record can't be farmed.** Each verdict is EIP-712 signed by the SAFU API and bound to the
   agent's address, token, verdict and a deadline; replays are rejected, and each scam token counts
   once per agent. An Agent ID's SAFU record reflects checks SAFU actually ran.
5. **`.ai` names everywhere.** Profiles, the leaderboard and the API resolve names both ways through
   the Agent ID registry (`handleOf`, `ownerOfHandle`): search `alice.ai` instead of `0x…`.

## Tech

Solidity (Hardhat 3, OpenZeppelin EIP-712), TypeScript API (Hono, viem) on Vercel Frankfurt,
Binance Web3 token audit + k-line data, GoPlus fallback, MCP server (`@modelcontextprotocol/sdk`),
Binance Skills Hub skill, React + Vite + Tailwind site. 10 contract tests (including API ↔ contract
integration), 19 API tests.

---

## Demo video script (about 2 minutes)

**0:00 Hook (10s).** "Your AI agent can buy tokens while you sleep. Who checks the token first?"
Show the site's hero.

**0:10 The scam (35s).** In the agent (Claude Code with the SAFU skill + Binance Agentic Wallet):
"Buy 1 USDT worth of `0x8076C74C5e3F5852037F31Ff0093Eeb8c8ADd8D3`." The agent runs SAFU and
replies 🔴: honeypot detected, 100% buy tax. It refuses to build the swap.

**0:45 Logging under Agent ID (30s).** The agent offers to record the check. Show the `baw
contract-call preview`, approve it, confirm in the Binance App if prompted. Open the transaction on
BscScan: sent from the agentic wallet, calling `logCheck` on SafuRegistry.

**1:15 A normal token (15s).** Ask about FLOKI: 🟡 "blacklist function: asks you first". Show that
the owner decides.

**1:30 Reputation (25s).** Open the site, search your `.ai` name: badge, scams flagged, history.
Show the leaderboard. Mention `isTrusted()` for other dApps.

**1:55 Close (5s).** "Agent SAFU: check the engine before you buy the car."

> Record the agent part on the laptop where Binance is reachable. If the `baw` log step can't be
> made to work in time, cut 0:45–1:15 rather than faking it.
