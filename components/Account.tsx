"use client";

import { useEffect, useRef, useState } from "react";
import { accountEmail, emailSignIn, linkEmail } from "@/lib/online";
import { supabase } from "@/lib/supabase";

/** Email is optional. It only lets a driver move to another device. */
export default function Account() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [linked, setLinked] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void accountEmail().then(setLinked);
  }, []);
  if (!supabase) return null;

  async function send(action: typeof linkEmail) {
    if (!/^\S+@\S+\.\S+$/.test(email)) return setNote("Enter a valid email");
    setBusy(true);
    const error = await action(email.trim());
    setNote(error ?? "Check your inbox and open the link on this device.");
    setBusy(false);
  }
  return (
    <>
      <button
        type="button"
        className="secondary garage-link"
        onClick={() => dialog.current?.showModal()}
      >
        {linked ? "Progress is backed up" : "Back up or restore progress"}
      </button>
      <dialog ref={dialog}>
        <button
          type="button"
          aria-label="Close"
          className="close"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
        <h2>Your progress</h2>
        <p className="rules">
          {linked
            ? "Linked to " +
              linked +
              ". Use that email to restore your driver on another device."
            : "Your driver is saved online but can only be opened in this browser. Add an email to use it on other devices."}
        </p>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={(event) => {
            // The dialog sits inside the start form.
            if (event.key === "Enter") event.preventDefault();
          }}
        />
        <div className="result-actions account-actions">
          {!linked && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => void send(linkEmail)}
            >
              Back up
            </button>
          )}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => void send(emailSignIn)}
          >
            Restore a driver
          </button>
        </div>
        <p className="rules">
          Restoring replaces the driver in this browser with the one linked to
          that email.
        </p>
        {note && <p role="status">{note}</p>}
      </dialog>
    </>
  );
}
