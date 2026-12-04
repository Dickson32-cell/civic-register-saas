// Home - signed-out visitors get the public landing; signed-in users get the
// CivicData desk. DEPARTMENT CONFIDENTIALITY: a department head and that
// department's staff see only their own unit's figures and records - the same
// privacy each company has, applied one level down. The Finance department
// sees the Finance console instead of Environmental services: no env counts,
// no env list, no recent env activity anywhere on their desk.
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import TopBar from "./TopBar";
import Landing from "./Landing";
import HandoverCard from "./HandoverCard";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Desk - CivicData" };

const ENV_TYPES: { key: string; label: string; note: string }[] = [
  { key: "INSPECTION", label: "Inspections", note: "Premises checklists - food vendors, markets, schools, abattoirs, hotels" },
  { key: "COMPLAINT", label: "Complaints", note: "Nuisance complaint register and abatement follow-up" },
  { key: "SURVEY", label: "Surveys", note: "Household sanitation surveys and questionnaires" },
  { key: "READING", label: "Field readings", note: "Water, food, noise, air and light/humidity readings" },
  { key: "SURVEILLANCE", label: "Vector surveillance", note: "Breeding sites, traps, drains and harbourages" },
  { key: "LOGBOOK", label: "Logbook", note: "Daily entries, spot checks, community reports, CLTS" },
];

export default async function DeskPage() {
  const session = await getSession();
  if (!session) return <Landing />;

  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");

  const tid = sTid(session);
  const perms = permsFor(me.role, me.adminLevel);
  const fullAdmin = perms.canManageUsers; // primary or promoted full admins manage users

  // Department confidentiality scope: a department head and that department's
  // staff are scoped to their unit; a person in no unit sees only their own
  // register entries; the primary/company admins oversee everything.
  const deptRow = me.departmentId
    ? await prisma.department.findUnique({ where: { id: me.departmentId }, select: { type: true } })
    : null;
  const deptType = deptRow?.type ?? null;
  const isFinanceMember = deptType === "FINANCE";
  const isSupervisor = me.role === "ADMIN" && me.adminLevel === "SUPERVISOR" && !!me.departmentId;
  const isStaff = me.role === "STAFF";
  const scopeByDept = isSupervisor || (isStaff && !!me.departmentId);
  const scopeOwnOnly = isStaff && !me.departmentId;

  const createdByDept = scopeByDept ? { createdByUser: { departmentId: me.departmentId ?? "__none__" } } : null;

  const [tenant, envByKind, envOpen, registerCount, recentEnv, depts] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tid }, select: { name: true, logoDataUrl: true } }),
    // Environmental figures: hidden entirely from the Finance department;
    // department members see their unit's figures only.
    isFinanceMember
      ? Promise.resolve([] as { kind: string; _count: { _all: number } }[])
      : prisma.envCase.groupBy({
          by: ["kind"],
          where: { tenantId: tid, ...(scopeByDept ? createdByDept! : scopeOwnOnly ? { createdBy: me.id } : {}) },
          _count: { _all: true },
        }),
    isFinanceMember
      ? Promise.resolve(0)
      : prisma.envCase.count({
          where: {
            tenantId: tid,
            status: { in: ["OPEN", "IN_PROGRESS"] },
            ...(scopeByDept ? createdByDept! : scopeOwnOnly ? { createdBy: me.id } : {}),
          },
        }),
    prisma.feePayer.count({
      where: {
        tenantId: tid,
        recordStatus: "ACTIVE",
        ...(scopeByDept ? createdByDept! : scopeOwnOnly ? { createdBy: me.id } : {}),
      },
    }),
    isFinanceMember
      ? Promise.resolve([] as { serialNumber: string; kind: string; premises: string; title: string; status: string; updatedAt: Date }[])
      : prisma.envCase.findMany({
          where: { tenantId: tid, ...(scopeByDept ? createdByDept! : scopeOwnOnly ? { createdBy: me.id } : {}) },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: { serialNumber: true, kind: true, premises: true, title: true, status: true, updatedAt: true },
        }),
    perms.canManageUsers
      ? prisma.department.findMany({
          where: { tenantId: tid, active: true },
          include: { supervisor: { select: { username: true, fullName: true } }, members: { select: { id: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const tenantName = (tenant as { name?: string } | null)?.name ?? "CivicData";
  const counts: Record<string, number> = {};
  for (const row of envByKind) counts[row.kind] = row._count._all;
  const envTotal = envByKind.reduce((a, r) => a + r._count._all, 0);

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={perms.canReviewPasswords}
          logoDataUrl={(tenant as { logoDataUrl?: string | null } | null)?.logoDataUrl ?? null} tenantName={tenantName}
          adminLevel={me.adminLevel} departmentId={me.departmentId ?? null} />
      <main className="main" style={{ padding: "20px 16px 40px" }}>
        {fullAdmin && <HandoverCard />}
        <style>{`
          .dk-hero { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: #fff;
                     border: 1px solid #d9dee3; border-left: 4px solid #14315c; padding: 16px 20px; margin-bottom: 16px; }
          .dk-hero h1 { color: #212b36; font-size: 19px; margin: 0; }
          .dk-hero p { color: #66707d; font-size: 13px; margin: 3px 0 0; }
          .dk-btn { display: inline-block; background: #14315c; color: #fff; border-radius: 0;
                    padding: 9px 18px; font-size: 13px; font-weight: 700; text-decoration: none; }
          .dk-card { background: #fff; border: 1px solid #d9dee3; border-radius: 0; padding: 16px 18px; }
          .dk-title { font-size: 15px; font-weight: 800; color: #22303c; }
          .dk-sub { font-size: 12.5px; color: #5b6b7a; }
          .dk-type { display: flex; justify-content: space-between; align-items: center; gap: 10px;
                     padding: 9px 0; border-bottom: 1px solid #eef2f6; }
          .dk-type:last-child { border-bottom: 0; }
          .dk-count { font-weight: 800; color: #1c3f6e; font-size: 14px; }
          .dk-row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: #4a586f;
                    padding: 7px 0; border-bottom: 1px solid #eef2f6; }
          .dk-row:last-child { border-bottom: 0; }
          .dk-serial { font-weight: 700; color: #1c3f6e; }
          .dk-chip { font-size: 10.5px; font-weight: 800; letter-spacing: 0.4px; padding: 2px 8px;
                     background: #e5f2e9; color: #1e6b41; }
          .dk-chip.open { background: #fdf3e7; color: #8a5a17; }
          .dk-chip.done { background: #e9f6ee; color: #0a6e43; }
          .dk-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
          @media (max-width: 720px) { .dk-grid2 { grid-template-columns: 1fr; } }
        `}</style>

        {isFinanceMember ? (
          // The Finance department's desk: its own console, no Environmental content.
          <a href="/finance" className="dk-hero" style={{ textDecoration: "none", display: "flex", color: "inherit", borderLeft: "4px solid #1c3f6e" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <h1>Finance console</h1>
              <p>Bills, payment totals, the payment ledger and approvals - the money figures stay inside the Finance department.</p>
            </div>
            <span className="dk-btn">Open Finance &rarr;</span>
          </a>
        ) : (
          <a href="/envtools" className="dk-hero" style={{ textDecoration: "none", display: "flex", color: "inherit" }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <h1>Environmental services</h1>
              <p>Inspections, nuisance complaints, sanitation surveys, field readings, vector surveillance and the daily logbook - audited serials, lifecycle follow-up. {scopeByDept ? "Your department's records only." : scopeOwnOnly ? "Your own records." : ""}</p>
            </div>
            <span className="dk-btn">Open the desk &rarr;</span>
          </a>
        )}

        <div className="dk-grid2">
          <div className="dk-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
              <div className="dk-title">Data &amp; fee register</div>
              <a href="/records" style={{ fontSize: 12.5, color: "#1c3f6e", fontWeight: 700, textDecoration: "none" }}>Open &rarr;</a>
            </div>
            <div className="dk-sub">
              {scopeByDept
                ? `Your department's entries (${tenantName}): ${registerCount.toLocaleString()} active records - bills, payments, exports and the audit trail.`
                : scopeOwnOnly
                  ? `Your own entries (${tenantName}): ${registerCount.toLocaleString()} active records.`
                  : `Premises serials (${tenantName}): ${registerCount.toLocaleString()} active records - bills, payments, exports and the audit trail.`}
            </div>
          </div>

          <div className="dk-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
              <div className="dk-title">Field mapping</div>
              <a href="/map" style={{ fontSize: 12.5, color: "#1c3f6e", fontWeight: 700, textDecoration: "none" }}>Open &rarr;</a>
            </div>
            <div className="dk-sub">GPS pins for premises and sites on the satellite basemap - verify and correct locations in the field. {scopeByDept ? "Your department's pins." : scopeOwnOnly ? "Your own pins." : ""}</div>
          </div>
        </div>

        {Array.isArray(depts) && depts.length > 0 && (
          <div className="dk-card" style={{ marginTop: 14, borderLeft: "4px solid #14315c" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
              <div className="dk-title">Departments &amp; supervisors</div>
              <a href="/admin/users" style={{ fontSize: 12.5, color: "#14315c", fontWeight: 700, textDecoration: "none" }}>Manage →</a>
            </div>
            {depts.map((dp) => (<div key={dp.id} className="dk-row">
              <div><b>{dp.name}</b> — {dp.supervisor ? "supervised by " + (dp.supervisor.fullName || dp.supervisor.username) : "no supervisor yet"}
                <span style={{ color: "#8a94a2" }}> · {dp.members.length} staff</span></div>
              <span className="dk-chip">{dp.supervisor ? "ACTIVE" : "SET UP"}</span>
            </div>))}
          </div>
        )}

        {!isFinanceMember && (
          <>
            <div className="dk-card" style={{ marginTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 2, flexWrap: "wrap", gap: 8 }}>
                <div className="dk-title">Environmental record types</div>
                <div className="dk-sub">{envTotal.toLocaleString()} total &middot; {envOpen.toLocaleString()} open or in progress{scopeByDept ? " - your department" : scopeOwnOnly ? " - yours" : ""}</div>
              </div>
              <div>
                {ENV_TYPES.map((t) => (
                  <div key={t.key} className="dk-type">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#33414e" }}>{t.label}</div>
                      <div className="dk-sub">{t.note}</div>
                    </div>
                    <div className="dk-count">{(counts[t.key] ?? 0).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>

            {recentEnv.length > 0 && (
              <div className="dk-card" style={{ marginTop: 14 }}>
                <div className="dk-title" style={{ marginBottom: 4 }}>Recent environmental activity{scopeByDept ? " - your department" : ""}</div>
                {recentEnv.map((r) => (
                  <div key={r.serialNumber} className="dk-row">
                    <div><span className="dk-serial">{r.serialNumber}</span> &middot; {r.premises} - {r.title}</div>
                    <span className={"dk-chip " + (r.status === "RESOLVED" ? "done" : "open")}>{r.status === "IN_PROGRESS" ? "IN PROGRESS" : r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
