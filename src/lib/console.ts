// role-scoped console visibility — the single source of truth for which
// console sections each role sees. The main admin sees everything; a supervisor
// sees their unit (plus the finance console and approvals authority when they
// head the FINANCE department); staff see only their own work.
import { prisma } from "@/lib/db";
import type { Perms } from "@/lib/perms";

export type Console = {
  isAdmin: boolean;
  fullAdmin: boolean;
  supervisor: boolean;
  financeApprover: boolean; // heads the FINANCE department (or the main admin)
  canSeeMoney: boolean; // finance console access (figures, per-area, payments)
  canReviewSubmissions: boolean; // approves field officers' edit requests
};

export async function consoleFor(
  userId: string,
  _tenantId: string,
  role: string,
  adminLevel: string | null,
  perms: Perms,
  departmentId: string | null,
): Promise<Console> {
  void userId;
  const fullAdmin = role === "ADMIN" && adminLevel === "FULL";
  const supervisor = role === "ADMIN" && adminLevel === "SUPERVISOR";
  let financeApprover = fullAdmin;
  if (!financeApprover && supervisor && departmentId) {
    const myDept = await prisma.department.findUnique({ where: { id: departmentId }, select: { type: true } });
    financeApprover = myDept?.type === "FINANCE";
  }
  const canSeeMoney = fullAdmin || financeApprover;
  const canReviewSubmissions = fullAdmin || (supervisor && financeApprover);
  return { isAdmin: role === "ADMIN", fullAdmin, supervisor, financeApprover, canSeeMoney, canReviewSubmissions };
}

export async function financeDeptId(tenantId: string): Promise<string | null> {
  const d = await prisma.department.findFirst({ where: { tenantId, type: "FINANCE", active: true }, select: { id: true } });
  return d?.id ?? null;
}
