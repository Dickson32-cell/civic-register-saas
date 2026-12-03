// Home — signed-out visitors get the public landing; signed-in users get the register.
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, tenantId, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import RegisterTable from "./RegisterTable";
import SmsPanel from "./SmsPanel";
import LicenseGate from "./LicenseGate";
import TopBar from "./TopBar";
import Landing from "./Landing";

export default async function HomePage() {
  const session = await getSession();

  // PUBLIC LANDING — the product is shown first; sign-in and staff signup
  // surface where they belong, not as a wall.
  if (!session) return <Landing />;

  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");

  const perms = permsFor(me.role, me.adminLevel);
  const tenant = (await prisma.tenant.findUnique({
    where: { id: sTid(session) },
    select: { logoDataUrl: true, areas: true, name: true },
  })) ?? null;

  const rawAreas: { area: string; code?: string | null }[] =
    tenant && Array.isArray((tenant as { areas?: unknown }).areas)
      ? ((tenant as { areas: unknown }).areas as { area: string; code?: string | null }[]).map((a) => ({ area: a.area, code: a.code ?? null }))
      : [];
  const areasForRegister = rawAreas.length ? rawAreas : [];
  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={perms.canReviewPasswords} logoDataUrl={tenant?.logoDataUrl ?? null}
          tenantName={(tenant as { name?: string } | null)?.name ?? null} />
      <main className="main">
        <a href="/envtools" style={{ display: "block", background: "#eaf1fb", border: "1px solid #c7d8f0", color: "#1c3f6e", borderRadius: 12, padding: "12px 16px", textDecoration: "none", marginBottom: 10 }}>
          <span style={{ fontWeight: 800, fontSize: 14.5 }}>Environmental services</span>
          <span style={{ fontSize: 13, opacity: 0.85 }}> — inspections, nuisance complaints, surveys, field readings, vector surveillance and the daily logbook, with audited serials. Open the desk →</span>
        </a>
        {sTid(session) === "adweso" && perms.canManageUsers === true && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
            <SmsPanel allowed={true} />
          </div>
        )}
        <RegisterTable
          areas={areasForRegister}
          isAdmin={me.role === "ADMIN"}
          moneyVisible={perms.canViewMoneyTotals}
          canDelete={perms.canDeleteRecords}
          canEditDirect={perms.canEditRecords}
          canCreate={perms.canCreateRecords}
          canPay={perms.canRecordPayments}
          smsSendable={sTid(session) === "adweso" && perms.canManageUsers === true}
          currentUsername={me.username}
          tenantName={(tenant as { name?: string } | null)?.name ?? ""}
        />
        <LicenseGate />
      </main>
    </div>
  );
}