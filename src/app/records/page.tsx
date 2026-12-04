// /records — the full data & fee register. The signed-in home is the CivicData
// desk; the register lives here so the first thing officers see after login is
// the product desk, not a council fee table. (The staff join page keeps /register.)
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import RegisterTable from "../RegisterTable";
import SmsPanel from "../SmsPanel";
import LicenseGate from "../LicenseGate";
import TopBar from "../TopBar";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Records — CivicData" };

export default async function RecordsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");

  const perms = permsFor(me.role, me.adminLevel);
  const tenant = (await prisma.tenant.findUnique({
    where: { id: sTid(session) },
    select: { logoDataUrl: true, areas: true, name: true, labelsArea: true, labelsMainFee: true, labelsExtraFee: true, feeSuggestions: true },
  })) ?? null;
  const labels = {
    area: tenant?.labelsArea || "Area / Branch",
    mainFee: tenant?.labelsMainFee || "Main fee",
    extraFee: tenant?.labelsExtraFee || "Extra fee",
  };

  const rawAreas: { area: string; code?: string | null }[] =
    tenant && Array.isArray((tenant as { areas?: unknown }).areas)
      ? ((tenant as { areas: unknown }).areas as { area: string; code?: string | null }[]).map((a) => ({ area: a.area, code: a.code ?? null }))
      : [];
  const areasForRegister = rawAreas;

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={perms.canReviewPasswords} logoDataUrl={tenant?.logoDataUrl ?? null}
          tenantName={(tenant as { name?: string } | null)?.name ?? null}
          adminLevel={me.adminLevel} departmentId={me.departmentId ?? null} />
      <main className="main">
        {sTid(session) === "adweso" && perms.canManageUsers === true && (
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
            <SmsPanel allowed={true} />
          </div>
        )}
        <RegisterTable
          areas={areasForRegister}
          isAdmin={me.role === "ADMIN"}
          // Money figures live in the Finance console now — the general
          // register shows people and premises, not amounts.
          moneyVisible={false}
          canDelete={perms.canDeleteRecords}
          canEditDirect={perms.canEditRecords}
          canCreate={perms.canCreateRecords}
          canPay={perms.canRecordPayments}
          smsSendable={sTid(session) === "adweso" && perms.canManageUsers === true}
          currentUsername={me.username}
          tenantName={(tenant as { name?: string } | null)?.name ?? ""}
          labels={labels}
          feeSuggestions={tenant?.feeSuggestions ?? false}
        />
        <LicenseGate />
      </main>
    </div>
  );
}
