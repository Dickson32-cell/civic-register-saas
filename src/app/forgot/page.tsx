"use client";
// /forgot — the public "I forgot my password" screen.
import { useState } from "react";
import Link from "next/link";

export default function ForgotPage() {
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const r = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not send — try again"); return; }
      setDone(true);
    } catch { setErr("Network error — try again"); }
    finally { setBusy(false); }
  }

  const inStyle = { width: "100%", padding: "11px 13px", border: "1px solid #c9d3e2", borderRadius: 8, fontSize: 15, background: "#fff", color: "#212b36", fontFamily: "inherit" } as const;

  return (
    <main style={{ minHeight: "100vh", background: "#f3f3ef", display: "grid", placeItems: "center", padding: 18, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ background: "#fff", border: "1px solid #d9dee3", borderRadius: 12, padding: "24px 22px", width: "100%", maxWidth: 460 }}>
        <h1 style={{ margin: 0, fontSize: 20, color: "#14315c" }}>Forgot your password?</h1>
        {!done ? (
          <>
            <p style={{ fontSize: 13.5, color: "#5b6b7a", margin: "8px 0 14px" }}>
              Type your username. Your company administrator gets a note and will issue you a
              one-time password — you sign in with it and set your own password.
            </p>
            <form onSubmit={submit}>
              <label style={{ display: "block", marginBottom: 12 }}>
                <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#33414e", marginBottom: 5 }}>
                  Your username <span style={{ fontWeight: 500, color: "#6b7a8a" }}>(the sign-in name, e.g. kofi.mensah)</span>
                </span>
                <input value={username} onChange={(e) => setUsername(e.target.value)} onBlur={(e) => setUsername(e.target.value.trim().toLowerCase())} required maxLength={30}
                  autoCapitalize="off" autoCorrect="off" spellCheck={false} style={inStyle} />
              </label>
              {err && <div style={{ marginBottom: 12, background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 8, padding: "9px 12px", fontSize: 13 }}>{err}</div>}
              <button type="submit" disabled={busy || !username.trim()}
                style={{ width: "100%", border: "none", background: "#14315c", color: "#fff", fontWeight: 800, fontSize: 15, padding: "12px", borderRadius: 8, cursor: busy ? "default" : "pointer", opacity: busy || !username.trim() ? 0.55 : 1 }}>
                {busy ? "Sending…" : "Notify my administrator"}
              </button>
            </form>
            <p style={{ fontSize: 13, margin: "14px 0 0" }}>
              <Link href="/login" style={{ color: "#1c3f6e", fontWeight: 700 }}>Back to sign in</Link>
            </p>
          </>
        ) : (
          <>
            <p style={{ fontSize: 14, color: "#33414e", margin: "12px 0", background: "#f4faf6", border: "1px solid #bfe5cd", borderLeft: "3px solid #1e6b41", borderRadius: 10, padding: "10px 12px" }}>
              If that username is registered, your company administrator has been notified — they will
              give you a one-time password. Sign in with it and set your own password.
            </p>
            <p style={{ fontSize: 13.5, color: "#5b6b7a", margin: "0 0 10px" }}>
              Are you the <b>main administrator</b> of the company? Your request goes to CivicData
              support — contact us directly and we will issue you a one-time password.
            </p>
            <p style={{ fontSize: 13, margin: 0 }}>
              <Link href="/login" style={{ color: "#1c3f6e", fontWeight: 700 }}>Back to sign in</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
