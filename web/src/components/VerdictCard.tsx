import type { CheckResult } from "../api";
import { Card, VERDICT_STYLE, VerdictPill } from "./ui";

const ICON = { GREEN: "✓", YELLOW: "!", RED: "✕" } as const;

function Signal({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-ink-800 px-3 py-2">
      <div className="text-xs text-ink-500">{label}</div>
      <div className={`font-medium ${warn ? "text-amber-300" : "text-ink-100"}`}>{value}</div>
    </div>
  );
}

export function VerdictCard({ result }: { result: CheckResult }) {
  const s = VERDICT_STYLE[result.verdict];
  const sig = result.signals;
  const pct = (v: number | null) => (v === null ? "Unknown" : `${v}%`);
  const age =
    sig.contractAgeHours === null
      ? "Unknown"
      : sig.contractAgeHours < 48
        ? `${Math.round(sig.contractAgeHours)} hours`
        : `${Math.round(sig.contractAgeHours / 24)} days`;

  return (
    <Card className={`overflow-hidden ring-1 ${s.ring}`}>
      <div className={`flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between ${s.bg}`}>
        <div className="min-w-0">
          <div className="text-2xl font-semibold">{result.token.symbol ?? "???"}</div>
          <div className="text-sm text-ink-300">{result.token.name ?? "Unknown token"}</div>
          <div className="mt-1 font-mono text-xs break-all text-ink-500">{result.token.address}</div>
        </div>
        <div className="shrink-0 sm:text-right">
          <VerdictPill verdict={result.verdict} size="lg" />
          <div className={`mt-2 text-sm ${s.text}`}>
            {s.label} · {s.action}
          </div>
        </div>
      </div>

      <div className="space-y-5 px-6 py-5">
        <ul className="space-y-2">
          {result.findings.map((f) => (
            <li key={f.code + f.message} className="flex gap-3">
              <span
                className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${VERDICT_STYLE[f.level].bg} ${VERDICT_STYLE[f.level].text}`}
              >
                {ICON[f.level]}
              </span>
              <span className="text-ink-100">{f.message}</span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Signal label="Buy tax" value={pct(sig.buyTaxPct)} warn={(sig.buyTaxPct ?? 0) > 5} />
          <Signal label="Sell tax" value={pct(sig.sellTaxPct)} warn={(sig.sellTaxPct ?? 0) > 5} />
          <Signal label="Source verified" value={sig.verified === null ? "Unknown" : sig.verified ? "Yes" : "No"} warn={sig.verified === false} />
          <Signal label="Contract age" value={age} warn={sig.contractAgeHours !== null && sig.contractAgeHours < 24} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
          <span>
            Risk score {result.riskScore}/100 · Audit:{" "}
            {sig.auditSource === "binance" ? "Binance token security" : sig.auditSource === "goplus" ? "GoPlus (fallback)" : "none available"}
          </span>
          <span>{result.disclaimer}</span>
        </div>
      </div>
    </Card>
  );
}
