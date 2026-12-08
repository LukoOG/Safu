import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api, type CheckResult, type LoggedCheck, type Stats } from "../api";
import { CheckFeed } from "../components/CheckFeed";
import { Card, ErrorNote, Spinner } from "../components/ui";
import { VerdictCard } from "../components/VerdictCard";

const EXAMPLES = [
  { label: "USDT (real)", address: "0x55d398326f99059fF775485246999027B3197955" },
  { label: "FLOKI", address: "0xfb5B838b6cfEEdC2873aB27866079AC55363D37E" },
  { label: "BABYDOGE", address: "0xc748673057861a797275CD8A068AbB95A902e8de" },
];

function Stat({ value, label }: { value: number | undefined; label: string }) {
  return (
    <div>
      <div className="text-3xl font-semibold tabular-nums">{value ?? "–"}</div>
      <div className="text-sm text-ink-500">{label}</div>
    </div>
  );
}

export default function Home() {
  const [token, setToken] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<Stats>();
  const [recent, setRecent] = useState<LoggedCheck[]>([]);

  useEffect(() => {
    const load = () => {
      api.stats().then(setStats).catch(() => {});
      api.recent(8).then(setRecent).catch(() => {});
    };
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  async function check(address = token) {
    const value = address.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
      setError("Paste the token's full contract address (0x… 42 characters). SAFU checks the address, never the name.");
      return;
    }
    setToken(value);
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.check(value));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-16">
      <section className="pt-8 sm:pt-14">
        <p className="text-sm font-medium tracking-wide text-emerald-400 uppercase">For AI agents on BNB Chain</p>
        <h1 className="mt-3 max-w-3xl text-4xl leading-tight font-semibold sm:text-5xl">
          Your agent checks the engine <span className="text-ink-500">before it buys the car.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-ink-300">
          Before your AI agent buys a token, SAFU inspects it for honeypots, hidden taxes and copycat contracts, then decides:{" "}
          <span className="text-emerald-300">go</span>, <span className="text-amber-300">careful</span> or{" "}
          <span className="text-rose-300">stop</span>. Every check is recorded under your Agent ID and builds a reputation anyone can verify.
        </p>

        <form
          className="mt-8 flex max-w-3xl flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Token contract address (0x…)"
            spellCheck={false}
            aria-label="Token contract address"
            className="flex-1 rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 font-mono text-sm placeholder:font-sans placeholder:text-ink-500 focus:border-emerald-400/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 font-semibold text-ink-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            {loading && <Spinner />} {loading ? "Checking…" : "Check token"}
          </button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-500">
          Try:
          {EXAMPLES.map((ex) => (
            <button
              key={ex.address}
              onClick={() => check(ex.address)}
              className="rounded-full border border-ink-700 px-3 py-1 text-ink-300 hover:border-ink-500 hover:text-ink-100"
            >
              {ex.label}
            </button>
          ))}
        </div>

        <div className="mt-6 max-w-3xl">
          {error && <ErrorNote message={error} />}
          {result && <VerdictCard result={result} />}
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        {[
          { n: "1", t: "You ask your agent to buy", d: "\"Buy 10 USDT worth of $MOONCAT.\"" },
          { n: "2", t: "SAFU inspects the token", d: "Binance token audit, honeypot, buy/sell tax, copycat address, contract age, against your own limits." },
          { n: "3", t: "Verdict, logged on-chain", d: "Green proceeds, yellow asks you, red refuses. The check is recorded under the agent's Agent ID." },
        ].map((s) => (
          <Card key={s.n} className="p-5">
            <div className="grid size-8 place-items-center rounded-full bg-emerald-400/10 font-semibold text-emerald-300">{s.n}</div>
            <h3 className="mt-3 font-semibold">{s.t}</h3>
            <p className="mt-1 text-sm text-ink-300">{s.d}</p>
          </Card>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="flex flex-col justify-between gap-8 p-6">
          <div>
            <h2 className="text-lg font-semibold">On-chain record</h2>
            <p className="mt-1 text-sm text-ink-300">Every number here is read from the SafuRegistry contract on BNB Chain.</p>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <Stat value={stats?.checks} label="Checks logged" />
            <Stat value={stats?.scamsFlagged} label="Scams flagged" />
            <Stat value={stats?.agents} label="Agents protected" />
            <Stat value={stats?.tokensChecked} label="Tokens inspected" />
          </div>
          <Link to="/leaderboard" className="text-sm font-medium text-emerald-300 hover:text-emerald-200">
            See the most careful agents →
          </Link>
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
            <h2 className="font-semibold">Live checks</h2>
            <span className="flex items-center gap-2 text-xs text-ink-500">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400" /> updates every 10s
            </span>
          </div>
          <CheckFeed checks={recent} />
        </Card>
      </section>
    </div>
  );
}
