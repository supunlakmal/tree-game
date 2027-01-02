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
          <i /> Wreckwood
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
        <div className="kicker">Twenty worlds / 60 seconds</div>
        <h1>
          Wreck
          <br />
          <em>wood</em>
        </h1>
        <p>
          Smash trees. Outrun the cops.
          <br />
          <strong>
            Every tree buys time. Clear three goals, then pick your portal.
          </strong>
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
        <div className="creator">
          Created by Supun Lakmal
          <a
            href="https://github.com/supunlakmal"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.88.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0z" />
            </svg>
            GitHub
          </a>
          <a
            href="https://www.linkedin.com/in/supun-lakmal/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M1.2 0h13.6C15.5 0 16 .5 16 1.2v13.6c0 .7-.5 1.2-1.2 1.2H1.2C.5 16 0 15.5 0 14.8V1.2C0 .5.5 0 1.2 0zM2.4 6v7.5h2.4V6zM3.6 2.3a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM6.3 6v7.5h2.4V9.8c0-1 .3-1.9 1.4-1.9s1.2 1 1.2 2v3.6h2.4V9.3c0-2-.5-3.5-2.8-3.5-1.1 0-1.9.6-2.2 1.2V6z" fillRule="evenodd" />
            </svg>
            LinkedIn
          </a>
        </div>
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
