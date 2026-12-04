"use client";
// HandoverCard — the company's section to request a change of the PRIMARY
// administrator: upload the signed letter naming the new admin. CivicData
// support reviews the letter and acts (the new person is promoted, the old
// primary steps down). Nothing changes before the letter is reviewed.
import { useCallback, useEffect, useRef, useState } from "react";

type Req = { id: string; newAdminUsername: string; letterName: string; status: string; createdAt: string };

export default function HandoverCard() {
  const [requests, setRequests] = useState<Req[] | null>(null);
  const [username, setUsername] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/handover");
    if (r.ok) setRequests((await r.json()).requests ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setOkMsg("");
    if (!file) { setErr("Attach the signed letter first"); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("username", username.trim());
      fd.append("note", note.trim());
      fd.append("letter", file);
      const r = await fetch("/api/admin/handover", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not submit"); return; }
      setOkMsg("Request submitted. CivicData support will review the letter and act — your current access stays active until the handover is confirmed.");
      setUsername(""); setNote(""); setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } finally { setBusy(false); }
  }

  return (
    <div className="hv-card" style={{ background: "#fff", border: "1px solid #d9dee3", borderRadius: 12, padding: "16px 18px", marginTop: 14 }}>
      <style>{`
        .hv-input { width: 100%; border: 1px solid #c9d3e2; border-radius: 8px; padding: 10px 12px; font-size: 14px; background: #fff; color: #212b36; font-family: inherit; }
        .hv-btn { border: 1px solid #c9d3e2; background: #fff; color: #14315c; font-size: 13px; font-weight: 700; padding: 9px 14px; border-radius: 8px; cursor: pointer; font-family: inherit; }
        .hv-btn.primary { background: #14315c; border-color: #14315c; color: #fff; }
        .hv-btn:disabled { opacity: .5; cursor: default; }
        .hv-tag { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .6px; padding: 2px 8px; border-radius: 999px; }
        .t-amber { background: #fbf0dc; color: #906215; } .t-green { background: #e9f6ee; color: #0a6e43; } .t-red { background: #fdecec; color: #a12626; }
      `}</style>
      <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1.1, color: "#5b6774" }}>PRIMARY ADMIN HANDOVER</div>
      <p style={{ fontSize: 12.5, color: "#5b6b7a", margin: "6px 0 10px" }}>
        The person who registered this company is the primary administrator. To change that person, write and sign a letter
        naming the new administrator, attach it here and submit. <b>CivicData support reviews the letter and acts</b> — nothing
        changes before the review, and your access stays active until the handover is confirmed.
      </p>
      <form onSubmit={submit} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ minWidth: 200, flex: "1 1 200px" }}>
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#33414e", marginBottom: 4 }}>New administrator's username</label>
          <input className="hv-input" value={username} onChange={(e) => setUsername(e.target.value.trim())} placeholder="their account username" maxLength={30} autoCapitalize="off" spellCheck={false} required />
        </div>
        <div style={{ minWidth: 240, flex: "1 1 240px" }}>
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#33414e", marginBottom: 4 }}>Signed letter (PDF, JPG or PNG — max 8MB)</label>
          <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hv-input" style={{ padding: "7px 10px" }}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
        </div>
        <div style={{ flex: "1 1 200px", minWidth: 180 }}>
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#33414e", marginBottom: 4 }}>Note (optional)</label>
          <input className="hv-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. due to retirement — contact 024…" />
        </div>
        <button className="hv-btn primary" disabled={busy || !username || !file}>{busy ? "Submitting…" : "Submit request"}</button>
      </form>
      {err && <div style={{ marginTop: 10, background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>{err}</div>}
      {okMsg && <div style={{ marginTop: 10, background: "#f4faf6", border: "1px solid #bfe5cd", color: "#0a6e43", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>{okMsg}</div>}

      {requests && requests.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: 1, color: "#8a94a2", marginBottom: 6 }}>PREVIOUS REQUESTS</div>
          {requests.map((r) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", borderTop: "1px solid #eef1f4", padding: "8px 0", fontSize: 13, flexWrap: "wrap" }}>
              <div>
                To <b style={{ color: "#14315c" }}>{r.newAdminUsername}</b> · letter {r.letterName}
                <div style={{ fontSize: 12, color: "#8a94a2" }}>{new Date(r.createdAt).toLocaleString()}</div>
              </div>
              <span className={"hv-tag " + (r.status === "ACTED" ? "t-green" : r.status === "REJECTED" ? "t-red" : "t-amber")}>{r.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
