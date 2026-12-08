import { API_URL } from "../api";
import { Card } from "../components/ui";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-400/10 font-semibold text-emerald-300">{n}</div>
      <div className="min-w-0 flex-1 pb-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="mt-1 space-y-2 text-ink-300">{children}</div>
      </div>
    </li>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-950 px-4 py-3 font-mono text-sm text-ink-100">
      <code>{children}</code>
    </pre>
  );
}

export default function Guide() {
  return (
    <div className="max-w-3xl space-y-8 pt-8">
      <div>
        <h1 className="text-3xl font-semibold">Try SAFU with your agent</h1>
        <p className="mt-2 text-ink-300">
          About 10 minutes. You'll need the Binance App and a computer with Node.js 22+. Your agent's checks show up on the leaderboard
          under your Agent ID.
        </p>
      </div>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">1. Set up your Agentic Wallet (Binance App)</h2>
        <ol className="mt-5 space-y-5">
          <Step n={1} title="Create an Agentic Wallet">
            <p>In the Binance App, open Web3 Wallet and create an Agentic Wallet.</p>
          </Step>
          <Step n={2} title="Claim your Agent ID">
            <p>Web3 Wallet → Agent ID. Pick your name (you'll get <span className="text-ink-100">yourname.ai</span>). It's free apart from a small BNB network fee.</p>
          </Step>
          <Step n={3} title="Add a little BNB">
            <p>A small amount covers many checks: each one costs a fraction of a cent in gas.</p>
          </Step>
          <Step n={4} title="Turn on Developer Mode">
            <p>
              Agentic Wallet management page → Settings → Developer Mode, then confirm the risk warning. It lets your agent record SAFU
              checks on-chain. It lasts 7 days and only works while the wallet's balance is under Binance's cap, so keep this wallet small.
            </p>
          </Step>
        </ol>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">2. Give your agent the SAFU skill</h2>
        <ol className="mt-5 space-y-5">
          <Step n={1} title="Install the Binance Agentic Wallet CLI and sign in">
            <Code>{"npm install -g @binance/agentic-wallet\nbaw auth signin"}</Code>
          </Step>
          <Step n={2} title="Add Binance's skills and the SAFU skill">
            <Code>{"npx skills add https://github.com/binance/binance-skills-hub"}</Code>
            <p>
              Then copy the <code className="font-mono text-ink-100">agent-safu</code> skill folder into your agent's skills folder (for
              Claude Code: <code className="font-mono text-ink-100">~/.claude/skills/agent-safu</code>) and point it at the SAFU API:
            </p>
            <Code>{`export SAFU_API_URL=${API_URL}`}</Code>
          </Step>
          <Step n={3} title="Ask your agent to buy something">
            <p>For example: "Check 0xfb5B838b6cfEEdC2873aB27866079AC55363D37E with SAFU before buying 1 USDT of it."</p>
            <p>
              The agent runs SAFU, shows you the verdict, and asks you to approve recording the check. Approve it (and confirm in the
              Binance App if it asks). You don't have to go through with the purchase.
            </p>
          </Step>
          <Step n={4} title="Find yourself on the leaderboard">
            <p>Search your .ai name in the bar at the top of this site.</p>
          </Step>
        </ol>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">Using Claude, Cursor or another MCP agent?</h2>
        <p className="mt-2 text-ink-300">
          Add the SAFU MCP server and your agent gets <code className="font-mono text-ink-100">safu_check_token</code> and{" "}
          <code className="font-mono text-ink-100">safu_get_reputation</code> tools. See the project README for the config snippet.
        </p>
      </Card>
    </div>
  );
}
