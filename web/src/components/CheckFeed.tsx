import { timeAgo, short, type LoggedCheck } from "../api";
import { AgentLink, TxLink, VerdictPill } from "./ui";

export function CheckFeed({ checks, showAgent = true }: { checks: LoggedCheck[]; showAgent?: boolean }) {
  if (checks.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-ink-500">No checks logged yet.</p>;
  }
  return (
    <ul className="divide-y divide-ink-700">
      {checks.map((c) => (
        <li key={c.txHash + c.token} className="flex items-center gap-4 px-5 py-3">
          <span className="w-20 shrink-0">
            <VerdictPill verdict={c.verdict} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate">
              <span className="font-medium">{c.tokenSymbol ?? "Unknown token"}</span>{" "}
              <span className="font-mono text-xs text-ink-500">{short(c.token)}</span>
            </div>
            {showAgent && (
              <div className="text-sm text-ink-300">
                checked by <AgentLink address={c.agent} name={c.agentName} />
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-xs text-ink-300">{timeAgo(c.at)}</div>
            <TxLink hash={c.txHash} />
          </div>
        </li>
      ))}
    </ul>
  );
}
