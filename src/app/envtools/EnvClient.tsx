"use client";
// EnvClient — the environmental-services desk. Record types are FORMS: an
// inspection looks nothing like a complaint or a logbook entry; each type
// carries its own questions and (where relevant) photo/evidence slots.
// Companies can also create their own types (churches, shops, firms…) with a
// serial code, questions and photo slots — no platform help needed.
// Engine behind it: audited serials per type, area scoping, lifecycle
// statuses, supervisor oversight of the unit's staff edits/deletes, CSV export.
import { useCallback, useEffect, useRef, useState } from "react";
import type { EnvFieldDef, EnvKindDef } from "@/lib/envForms";

type AttachmentMeta = { id: string; name: string; mime: string };

type Row = {
  id: string;
  kind: string;
  kindId: string | null;
  kindName: string | null;
  kindCode: string | null;
  kindData: Record<string, string | number> | null;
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
  attachments: AttachmentMeta[];
  createdAt: string;
  updatedAt: string;
};

type KindDef = EnvKindDef & { active?: boolean; builtin: boolean };

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  OPEN: { bg: "#fdf3e7", fg: "#8a5a17" },
  IN_PROGRESS: { bg: "#eaf1fb", fg: "#1c3f6e" },
  RESOLVED: { bg: "#e9f6ee", fg: "#0a6e43" },
};
const PALETTE = ["#1c3f6e", "#0a6e43", "#b88721", "#7d3cf5", "#b0322a", "#5b6b86"];
const ACTION_LABEL: Record<string, string> = {
  ENV_CASE_CREATED: "Created",
  ENV_CASE_EDITED: "Edited",
  ENV_CASE_DELETED: "Deleted",
  ENV_CASE_STATUS: "Status",
};

function colourFor(key: string): string {
  let n = 0;
  for (let i = 0; i < key.length; i++) n = (n + key.charCodeAt(i) * 7) % 997;
  return PALETTE[n % PALETTE.length];
}

export default function EnvClient({
  areas, tenantName, role, username, adminLevel,
}: {
  areas: string[];
  tenantName: string;
  role: string;
  username: string;
  adminLevel: string | null;
}) {
  const [kinds, setKinds] = useState<KindDef[] | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [kind, setKind] = useState<string>("ALL");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [areaF, setAreaF] = useState("");
  const [statusF, setStatusF] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState("");

  // create modal
  const [open, setOpen] = useState(false);
  const [nKind, setNKind] = useState("");
  const [nArea, setNArea] = useState("");
  const [nPremises, setNPremises] = useState("");
  const [nContact, setNContact] = useState("");
  const [nTitle, setNTitle] = useState("");
  const [nDetails, setNDetails] = useState("");
  const [nData, setNData] = useState<Record<string, string>>({});
  const [nFiles, setNFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // edit modal
  const [editRow, setEditRow] = useState<Row | null>(null);
  const [eForm, setEForm] = useState({ premises: "", contact: "", title: "", details: "" });
  const [eData, setEData] = useState<Record<string, string>>({});
  const [eFiles, setEFiles] = useState<File[]>([]);

  // resolve modal
  const [resolving, setResolving] = useState<Row | null>(null);
  const [finding, setFinding] = useState("");

  // supervision feed + type manager
  const [feed, setFeed] = useState<{ id: number; action: string; by: string; details: Record<string, unknown> | null; at: string }[] | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [mName, setMName] = useState("");
  const [mCode, setMCode] = useState("");
  const [mUploads, setMUploads] = useState(0);
  const [mFields, setMFields] = useState<{ label: string; type: string; required: boolean; options: string }[]>([
    { label: "", type: "text", required: true, options: "" },
  ]);

  const isAdmin = role === "ADMIN";
  const isFull = isAdmin && adminLevel === "FULL";
  const canMove = (r: Row) => (isAdmin && adminLevel !== "VIEWER" ? true : r.officer === username);
  const canMend = (r: Row) =>
    isAdmin ? adminLevel !== "VIEWER" : r.officer === username;

  const loadKinds = useCallback(async () => {
    const r = await fetch("/api/envtools/kinds");
    if (r.ok) {
      const j = await r.json();
      setKinds(j.kinds ?? []);
      setCanManage(Boolean(j.canManage));
    }
  }, []);
  useEffect(() => { loadKinds(); }, [loadKinds]);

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

  const loadFeed = useCallback(async () => {
    if (!isAdmin || adminLevel === "VIEWER") return;
    const r = await fetch("/api/envtools/activity");
    if (r.ok) setFeed((await r.json()).feed ?? []);
  }, [isAdmin, adminLevel]);
  useEffect(() => { loadFeed(); }, [loadFeed]);

  const defFor = useCallback((key: string): KindDef | null => {
    if (!kinds) return null;
    return kinds.find((k) => k.key === key) ?? null;
  }, [kinds]);

  const openNew = (k: string) => {
    setNKind((k === "ALL" || !k) && kinds?.length ? kinds.filter((x) => x.active !== false)[0]?.key ?? kinds[0].key : k);
    setNArea(""); setNPremises(""); setNContact(""); setNTitle(""); setNDetails("");
    setNData({}); setNFiles([]); setErr(""); setFlash("");
    setOpen(true);
  };

  const nDef = defFor(nKind);
  const eDef = editRow ? defFor(editRow.kindId ? `CUSTOM:${editRow.kindId}` : editRow.kind) : null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const fd = new FormData();
      fd.append("kind", nKind);
      fd.append("area", nArea);
      fd.append("premises", nPremises);
      fd.append("contact", nContact);
      fd.append("title", nTitle);
      fd.append("details", nDetails);
      fd.append("kindData", JSON.stringify(nData));
      for (const f of nFiles) fd.append("files", f);
      const r = await fetch("/api/envtools", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.errors ? j.errors.join(" · ") : (j.error || "Could not save")); return; }
      setOpen(false); setKind(nKind);
      setFlash("Record saved with a new serial.");
      await load(); await loadFeed();
    } finally { setBusy(false); }
  }

  function startEdit(r: Row) {
    setEditRow(r);
    setEForm({ premises: r.premises, contact: r.contactPhone ?? "", title: r.title, details: r.details });
    const d: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.kindData ?? {})) d[k] = String(v);
    setEData(d); setEFiles([]); setErr(""); setFlash("");
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    setBusy(true); setErr("");
    try {
      const fd = new FormData();
      fd.append("premises", eForm.premises);
      fd.append("contact", eForm.contact);
      fd.append("title", eForm.title);
      fd.append("details", eForm.details);
      fd.append("kindData", JSON.stringify(eData));
      for (const f of eFiles) fd.append("files", f);
      const r = await fetch("/api/envtools/record/" + editRow.id, { method: "PATCH", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.errors ? j.errors.join(" · ") : (j.error || "Could not save")); return; }
      setEditRow(null);
      setFlash("Record updated — the change is on the oversight trail.");
      await load(); await loadFeed();
    } finally { setBusy(false); }
  }

  async function removeRow(r: Row) {
    if (!window.confirm(`Delete ${r.serialNumber}? The serial is retired and the action is recorded on the trail.`)) return;
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/envtools/record/" + r.id, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error || "Could not delete"); return; }
      setFlash("Record deleted — recorded on the oversight trail.");
      await load(); await loadFeed();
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
      await load(); await loadFeed();
    } finally { setBusy(false); }
  }

  function exportCsv() {
    if (!rows || !rows.length) return;
    const head = ["Serial", "Type", "Area", "Premises", "Contact", "Title", "Details", "Type answers", "Files", "Status", "Finding", "Officer", "Updated"];
    const esc = (s: unknown) => '"' + String(s ?? "").replace(/"/g, '""') + '"';
    const lines = [head.map(esc).join(",")].concat(
      rows.map((r) => {
        const def = defFor(r.kindId ? "CUSTOM:" + r.kindId : r.kind);
        const answers = r.kindData && def
          ? def.fields.map((f) => f.label + ": " + (r.kindData?.[f.key] ?? "-")).join("; ")
          : "";
        const files = (r.attachments ?? []).map((a) => a.name).join(" | ");
        return [r.serialNumber, r.kindName ?? def?.name ?? r.kind, r.electoralArea, r.premises, r.contactPhone, r.title, r.details, answers, files, r.status, r.finding, r.officer, new Date(r.updatedAt).toISOString()].map(esc).join(",");
      }),
    );
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${tenantName}-environmental-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function createKind(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const fields = mFields
        .filter((f) => f.label.trim())
        .map((f) => ({ key: f.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30), label: f.label.trim(), type: f.type, required: f.required, options: f.type === "select" ? f.options.split(",").map((o) => o.trim()).filter(Boolean) : undefined }));
      const r = await fetch("/api/envtools/kinds", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: mName, code: mCode, uploads: mUploads, fields }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not create the record type"); return; }
      setMName(""); setMCode(""); setMUploads(0);
      setMFields([{ label: "", type: "text", required: true, options: "" }]);
      setManageOpen(false);
      setFlash("Record type created — it is now in the dropdown.");
      await loadKinds();
    } finally { setBusy(false); }
  }

  async function toggleKind(id: string, active: boolean) {
    setBusy(true); setErr("");
    try {
      const cid = id.startsWith("CUSTOM:") ? id.slice(7) : id;
      const r = await fetch("/api/envtools/kinds", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cid, active }),
      });
      if (!r.ok) { const j = await r.json().catch(() => ({})); setErr(j.error || "Could not change"); return; }
      await loadKinds(); await load();
    } finally { setBusy(false); }
  }

  const visibleKinds = (kinds ?? []).filter((k) => k.builtin || k.active !== false);

  const counts = visibleKinds.map((k) => ({
    key: k.key, label: k.name, n: (rows ?? []).filter((r) => (r.kindId ? "CUSTOM:" + r.kindId : r.kind) === k.key).length,
  }));

  function dynField(f: EnvFieldDef, value: string, onChange: (v: string) => void) {
    const style = { margin: "10px 0 4px" } as const;
    return (
      <div key={f.key}>
        <label className="ev-cap" style={style}>
          {f.label}{f.required ? " *" : ""}
        </label>
        {f.type === "select" ? (
          <select className="ev-in" value={value} onChange={(e) => onChange(e.target.value)} required={f.required}>
            <option value="">Choose…</option>
            {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : f.type === "textarea" ? (
          <textarea className="ev-in" rows={2} value={value} onChange={(e) => onChange(e.target.value)} maxLength={f.max ?? 600} />
        ) : f.type === "date" ? (
          <input className="ev-in" type="date" value={value} onChange={(e) => onChange(e.target.value)} required={f.required} />
        ) : f.type === "number" ? (
          <input className="ev-in" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} required={f.required} />
        ) : (
          <input className="ev-in" value={value} onChange={(e) => onChange(e.target.value)} maxLength={f.max ?? 200} required={f.required} />
        )}
        {f.hint && <div style={{ fontSize: 11.5, color: "#8a94a2", marginTop: 3 }}>{f.hint}</div>}
      </div>
    );
  }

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
        .ev-btn.danger { color: #a12626; border-color: #e0b4b4; }
        .ev-btn:disabled { opacity: 0.55; cursor: default; }
        .ev-in { width: 100%; min-height: 46px; border: 1.5px solid #c7d0da; border-radius: 10px;
                 padding: 10px 13px; font-size: 15px; background: #fff; color: #22303c; font-family: inherit; }
        .ev-cap { display: block; font-size: 12.5px; font-weight: 700; color: #33414e; margin: 12px 0 6px; }
        .ev-ans { display: flex; gap: 6px; font-size: 13px; flex-wrap: wrap; margin-top: 6px; }
        .ev-ans span b { color: #22303c; font-weight: 700; }
        @media (max-width: 639px) { .ev-card { padding: 12px; } }
      `}</style>

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <h1 style={{ fontSize: 21, margin: 0, color: "#22303c" }}>Environmental services</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#5b6b7a" }}>
            {tenantName}: every record type has its own form. Inspections bring compliance questions and photo
            slots, complaint types bring categories — and this company can create its own types with the
            Record types button{isFull ? "" : " (primary admin)"}.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isFull && (
            <button className="ev-btn" onClick={() => setManageOpen(true)}>Record types</button>
          )}
          <button className="ev-btn primary" onClick={() => openNew(kind === "ALL" ? "" : kind)} disabled={busy || !kinds?.length}>
            + New record
          </button>
        </div>
      </div>

      <div className="ev-tabs">
        <button className={"ev-tab" + (kind === "ALL" ? " on" : "")} onClick={() => setKind("ALL")}>All</button>
        {visibleKinds.map((k) => (
          <button key={k.key} className={"ev-tab" + (kind === k.key ? " on" : "")} title={k.hint} onClick={() => setKind(k.key)}>
            {k.name}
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
      {flash && <div style={{ background: "#e9f6ee", border: "1px solid #bfe5cd", color: "#0a6e43", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 12 }}>{flash}</div>}

      {rows === null ? (
        <div className="ev-meta">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="ev-card" style={{ textAlign: "center", padding: "30px 16px" }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#22303c" }}>No records here yet</div>
          <div style={{ fontSize: 13, color: "#5b6b7a", marginTop: 4 }}>
            Choose a record type above and press + New record — each type carries its own form.
          </div>
        </div>
      ) : (
        <div>
          {rows.map((r) => {
            const dKey = r.kindId ? "CUSTOM:" + r.kindId : r.kind;
            const def = defFor(dKey);
            const label = def?.name ?? r.kindName ?? r.kind;
            const colour = def?.colour ?? colourFor(dKey);
            const st = STATUS_STYLE[r.status] ?? { bg: "#eee", fg: "#333" };
            return (
              <div key={r.id} className="ev-card">
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                  <span className="ev-serial">{r.serialNumber}</span>
                  <span className="ev-chip" style={{ background: colour + "14", color: colour }}>{label}</span>
                  <span className="ev-chip" style={{ background: st.bg, color: st.fg }}>{r.status === "IN_PROGRESS" ? "IN PROGRESS" : r.status}</span>
                  <span className="ev-meta" style={{ marginLeft: "auto" }}>
                    {r.electoralArea}{r.department ? " · " + r.department : ""} · by {r.officer} · {new Date(r.updatedAt).toLocaleString()}
                  </span>
                </div>
                <div className="ev-title">{r.title}</div>
                <div className="ev-meta">{r.premises}{r.contactPhone ? " · " + r.contactPhone : ""}</div>
                {def && r.kindData && def.fields.some((f) => (r.kindData ?? {})[f.key] !== undefined && (r.kindData ?? {})[f.key] !== "") && (
                  <div className="ev-ans">
                    {def.fields.filter((f) => (r.kindData ?? {})[f.key] !== undefined && (r.kindData ?? {})[f.key] !== "").map((f) => (
                      <span key={f.key} style={{ background: "#f4f6f9", borderRadius: 6, padding: "2px 8px" }}>
                        {f.label}: <b>{String((r.kindData ?? {})[f.key])}</b>
                      </span>
                    ))}
                  </div>
                )}
                <div className="ev-details">{r.details}</div>
                {r.finding && (
                  <div style={{ marginTop: 8, background: "#e9f6ee", border: "1px solid #bfe5cd", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#0a6e43" }}>
                    <b>Finding:</b> {r.finding}
                  </div>
                )}
                {r.attachments.length > 0 && (
                  <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {r.attachments.map((a) => (
                      <a key={a.id} href={"/api/envtools/attachments/" + a.id} target="_blank" rel="noopener"
                        style={{ fontSize: 12.5, background: "#f4f6f9", border: "1px solid #e3e9f0", borderRadius: 999, padding: "3px 10px", color: "#1c3f6e", textDecoration: "none" }}>
                        {a.name}
                      </a>
                    ))}
                  </div>
                )}
                {(canMove(r) || canMend(r)) && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    {canMove(r) && r.status !== "RESOLVED" && (
                      <>
                        {r.status === "OPEN" && <button className="ev-btn" disabled={busy} onClick={() => move(r, "IN_PROGRESS", "")}>Start working</button>}
                        <button className="ev-btn primary" disabled={busy} onClick={() => { setResolving(r); setFinding(""); }}>Mark resolved</button>
                      </>
                    )}
                    {canMend(r) && <button className="ev-btn" disabled={busy} onClick={() => startEdit(r)}>Edit</button>}
                    {canMend(r) && <button className="ev-btn danger" disabled={busy} onClick={() => removeRow(r)}>Delete</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {feed !== null && (
        <div className="ev-card" style={{ marginTop: 18 }}>
          <div style={{ fontWeight: 800, fontSize: 13.5, letterSpacing: 1, color: "#5b6b7a", marginBottom: 8 }}>
            {adminLevel === "SUPERVISOR" ? "UNIT OVERSIGHT — EVERY STAFF ACTION" : "OVERSIGHT TRAIL — ENVIRONMENTAL ACTIONS"}
          </div>
          {feed.length === 0 ? (
            <div className="ev-meta">No environmental activity recorded yet.</div>
          ) : (
            <div>
              {feed.slice(0, 30).map((f) => {
                const d = (f.details ?? {}) as Record<string, unknown>;
                return (
                <div key={f.id} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", borderTop: "1px solid #eef1f4", padding: "7px 0", fontSize: 12.5 }}>
                  <span className="ev-chip" style={{ background: "#eaf1fb", color: "#1c3f6e" }}>{ACTION_LABEL[f.action] ?? f.action}</span>
                  <span style={{ color: "#33414e" }}>
                    {String(d.serial ?? "")}
                    {d.kind ? " · " + String(d.kind) : ""}
                    {Array.isArray(d.changed) ? " · changed: " + (d.changed as string[]).join(", ") : ""}
                    {d.uploads ? " · files: " + String(d.uploads) : ""}
                  </span>
                  <span className="ev-meta" style={{ marginLeft: "auto" }}>by {f.by} · {new Date(f.at).toLocaleString()}</span>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE */}
      {open && nDef && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(12,30,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <form onSubmit={create} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 500, padding: "20px 20px 22px", boxShadow: "0 12px 40px rgba(12,30,60,0.25)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#22303c", marginBottom: 2 }}>New {nDef.name.toLowerCase()} record</div>
            <div className="ev-meta" style={{ marginBottom: 4 }}>{nDef.builtin ? nDef.hint : "Your company's own record type — serials begin " + nDef.tag + "/"}</div>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Record type</label>
            <select className="ev-in" value={nKind} onChange={(e) => { setNKind(e.target.value); setNData({}); setNFiles([]); }}>
              {visibleKinds.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}
            </select>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Area / branch</label>
            <select className="ev-in" value={nArea} onChange={(e) => setNArea(e.target.value)} required>
              <option value="">Choose…</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Premises or subject</label>
            <input className="ev-in" value={nPremises} onChange={(e) => setNPremises(e.target.value)} required maxLength={150} placeholder="e.g. Mama Efua food vendor, Central Market" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Contact number (optional)</label>
            <input className="ev-in" value={nContact} onChange={(e) => setNContact(e.target.value)} inputMode="tel" placeholder="e.g. 024 000 0000" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Title</label>
            <input className="ev-in" value={nTitle} onChange={(e) => setNTitle(e.target.value)} required maxLength={120} placeholder="Short line: e.g. Refuse dump behind the school" />
            {nDef.fields.map((f) => dynField(f, nData[f.key] ?? "", (v) => setNData({ ...nData, [f.key]: v })))}
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Details</label>
            <textarea className="ev-in" rows={4} value={nDetails} onChange={(e) => setNDetails(e.target.value)} maxLength={2000} placeholder="Findings, observations, GPS description, action needed…" />
            {nDef.uploads > 0 && (
              <>
                <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Photos / documents (JPG, PNG or PDF — up to {nDef.uploads})</label>
                <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf" multiple
                  onChange={(e) => setNFiles(Array.from(e.target.files ?? []).slice(0, nDef.uploads))}
                  style={{ width: "100%", border: "1.5px solid #c7d0da", borderRadius: 10, padding: "8px 10px", fontSize: 13.5, background: "#fff" }} />
                {nFiles.length > 0 && <div className="ev-meta" style={{ marginTop: 4 }}>{nFiles.length} file{nFiles.length === 1 ? "" : "s"} attached</div>}
              </>
            )}
            {err && <div style={{ marginTop: 10, padding: "10px 12px", background: "#fdecec", border: "1px solid #f2c4c4", borderRadius: 10, fontSize: 13, color: "#a12626" }}>{err}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button type="button" className="ev-btn" onClick={() => setOpen(false)} disabled={busy} style={{ flex: 1 }}>Cancel</button>
              <button type="submit" className="ev-btn primary" disabled={busy} style={{ flex: 2 }}>{busy ? "Saving…" : "Save record"}</button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT */}
      {editRow && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setEditRow(null); }}
          style={{ position: "fixed", inset: 0, background: "rgba(12,30,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <form onSubmit={saveEdit} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 500, padding: "20px 20px 22px", boxShadow: "0 12px 40px rgba(12,30,60,0.25)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#22303c", marginBottom: 2 }}>Edit {editRow.serialNumber}</div>
            <div className="ev-meta" style={{ marginBottom: 4 }}>
              {editRow.kindName ?? defFor(editRow.kindId ? "CUSTOM:" + editRow.kindId : editRow.kind)?.name ?? editRow.kind}
              {editRow.attachments.length > 0 ? " · evidence on file: " + editRow.attachments.map((a) => a.name).join(", ") : ""}
            </div>
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Premises or subject</label>
            <input className="ev-in" value={eForm.premises} onChange={(e) => setEForm({ ...eForm, premises: e.target.value })} required maxLength={150} />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Contact number</label>
            <input className="ev-in" value={eForm.contact} onChange={(e) => setEForm({ ...eForm, contact: e.target.value })} inputMode="tel" />
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Title</label>
            <input className="ev-in" value={eForm.title} onChange={(e) => setEForm({ ...eForm, title: e.target.value })} required maxLength={120} />
            {eDef && eDef.fields.map((f) => dynField(f, eData[f.key] ?? "", (v) => setEData({ ...eData, [f.key]: v })))}
            <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Details</label>
            <textarea className="ev-in" rows={4} value={eForm.details} onChange={(e) => setEForm({ ...eForm, details: e.target.value })} maxLength={2000} />
            {eDef && eDef.uploads > 0 && (
              <>
                <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Add photos / documents (existing ones are kept — up to {eDef.uploads} in total)</label>
                <input type="file" accept=".jpg,.jpeg,.png,.pdf" multiple
                  onChange={(e) => setEFiles(Array.from(e.target.files ?? []).slice(0, Math.max(0, eDef.uploads - editRow.attachments.length)))}
                  style={{ width: "100%", border: "1.5px solid #c7d0da", borderRadius: 10, padding: "8px 10px", fontSize: 13.5, background: "#fff" }} />
              </>
            )}
            {err && <div style={{ marginTop: 10, padding: "10px 12px", background: "#fdecec", border: "1px solid #f2c4c4", borderRadius: 10, fontSize: 13, color: "#a12626" }}>{err}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button type="button" className="ev-btn" onClick={() => setEditRow(null)} disabled={busy} style={{ flex: 1 }}>Cancel</button>
              <button type="submit" className="ev-btn primary" disabled={busy} style={{ flex: 2 }}>{busy ? "Saving…" : "Save changes"}</button>
            </div>
          </form>
        </div>
      )}

      {/* RESOLVE */}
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

      {/* RECORD TYPES MANAGER */}
      {manageOpen && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setManageOpen(false); }}
          style={{ position: "fixed", inset: 0, background: "rgba(12,30,60,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 560, padding: "20px 20px 22px", boxShadow: "0 12px 40px rgba(12,30,60,0.25)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#22303c" }}>Record types</div>
            <div className="ev-meta">The built-in six are always available. Create your own to match how this company works — a church might use "Visits", a shop "Stock checks", a clinic "Community outreach".</div>
            <div style={{ marginTop: 12 }}>
              {(kinds ?? []).filter((k) => !k.builtin).map((k) => (
                <div key={k.key} style={{ display: "flex", gap: 8, alignItems: "center", borderTop: "1px solid #eef1f4", padding: "8px 0", fontSize: 13, flexWrap: "wrap" }}>
                  <b style={{ color: "#14315c" }}>{k.name}</b>
                  <span className="ev-meta">serials {k.tag}/ · {k.fields.length} question{k.fields.length === 1 ? "" : "s"} · {k.uploads} file{k.uploads === 1 ? "" : "s"}</span>
                  <button className="ev-btn" style={{ marginLeft: "auto" }} disabled={busy} onClick={() => toggleKind(k.key, k.active === false)}>
                    {k.active === false ? "Show" : "Hide"}
                  </button>
                </div>
              ))}
              {(kinds ?? []).filter((k) => !k.builtin).length === 0 && <div className="ev-meta" style={{ padding: "6px 0" }}>No company types yet — create the first below.</div>}
            </div>

            <form onSubmit={createKind} style={{ marginTop: 14, borderTop: "1px solid #e3e9f0", paddingTop: 12 }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, color: "#33414e", marginBottom: 6 }}>Create a record type</div>
              <label className="ev-cap" style={{ margin: "8px 0 4px" }}>Name (what staff see in the dropdown)</label>
              <input className="ev-in" value={mName} onChange={(e) => setMName(e.target.value)} maxLength={40} required placeholder="e.g. Home visits, Stock checks" />
              <div style={{ display: "flex", gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Serial code (2-8 capitals, e.g. VISIT)</label>
                  <input className="ev-in" value={mCode} onChange={(e) => setMCode(e.target.value.toUpperCase())} maxLength={8} required placeholder="VISIT" style={{ textTransform: "uppercase" }} />
                </div>
                <div style={{ width: 140 }}>
                  <label className="ev-cap" style={{ margin: "10px 0 4px" }}>File slots</label>
                  <select className="ev-in" value={mUploads} onChange={(e) => setMUploads(Number(e.target.value))}>
                    <option value={0}>None</option>
                    <option value={1}>Up to 1</option>
                    <option value={2}>Up to 2</option>
                  </select>
                </div>
              </div>
              <label className="ev-cap" style={{ margin: "10px 0 4px" }}>Questions on this form</label>
              {mFields.map((f, i) => (
                <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                  <input className="ev-input" style={{ flex: "1 1 130px", minWidth: 120, border: "1.5px solid #c7d0da", borderRadius: 8, padding: "8px 10px", fontSize: 13.5 }}
                    value={f.label} onChange={(e) => { const arr = [...mFields]; arr[i] = { ...f, label: e.target.value }; setMFields(arr); }} placeholder={i === 0 ? "e.g. Zone / ward visited" : "Next question"} maxLength={60} />
                  <select className="ev-in" style={{ width: 110, minHeight: 38, padding: "6px 8px" }} value={f.type}
                    onChange={(e) => { const arr = [...mFields]; arr[i] = { ...f, type: e.target.value }; setMFields(arr); }}>
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                    <option value="select">Choice</option>
                    <option value="textarea">Long text</option>
                  </select>
                  <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, color: "#33414e" }}>
                    <input type="checkbox" checked={f.required} onChange={(e) => { const arr = [...mFields]; arr[i] = { ...f, required: e.target.checked }; setMFields(arr); }} /> Required
                  </label>
                  <button type="button" className="ev-btn" onClick={() => { const arr = mFields.filter((_, j) => j !== i); setMFields(arr.length ? arr : [{ label: "", type: "text", required: true, options: "" }]); }}>×</button>
                  {f.type === "select" && (
                    <input className="ev-in" style={{ minWidth: 180, minHeight: 38, padding: "6px 10px" }} value={f.options} placeholder="Choice options, comma separated"
                      onChange={(e) => { const arr = [...mFields]; arr[i] = { ...f, options: e.target.value }; setMFields(arr); }} />
                  )}
                </div>
              ))}
              <button type="button" className="ev-btn" style={{ marginTop: 4 }} onClick={() => setMFields([...mFields, { label: "", type: "text", required: false, options: "" }])} disabled={mFields.length >= 6}>
                + Add question
              </button>
              <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                <button type="button" className="ev-btn" onClick={() => setManageOpen(false)} style={{ flex: 1 }}>Done</button>
                <button type="submit" className="ev-btn primary" disabled={busy || !mName.trim() || !mCode.trim()} style={{ flex: 2 }}>{busy ? "Creating…" : "Create record type"}</button>
              </div>
            </form>
            {err && <div style={{ marginTop: 10, padding: "10px 12px", background: "#fdecec", border: "1px solid #f2c4c4", borderRadius: 10, fontSize: 13, color: "#a12626" }}>{err}</div>}
          </div>
        </div>
      )}
    </main>
  );
}
