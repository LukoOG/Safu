import { useState } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router";
import Agent from "./pages/Agent";
import Guide from "./pages/Guide";
import Home from "./pages/Home";
import Leaderboard from "./pages/Leaderboard";

function AgentSearch() {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        if (v) navigate(`/agent/${v}`);
        setQ("");
      }}
      className="w-full md:w-auto"
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find an agent: name.ai or 0x…"
        aria-label="Find an agent by .ai name or address"
        className="w-full md:w-64 rounded-lg border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm placeholder:text-ink-500 focus:border-emerald-400/60 focus:outline-none"
      />
    </form>
  );
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm ${isActive ? "bg-ink-800 text-ink-100" : "text-ink-300 hover:text-ink-100"}`;

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-ink-800 bg-ink-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
          <NavLink to="/" className="flex items-center gap-2 font-semibold">
            <img src="/shield.svg" alt="" className="size-6" />
            Agent SAFU
          </NavLink>
          <nav className="flex gap-1">
            <NavLink to="/" end className={navCls}>Check</NavLink>
            <NavLink to="/leaderboard" className={navCls}>Leaderboard</NavLink>
            <NavLink to="/guide" className={navCls}>Try it</NavLink>
          </nav>
          <div className="order-last w-full md:order-none md:ml-auto md:w-auto">
            <AgentSearch />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/agent/:id" element={<Agent />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="*" element={<p className="pt-10 text-ink-300">Page not found.</p>} />
        </Routes>
      </main>

      <footer className="border-t border-ink-800">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-6 text-xs text-ink-500">
          <span>Agent SAFU · built for the Agent ID Hackathon on BNB Chain</span>
          <span>SAFU flags known scam patterns. It is not investment advice and cannot guarantee a token is safe.</span>
        </div>
      </footer>
    </div>
  );
}
