"use client";
// TopBar — professional navigation across PC, tablet and phone.
// PC/tablet: one clean row — brand + primary tabs + Approvals + [Admin v] +
// theme toggle + [Account v] (Change Password / Log out). No wrapping.
// Phone: compact bar + a 5-tab bottom bar (Home/Environment/Records/Map/More)
// and a More sheet carrying Departments/Finance/Approvals/admin tools/account.
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";

const I = {
  chevron: <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8l7 7 7-7" /></svg>,
  pw: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="10.5" width="16" height="9.5" rx="2" /><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" /></svg>,
};

export default function TopBar({ username, role, canReviewPasswords, logoDataUrl: logoProp, tenantName, adminLevel, departmentId }: { username: string; role: string; canReviewPasswords?: boolean; logoDataUrl?: string | null; tenantName?: string | null; adminLevel?: string | null; departmentId?: string | null }) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [pwOpen, setPwOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [financeOk, setFinanceOk] = useState<boolean | null>(null);
  const [envOk, setEnvOk] = useState<boolean | null>(null);
  useEffect(() => {
    // Finance console visibility: the FULL admin, or a supervisor heading the
    // FINANCE department. One lightweight probe; 403 hides the tab.
    fetch("/api/finance").then((r) => setFinanceOk(r.ok ? true : false)).catch(() => setFinanceOk(false));
    // Environment section visibility: the Finance department does not see
    // Environmental records at all, so its people lose the tab (403 probe).
    fetch("/api/envtools/list").then((r) => setEnvOk(r.status === 403 ? false : true)).catch(() => setEnvOk(false));
  }, []);
  const fullAdmin = role === "ADMIN" && adminLevel === "FULL";
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  // Approvals badge — how many decisions wait in the queues.
  useEffect(() => {
    if (role !== "ADMIN") return;
    let stop = false;
    const load = () => fetch("/api/admin/approvals")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!stop && j?.counts) setPendingCount(j.counts.total as number); })
      .catch(() => {});
    load();
    const t = setInterval(load, 90000);
    return () => { stop = true; clearInterval(t); };
  }, [role]);

  // close dropdowns on route change
  useEffect(() => { setAdminOpen(false); setAcctOpen(false); }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  async function submitPwChange(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(""); setPwErr(""); setPwBusy(true);
    const res = await fetch("/api/auth/password-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
    });
    const data = await res.json();
    setPwBusy(false);
    if (!res.ok) { setPwErr((data.errors && data.errors[0]) || data.error || "Failed"); return; }
    setPwMsg(data.message);
    setCurPw(""); setNewPw("");
  }

  const on = (p: string) => "nav-link" + (pathname.startsWith(p) ? " nav-on" : "");

  return (
    <header className="topbar">
      <a className="brand" href="/" style={{ textDecoration: "none" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoProp || "/logo.jpg"} alt="Institution logo" className="brand-logo" />
        <div>
          <div className="t1">{tenantName || "CivicData"}</div>
          <div className="t2">on CivicData</div>
        </div>
      </a>

      {/* PRIMARY TABS — one row, never wraps */}
      <nav className={"primary-nav" + (pwOpen ? " pw-open-shift" : "")} aria-label="Primary">
        <a href="/" className={pathname === "/" ? "nav-link nav-on" : "nav-link"}>Home</a>
        {envOk !== false && <a href="/envtools" className={on("/envtools")}>Environment</a>}
        <a href="/records" className={on("/records")}>Records</a>
        {financeOk === true && <a href="/finance" className={on("/finance")}>Finance</a>}
                    {role === "ADMIN" && <a href="/admin/users" className={on("/admin/users")}>Staff &amp; units</a>}
        <a href="/map" className={on("/map")}>Map</a>
        {role === "ADMIN" && (
          <a href="/admin/approvals" className={on("/admin/approvals")}>
            Approvals{pendingCount ? <span className="nav-badge">{pendingCount > 99 ? "99+" : pendingCount}</span> : null}
          </a>
        )}
        {fullAdmin && (
          <div className="nav-drop">
            <button type="button" className="nav-link" aria-expanded={adminOpen} onClick={() => { setAdminOpen(!adminOpen); setAcctOpen(false); }}>
              Admin {I.chevron}
            </button>
            {adminOpen && (
              <div className="drop-panel" role="menu">
                <a role="menuitem" href="/admin/interface">Interface</a>
                <a role="menuitem" href="/admin/services">Services</a>
                <a role="menuitem" href="/admin/edits">Edit requests</a>
                {canReviewPasswords && <a role="menuitem" href="/admin/passwords">Password requests</a>}
                <a role="menuitem" href="/api-docs" hidden>—</a>
              </div>
            )}
          </div>
        )}
      </nav>

      <div className="tb-right">
        <ThemeToggle />
        <div className="nav-drop">
          <button type="button" className="who-chip" aria-expanded={acctOpen} onClick={() => { setAcctOpen(!acctOpen); setAdminOpen(false); }}>
            <b>{username}</b><span className="who-sub">· {role === "ADMIN" ? "Admin" : "Staff"}</span>{I.chevron}
          </button>
          {acctOpen && (
            <div className="drop-panel" role="menu">
              <div className="drop-head">{username} · {role === "ADMIN" ? "Administrator" : "Staff"}</div>
              <button role="menuitem" type="button" onClick={() => { setAcctOpen(false); setPwOpen((o) => !o); setPwMsg(""); setPwErr(""); }}>{I.pw} Change password</button>
              <button role="menuitem" type="button" className="drop-danger" onClick={logout}>Log out</button>
            </div>
          )}
        </div>
      </div>

      {/* Change Password panel — flows below the bar (no overlay) */}
      {pwOpen && (
        <form className="card pw-panel" onSubmit={submitPwChange}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 14, margin: 0 }}>Change Password</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPwOpen(false)}>Close</button>
          </div>
          {pwErr && <div className="err" style={{ fontSize: 12 }}>{pwErr}</div>}
          {pwMsg && <div className="ok-msg" style={{ fontSize: 12 }}>{pwMsg}</div>}
          <label className="fld"><span className="cap">Current Password</span>
            <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required /></label>
          <label className="fld"><span className="cap">New Password (min 8 chars)</span>
            <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required minLength={8} /></label>
          <button className="btn btn-primary btn-sm" disabled={pwBusy} style={{ width: "100%", justifyContent: "center" }}>
            {pwBusy ? "Submitting..." : "Request Change"}
          </button>
        </form>
      )}

      {/* ---- PHONE: bottom tab bar + More sheet ---- */}
      <nav className="tabbar" aria-label="Main navigation">
        <a className={"tab" + (pathname === "/" ? " on" : "")} href="/">
          <span className="tic"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11.2 12 4l9 7.2" /><path d="M5.4 9.6V20h13.2V9.6" /></svg></span>
          <span>Home</span>
        </a>
        {envOk !== false && <a className={"tab" + (pathname.startsWith("/envtools") ? " on" : "")} href="/envtools">
          <span className="tic"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18" /><path d="M6 21V8l6-4 6 4v13" /><path d="M10 21v-5a2 2 0 0 1 4 0v5" /></svg></span>
          <span>Desk</span>
        </a> }
        <a className={"tab" + (pathname.startsWith("/records") ? " on" : "")} href="/records">
          <span className="tic"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" /></svg></span>
          <span>Records</span>
        </a>
        <a className={"tab" + (pathname.startsWith("/map") ? " on" : "")} href="/map">
          <span className="tic"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.7-6.5-10.4A6.5 6.5 0 0 1 12 4a6.5 6.5 0 0 1 6.5 6.6C18.5 15.3 12 21 12 21Z" /><circle cx="12" cy="10.5" r="2.2" /></svg></span>
          <span>Map</span>
        </a>
        <button type="button" className="tab" onClick={() => setMoreOpen(true)}>
          <span className="tic"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg></span>
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <>
          <div className="tb-scrim" onClick={() => setMoreOpen(false)} />
          <div className="tb-sheet" role="dialog" aria-label="More menu">
            <div className="grip" />
            <div className="g5">
              {financeOk === true && <a className="gi" href="/finance">Finance console</a>}
                          {role === "ADMIN" && <a className="gi" href="/admin/users">Staff &amp; units</a>}
                          {role === "ADMIN" && <a className="gi" href="/admin/approvals">Approvals{pendingCount ? ` (${pendingCount})` : ""}</a>}
                          {fullAdmin && <a className="gi" href="/admin/interface">Interface</a>}
                          {fullAdmin && <a className="gi" href="/admin/services">Services</a>}
                          {fullAdmin && <a className="gi" href="/admin/edits">Edit requests</a>}
              {fullAdmin && canReviewPasswords && <a className="gi" href="/admin/passwords">Password requests</a>}
              <button type="button" className="gi" onClick={() => { setMoreOpen(false); setPwOpen((s) => !s); setPwMsg(""); setPwErr(""); }}>Change password</button>
            </div>
            <div className="tb-foot">
              <span><b>{username}</b> · {role === "ADMIN" ? "Administrator" : "Staff"}</span>
              <span className="tb-foot-actions">
                <span className="tb-quiet" onClick={() => setMoreOpen(false)}>Close</span>
                <button type="button" className="tb-danger" onClick={logout}>Log out</button>
              </span>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
