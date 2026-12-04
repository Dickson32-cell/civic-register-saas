"use client";
// DeptClient — the departments & supervisors admin, Office-paper look.
// FULL admin: create departments, appoint supervisors, move staff, rename.
// SUPERVISOR: read-only view of their own unit.
import { useCallback, useEffect, useState } from "react";

type Dept = {
  id: string;
  name: string;
  supervisor: { id: string; username: string; fullName: string } | null;
  members: { id: string; username: string; fullName: string; role: string; active: boolean }[];
  openCases: number;
};
type UserLite = { id: string; username: string; fullName: string; role: string; adminLevel: string | null; departmentId: string | null };

export default function DeptClient({ username, fullName, adminLevel, manageUsers, departmentId }: {
  username: string; fullName: string; adminLevel: string; manageUsers: boolean; departmentId: string | null;
}) {
  const [data, setData] = useState<{ departments: Dept[]; staffWithoutDept: UserLite[]; users: UserLite[] } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("GENERAL");
  const [supPick, setSupPick] = useState<Record<string, string>>({});
  const [supForm, setSupForm] = useState<{ fullName: string; username: string }>({ fullName: "", username: "" });
  const [created, setCreated] = useState<Record<string, { username: string; password: string }>>({});
  const [staffForm, setStaffForm] = useState<{ fullName: string; username: string }>({ fullName: "", username: "" });
  const [staffCreated, setStaffCreated] = useState<Record<string, { username: string; password: string }>>({});
  const [staffPick, setStaffPick] = useState<Record<string, string>>({});
  const isFull = adminLevel === "FULL";

  const load = useCallback(async () => {
    const r = await fetch("/api/departments");
    if (r.ok) setData(await r.json());
  }, []);
  useEffect(() => { load(); }, [load]);

  async function send(method: string, body?: unknown, qs?: string) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/departments" + (qs ?? ""), {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not do that"); return false; }
      await load();
      return true;
    } finally { setBusy(false); }
  }

  // Like send(), but hands back the parsed body — the create-account calls
  // need the one-time default password the system generated.
  async function sendCapturing(method: string, body?: unknown) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/departments", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not do that"); return null; }
      await load();
      return j as { created?: { username: string; fullName: string; defaultPassword?: string } };
    } finally { setBusy(false); }
  }

  async function createDept(e: React.FormEvent) {
    e.preventDefault();
    if (await send("POST", { name: newName, type: newType })) setNewName("");
  }

  const d = data;

  return (
    <main className="main" style={{ padding: "18px 16px 40px", background: "#f5f6f4", minHeight: "calc(100vh - 52px)" }}>
      <style>{`
        .dp-mast { border: 1px solid #d9dee3; border-left: 4px solid #14315c; background: #fff; padding: 16px 20px; margin-bottom: 16px; }
        .dp-mast h1 { font-size: 19px; color: #212b36; margin: 0; }
        .dp-mast p { font-size: 12.5px; color: #66707d; margin: 4px 0 0; }
        .dp-card { background: #fff; border: 1px solid #d9dee3; margin-bottom: 14px; }
        .dp-card .h { padding: 11px 16px; border-bottom: 1px solid #e6eaee; font-size: 12px; font-weight: 800; letter-spacing: 1.2px; color: #5b6774; }
        .dp-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #eef1f4; flex-wrap: wrap; }
        .dp-row:last-child { border-bottom: 0; }
        .dp-name { font-weight: 800; color: #212b36; font-size: 14px; }
        .dp-meta { font-size: 12px; color: #8a94a2; display: block; margin-top: 2px; }
        .dp-tag { font-size: 10px; font-weight: 800; letter-spacing: .6px; padding: 2px 8px; border-radius: 0; }
        .t-green { background: #e5f2e9; color: #1e6b41; } .t-amber { background: #fbf0dc; color: #906215; }
        .t-navy { background: #e8eef7; color: #14315c; }
        .dp-btn { border: 1px solid #c3cad2; background: #fff; color: #14315c; font-size: 12px; font-weight: 700; padding: 7px 12px; cursor: pointer; }
        .dp-btn.primary { background: #14315c; border-color: #14315c; color: #fff; }
        .dp-btn:disabled { opacity: .5; cursor: default; }
        .dp-in { border: 1px solid #c3cad2; background: #fff; font-size: 13px; padding: 8px 10px; color: #212b36; font-family: inherit; }
        .dp-chip { display: inline-block; background: #eef1f4; border: 1px solid #e0e5ea; color: #43506b; font-size: 11.5px; padding: 4px 9px; margin: 2px 4px 2px 0; }
        .dp-chip small { color: #8a94a2; margin-left: 6px; }
        .dp-chip button { border: 0; background: #eef1f4; color: #b0322a; font-weight: 800; cursor: pointer; margin-left: 6px; font-size: 11.5px; padding: 0 2px; }
        .dp-over { font-size: 11.5px; color: #8a94a2; margin: 10px 2px 0; }
        .dp-err { background: #fdecec; border: 1px solid #f2c4c4; color: #a12626; padding: 10px 14px; font-size: 13px; margin-bottom: 12px; }
      `}</style>
      <div className="dp-mast">
        <h1>Departments &amp; supervisors</h1>
        <p>{isFull
          ? "Create departments, appoint a supervisor for each and place staff in units. You oversee every department, every staff action and every record."
          : `Your unit. You manage its records and staff; the main administrator oversees everything.`}</p>
      </div>
      {err && <div className="dp-err" style={{ borderRadius: 0 }}>{err}</div>}

      {d === null ? (
        <div style={{ color: "#66707d", fontSize: 13 }}>Loading…</div>
      ) : d.departments.length === 0 ? (
        <div className="dp-card" style={{ textAlign: "center", padding: "28px 16px" }}>
          <div style={{ fontWeight: 800, color: "#212b36" }}>No departments yet</div>
          <div style={{ fontSize: 12.5, color: "#66707d", marginTop: 4 }}>
            {isFull ? "Create the first department below, then appoint its supervisor." : "The main administrator has not created units yet."}
          </div>
        </div>
      ) : (
        d.departments.map((dept) => (
          <div key={dept.id} className="dp-card">
            <div className="h" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 800, fontSize: 14, color: "#212b36", letterSpacing: 0.2 }}>
                {dept.name.toUpperCase()}
                {(dept as { type?: string }).type === "FINANCE" && <span className="dp-tag t-navy" style={{ marginLeft: 8 }}>FINANCE</span>}
              </span>
              <span>
                <span className="dp-tag t-navy" style={{ marginLeft: 8 }}>{dept.members.length} STAFF</span>
                <span className="dp-tag t-amber" style={{ marginLeft: 6 }}>{dept.openCases} OPEN</span>
                {isFull && <button disabled={busy} onClick={() => { if (confirm(`Delete the department "${dept.name}"? Its supervisor and staff are released (accounts kept), then the unit is removed.`)) send("DELETE", undefined, "?id=" + dept.id); }} style={{ marginLeft: 10, background: "#fff", border: "1px solid #d9dee3", color: "#b0322a", fontWeight: 700, fontSize: 12, padding: "4px 10px", cursor: "pointer" }}>Delete unit</button>}
              </span>
            </div>
            <div className="dp-row">
              <div>
                <span className="dp-name">Supervisor</span>
                <span className="dp-meta">{dept.supervisor ? dept.supervisor.fullName + " (@" + dept.supervisor.username + ")" : "— none appointed yet"}</span>
              </div>
              <span className={"dp-tag " + (dept.supervisor ? "t-green" : "t-amber")}>{dept.supervisor ? "ACTIVE" : "SET UP"}</span>
            </div>
            {(isFull || (adminLevel === "SUPERVISOR" && departmentId === dept.id)) && staffCreated[dept.id] && (
              <div className="dp-row" style={{ background: "#f4faf6", borderLeft: "3px solid #1e6b41", display: "block" }}>
                <span className="dp-name" style={{ display: "block", color: "#1e6b41" }}>Staff account created</span>
                <span className="dp-meta" style={{ display: "block", marginTop: 4 }}>
                  Username <b style={{ color: "#14315c" }}>{staffCreated[dept.id].username}</b> ·
                  System-made first password <b style={{ color: "#14315c" }}>{staffCreated[dept.id].password}</b>
                </span>
                <span className="dp-meta" style={{ display: "block", marginTop: 4 }}>
                  Show it to them once — at their first sign-in the system makes them choose a password of their own before anything else.
                </span>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="dp-btn" onClick={() => { void navigator.clipboard?.writeText(staffCreated[dept.id].password); }}>Copy password</button>
                  <button className="dp-btn" onClick={() => setStaffCreated({ ...staffCreated, [dept.id]: { username: "", password: "" } })}>Done</button>
                </div>
              </div>
            )}
            <div className="dp-row">
              <div style={{ flex: 1, minWidth: 220 }}>
                <span className="dp-name">Staff in this unit</span>
                <div style={{ marginTop: 6 }}>
                  {dept.members.length === 0 ? <span className="dp-meta" style={{ marginTop: 0 }}>None yet</span> :
                    dept.members.map((m) => (
                      <span key={m.id} className="dp-chip">{m.fullName || m.username}
                        <small>{m.role === "ADMIN" ? (m.id === dept.supervisor?.id ? "supervisor" : "admin") : "staff"}</small>
                        {m.id === dept.supervisor?.id && isFull && <button disabled={busy} onClick={() => { if (confirm(`Remove ${m.username} as supervisor of ${dept.name}? Their account returns to the staff pool.`)) send("PATCH", { id: dept.id, action: "deleteSupervisor" }); }} title="Remove as supervisor (account becomes staff)">Remove as supervisor</button>}
                        {m.id !== dept.supervisor?.id && m.role === "STAFF" && (adminLevel === "SUPERVISOR" && departmentId === dept.id) &&
                          <button disabled={busy} onClick={() => { if (confirm(`Delete the staff account ${m.username}? This cannot be undone.`)) send("PATCH", { id: dept.id, action: "deleteStaff", userId: m.id }); }} title="Delete this staff account">Delete</button>}
                        {m.id !== dept.supervisor?.id && isFull && <button disabled={busy} onClick={() => send("PATCH", { id: dept.id, action: "removeStaff", userId: m.id })} title="Move out of the unit">✕</button>}
                      </span>
                    ))}
                </div>
              </div>
              {created[dept.id] && (
                <div className="dp-row" style={{ background: "#f4faf6", borderLeft: "3px solid #1e6b41", display: "block" }}>
                  <span className="dp-name" style={{ display: "block", color: "#1e6b41" }}>Supervisor account created</span>
                  <span className="dp-meta" style={{ display: "block", marginTop: 4 }}>
                    Username <b style={{ color: "#14315c" }}>{created[dept.id].username}</b> ·
                    System-made first password <b style={{ color: "#14315c" }}>{created[dept.id].password}</b>
                  </span>
                  <span className="dp-meta" style={{ display: "block", marginTop: 4 }}>
                    Give it to them once — at their first sign-in they choose a password of their own before anything else.
                  </span>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button className="dp-btn" onClick={() => { void navigator.clipboard?.writeText(created[dept.id].password); }}>Copy password</button>
                    <button className="dp-btn" onClick={() => setCreated({ ...created, [dept.id]: { username: "", password: "" } })}>Done</button>
                  </div>
                </div>
              )}
              {isFull && (
                <div className="dp-row" style={{ display: "block" }}>
                  <span className="dp-name">Create the supervisor account</span>
                  <span className="dp-meta">You choose the username; the SYSTEM makes the first password and the supervisor changes it at their first sign-in.</span>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    <input className="dp-in" style={{ flex: "1 1 170px" }} placeholder="Full name, e.g. Amoako Mensah" value={supForm.fullName} onChange={(e) => setSupForm({ ...supForm, fullName: e.target.value })} maxLength={80} />
                    <input className="dp-in" style={{ flex: "1 1 130px" }} placeholder="Username (3-30)" value={supForm.username} onChange={(e) => setSupForm({ ...supForm, username: e.target.value.trim() })} maxLength={30} autoCapitalize="off" spellCheck={false} />
                    <button className="dp-btn primary" disabled={busy || supForm.fullName.trim().length < 2 || !/^[a-z0-9._-]{3,30}$/i.test(supForm.username)}
                      onClick={async () => {
                        const j = await sendCapturing("PATCH", { id: dept.id, action: "createSupervisor", fullName: supForm.fullName.trim(), username: supForm.username.trim() });
                        if (j?.created) {
                          setCreated({ ...created, [dept.id]: { username: j.created.username, password: j.created.defaultPassword ?? "" } });
                          setSupForm({ fullName: "", username: "" });
                        }
                      }}>Create account</button>
                  </div>
                </div>
              )}
              {(isFull || (adminLevel === "SUPERVISOR" && departmentId === dept.id)) && (
                <div className="dp-row" style={{ display: "block" }}>
                  <span className="dp-name">Add staff to this unit</span>
                  <span className="dp-meta">Create the staff account — the SYSTEM makes the first password; they choose their own the first time they sign in.</span>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    <input className="dp-in" style={{ flex: "1 1 170px" }} placeholder="Full name" value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} maxLength={80} />
                    <input className="dp-in" style={{ flex: "1 1 130px" }} placeholder="Username (3-30)" value={staffForm.username} onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value.trim() })} maxLength={30} autoCapitalize="off" spellCheck={false} />
                    <button className="dp-btn primary" disabled={busy || staffForm.fullName.trim().length < 2 || !/^[a-z0-9._-]{3,30}$/i.test(staffForm.username)}
                      onClick={async () => {
                        const j = await sendCapturing("PATCH", { id: dept.id, action: "createStaff", fullName: staffForm.fullName.trim(), username: staffForm.username.trim() });
                        if (j?.created) {
                          setStaffCreated({ ...staffCreated, [dept.id]: { username: j.created.username, password: j.created.defaultPassword ?? "" } });
                          setStaffForm({ fullName: "", username: "" });
                        }
                      }}>+ Add staff</button>
                  </div>
                </div>
              )}
              {isFull && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 250 }}>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select className="dp-in" style={{ flex: 1 }} value={supPick[dept.id] ?? ""} onChange={(e) => setSupPick({ ...supPick, [dept.id]: e.target.value })}>
                      <option value="">Or appoint an existing user…</option>
                      {d.users.filter((u) => u.username !== "admin" && u.username !== dept.supervisor?.username).map((u) => (
                        <option key={u.id} value={u.id}>{u.fullName || u.username} (@{u.username})</option>
                      ))}
                    </select>
                    <button className="dp-btn" disabled={busy || !supPick[dept.id]} onClick={() => send("PATCH", { id: dept.id, action: "setSupervisor", userId: supPick[dept.id] })}>Appoint</button>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select className="dp-in" style={{ flex: 1 }} value={staffPick[dept.id] ?? ""} onChange={(e) => setStaffPick({ ...staffPick, [dept.id]: e.target.value })}>
                      <option value="">Add staff to this unit…</option>
                      {d.users.filter((u) => u.username !== "admin" && u.departmentId === null && u.id !== dept.supervisor?.id).map((u) => (
                        <option key={u.id} value={u.id}>{u.fullName || u.username} (@{u.username}) — {u.role}</option>
                      ))}
                    </select>
                    <button className="dp-btn" disabled={busy || !staffPick[dept.id]} onClick={() => send("PATCH", { id: dept.id, action: "assignStaff", userId: staffPick[dept.id] })}>Add</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))
      )}

      {isFull && (
        <form onSubmit={createDept} className="dp-card" style={{ padding: "14px 16px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.1, color: "#5b6774" }}>NEW DEPARTMENT</span>
          <input className="dp-in" style={{ flex: 1, minWidth: 200 }} placeholder="e.g. Waste Management or Finance & Accounts" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} required />
          <select className="dp-in" value={newType} onChange={(e) => setNewType(e.target.value)} title="A FINANCE department holds the money figures and approves field officers' submissions">
            <option value="GENERAL">General unit</option>
            <option value="FINANCE">Finance department (approves + holds money figures)</option>
          </select>
          <button className="dp-btn primary" disabled={busy || newName.trim().length < 2}>+ Create department</button>
        </form>
      )}

      <p className="dp-over">
        Main administrator: {fullName ? fullName + " " : ""}(@{username}) — oversees all units. Supervisors manage only their own department's records and staff.
      </p>
    </main>
  );
}
