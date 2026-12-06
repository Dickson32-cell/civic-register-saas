"use client";
// SupportGate — the CivicData Support console. Passcode sign-in, then the two
// request queues from every company on the platform:
//  - primary-admin handover letters (view the signed letter, confirm or reject)
//  - paid-service unlocks (staff seats / branding — settled out-of-band)
import { useCallback, useEffect, useState } from "react";

type ChangeReq = {
  id: string; company: string; requestedBy: string; requestedByName: string | null;
  requestedByLevel: string | null; newAdmin: string; newAdminLevel: string | null;
  letterName: string; note: string | null; status: string; createdAt: string;
};
type ServiceReq = {
  id: string; company: string; kind: string; seats: number | null; note: string | null;
  contactPhone: string | null; status: string; decidedNote: string | null;
  currentSeats: number; brandingUnlocked: boolean; createdAt: string;
};

const KIND_LABEL: Record<string, string> = {
  STAFF_SEATS: "More staff seats",
  BRANDING: "Custom branding",
};

export default function SupportGate() {
  const [passcode, setPasscode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  type PwReq = { id: string; company: string; username: string; status: string; requestedAt: string };
const [change, setChange] = useState<ChangeReq[] | null>(null);
  const [service, setService] = useState<ServiceReq[] | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState("");
  const [oneTime, setOneTime] = useState<{ company: string; password: string } | null>(null);
  const [pwq, setPwq] = useState<PwReq[] | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/support/requests");
    if (r.status === 401) { setSignedIn(false); setChange(null); setService(null); return; }
    if (r.ok) {
      const j = await r.json();
      setChange(j.changeRequests ?? []);
      setService(j.serviceRequests ?? []);
      setPwq(j.passwordRequests ?? []);
      setSignedIn(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!signedIn) return;
    const iv = setInterval(load, 20000);
    return () => clearInterval(iv);
  }, [signedIn, load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/support/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not sign in"); return; }
      setPasscode("");
      await load();
    } finally { setBusy(false); }
  }

  async function decide(kind: "HANDOVER" | "SERVICE" | "PASSWORD", id: string, decision: string) {
    setBusy(true); setErr(""); setFlash("");
    try {
      const r = await fetch("/api/support/requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, decision, note: note[id] || undefined }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not record the decision"); return; }
      if (kind === "PASSWORD") {
        setOneTime(decision === "ACT" && j.oneTimePassword ? { company: j.company || "", password: j.oneTimePassword } : null);
        setFlash(decision === "ACT" ? "One-time password issued — send it to the company owner." : "Forgotten-password request rejected.");
      } else
      setFlash(
        kind === "HANDOVER"
          ? (decision === "ACT" ? "Handover confirmed — the named person is now the primary administrator." : "Request rejected and marked on the company's page.")
          : (decision === "APPROVE" ? "Service approved and unlocked for the company." : "Service request rejected."),
      );
      await load();
    } finally { setBusy(false); }
  }

  const tag = (s: string) => {
    const cls = s === "PENDING" ? "t-amber" : s === "ACTED" || s === "APPROVED" ? "t-green" : "t-red";
    return <span style={tagCss(cls)}>{s === "ACTED" ? "CONFIRMED" : s}</span>;
  };

  return (
    <main style={{ minHeight: "100vh", background: "#f3f3ef", padding: "24px 16px 60px", fontFamily: "system-ui, sans-serif" }}>
      <style>{`
        .sp-tag { display:inline-block; font-size:10px; font-weight:800; letter-spacing:.6px; padding:2px 8px; border-radius:999px; }
        .sp-input { width:100%; border:1px solid #c9d3e2; border-radius:8px; padding:10px 12px; font-size:14px; background:#fff; color:#212b36; font-family:inherit; }
        .sp-btn { border:1px solid #c9d3e2; background:#fff; color:#14315c; font-size:13px; font-weight:700; padding:9px 14px; border-radius:8px; cursor:pointer; font-family:inherit; }
        .sp-btn.primary { background:#14315c; border-color:#14315c; color:#fff; }
        .sp-btn.danger { background:#fff; border-color:#d8b4b4; color:#a12626; }
        .sp-btn:disabled { opacity:.5; cursor:default; }
        .sp-card { background:#fff; border:1px solid #d9dee3; border-radius:12px; padding:14px 16px; margin-bottom:10px; }
      `}</style>
      <div style={{ maxWidth: 980, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <h1 style={{ fontSize: 22, margin: 0, color: "#14315c" }}>CivicData Support</h1>
          <span style={{ fontSize: 13, color: "#5b6b7a" }}>company requests — handovers &amp; paid services</span>
          {signedIn && <button className="sp-btn" style={{ marginLeft: "auto" }} onClick={load}>Refresh</button>}
        </div>

        {!signedIn ? (
          <form onSubmit={login} className="sp-card" style={{ maxWidth: 420, marginTop: 22, padding: "22px" }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#33414e", marginBottom: 10 }}>Support sign-in</div>
            <input className="sp-input" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)}
              placeholder="Support passcode" autoFocus autoComplete="current-password" required />
            <button className="sp-btn primary" style={{ marginTop: 12, width: "100%" }} disabled={busy || !passcode}>
              {busy ? "Checking…" : "Sign in"}
            </button>
            {err && <div style={{ marginTop: 10, background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>{err}</div>}
          </form>
        ) : (
          <>
            {flash && <div style={{ marginTop: 14, background: "#e9f6ee", border: "1px solid #bfe5cd", color: "#0a6e43", borderRadius: 10, padding: "10px 14px", fontSize: 13.5 }}>{flash}</div>}
            {err && <div style={{ marginTop: 14, background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 10, padding: "10px 14px", fontSize: 13.5 }}>{err}</div>}

            <h2 style={{ fontSize: 15, color: "#33414e", margin: "24px 0 10px" }}>Primary-admin handover letters</h2>
            {change === null ? (
              <div style={{ fontSize: 13.5, color: "#5b6b7a" }}>Loading…</div>
            ) : change.length === 0 ? (
              <div className="sp-card" style={{ fontSize: 13.5, color: "#5b6b7a" }}>No handover requests from any company yet.</div>
            ) : (
              change.map((r) => (
                <div key={r.id} className="sp-card">
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <b style={{ color: "#14315c", fontSize: 14.5 }}>{r.company}</b>
                    <span style={{ fontSize: 12.5, color: "#5b6b7a" }}>filed {new Date(r.createdAt).toLocaleString()}</span>
                    <span style={{ marginLeft: "auto" }}>{tag(r.status)}</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: "#33414e", marginTop: 6 }}>
                    {r.requestedByName ? `${r.requestedByName} (${r.requestedBy})` : r.requestedBy}
                    <span style={{ color: "#5b6b7a" }}> — currently {r.requestedByLevel ?? "admin"} — asks to hand primary control to </span>
                    <b>{r.newAdmin}</b> (currently {r.newAdminLevel ?? "staff"})
                  </div>
                  {r.note && <div style={{ fontSize: 13, color: "#5b6b7a", marginTop: 4 }}>Note: {r.note}</div>}
                  <div style={{ marginTop: 8, fontSize: 13 }}>
                    <a href={`/api/support/letter/${r.id}`} target="_blank" rel="noopener" style={{ color: "#14315c", fontWeight: 700 }}>
                      View the signed letter ({r.letterName})
                    </a>
                  </div>
                  {r.status === "PENDING" && (
                    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                      <input className="sp-input" style={{ flex: 1, minWidth: 200 }} value={note[r.id] || ""}
                        onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} maxLength={300}
                        placeholder="Decision note (optional — e.g. letter verified by phone 024…)" />
                      <button className="sp-btn primary" disabled={busy} onClick={() => decide("HANDOVER", r.id, "ACT")}>Confirm handover</button>
                      <button className="sp-btn danger" disabled={busy} onClick={() => decide("HANDOVER", r.id, "REJECT")}>Reject</button>
                    </div>
                  )}
                </div>
              ))
            )}

            <h2 style={{ fontSize: 15, color: "#33414e", margin: "24px 0 10px" }}>Paid-service requests</h2>
            {service === null ? (
              <div style={{ fontSize: 13.5, color: "#5b6b7a" }}>Loading…</div>
            ) : service.length === 0 ? (
              <div className="sp-card" style={{ fontSize: 13.5, color: "#5b6b7a" }}>No service requests from any company yet.</div>
            ) : (
              service.map((r) => (
                <div key={r.id} className="sp-card">
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <b style={{ color: "#14315c", fontSize: 14.5 }}>{r.company}</b>
                    <span style={{ fontSize: 12.5, color: "#5b6b7a" }}>filed {new Date(r.createdAt).toLocaleString()}</span>
                    <span style={{ marginLeft: "auto" }}>{tag(r.status)}</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: "#33414e", marginTop: 6 }}>
                    <b>{KIND_LABEL[r.kind] ?? r.kind}</b>
                    {r.kind === "STAFF_SEATS" && <> — {r.currentSeats} seats now → <b>{r.seats} seats</b>{r.brandingUnlocked ? "" : ""}</>}
                    {r.kind === "BRANDING" && <> — {r.brandingUnlocked ? "already unlocked" : "unlocks logo &amp; interface editor"}</>}
                    {r.contactPhone ? ` · contact ${r.contactPhone}` : ""}
                  </div>
                  {r.note && <div style={{ fontSize: 13, color: "#5b6b7a", marginTop: 4 }}>Note: {r.note}</div>}
                  {r.decidedNote && <div style={{ fontSize: 13, color: "#5b6b7a", marginTop: 4 }}>Decision note: {r.decidedNote}</div>}
                  {r.status === "PENDING" && (
                    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                      <input className="sp-input" style={{ flex: 1, minWidth: 200 }} value={note[r.id] || ""}
                        onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} maxLength={300}
                        placeholder="Decision note (optional — e.g. GHS paid via MoMo, receipt …)" />
                      <button className="sp-btn primary" disabled={busy} onClick={() => decide("SERVICE", r.id, "APPROVE")}>Approve &amp; unlock</button>
                      <button className="sp-btn danger" disabled={busy} onClick={() => decide("SERVICE", r.id, "REJECT")}>Reject</button>
                    </div>
                  )}
                </div>
              ))
            )}
          
        {(pwq && pwq.length > 0) && (
          <div style={{ background: "#fff", border: "1px solid #d9dee3", borderRadius: 12, padding: "16px 18px", marginBottom: 14 }}>
            <div style={{ fontWeight: 800, color: "#14315c", marginBottom: 4 }}>
              Forgotten-password requests <span style={{ fontWeight: 600, color: "#5b6b7a", fontSize: 12.5 }}>(main administrators)</span>
            </div>
            <div style={{ fontSize: 12.5, color: "#5b6b7a", marginBottom: 8 }}>
              The person cannot remember their password and the company cannot act on it themselves. Approve = a fresh one-time
              password is minted — send it to the company owner; they sign in and set their own.
            </div>
            {pwq.map((r) => (
              <div key={r.id} style={{ border: "1px solid #e3e8ef", borderRadius: 10, padding: "10px 12px", marginTop: 6, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ marginRight: "auto" }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "#14315c" }}>{r.company} · {r.username}</div>
                  <div style={{ fontSize: 12, color: "#5b6b7a" }}>asked {new Date(r.requestedAt).toLocaleString()}</div>
                </div>
                <button className="sp-btn" disabled={busy} onClick={() => decide("PASSWORD", r.id, "ACT")}>Approve &amp; get password</button>
                <button className="sp-btn danger" disabled={busy} onClick={() => decide("PASSWORD", r.id, "REJECT")}>Reject</button>
              </div>
            ))}
          </div>
        )}
        {oneTime?.password && (
          <div style={{ background: "#f4faf6", border: "1px solid #bfe5cd", borderLeft: "3px solid #1e6b41", borderRadius: 10, padding: "10px 12px", marginBottom: 14 }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: "#1e6b41" }}>One-time password — send it to {oneTime.company}</div>
            <div style={{ fontSize: 15, color: "#14315c", fontWeight: 800, marginTop: 3 }}>{oneTime.password}</div>
            <div style={{ fontSize: 12, color: "#5b6b7a", marginTop: 3 }}>The owner signs in with it and sets their own password. Shown only here.</div>
            <button className="sp-btn" style={{ marginTop: 8 }} onClick={() => { void navigator.clipboard?.writeText(oneTime.password); }}>Copy password</button>
          </div>
        )}
</>
        )}
      </div>
    </main>
  );
}

function tagCss(cls: string): React.CSSProperties {
  const bg = cls === "t-amber" ? "#fbf0dc" : cls === "t-green" ? "#e9f6ee" : "#fdecec";
  const fg = cls === "t-amber" ? "#906215" : cls === "t-green" ? "#0a6e43" : "#a12626";
  return { display: "inline-block", fontSize: 10, fontWeight: 800, letterSpacing: 0.6, padding: "2px 8px", borderRadius: 999, background: bg, color: fg };
}
