"use client";
// UserAdmin — admin's staff management: the staff list grouped by department
// or unit, the departmental head shown first in each group, then the staff.
// Actions: approve, reject, deactivate, promote, delete.
// Responsive: card layout on phones, table on larger screens.
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type U = {
  id: string; username: string; fullName: string;
  role: string; adminLevel: string | null; active: boolean; createdAt: string;
  viewerAreas?: string[];
  recordsCreated: number;
  departmentId?: string | null;
  departmentName?: string | null;
};
type Dept = { id: string; name: string; supervisorId: string | null; supervisorName: string | null };

function RoleLabel({ u, isHead, deptName }: { u: U; isHead: boolean; deptName: string | null }) {
  if (u.role !== "ADMIN") return <>{isHead ? <>Head{deptName ? ` · ${deptName}` : ""}</> : <>Staff</>}</>;
  if (u.username === "admin") return <>Admin (Primary)</>;
  const lv = u.adminLevel || "EDITOR";
  let label = lv === "VIEWER" ? "Viewer Admin" : lv === "EDITOR" ? "Editor Admin" : "Full Admin";
  if (isHead) label += ` · Head${deptName ? ` · ${deptName}` : ""}`;
  return <>{label}</>;
}

export default function UserAdmin({ areas = [] }: { areas?: string[] }) {
  const [users, setUsers] = useState<U[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [busyId, setBusyId] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users ?? []);
      setDepts(data.departments ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // The structure he asked for: pending approvals first; then EVERY department
  // / unit as its own group with the head (supervisor) on top and the staff
  // under; then everybody working outside a department; main admin last.
  const groups = useMemo(() => {
    const active = users.filter((u) => u.active);
    const pending = users.filter((u) => !u.active);
    const headIds = new Set(depts.map((d) => d.supervisorId).filter((x): x is string => !!x));
    const out: { key: string; title: string; note: string | null; rows: U[] }[] = [];
    if (pending.length) out.push({ key: "__pending", title: `Awaiting approval (${pending.length})`, note: "They cannot sign in until approved.", rows: pending });
    const deptGroups = depts
      .filter((d) => (d.supervisorId && users.some((u) => u.id === d.supervisorId && u.active)) || active.some((u) => u.departmentId === d.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const d of deptGroups) {
      const members = active.filter((u) => u.departmentId === d.id);
      // The head belongs at the top of their unit even when they are not a
      // member row themselves (supervision is a separate appointment).
      const head = d.supervisorId ? users.find((u) => u.id === d.supervisorId && u.active) : undefined;
      const staff = members
        .filter((u) => u.id !== d.supervisorId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
      out.push({
        key: d.id,
        title: `${d.name} (${(head ? 1 : 0) + members.length})`,
        note: head ? `Departmental head: ${d.supervisorName ?? head.fullName}` : "No head appointed yet",
        rows: head ? [head, ...staff] : staff,
      });
    }
    const outside = active.filter((u) => !u.departmentId && !headIds.has(u.id) && u.username !== "admin")
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    if (outside.length) out.push({ key: "__none", title: "Not in a department yet", note: null, rows: outside });
    const primary = users.filter((u) => u.active && u.username === "admin");
    if (primary.length) out.push({ key: "__primary", title: "Primary administrator", note: null, rows: primary });
    return out;
  }, [users, depts]);

  async function act(u: U, action: string, label: string, extra?: Record<string, unknown>) {
    const needsConfirm: Record<string, string> = {
      reject: `Reject and disable ${u.username}'s registration?`,
      deactivate: `Deactivate ${u.username}? They will not be able to sign in.`,
      delete: `Permanently DELETE the account "${u.username}" (${u.fullName})?\n\nThey will lose all access and cannot be recovered. Their past records and audit history remain in the register.`,
    };
    if (needsConfirm[action] && !confirm(needsConfirm[action])) return;
    setBusyId(u.id); setMsg(""); setErr("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, action, ...extra }),
    });
    const data = await res.json();
    setBusyId("");
    if (!res.ok) { setErr(data.error || "Operation failed"); return; }
    setMsg(data.deleted ? `Account "${data.deleted}" deleted permanently` : label);
    load();
  }

  async function makeAdminFlow(u: U) {
    // Primary admin SELECTS the level when promoting
    const level = prompt(
      `Promote ${u.username} (${u.fullName}) to administrator.\n\n` +
      `Choose the access level — type one of:\n` +
      `VIEWER — can only view records and export reports (read-only)\n` +
      `EDITOR — full register powers: create, edit, pay, delete records\n` +
      `FULL — everything including staff management\n\n` +
      `Enter VIEWER, EDITOR or FULL:`
    );
    if (!level) return;
    const normalized = level.trim().toUpperCase();
    if (!["VIEWER", "EDITOR", "FULL"].includes(normalized)) {
      setErr("Invalid level — enter VIEWER, EDITOR or FULL");
      return;
    }
    await act(u, "makeAdmin", `${u.username} promoted to ${normalized} administrator`, { adminLevel: normalized });
  }

  async function changeLevelFlow(u: U) {
    const level = prompt(
      `Change admin level for ${u.username}.\nEnter VIEWER, EDITOR or FULL:`
    );
    if (!level) return;
    const normalized = level.trim().toUpperCase();
    if (!["VIEWER", "EDITOR", "FULL"].includes(normalized)) {
      setErr("Invalid level — enter VIEWER, EDITOR or FULL");
      return;
    }
    await act(u, "setAdminLevel", `${u.username} is now a ${normalized} administrator`, { adminLevel: normalized });
  }

  const [areasFor, setAreasFor] = useState<U | null>(null);
  const [areasDraft, setAreasDraft] = useState<string[]>([]);
  function openAreasFlow(u: U) {
    setAreasFor(u);
    setAreasDraft(u.viewerAreas && u.viewerAreas.length ? [...u.viewerAreas] : []);
  }
  function toggleAreaDraft(a: string) {
    setAreasDraft((d) => (d.includes(a) ? d.filter((x) => x !== a) : [...d, a]));
  }
  async function saveAreasFlow() {
    const u = areasFor;
    if (!u) return;
    const chosen = [...areasDraft];
    await act(u, "setViewerAreas", chosen.length ? `${u.username} restricted to ${chosen.length} area(s)` : `${u.username} can see ALL areas`, { areas: chosen });
    setAreasFor(null);
  }

  const pendingCount = users.filter((u) => !u.active).length;
  const headIds = useMemo(() => new Set(depts.map((d) => d.supervisorId).filter((x): x is string => !!x)), [depts]);

  function StatusBadge({ u }: { u: U }) {
    return u.active
      ? <span className="badge paid">ACTIVE</span>
      : <span className="badge unpaid">AWAITING APPROVAL</span>;
  }

  function Buttons({ u }: { u: U }) {
    if (u.username === "admin")
      return <span style={{ color: "var(--muted)", fontSize: 12 }}>(primary admin — full access)</span>;
    return (
      <div className="row-actions">
        {!u.active && (
          <>
            <button className="btn btn-green btn-sm" disabled={busyId === u.id}
              onClick={() => act(u, "approve", `${u.username} approved — they can now sign in`)}>
              Approve
            </button>
            <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
              onClick={() => act(u, "reject", `${u.username} rejected and disabled`)}>
              Reject
            </button>
          </>
        )}
        {u.active && u.role === "STAFF" && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => makeAdminFlow(u)}>
            Make Admin
          </button>
        )}
        {u.active && u.role === "ADMIN" && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => changeLevelFlow(u)}>
            Change Level
          </button>
        )}
        {u.active && u.role === "ADMIN" && u.adminLevel === "VIEWER" && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => openAreasFlow(u)}>
            Viewing Areas
          </button>
        )}
        {u.active && u.role === "ADMIN" && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => act(u, "demoteToStaff", `${u.username} returned to staff`)}>
            Demote to Staff
          </button>
        )}
        {u.active && u.role !== "ADMIN" && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => act(u, "deactivate", `${u.username} deactivated`)}>
            Deactivate
          </button>
        )}
        {!u.active && u.role === "STAFF" && users.length > 1 && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => act(u, "reactivate", `${u.username} reactivated`)}>
            Reactivate
          </button>
        )}
        <button className="btn btn-danger btn-sm" disabled={busyId === u.id}
          onClick={() => act(u, "delete", `${u.username} deleted`)}>
          Delete
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <h2>Staff Accounts</h2>
        <p className="sub">
          Staff register themselves at <code>/register</code>; you approve them here before they can sign in and enter data.
          Everyone is grouped by department or unit, with each departmental head listed above their staff.
          All accounts: {users.length} · Pending: {pendingCount}
        </p>

        {msg && <div className="ok-msg">{msg}</div>}
        {err && <div className="err">{err}</div>}

        {loading && <p style={{ color: "var(--muted)" }}>Loading…</p>}

        {/* Desktop/tablet: table grouped by department */}
        <div className="tbl-wrap only-desktop">
          <table className="tbl">
            <thead>
              <tr>
                <th>Username</th>
                <th>Full Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Records</th>
                <th>Registered</th>
                <th className="no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.key}>
                  <tr style={{ background: "var(--paper, #f4f6f4)" }}>
                    <td colSpan={7} style={{ fontWeight: 800, fontSize: 13, letterSpacing: 0.4, color: "var(--navy, #14315c)" }}>
                      {g.title}
                      {g.note && <span style={{ fontWeight: 400, color: "var(--muted)" }}> · {g.note}</span>}
                    </td>
                  </tr>
                  {g.rows.map((u) => (
                    <tr key={u.id} style={!u.active ? { background: "var(--amber-soft)" } : undefined}>
                      <td className="serial">{u.username}</td>
                      <td>{u.fullName}</td>
                      <td><RoleLabel u={u} isHead={headIds.has(u.id)} deptName={u.departmentName ?? null} /></td>
                      <td><StatusBadge u={u} /></td>
                      <td className="num">{u.recordsCreated}</td>
                      <td>{new Date(u.createdAt).toLocaleDateString("en-GB")}</td>
                      <td className="no-print"><Buttons u={u} /></td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* Phones: grouped stacked cards */}
        <div className="only-mobile">
          {groups.map((g) => (
            <div key={g.key}>
              <div style={{ fontWeight: 800, fontSize: 13.5, letterSpacing: 0.5, color: "var(--navy)", margin: "12px 0 6px" }}>
                {g.title}
                {g.note && <div style={{ fontWeight: 400, fontSize: 12, color: "var(--muted)" }}>{g.note}</div>}
              </div>
              {g.rows.map((u) => (
                <div key={u.id} className="user-card" style={!u.active ? { background: "var(--amber-soft)" } : undefined}>
                  <div className="user-card-head">
                    <div>
                      <div className="serial" style={{ fontSize: 14 }}>{u.username}</div>
                      <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                    </div>
                    <StatusBadge u={u} />
                  </div>
                  <div className="user-card-meta">
                    {u.role === "ADMIN" ? (headIds.has(u.id) ? `Head of unit${u.departmentName ? " · " + u.departmentName : ""}` : u.adminLevel === "VIEWER" ? "Viewer Admin" : u.adminLevel === "EDITOR" ? "Editor Admin" : "Full Admin") : headIds.has(u.id) ? `Head${u.departmentName ? " · " + u.departmentName : ""}` : "Staff"} · {u.recordsCreated} record{u.recordsCreated === 1 ? "" : "s"} created · joined {new Date(u.createdAt).toLocaleDateString("en-GB")}
                  </div>
                  <Buttons u={u} />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div style={{ marginTop: 14 }}>
          <Link href="/" className="btn btn-ghost">Back to Register</Link>
        </div>

        {areasFor && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(10,15,12,.45)", zIndex: 60, display: "grid", placeItems: "center" }} onClick={() => setAreasFor(null)}>
            <div style={{ background: "var(--white,#fff)", color: "var(--ink,#111827)", border: "1px solid var(--line,#e5e7eb)", borderRadius: 14, padding: 18, width: "min(440px, 92vw)", maxHeight: "82vh", overflowY: "auto", boxShadow: "0 16px 48px rgba(0,0,0,.28)" }} onClick={(e) => e.stopPropagation()}>
              <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>Areas {areasFor.username} may view</div>
              <div style={{ fontSize: 12.5, color: "var(--muted,#6b7280)", marginBottom: 12 }}>
                Tick the areas this viewer can see. Save with none ticked = see ALL areas.
              </div>
              <div style={{ display: "grid", gap: 4, marginBottom: 12 }}>
                {areas.map((a) => (
                  <label key={a} style={{ display: "flex", gap: 9, alignItems: "center", fontSize: 14, padding: "5px 4px", borderRadius: 8, border: "1px solid var(--line,#e5e7eb)", cursor: "pointer" }}>
                    <input type="checkbox" checked={areasDraft.includes(a)} onChange={() => toggleAreaDraft(a)} style={{ accentColor: "var(--navy,#034627)" }} />
                    <span>{a}</span>
                  </label>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <button className="btn btn-primary" disabled={busyId === areasFor.id} onClick={saveAreasFlow}>Save Areas</button>
                <button className="btn btn-ghost" onClick={() => setAreasFor(null)}>Cancel</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setAreasDraft([])}>Clear (see all)</button>
              </div>
              <div style={{ fontSize: 12, color: "var(--muted,#6b7280)" }}>
                Currently: {areasFor.viewerAreas && areasFor.viewerAreas.length ? areasFor.viewerAreas.join(", ") : "ALL areas"}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
