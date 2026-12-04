// Departments page — the main administrator creates departments, appoints a
// supervisor for each and assigns staff. Supervisors manage only their own
// unit; the main admin oversees everything. Office-paper look.
import { redirect } from "next/navigation";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser, prisma } from "@/lib/db";
import { permsFor } from "@/lib/perms";
import TopBar from "../TopBar";
import DeptClient from "./DeptClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Departments — CivicData" };

export default async function DepartmentsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");
  if (session.role !== "ADMIN") redirect("/");

  const tenant = (await prisma.tenant.findUnique({
    where: { id: sTid(session) },
    select: { name: true, logoDataUrl: true },
  })) ?? null;

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={permsFor(me.role, me.adminLevel).canReviewPasswords}
          logoDataUrl={(tenant as { logoDataUrl?: string | null } | null)?.logoDataUrl ?? null}
          tenantName={(tenant as { name?: string } | null)?.name ?? null}
          adminLevel={me.adminLevel} departmentId={me.departmentId ?? null} />
      <DeptClient
        username={me.username}
        fullName={me.fullName ?? ""}
        adminLevel={me.adminLevel ?? ""}
        manageUsers={permsFor(me.role, me.adminLevel).canManageUsers}
        departmentId={me.departmentId ?? null}
      />
    </div>
  );
}
