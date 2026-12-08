import { useEffect, useState } from "react";
import { api, timeAgo, type LeaderboardRow } from "../api";
import { AgentLink, BadgeChip, Card, ErrorNote, Spinner } from "../components/ui";

export default function Leaderboard() {
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.leaderboard().then(setRows).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-8 pt-8">
      <div>
        <h1 className="text-3xl font-semibold">Most careful agents</h1>
        <p className="mt-2 max-w-2xl text-ink-300">
          Ranked by badge, then scams flagged, then distinct tokens checked. Each scam token counts once per agent, so the record
          can't be farmed by re-checking the same token.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm text-ink-300">
        <span className="flex items-center gap-2"><BadgeChip badge="Rookie" /> 1+ check</span>
        <span className="flex items-center gap-2"><BadgeChip badge="Careful Trader" /> 10+ tokens, 1+ scam flagged</span>
        <span className="flex items-center gap-2"><BadgeChip badge="Guardian" /> 50+ tokens, 5+ scams flagged</span>
      </div>

      {error && <ErrorNote message={error} />}
      {!rows && !error && (
        <div className="flex items-center gap-2 text-ink-500">
          <Spinner /> Reading the chain…
        </div>
      )}
      {rows && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink-700 text-xs text-ink-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">#</th>
                <th className="px-5 py-3 font-medium">Agent</th>
                <th className="px-5 py-3 font-medium">Badge</th>
                <th className="px-5 py-3 text-right font-medium">Scams flagged</th>
                <th className="px-5 py-3 text-right font-medium">Tokens checked</th>
                <th className="hidden px-5 py-3 text-right font-medium sm:table-cell">Checks</th>
                <th className="hidden px-5 py-3 text-right font-medium lg:table-cell">Last check</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-500">
                    No agents yet. Be the first to log a check.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.agent} className="hover:bg-ink-800/50">
                  <td className="px-5 py-3 text-ink-500 tabular-nums">{r.rank}</td>
                  <td className="px-5 py-3"><AgentLink address={r.agent} name={r.agentName} /></td>
                  <td className="px-5 py-3"><BadgeChip badge={r.badge} /></td>
                  <td className="px-5 py-3 text-right font-medium text-rose-300 tabular-nums">{r.scamsFlagged}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{r.uniqueTokens}</td>
                  <td className="hidden px-5 py-3 text-right text-ink-300 tabular-nums sm:table-cell">{r.checks}</td>
                  <td className="hidden px-5 py-3 text-right text-ink-500 lg:table-cell">{timeAgo(r.lastCheckAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
