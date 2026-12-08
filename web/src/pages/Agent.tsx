import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, EXPLORER_URL, type LoggedCheck, type Reputation } from "../api";
import { CheckFeed } from "../components/CheckFeed";
import { BadgeChip, badgeHint, Card, ErrorNote, Spinner } from "../components/ui";

type Profile = Reputation & { recentChecks: LoggedCheck[] };

function nextBadge(p: Profile): string | null {
  if (p.badge === "Guardian") return null;
  if (p.badge === "Careful Trader") {
    return `${Math.max(0, 50 - p.uniqueTokens)} more tokens and ${Math.max(0, 5 - p.scamsFlagged)} more scams flagged to reach Guardian`;
  }
  if (p.badge === "Rookie") {
    const parts = [];
    if (p.uniqueTokens < 10) parts.push(`${10 - p.uniqueTokens} more tokens`);
    if (p.scamsFlagged < 1) parts.push("1 scam flagged");
    return `${parts.join(" and ")} to reach Careful Trader`;
  }
  return "Run a first SAFU check to earn Rookie";
}

export default function Agent() {
  const { id = "" } = useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setProfile(null);
    setError(null);
    api.agent(id).then(setProfile).catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="space-y-4 pt-8">
        <ErrorNote message={`Couldn't find "${id}": ${error}`} />
        <Link to="/leaderboard" className="text-sm text-emerald-300">← Back to the leaderboard</Link>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="flex items-center gap-2 pt-8 text-ink-500">
        <Spinner /> Reading the chain…
      </div>
    );
  }

  const next = nextBadge(profile);
  return (
    <div className="space-y-8 pt-8">
      <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-sm text-ink-500">Agent ID</div>
          <h1 className="mt-1 text-3xl font-semibold">{profile.agentName ?? "No .ai name"}</h1>
          <a
            href={`${EXPLORER_URL}/address/${profile.agent}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block font-mono text-sm break-all text-ink-500 hover:text-ink-300"
          >
            {profile.agent} ↗
          </a>
        </div>
        <div className="shrink-0 sm:text-right">
          <BadgeChip badge={profile.badge} size="lg" />
          <div className="mt-2 text-sm text-ink-300">{badgeHint(profile.badge)}</div>
          {next && <div className="mt-1 text-xs text-ink-500">{next}</div>}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { v: profile.checks, l: "Checks run" },
          { v: profile.uniqueTokens, l: "Distinct tokens" },
          { v: profile.scamsFlagged, l: "Scams flagged", cls: "text-rose-300" },
          { v: profile.green, l: "Cleared green", cls: "text-emerald-300" },
        ].map((s) => (
          <Card key={s.l} className="p-5">
            <div className={`text-3xl font-semibold tabular-nums ${s.cls ?? ""}`}>{s.v}</div>
            <div className="text-sm text-ink-500">{s.l}</div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
          <h2 className="font-semibold">Check history</h2>
          {profile.firstCheckAt && (
            <span className="text-xs text-ink-500">Protected since {new Date(profile.firstCheckAt).toLocaleDateString()}</span>
          )}
        </div>
        <CheckFeed checks={profile.recentChecks} showAgent={false} />
      </Card>

      <p className="text-sm text-ink-500">
        Other dApps can read this record directly from the SafuRegistry contract with <code className="font-mono text-ink-300">getReputation(address)</code> or{" "}
        <code className="font-mono text-ink-300">isTrusted(address, minBadge)</code>: for example, to give careful agents better P2P limits or lower collateral.
      </p>
    </div>
  );
}
