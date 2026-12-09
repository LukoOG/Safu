# Agent SAFU 🛡️

A pre-trade safety gate for AI agents on BNB Chain. Before an agent buys a token, SAFU checks it and
gives a firm verdict: 🟢 proceed, 🟡 ask the owner, 🔴 refuse. Every check is logged on-chain under the
agent's **Agent ID** (`name.ai`) and builds a public "careful trader" reputation any dApp can read.

Built for the Binance Wallet × BNB Chain **Agent ID Hackathon**.

```
                SAFU API  (api/)
  verdict engine · Binance token audit (GoPlus fallback) · copycat detection · signs verdicts
          ▲                         ▲                          ▲
   Binance skill (skill/)     MCP server (mcp/)           Web app (web/)
   Binance Wallet Agent,      Claude, Cursor, any
   OpenClaw, Claude Code      MCP client
          │
          ▼  agent wallet sends the signed log (baw contract-call)
   SafuRegistry (contracts/) on BNB Chain: checks, scams flagged, badges per Agent ID
```

## Packages

| Folder | What it is |
|---|---|
| `contracts/` | `SafuRegistry.sol`. Only Agent ID holders can log checks; verdicts must be signed by the SAFU API. Hardhat 3. |
| `api/` | SAFU API (Hono). `POST /v1/check`, `GET /v1/reputation/:agent`. |
| `skill/agent-safu/` | Binance Skills Hub-format skill: `SKILL.md` + zero-dependency `scripts/safu.mjs`. |
| `mcp/` | MCP server exposing `safu_check_token` and `safu_get_reputation`. |
| `web/` | Vite + React site: token checker, live check feed, leaderboard, agent profiles (by `.ai` name), tester guide. |

## Run it locally

Requires Node 22+ and pnpm.

```bash
pnpm install
cp api/.env.example api/.env   # fill in what you have; everything is optional for local checks
pnpm --filter api dev          # SAFU API on http://localhost:8787
```

Check a token:

```bash
curl -s -X POST localhost:8787/v1/check -H 'content-type: application/json' \
  -d '{"token":"0xfb5B838b6cfEEdC2873aB27866079AC55363D37E"}'
```

### Skill

```bash
node skill/agent-safu/scripts/safu.mjs check --token 0xfb5B838b6cfEEdC2873aB27866079AC55363D37E
```

To install the skill into an agent, copy `skill/agent-safu/` into the agent's skills folder
(for Claude Code: `~/.claude/skills/agent-safu/`). It uses the hosted API at
https://agent-safu-api.vercel.app by default; set `SAFU_API_URL=http://localhost:8787` for local dev.

### MCP server

```bash
pnpm --filter agent-safu-mcp build
```

Add to an MCP client (Claude Desktop / Claude Code / Cursor config):

```json
{
  "mcpServers": {
    "agent-safu": {
      "command": "node",
      "args": ["/absolute/path/to/mcp/dist/index.js"],
      "env": { "SAFU_API_URL": "https://agent-safu-api.vercel.app" }
    }
  }
}
```

Smoke test (API must be running): `cd mcp && npx tsx scripts/smoke.ts`

### Web app

```bash
pnpm --filter web dev          # http://localhost:5173, talks to VITE_SAFU_API_URL (default http://localhost:8787)
```

### Local demo chain (no mainnet needed)

Runs SafuRegistry on a local Hardhat node with a mock Agent ID contract and sample checks, so the
leaderboard and profiles have data. Local only: nothing touches BNB Chain.

```bash
pnpm --filter contracts node         # terminal 1: local chain on :8545
pnpm --filter contracts demo:local   # terminal 2: deploys + seeds, prints the API env to use
```

Start the API with the printed variables, then the web app.

### Deploy to BNB Chain

```bash
cd contracts
npx hardhat keystore set BSC_RPC_URL
npx hardhat keystore set DEPLOYER_PRIVATE_KEY
SAFU_SIGNER_ADDRESS=0x<api signer address> pnpm deploy:bsc
```

Copy the printed `SAFU_REGISTRY_ADDRESS` and `SAFU_REGISTRY_DEPLOY_BLOCK` into `api/.env`.

### Tests

```bash
pnpm --filter contracts test   # contract tests
pnpm --filter api test         # verdict engine tests
```

## Hosting

The API runs on Vercel in Frankfurt (`fra1`, set in `api/vercel.json`) so Binance's token audit is
reachable: https://agent-safu-api.vercel.app. Deploy with `cd api && vercel deploy --prod`.
Secrets (`SAFU_SIGNER_PRIVATE_KEY`, `BSC_RPC_URL`, `ETHERSCAN_API_KEY`) are set with
`vercel env add <NAME> production`, never committed.

## Deployed

| | |
|---|---|
| SafuRegistry (BNB Chain) | `0x4e6a50c30f0c45f7e68568caca39f4f2cb9943e7` (deploy block 138248868, verified on Sourcify) |
| Verdict signer | `0x853cA6fAfDab3eE4be486f85A559F38aa2c454cC` |
| API | https://agent-safu-api.vercel.app |
| Website | https://agent-safu.vercel.app |

## Notes

- Agent ID contract (SPACE ID, non-transferable ERC-721) on BNB Chain:
  `0x60b9262456de011f7d15a54cdd8c48baaa8b022f`
- Logging a check from a Binance agentic wallet needs **Developer Mode** on in the Binance App
  (Agentic Wallet → Settings → Developer Mode).
- SAFU flags known scam patterns. It is not investment advice and cannot guarantee a token is safe.
