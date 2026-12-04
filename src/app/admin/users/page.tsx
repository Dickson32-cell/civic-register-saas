// Admin page — Staff & Units: the single people console (units + heads + the
// grouped staff register). FULL admins manage everything; a unit supervisor
// sees only their own unit and can add staff to it.
import { redirect } from "next/navigation";
import { getFullUser } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";
import TopBar from "@/app/TopBar";
import UserAdmin from "./UserAdmin";
import { ELECTORAL_AREAS } from "@/lib/db";

export default async function AdminUsersPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const me = await getFullUser(session);
  if (!me || me.role !== "ADMIN" || (me.adminLevel !== "FULL" && me.adminLevel !== "SUPERVISOR")) redirect("/");
  if (me.mustChangePassword) redirect("/first-password");

  return (
    <div className="shell">
      <TopBar username={me.username} role={me.role} canReviewPasswords={permsFor(me.role, me.adminLevel).canReviewPasswords} />
      <main className="main">
        <UserAdmin
          areas={ELECTORAL_AREAS.map((a) => a.area)}
          adminLevel={me.adminLevel ?? "FULL"}
          myDepartmentId={me.departmentId ?? null}
        />
      </main>
    </div>
  );
}
