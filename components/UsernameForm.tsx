"use client";

import {
  getStoredUsername,
  setStoredUsername,
  validateUsername,
} from "@/lib/auth";
import { restoreDriver, startDriver } from "@/lib/online";
import Account from "./Account";
import Garage from "./Garage";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function UsernameForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setUsername(getStoredUsername() ?? "");
    // Covers returning from an email link on a new device.
    void restoreDriver().then((name) => name && setUsername(name));
  }, []);

  async function play(event: React.FormEvent) {
    event.preventDefault();
    const name = username.trim();
    const validation = validateUsername(name);
    if (!validation.valid) return setError(validation.error ?? "");
    setBusy(true);
    try {
      const problem = await startDriver(name);
      if (problem) {
        setError(problem);
        setBusy(false);
        return;
      }
      setStoredUsername(name);
      router.push("/game");
    } catch {
      setError("Could not start. Check your connection and browser storage.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={play} noValidate>
      <label htmlFor="driver">Driver name</label>
      <div className="field">
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden
        >
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a8 6 0 0 1 16 0v2" />
        </svg>
        <input
          id="driver"
          value={username}
          placeholder="Enter username"
          maxLength={20}
          disabled={busy}
          onChange={(e) => {
            setUsername(e.target.value);
            setError("");
          }}
        />
      </div>
      {error && <div role="alert">{error}</div>}
      <button className="primary" disabled={busy}>
        {busy ? "Loading…" : "Start run"}
        <svg
          width="26"
          height="20"
          viewBox="0 0 26 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          aria-hidden
        >
          <path d="m4 2 8 8-8 8m10-16 8 8-8 8" />
        </svg>
      </button>
      <Garage name={username.trim()} />
      <Account />
    </form>
  );
}
