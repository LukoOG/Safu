import { Link } from "react-router";
import { EXPLORER_URL, short, type BadgeName, type Verdict } from "../api";

export const VERDICT_STYLE: Record<Verdict, { label: string; dot: string; text: string; ring: string; bg: string; action: string }> = {
  GREEN: { label: "Safe to proceed", dot: "bg-emerald-400", text: "text-emerald-300", ring: "ring-emerald-400/30", bg: "bg-emerald-400/10", action: "Agent proceeds" },
  YELLOW: { label: "Risky: ask the owner", dot: "bg-amber-400", text: "text-amber-300", ring: "ring-amber-400/30", bg: "bg-amber-400/10", action: "Agent asks you first" },
  RED: { label: "Blocked", dot: "bg-rose-500", text: "text-rose-300", ring: "ring-rose-500/30", bg: "bg-rose-500/10", action: "Agent refuses" },
};

export function VerdictPill({ verdict, size = "sm" }: { verdict: Verdict; size?: "sm" | "lg" }) {
  const s = VERDICT_STYLE[verdict];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full ring-1 ${s.ring} ${s.bg} ${s.text} font-medium ${
        size === "lg" ? "px-4 py-1.5 text-base" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <span className={`size-2 rounded-full ${s.dot}`} />
      {verdict}
    </span>
  );
}

const BADGE_STYLE: Record<BadgeName, { icon: string; cls: string; hint: string }> = {
  None: { icon: "○", cls: "text-ink-500 ring-ink-700", hint: "No checks yet" },
  Rookie: { icon: "◐", cls: "text-sky-300 ring-sky-400/30 bg-sky-400/10", hint: "Ran at least one check" },
  "Careful Trader": { icon: "◆", cls: "text-emerald-300 ring-emerald-400/30 bg-emerald-400/10", hint: "10+ tokens checked, 1+ scam flagged" },
  Guardian: { icon: "★", cls: "text-violet-300 ring-violet-400/30 bg-violet-400/10", hint: "50+ tokens checked, 5+ scams flagged" },
};

export function BadgeChip({ badge, size = "sm" }: { badge: BadgeName; size?: "sm" | "lg" }) {
  const b = BADGE_STYLE[badge];
  return (
    <span
      title={b.hint}
      className={`inline-flex items-center gap-1.5 rounded-full ring-1 ${b.cls} font-medium whitespace-nowrap ${
        size === "lg" ? "px-4 py-1.5 text-base" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <span aria-hidden>{b.icon}</span>
      {badge}
    </span>
  );
}

export const badgeHint = (badge: BadgeName) => BADGE_STYLE[badge].hint;

export function AgentLink({ address, name }: { address: string; name: string | null }) {
  return (
    <Link to={`/agent/${name ?? address}`} className="group inline-flex flex-col">
      <span className="font-medium whitespace-nowrap text-ink-100 group-hover:text-emerald-300">{name ?? short(address)}</span>
      {name && <span className="font-mono text-xs whitespace-nowrap text-ink-500">{short(address)}</span>}
    </Link>
  );
}

export function TxLink({ hash }: { hash: string }) {
  return (
    <a href={`${EXPLORER_URL}/tx/${hash}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-ink-500 hover:text-ink-300">
      {short(hash)} ↗
    </a>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-ink-700 bg-ink-900 ${className}`}>{children}</div>;
}

export function ErrorNote({ message }: { message: string }) {
  return <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{message}</p>;
}

export function Spinner() {
  return <span className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-label="Loading" />;
}
