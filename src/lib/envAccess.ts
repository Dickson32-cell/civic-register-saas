// Environmental records belong to field / environment units. The Finance
// department works in the Finance console — its people do not see
// Environmental records at all. The main administrator oversees everything.
import { prisma, getFullUser } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const ENV_BLOCKED_MSG =
  "The Finance department works in the Finance console — Environmental records are not part of this department.";

export async function envBlocked(session: { role?: string }): Promise<boolean> {
  const me = await getFullUser(session as never);
  if (!me || !me.active) return true;
  if (!me.departmentId) return false; // admins without a unit oversee all departments
  const dept = await prisma.department.findUnique({
    where: { id: me.departmentId },
    select: { type: true },
  });
  return dept?.type === "FINANCE";
}
