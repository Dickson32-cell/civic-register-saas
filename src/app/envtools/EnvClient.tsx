"use client";
// EnvClient — the environmental-services desk. Six working record types
// (inspections, complaints, surveys, field readings, vector surveillance,
// logbook), each with the engine logic the company already knows: audited
// serials per type, area scoping, lifecycle statuses and CSV export.
// Visual: its own light, clean design — deliberately NOT the fee-register look.
import { useCallback, useEffect, useMemo, useState } from "react";

type Row = {
  id: string;
  kind: string;
  serialNumber: string;
  electoralArea: string;
  premises: string;
  contactPhone: string | null;
  title: string;
  details: string;
  status: string;
  finding: string | null;
  officer: string | null;
  department: string | null;
  createdAt: string;
  updatedAt: string;
};

const KINDS: { key: string; label: string; tag: string; hint: string }[] = [
  { key: "INSPECTION", label: "Inspections", tag: "INSP", hint: "Premises checklists: food vendors, restaurants, markets, schools, abattoirs, hotels" },
  { key: "COMPLAINT", label: "Complaints", tag: "NUIS", hint: "Nuisance complaint register and follow-up" },
  { key: "SURVEY", label: "Surveys", tag: "SURV", hint: "Household sanitation surveys and questionnaires" },
  { key: "READING", label: "Field readings", tag: "READ", hint: "Water tests, thermometers, sound, air, light/humidity meters" },
  { key: "SURVEILLANCE", label: "Vector surveillance", tag: "VECT", hint: "Breeding sites, traps, drains and hidden corners" },
  { key: "LOGBOOK", label: "Logbook", tag: "LOG", hint: "Daily entries, spot checks, community reports, CLTS monitoring" },
];

const KIND_META: Record<string, { label: string; colour: string }> = {
  INSPECTION: { label: "Inspection", colour: "#1c3f6e" },
  COMPLAINT: { label: "Complaint", colour: "#b0322a" },
  SURVEY: { label: "Survey", colour: "#0a6e43" },
  READING: { label: "Reading", colour: "#b88721" },
  SURVEILLANCE: { label: "Vector", colour: "#7d3cf5" },
  LOGBOOK: { label: "Logbook", colour: "#5b6b86" },
};

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  OPEN: { bg: "#fdf3e7", fg: "#8a5a17" },
  IN_PROGRESS: { bg: "#eaf1fb", fg: "#1c3f6e" },
  RESOLVED: { bg: "#e9f6ee", fg: "#0a6e43" },
};

export default function EnvClient({ areas, tenantName, role, username }: { areas: string[]; tenantName: string; role: string; username: string }) {
  const [kind, setKind] = useState<string>("COMPLAINT");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [areaF, setAreaF] = useState("");
  const [statusF, setStatusF] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState({ kind: "COMPLAINT", area: "", premises: "", contact: "", title: "", details: "" });
  const [resolving, setResolving] = useState<Row | null>(null);
  const [finding, setFinding] = useState("");
  const isAdmin = role === "ADMIN";

  const load = useCallback(async () => {
    const sp = new URLSearchParams();
    if (kind !== "ALL") sp.set("kind", kind);
    if (areaF) sp.set("area", areaF);
    if (statusF) sp.set("status", statusF);
    if (q.trim()) sp.set("q", q.trim());
    const r = await fetch("/api/envtools/list?" + sp.toString());
    if (r.ok) setRows((await r.json()).records ?? []);
    else setRows([]);
  }, [kind, areaF, statusF, q]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const iv = setInterval(() => { load(); }, 15000);
    return () => clearInterval(iv);
  }, [load]);

  const openNew = (k: string) => {
    setForm({ kind: k === "ALL" ? "COMPLAINT" : k, area: "", premises: "", contact: "", title: "", details: "" });
    setErr("");
    setOpen(true);
  };

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/envtools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, contact: form.contact }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.errors ? j.errors.join(" · ") : (j.error || "Could not save")); return; }
      setOpen(false);
      setKind(form.kind);
      await load();
    } finally { setBusy(false); }
  }

  async function move(row: Row, to: string, findingTxt: string) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/envtools/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, status: to, finding: findingTxt }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not update"); return; }
      setResolving(null); setFinding("");
      await load();
    } finally { setBusy(false); }
  }

  function exportCsv() {
    if (!rows || !rows.length) return;
    const head = ["Serial", "Type", "Area", "Premises", "Contact", "Title", "Details", "Status", "Finding", "Officer", "Recorded"];
    const esc = (s: unknown) => '"' + String(s ?? "").replace(/"/g, '""') + '"';
    const lines = [head.map(esc).join(",")].concat(
      rows.map((r) => [r.serialNumber, KIND_META[r.kind]?.label ?? r.kind, r.electoralArea, r.premises, r.contactPhone, r.title, r.details, r.status, r.finding, r.officer, new Date(r.createdAt).toISOString()].map(esc).join(",")),
    );
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${tenantName}-environmental-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows ?? []) c[r.kind] = (c[r.kind] ?? 0) + 1;
    return c;
  }, [rows]);

  return (
    <main className="main" style={{ padding: "18px 16px 40px" }}>
      <style>{`
        .ev-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
        .ev-tab { border: 1.5px solid #cfd8e4; background: #fff; color: #33414e; border-radius: 999px;
                  padding: 8px 16px; font-size: 13.5px; font-weight: 600; cursor: pointer; }
        .ev-tab.on { background: #1c3f6e; border-color: #1c3f6e; color: #fff; }
        .ev-card { background: #fff; border: 1px solid #e3e9f0; border-radius: 12px; padding: 14px 16px; margin-bottom: 10px; }
        .ev-serial { font-weight: 800; color: #1c3f6e; font-size: 14px; letter-spacing: 0.3px; }
        .ev-chip { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
        .ev-meta { font-size: 12.5px; color: #5b6b7a; }
        .ev-title { font-size: 15px; font-weight: 700; color: #22303c; }
        .ev-details { font-size: 13.5px; color: #4a586f; white-space: pre-wrap; margin-top: 6px; }
        .ev-btn { border: 1.5px solid #cfd8e4; background: #fff; color: #1c3f6e; border-radius: 8px;
                  padding: 7px 13px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
        .ev-btn.primary { background: #1c3f6e; border-color: #1c3f6e; color: #fff; }
        .ev-btn:disabled { opacity: 0.55; cursor: default; }
        .ev-in { width: 100%; min-height: 46px; border: 1.5px solid #c7d0da; border-radius: 10px;
                 padding: 10px 13px; font-size: 15px; background: #fff; color: #22303c; font-family: inherit; }
        .ev-cap { display: block; font-size: 12.5px; font-weight: 700; color: #33414e; margin: 12px 0 6px; }
        @media (max-width: 639px) { .ev-card { padding: 12px; } }
      `}</style>

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <h1 style={{ fontSize: 21, margin: 0, color: "#22303c" }}>Environmental services</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#5b6b7a" }}>
            {tenantName}: inspections, nuisance complaints, surveys, field readings, vector surveillance and the daily logbook —
            audited serials, area scoping, lifecycle follow-up and Excel export.
          </p>
        </div>
        <button className="ev-btn primary" onClick={() => openNew(kind === "ALL" ? "COMPLAINT" : kind)} disabled={busy}>
          + New record
        </button>
      </div>

      <div className="ev-tabs">
        <button className={"ev-tab" + (kind === "ALL" ? " on" : "")} onClick={() => setKind("ALL")}>All</button>
        {KINDS.map((k) => (
          <button key={k.key} className={"ev-tab" + (kind === k.key ? " on" : "")} title={k.hint} onClick={() => setKind(k.key)}>
            {k.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <select className="ev-in" style={{ width: "auto" }} value={areaF} onChange={(e) => setAreaF(e.target.value)}>
          <option value="">All areas</option>
          {areas.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className="ev-in" style={{ width: "auto" }} value={statusF} onChange={(e) => setStatusF(e.target.value)}>
          <option value="">Any status</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="RESOLVED">Resolved</option>
        </select>
        <input className="ev-in" style={{ flex: 1, minWidth: 160 }} placeholder="Search serial, premises, title or details" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="ev-btn" onClick={exportCsv} disabled={!rows?.length}>Export CSV</button>
      </div>

      {err && <div style={{ background: "#fdecec", border: "1px solid #f2c4c4", color: "#a12626", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 12 }}>{err}</div>}

      {rows === null ? (
        <div className="ev-meta">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="ev-card" style={{ textAlign: "center", padding: "30px 16px" }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#22303c" }}>No records here yet</div>
          <div style={{ fontSize: 13, color: "#5b6b7a", marginTop: 4 }}>
            Choose a record type above and press + New record. Inspections get INSP serials, complaints NUIS, surveys SURV, readings READ, vector work VECT and logbook LOG.
          </div>
        </div>
      ) : (
        <div>
          {rows.map((r) => {
            const meta = KIND_META[r.kind] ?? { label: r.kind, colour: "#5b6b86" };
            const st = STATUS_STYLE[r.status] ?? { bg: "#eee", fg: "#333" };
            const canMove = isAdmin || r.officer === username;
            return (
              <div key={r.id} className="ev-card">
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                  <span className="ev-serial">{r.serialNumber}</span>
                  <span className="ev-chip" style={{ background: meta.colour + "14", color: meta.colour }}>{meta.label}</span>
                  <span className="ev-chip" style={{ background: st.bg, color: st.fg }}>{r.status === "IN_PROGRESS" ? "IN PROGRESS" : r.status}</span>
                  <span className="ev-meta" style={{ marginLeft: "auto" }}>{r.electoralArea}{r.department ? " · " + r.department : ""} · by {r.officer} · {new Date(r.updatedAt).toLocaleString()}</span>
                </div>
                <div className="ev-title">{r.title}</div>
                <div className="ev-meta">{r.premises}{r.contactPhone ? " · " + r.contactPhone : ""}</div>
                <div className="ev-details">{r.details}</div>
                {r.finding && (
                  <div style={{ marginTop: 8, background: "#e9f6ee", border: "1px solid #bfe5cd", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#0a6e43" }}>
                    <b>Finding:</b> {r.finding}
                  </div>
                )}
                {canMove && r.status !== "RESOLVED" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    {r.status === "OPEN" && <button className="ev-btn" disabled={busy} onClick={() => move(r, "IN_PROGRESS", "")}>Start working</button>}
                    <button className="ev-btn primary" disabled={busy} onClick={() => { setResolving(r); setFinding(""); }}>Mark resolved</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(12,30,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <form onSubmit={create} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 470, padding: "20px 20px 22px", boxShadow: "0 12px 40px rgba(12,30,60,0.25)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#22303c", marginBottom: 2 }}>New environmental record</div>
            <div className="ev-meta" style={{ marginBottom: 4 }}>{KINDS.find((k) => k.key === form.kind)?.hint ?? ""}</div>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Record type</label>
            <select className="ev-in" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Area / branch</label>
            <select className="ev-in" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} required>
              <option value="">Choose…</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Premises or subject</label>
            <input className="ev-in" value={form.premises} onChange={(e) => setForm({ ...form, premises: e.target.value })} required maxLength={150} placeholder="e.g. Mama Efua food vendor, Central Market" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Contact number (optional)</label>
            <input className="ev-in" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} inputMode="tel" placeholder="e.g. 024 000 0000" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Title</label>
            <input className="ev-in" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={120} placeholder="Short line: e.g. Refuse dump behind the school" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Details</label>
            <textarea className="ev-in" rows={4} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} maxLength={2000} placeholder="Findings, readings, GPS description, action needed…" />
            {err && <div className="su-banner-red" style={{ marginTop: 10, padding: "10px 12px", background: "#fdecec", border: "1px solid #f2c4c4", borderRadius: 10, fontSize: 13, color: "#a12626" }}>{err}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button type="button" className="ev-btn" onClick={() => setOpen(false)} disabled={busy} style={{ flex: 1 }}>Cancel</button>
              <button type="submit" className="ev-btn primary" disabled={busy} style={{ flex: 2 }}>{busy ? "Saving…" : "Save record"}</button>
            </div>
          </form>
        </div>
      )}

      {resolving && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setResolving(null); }}
          style={{ position: "fixed", inset: 0, background: "rgba(12,30,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 430, padding: "20px 20px 22px", boxShadow: "0 12px 40px rgba(12,30,60,0.25)" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#22303c" }}>Resolve {resolving.serialNumber}</div>
            <div className="ev-meta" style={{ marginTop: 4 }}>{resolving.premises} — {resolving.title}</div>
            <label className="ev-cap" style={{ marginTop: 12 }}>Finding (what was done)</label>
            <textarea className="ev-in" rows={3} value={finding} onChange={(e) => setFinding(e.target.value)} maxLength={600} placeholder="e.g. Abated; owner cleared the dump and covered the borehole." />
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button className="ev-btn" onClick={() => setResolving(null)} disabled={busy} style={{ flex: 1 }}>Cancel</button>
              <button className="ev-btn primary" disabled={busy || !finding.trim()} onClick={() => move(resolving, "RESOLVED", finding)} style={{ flex: 2 }}>Confirm resolution</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
