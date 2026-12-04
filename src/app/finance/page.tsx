// /finance — the Finance department console: grand figures, per-area money
// summary, the payment ledger, and the approval queue for field officers'
// payment entries and record edits. Access: the Finance department's supervisor
// + the main administrator. Office-paper look.
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import { consoleFor } from "@/lib/console";
import TopBar from "../TopBar";
import FinanceClient from "./FinanceClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Finance — CivicData" };

export default async function FinancePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");

  const perms = permsFor(me.role, me.adminLevel);
  const con = await consoleFor(me.id, sTid(session), me.role, me.adminLevel, perms, me.departmentId ?? null);
  if (!con.canSeeMoney) redirect("/");

  const tenant = (await prisma.tenant.findUnique({
    where: { id: sTid(session) },
    select: { name: true, logoDataUrl: true },
  })) ?? null;

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={perms.canReviewPasswords}
          logoDataUrl={(tenant as { logoDataUrl?: string | null } | null)?.logoDataUrl ?? null}
          tenantName={(tenant as { name?: string } | null)?.name ?? null}
          adminLevel={me.adminLevel ?? ""}
          departmentId={me.departmentId ?? null} />
      <FinanceClient fullName={me.fullName ?? ""} username={me.username} fullAdmin={con.fullAdmin} />
    </div>
  );
}
