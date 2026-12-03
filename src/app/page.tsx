// Home - signed-out visitors get the public landing; signed-in users get the
// CivicData desk: a neutral product overview (environmental services first,
// then the records register, map and admin tools) instead of a council fee
// table. Counts are read server-side for the signed-in company only.
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import TopBar from "./TopBar";
import Landing from "./Landing";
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

  const tid = sTid(session);
  const perms = permsFor(me.role, me.adminLevel);

  const [tenant, envByKind, envOpen, registerCount, recentEnv] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tid }, select: { name: true, logoDataUrl: true } }),
    prisma.envCase.groupBy({ by: ["kind"], where: { tenantId: tid }, _count: { _all: true } }),
    prisma.envCase.count({ where: { tenantId: tid, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    prisma.feePayer.count({ where: { tenantId: tid, recordStatus: "ACTIVE" } }),
    prisma.envCase.findMany({
      where: { tenantId: tid },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { serialNumber: true, kind: true, premises: true, title: true, status: true, updatedAt: true },
    }),
  ]);

  const tenantName = (tenant as { name?: string } | null)?.name ?? "CivicData";
  const counts: Record<string, number> = {};
  for (const row of envByKind) counts[row.kind] = row._count._all;
  const envTotal = envByKind.reduce((a, r) => a + r._count._all, 0);

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={perms.canReviewPasswords}
          logoDataUrl={(tenant as { logoDataUrl?: string | null } | null)?.logoDataUrl ?? null} tenantName={tenantName} />
      <main className="main" style={{ padding: "20px 16px 40px" }}>
        <style>{`
          .dk-hero { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: #1c3f6e;
                     border-radius: 14px; padding: 18px 20px; margin-bottom: 16px; }
          .dk-hero h1 { color: #fff; font-size: 20px; margin: 0; }
          .dk-hero p { color: #c9d6ea; font-size: 13px; margin: 3px 0 0; }
          .dk-btn { display: inline-block; background: #fff; color: #1c3f6e; border-radius: 999px;
                    padding: 9px 18px; font-size: 13.5px; font-weight: 800; text-decoration: none; }
          .dk-card { background: #fff; border: 1px solid #e3e9f0; border-radius: 12px; padding: 16px 18px; }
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
          .dk-chip { font-size: 10.5px; font-weight: 800; letter-spacing: 0.4px; padding: 2px 8px; border-radius: 999px;
                     background: #eaf1fb; color: #1c3f6e; }
          .dk-chip.open { background: #fdf3e7; color: #8a5a17; }
          .dk-chip.done { background: #e9f6ee; color: #0a6e43; }
          .dk-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
          @media (max-width: 720px) { .dk-grid2 { grid-template-columns: 1fr; } }
        `}</style>

        <a href="/envtools" className="dk-hero" style={{ textDecoration: "none" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1>Environmental services</h1>
            <p>Inspections, nuisance complaints, sanitation surveys, field readings, vector surveillance and the daily logbook - audited serials, area scoping, lifecycle follow-up.</p>
          </div>
          <span className="dk-btn">Open the desk &rarr;</span>
        </a>

        <div className="dk-grid2">
          <div className="dk-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
              <div className="dk-title">Data &amp; fee register</div>
              <a href="/records" style={{ fontSize: 12.5, color: "#1c3f6e", fontWeight: 700, textDecoration: "none" }}>Open &rarr;</a>
            </div>
            <div className="dk-sub">Premises serials ({tenantName}): {registerCount.toLocaleString()} active records - bills, payments, exports and the audit trail.</div>
          </div>

          <div className="dk-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
              <div className="dk-title">Field mapping</div>
              <a href="/map" style={{ fontSize: 12.5, color: "#1c3f6e", fontWeight: 700, textDecoration: "none" }}>Open &rarr;</a>
            </div>
            <div className="dk-sub">GPS pins for premises and environmental sites on the satellite basemap - verify and correct locations in the field.</div>
          </div>
        </div>

        <div className="dk-card" style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 2, flexWrap: "wrap", gap: 8 }}>
            <div className="dk-title">Environmental record types</div>
            <div className="dk-sub">{envTotal.toLocaleString()} total &middot; {envOpen.toLocaleString()} open or in progress</div>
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
            <div className="dk-title" style={{ marginBottom: 4 }}>Recent environmental activity</div>
            {recentEnv.map((r) => (
              <div key={r.serialNumber} className="dk-row">
                <div><span className="dk-serial">{r.serialNumber}</span> &middot; {r.premises} - {r.title}</div>
                <span className={"dk-chip " + (r.status === "RESOLVED" ? "done" : "open")}>{r.status === "IN_PROGRESS" ? "IN PROGRESS" : r.status}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
