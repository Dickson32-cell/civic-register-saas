"use client";
// FirstPasswordClient — the screen a new supervisor/staff lands on right after
// their very first sign-in: they type the default password they were given and
// set their own. Nothing else in the workspace unlocks until this is done.
// The current (default) password is typed again on purpose — it stays with the
// account holder from the moment they take ownership of their own password.
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function FirstPasswordClient({ fullName, username }: { fullName: string; username: string }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (next !== confirm) { setErr("The two new passwords do not match"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/first-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next, confirm }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error || "Could not set the password"); return; }
      router.replace("/");
    } catch {
      setErr("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  const inStyle = { width: "100%", padding: "11px 13px", border: "1px solid #c9d3e2", borderRadius: 8, fontSize: 15, background: "#fff", color: "#212b36", fontFamily: "inherit" } as const;
  return (
    <main style={{ minHeight: "100vh", background: "#f3f3ef", display: "grid", placeItems: "center", padding: 18, fontFamily: "system-ui, sans-serif" }}>
      <form onSubmit={submit} style={{ background: "#fff", border: "1px solid #d9dee3", borderRadius: 12, padding: "24px 22px", width: "100%", maxWidth: 420 }}>
        <h1 style={{ margin: 0, fontSize: 20, color: "#14315c" }}>Set your own password</h1>
        <p style={{ fontSize: 13.5, color: "#5b6b7a", margin: "8px 0 14px" }}>
          Welcome, {fullName}. You are signed in as <b>{username}</b> with the temporary password that was given to
          you. Type it once, then choose your own password — nobody else will know it after this.
        </p>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#33414e", marginBottom: 5 }}>The password you were given</span>
          <input type={show ? "text" : "password"} value={current} onChange={(e) => setCurrent(e.target.value)} required style={inStyle} autoComplete="current-password" />
        </label>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#33414e", marginBottom: 5 }}>Your new password (8+ characters)</span>
          <input type={show ? "text" : "password"} value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} maxLength={72} style={inStyle} autoComplete="new-password" />
        </label>
        <label style={{ display: "block", marginBottom: 12 }}>
          <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#33414e", marginBottom: 5 }}>Repeat the new password</span>
          <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} required maxLength={72} style={inStyle} autoComplete="new-password" />
        </label>
        <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 13, color: "#5b6b7a", marginBottom: 14 }}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} style={{ accentColor: "#14315c" }} /> Show what I type
        </label>
        {err && <div style={{ marginBottom: 12, background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 8, padding: "9px 12px", fontSize: 13 }}>{err}</div>}
        <button type="submit" disabled={busy || !current || next.length < 8 || !confirm}
          style={{ width: "100%", border: "none", background: "#14315c", color: "#fff", fontWeight: 800, fontSize: 15, padding: "12px", borderRadius: 8, cursor: busy ? "default" : "pointer", opacity: busy || !current || next.length < 8 || !confirm ? 0.55 : 1 }}>
          {busy ? "Saving…" : "Set my password and continue"}
        </button>
      </form>
    </main>
  );
}
