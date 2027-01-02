"use client";

import { useRef } from "react";
import UsernameForm from "@/components/UsernameForm";
import MenuScene from "@/components/MenuScene";
import Leaderboard from "@/components/Leaderboard";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const board = useRef<HTMLDialogElement>(null);
  return (
    <main className="menu">
      <MenuScene />
      <header>
        <span className="brand">
          <i /> Palmageddon
        </span>
        <button
          className="secondary"
          onClick={() => board.current?.showModal()}
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 1h10" />
          </svg>{" "}
          Leaderboard
        </button>
      </header>
      <section>
        <div className="kicker">Survival / 60 seconds</div>
        <h1>
          Palm
          <br />
          <em>ageddon</em>
        </h1>
        <p>
          Smash trees. Escape the cops.
          <br />
          <strong>Trees buy time. Clear three goals to open the portals.</strong>
        </p>
        <UsernameForm />
      </section>
      <footer>
        <span>
          <kbd>W A S D</kbd> or <kbd>← ↑ ↓ →</kbd> Drive
        </span>
        <span>
          <kbd>Esc</kbd> Pause
        </span>
      </footer>
      <dialog ref={board}>
        <button
          aria-label="Close leaderboard"
          className="close"
          onClick={() => board.current?.close()}
        >
          ×
        </button>
        <Leaderboard />
        {!supabase && <small>Scores on this device</small>}
      </dialog>
    </main>
  );
}
