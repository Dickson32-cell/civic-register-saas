"use client";
// UserAdmin — the single Staff & Units console.
// One place for people: units (departments) with their heads on top, staff
// under them, join-request approvals, promotion/demotion, evidence scoping and
// account deletion. System-made default passwords (created accounts change
// their own at first sign-in). FULL admin manages everything; a unit
// supervisor sees only their own unit and can add staff to it.
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type U = {
  id: string; username: string; fullName: string;
  role: string; adminLevel: string | null; active: boolean; createdAt: string;
  viewerAreas?: string[];
  recordsCreated: number;
  mustChangePassword?: boolean;
  departmentId?: string | null;
  departmentName?: string | null;
};
type Dept = { id: string; name: string; kind?: string; supervisorId: string | null; supervisorName: string | null };
type OneTime = { username: string; password: string };
type DeptX = { id: string; name: string; type: string; kind?: string; supervisor: { id: string; username: string; fullName: string } | null; members: { id: string; username: string; fullName: string; role: string; active: boolean }[]; openCases: number };
type UserLite = { id: string; username: string; fullName: string; role: string; adminLevel: string | null; departmentId: string | null };

function RoleLabel({ u, isHead, deptName }: { u: U; isHead: boolean; deptName: string | null }) {
  if (u.role !== "ADMIN") return <>{isHead ? <>Head{deptName ? ` · ${deptName}` : ""}</> : <>Staff</>}</>;
  if (u.username === "admin") return <>Admin (Primary)</>;
  const lv = u.adminLevel || "EDITOR";
  let label = lv === "VIEWER" ? "Viewer Admin" : lv === "EDITOR" ? "Editor Admin" : "Full Admin";
  if (isHead) label += ` · Head${deptName ? ` · ${deptName}` : ""}`;
  return <>{label}</>;
}

export default function UserAdmin({
  areas = [],
  adminLevel = "FULL",
  myDepartmentId = null,
}: {
  areas?: string[];
  adminLevel?: string;
  myDepartmentId?: string | null;
}) {
  const isFull = adminLevel === "FULL";
  const isSupervisor = adminLevel === "SUPERVISOR";
  const [users, setUsers] = useState<U[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [busyId, setBusyId] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  // unit management (FULL)
  const [newUnitType, setNewUnitType] = useState<string>("GENERAL");
  const [newUnitKind, setNewUnitKind] = useState<string>("DEPARTMENT");
  const [unitPick, setUnitPick] = useState<Record<string, string>>({});
  const [movePick, setMovePick] = useState<Record<string, string>>({});
  const [oneTime, setOneTime] = useState<Record<string, OneTime>>({});
  const [pwBox, setPwBox] = useState<{ username: string; password: string } | null>(null);
  const [deptData, setDeptData] = useState<{ departments: DeptX[]; staffWithoutDept: UserLite[]; users: UserLite[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users ?? []);
      setDepts(data.departments ?? []);
    }
    setLoading(false);
    const d = await fetch("/api/departments").catch(() => null);
    if (d && d.ok) setDeptData(await d.json());
  }, []);
  useEffect(() => { load(); }, [load]);

  const deptOpenCases = (id: string) => (deptData?.departments.find((x) => x.id === id)?.openCases ?? 0);

  async function unitCall(method: string, body?: unknown, qs?: string): Promise<{ created?: { username: string; fullName: string; defaultPassword?: string } } | null> {
    setBusyId("unit");
    setErr("");
    try {
      const r = await fetch("/api/departments" + (qs ?? ""), {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not do that"); return null; }
      await load();
      return j;
    } finally { setBusyId(""); }
  }

  // NOTE: an automatic "keystroke never reached React" self-heal lived here
  // until 5 Dec — it misfired on mobile keyboards (they send double input
  // events per letter) and closed the keyboard mid-word. Removed. A plain
  // anchor below ("Reload console") is the manual escape hatch that works even
  // when every script on the page is dead.

  // The structure: pending approvals first, then each unit (head first, staff
  // under), then people outside a unit, then the primary administrator.
  const groups = useMemo(() => {
    const active = users.filter((u) => u.active);
    const pending = users.filter((u) => !u.active);
    const headIds = new Set(depts.map((d) => d.supervisorId).filter((x): x is string => !!x));
    const out: { key: string; title: string; note: string | null; rows: U[] }[] = [];
    if (pending.length && isFull) out.push({ key: "__pending", title: `Awaiting approval (${pending.length})`, note: "They cannot sign in until approved.", rows: pending });
    const visibleDepts = isSupervisor ? depts.filter((d) => d.id === myDepartmentId) : depts;
    const deptGroups = visibleDepts
      .filter((d) => (d.supervisorId && users.some((u) => u.id === d.supervisorId && u.active)) || active.some((u) => u.departmentId === d.id))
      .sort((a, b) =>
        (a.kind ?? "DEPARTMENT") === (b.kind ?? "DEPARTMENT")
          ? a.name.localeCompare(b.name)
          : (a.kind ?? "DEPARTMENT") < (b.kind ?? "DEPARTMENT") ? -1 : 1);
    for (const d of deptGroups) {
      const members = active.filter((u) => u.departmentId === d.id);
      const head = d.supervisorId ? users.find((u) => u.id === d.supervisorId && u.active) : undefined;
      const staff = members
        .filter((u) => u.id !== d.supervisorId && u.username !== "admin")
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
      const kindLabel = d.kind === "UNIT" ? "Unit" : "Department";
      out.push({
        key: d.id,
        title: `${d.name} — ${kindLabel} (${(head ? 1 : 0) + members.length})`,
        note: head ? `${kindLabel === "Unit" ? "Unit head" : "Departmental head"}: ${d.supervisorName ?? head.fullName}` : `No head appointed yet`,
        rows: head ? [head, ...staff] : staff,
      });
    }
    const outside = active.filter((u) => !u.departmentId && !headIds.has(u.id) && u.username !== "admin" && u.role === "STAFF")
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    if (outside.length && isFull) out.push({ key: "__none", title: "Not in a department yet", note: null, rows: outside });
    // The Administration: the account that registered the company (primary),
    // plus any administrator-level account that is not serving as a unit head.
    const adminRows = active
      .filter((u) => u.role === "ADMIN" && (u.username === "admin" || (!headIds.has(u.id) && !u.departmentId)))
      .sort((a, b) => (a.username === "admin" ? -1 : 1) - (b.username === "admin" ? -1 : 1));
    if (adminRows.length && isFull)
      out.push({ key: "__admin", title: "Administration", note: "The account that registered this company — it oversees every unit and is not a unit head.", rows: adminRows });
    return out;
  }, [users, depts, isFull, isSupervisor, myDepartmentId]);

  const pendingCount = users.filter((u) => !u.active).length;
  const headIds = useMemo(() => new Set(depts.map((d) => d.supervisorId).filter((x): x is string => !!x)), [depts]);
  // People the FULL admin can move between units: active, not the primary
  // admin, not currently serving as a unit head.
  const movePool = useMemo(
    () => users.filter((u) => u.active && u.username !== "admin" && !headIds.has(u.id)),
    [users, headIds]
  );

  // Click a person's name: if they are still on their first sign-in, a fresh
  // one-time cd- password is shown (the old slip stops working). If they
  // already chose their own password, the desk explains that instead. Safe:
  // only the account holder ever knows their real password.
  async function showFirstPassword(u: U) {
    if (busyId) return;
    if (!u.mustChangePassword) {
      setMsg(`${u.fullName} (${u.username}) has already set their own password — it is theirs alone. To hand the role to someone else, remove them from the unit card and create a fresh head.`);
      setErr("");
      return;
    }
    setBusyId(u.id); setErr(""); setMsg("");
    const r = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: u.id, action: "reissueFirstPassword" }) });
    const j = await r.json().catch(() => ({}));
    setBusyId("");
    if (!r.ok) { setErr(j.error || "Could not show the first password"); return; }
    setPwBox({ username: j.created?.username ?? u.username, password: j.created?.defaultPassword ?? "" });
    load();
  }

  // A person's name is clickable whenever the head's password could matter:
  // pending accounts show the one-time password; already-set accounts explain.
  function nameClickable(u: U): boolean {
    return isFull && u.username !== "admin" && !!u.active;
  }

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

  function StatusBadge({ u }: { u: U }) {
    return u.active
      ? <span className="badge paid">ACTIVE</span>
      : <span className="badge unpaid">AWAITING APPROVAL</span>;
  }

  function Buttons({ u }: { u: U }) {
    if (u.username === "admin")
      return <span style={{ color: "var(--muted)", fontSize: 12 }}>(primary admin — full access)</span>;
    // A unit head is managed through their unit's card (remove head, add
    // staff) — company-level admin buttons do not apply to them.
    const isHead = headIds.has(u.id) || (u.role === "ADMIN" && u.adminLevel === "SUPERVISOR");
    if (!isFull) return null; // a unit supervisor sees their unit; account lifecycle stays with the main admin
    return (
      <div className="row-actions">
        {isHead && <span style={{ color: "var(--muted)", fontSize: 12 }}>(unit head — managed on the unit card)</span>}
        {!u.active && !isHead && (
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
        {u.active && u.role === "STAFF" && !isHead && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => makeAdminFlow(u)}>
            Make Admin
          </button>
        )}
        {u.active && u.role === "ADMIN" && !isHead && u.username !== "admin" && (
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
        {u.active && u.role === "ADMIN" && !isHead && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => act(u, "demoteToStaff", `${u.username} returned to staff`)}>
            Demote to Staff
          </button>
        )}
        {u.active && u.mustChangePassword && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => void showFirstPassword(u)}
            title="Shows the one-time first password again (a fresh one is generated; the old slip stops working)">
            Show first password
          </button>
        )}
        {u.active && u.role !== "ADMIN" && !isHead && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => act(u, "deactivate", `${u.username} deactivated`)}>
            Deactivate
          </button>
        )}
        {u.active && u.role === "STAFF" && u.departmentId && (
          <button className="btn btn-ghost btn-sm" disabled={busyId === u.id}
            onClick={() => { if (confirm(`Release ${u.fullName} from ${u.departmentName || "their unit"}? They stay as staff, outside any unit.`)) unitCall("PATCH", { id: u.departmentId, action: "removeStaff", userId: u.id }); }}>
            Remove from unit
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

  function OneTimeBox({ id, box }: { id: string; box: OneTime }) {
    if (!box.password) return null;
    return (
      <div style={{ background: "#f4faf6", border: "1px solid #bfe5cd", borderLeft: "3px solid #1e6b41", borderRadius: 10, padding: "10px 12px", margin: "8px 0" }}>
        <div style={{ fontWeight: 800, fontSize: 13, color: "#1e6b41" }}>Account created — one-time password</div>
        <div style={{ fontSize: 13, color: "#33414e", marginTop: 4 }}>
          Username <b style={{ color: "#14315c" }}>{box.username}</b> · first password <b style={{ color: "#14315c" }}>{box.password}</b>
        </div>
        <div style={{ fontSize: 12, color: "#5b6b7a", marginTop: 3 }}>
          Show it to them once — at their first sign-in the system makes them choose a password of their own before anything else.
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard?.writeText(box.password); }}>Copy password</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setOneTime({ ...oneTime, [id]: { username: "", password: "" } })}>Done</button>
        </div>
      </div>
    );
  }

  // Tiny native-input form pattern: the Full name / Username boxes are plain
  // browser inputs (no React state per keystroke). Whatever the page's state —
  // even a half-loaded stale tab — typing always lands in the box, and the
  // Create press reads the boxes directly. This kills the whole "can't type"
  // class on these two small forms.
  function cardInputs(d: DeptX) {
    const el = document.querySelector(`[data-dept-card="${d.id}"]`);
    const fullName = el?.querySelector<HTMLInputElement>('input[data-f="fullname"]')?.value.trim() ?? "";
    const username = el?.querySelector<HTMLInputElement>('input[data-f="username"]')?.value.trim() ?? "";
    return { fullName, username };
  }
  function clearCardInputs(d: DeptX) {
    const el = document.querySelector(`[data-dept-card="${d.id}"]`);
    for (const f of ['input[data-f="fullname"]', 'input[data-f="username"]']) {
      const i = el?.querySelector<HTMLInputElement>(f);
      if (i) i.value = "";
    }
  }
  function validateHeadForm(d: DeptX): string | null {
    const { fullName, username } = cardInputs(d);
    if (fullName.length < 2 || fullName.length > 80) return "Write the head's full name (2-80 characters).";
    if (!/^[a-z0-9._-]{3,30}$/i.test(username)) return "Username must be 3-30 letters, numbers, dots, dashes or underscores.";
    return null;
  }

  async function submitHead(d: DeptX) {
    const problem = validateHeadForm(d);
    if (problem) { setErr(problem); return; }
    const { fullName, username } = cardInputs(d);
    const action = d.supervisor ? "createStaff" : "createSupervisor";
    const j = await unitCall("PATCH", { id: d.id, action, fullName, username });
    if (j?.created) {
      setOneTime({ ...oneTime, [d.id]: { username: j.created.username, password: j.created.defaultPassword ?? "" } });
      setErr("");
      clearCardInputs(d);
    }
  }

  function UnitCard({ d }: { d: DeptX }) {
    const pick = unitPick[d.id] ?? "";
    const canCreateStaff = isFull || (isSupervisor && myDepartmentId === d.id);
    return (
      <div className="card" style={{ marginBottom: 10 }} data-dept-card={d.id}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ color: "#14315c", fontSize: 14.5 }}>{d.name}</b>
          <span className="badge" style={{ background: "#eef2f0", color: "#44546a" }}>{d.kind === "UNIT" ? "UNIT" : "DEPARTMENT"}</span>
          {d.type === "FINANCE" && <span className="badge" style={{ background: "#eaf1fb", color: "#1c3f6e" }}>FINANCE</span>}
          <span style={{ fontSize: 12.5, color: "#5b6b7a" }}>
            Head: {d.supervisor ? (
              (() => {
                const headU = users.find((x) => x.id === d.supervisor?.id);
                const clickable = isFull && headU && headU.username !== "admin";
                return clickable ? (
                  <span title={headU?.mustChangePassword ? "Click to show the one-time first password" : "Click for password options"}
                    style={{ cursor: "pointer", textDecoration: "underline dotted" }}
                    onClick={() => { if (headU) void showFirstPassword(headU); }}>
                    {d.supervisor.fullName} ({d.supervisor.username})
                  </span>
                ) : `${d.supervisor.fullName} (${d.supervisor.username})`;
              })()
            ) : "none yet"} · {d.members.length} member{d.members.length === 1 ? "" : "s"} · {deptOpenCases(d.id)} open env. record{deptOpenCases(d.id) === 1 ? "" : "s"}
          </span>
        </div>
        {oneTime[d.id]?.password ? <OneTimeBox id={d.id} box={oneTime[d.id]} /> : null}
        {canCreateStaff && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#33414e", marginBottom: 6 }}>
              {d.supervisor ? "Add staff to this unit" : d.kind === "UNIT" ? "Create the unit head account" : "Create the departmental head account"}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input className="dp-in" style={{ flex: "1 1 170px", minWidth: 150 }} placeholder="Full name" data-f="fullname" defaultValue="" maxLength={80} />
              <input className="dp-in" style={{ flex: "1 1 130px", minWidth: 130 }} placeholder="Username (3-30)" data-f="username" defaultValue="" maxLength={30} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              <button className="btn btn-primary btn-sm" disabled={busyId === "unit"}
                onClick={() => void submitHead(d)}>
                {d.supervisor ? "Add staff" : "Create head"}
              </button>
            </div>
          </div>
        )}
        {isFull && !d.supervisor && (deptData?.staffWithoutDept ?? []).length > 0 && (
          <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select className="rg-select" style={{ minWidth: 200 }} value={pick} onChange={(e) => setUnitPick({ ...unitPick, [d.id]: e.target.value })} aria-label="Pick an existing person as head">
              <option value="">Appoint an existing person as head…</option>
              {(deptData?.staffWithoutDept ?? []).map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.username})</option>)}
            </select>
            <button className="btn btn-ghost btn-sm" disabled={busyId === "unit" || !pick}
              onClick={() => unitCall("PATCH", { id: d.id, action: "setSupervisor", userId: pick })}>
              Appoint head
            </button>
          </div>
        )}
        {isFull && (
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button className="btn btn-ghost btn-sm" disabled={busyId === "unit"}
              onClick={async () => {
                const n = prompt(`Rename "${d.name}" — type the new name:`, d.name);
                if (!n || n.trim().length < 2) return;
                const j = await unitCall("PATCH", { id: d.id, action: "rename", name: n.trim() });
                if (j) void 0;
              }}>
              Rename
            </button>
            {(movePool ?? []).filter((s) => s.departmentId !== d.id).length > 0 && (
              <>
                <select className="rg-select" style={{ maxWidth: 260 }} value={movePick[d.id] ?? ""} onChange={(e) => setMovePick({ ...movePick, [d.id]: e.target.value })} aria-label="Move someone into this unit">
                  <option value="">Move someone into this unit…</option>
                  {(movePool ?? []).filter((s) => s.departmentId !== d.id).map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.username}){s.departmentName ? ` · from ${s.departmentName}` : ""}</option>
                  ))}
                </select>
                <button className="btn btn-ghost btn-sm" disabled={busyId === "unit" || !(movePick[d.id])}
                  onClick={async () => { const uid = movePick[d.id]; setMovePick({ ...movePick, [d.id]: "" }); await unitCall("PATCH", { id: d.id, action: "assignStaff", userId: uid }); }}>
                  Move in
                </button>
              </>
            )}
            {d.supervisor && (
              <button className="btn btn-ghost btn-sm" disabled={busyId === "unit"}
                onClick={() => { if (confirm(`Remove ${d.supervisor?.fullName} as head of ${d.name}? They return to the staff pool.`)) unitCall("PATCH", { id: d.id, action: "deleteSupervisor" }); }}>
                Remove head
              </button>
            )}
            <button className="btn btn-danger btn-sm" disabled={busyId === "unit"}
              onClick={() => { if (confirm(`Delete the unit "${d.name}"? Its people are released (they stay as staff, no longer in a unit).`)) unitCall("DELETE", null, "?id=" + d.id); }}>
              Delete unit
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <h2>Staff &amp; units</h2>
        <p className="sub" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <span style={{ flex: "1 1 260px" }}>
            Everyone in {isSupervisor ? "your unit" : "this company"} — grouped by department or unit with each
            head listed above their staff. {isFull ? "Create units, appoint heads, add staff (the system makes their first password; they choose their own at first sign-in), and manage accounts here." : "Add staff to your unit below; account approvals stay with the main administrator."}
            {isFull ? ` Accounts: ${users.length} · Pending: ${pendingCount}` : ""}
          </span>
          {/* Plain anchor on purpose: it navigates even when the page's scripts are dead (stale tab). */}
          <a href="/admin/users" style={{ whiteSpace: "nowrap", fontSize: 12.5, color: "#1c3f6e", fontWeight: 600 }}>Reload console</a>
        </p>

        {msg && <div className="ok-msg">{msg}</div>}
        {err && <div className="err">{err}</div>}
        {loading && <p style={{ color: "var(--muted)" }}>Loading…</p>}
        {pwBox?.password && (
          <div style={{ background: "#f4faf6", border: "1px solid #bfe5cd", borderLeft: "3px solid #1e6b41", borderRadius: 10, padding: "10px 12px", margin: "8px 0" }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: "#1e6b41" }}>New first password — show once</div>
            <div style={{ fontSize: 13, color: "#33414e", marginTop: 4 }}>
              Username <b style={{ color: "#14315c" }}>{pwBox.username}</b> · first password <b style={{ color: "#14315c" }}>{pwBox.password}</b>
            </div>
            <div style={{ fontSize: 12, color: "#5b6b7a", marginTop: 3 }}>
              They sign in with it and choose their own password. At no point does anyone else know their real password.
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard?.writeText(pwBox.password); }}>Copy password</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setPwBox(null)}>Done</button>
            </div>
          </div>
        )}

        {isFull && (
          <div className="card" style={{ marginBottom: 12, background: "var(--paper, #f6fbf7)" }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, letterSpacing: 0.5, color: "#33414e", marginBottom: 8 }}>UNITS</div>
            {(deptData?.departments ?? []).map((d) => <UnitCard key={d.id} d={d} />)}
            {(deptData?.departments ?? []).length === 0 && <div style={{ fontSize: 13, color: "#5b6b7a", marginBottom: 8 }}>No units yet — create the first one below.</div>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              <input className="dp-in" style={{ flex: "1 1 200px", minWidth: 180 }} placeholder="Name, e.g. Field Team B" data-f="unitname" defaultValue="" maxLength={80} />
              <select className="rg-select" style={{ width: 170 }} value={newUnitKind} onChange={(e) => setNewUnitKind(e.target.value)} aria-label="Department or unit">
                <option value="DEPARTMENT">Department (main office)</option>
                <option value="UNIT">Unit (smaller group)</option>
              </select>
              <select className="rg-select" style={{ width: 140 }} value={newUnitType} onChange={(e) => setNewUnitType(e.target.value)} aria-label="Unit type">
                <option value="GENERAL">General</option>
                <option value="FINANCE">Finance</option>
              </select>
              <button className="btn btn-primary btn-sm" disabled={busyId === "unit"}
                onClick={async () => {
                  const name = (document.querySelector<HTMLInputElement>('input[data-f="unitname"]')?.value ?? "").trim();
                  if (name.length < 2) { setErr("Give the department or unit a name (2-80 characters)."); return; }
                  const j = await unitCall("POST", { name, type: newUnitType, kind: newUnitKind });
                  if (j) {
                    const i = document.querySelector<HTMLInputElement>('input[data-f="unitname"]');
                    if (i) i.value = "";
                    setErr("");
                  }
                }}>
                + Create
              </button>
            </div>
          </div>
        )}
        {isSupervisor && (deptData?.departments ?? []).map((d) => <UnitCard key={d.id} d={d} />)}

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
                      <td className="serial">
                        {nameClickable(u) ? (
                          <span title={u.mustChangePassword ? "Click to show the one-time first password" : "Click for password options"}
                            style={{ cursor: "pointer", textDecoration: "underline dotted" }}
                            onClick={() => void showFirstPassword(u)}>
                            {u.username}
                          </span>
                        ) : u.username}
                      </td>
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
                      <div className="serial" style={{ fontSize: 14, ...(nameClickable(u) ? { cursor: "pointer", textDecoration: "underline dotted" } : {}) }}
                      title={nameClickable(u) ? (u.mustChangePassword ? "Tap to show the one-time first password" : "Tap for password options") : undefined}
                      onClick={() => { if (nameClickable(u)) void showFirstPassword(u); }}>
                      {u.username}
                    </div>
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
