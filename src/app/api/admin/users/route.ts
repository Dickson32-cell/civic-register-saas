// GET  /api/admin/users — list all users (admin only)
// PATCH /api/admin/users — approve/reject/deactivate/reactivate/makeAdmin/setAdminLevel/delete
import { NextRequest, NextResponse } from "next/server";
import { prisma, tenantId, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { ADMIN_LEVELS, AdminLevel, permsFor } from "@/lib/perms";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

// System-generated default password, e.g. cd-3f9k-2x7m (8 chars from a
// no-lookalike alphabet). Shown once, changed at first sign-in. Also used for
// "Resend first password" on accounts that have not completed first sign-in.
function generatedDefaultPassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = (n: number) => Array.from(randomBytes(n)).map((b) => abc[b % abc.length]).join("");
  return `cd-${pick(4)}-${pick(4)}`;
}

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "ADMIN")
    return NextResponse.json({ error: "Administrators only" }, { status: 403 });

  // A unit supervisor sees only their own unit's people; the FULL admin sees
  // everyone. Departments filter follows the same scope.
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const whereForDept: Record<string, unknown> = { tenantId: sTid(session), active: true };
  if (me.adminLevel === "SUPERVISOR" && me.departmentId) whereForDept.id = me.departmentId;
  else if (me.adminLevel !== "FULL") {
    return NextResponse.json({ departments: [], users: [] });
  }

    const [departments, users] = await Promise.all([
      prisma.department.findMany({
        where: { ...whereForDept },
        include: { supervisor: { select: { id: true, fullName: true } }, },
        orderBy: { createdAt: "asc" },
      }),
      prisma.appUser.findMany({
        where: { tenantId: sTid(session), ...(me.adminLevel === "SUPERVISOR" ? { OR: [{ departmentId: me.departmentId ?? "__none__" }, { id: session.sub }] } : {}) },
        orderBy: { createdAt: "asc" },
        select: {
          id: true, username: true, fullName: true,
          role: true, adminLevel: true, active: true, createdAt: true,
          viewerAreas: true, approvedAt: true, mustChangePassword: true,
          departmentId: true, department: { select: { name: true } },
        },
      }),
    ]);

    // Records created per user (from the audit trail)
    const counts = await prisma.auditLog.groupBy({
      by: ["userId"],
      where: { action: "CREATE_RECORD", tenantId: sTid(session), userId: { not: null } },
      _count: { _all: true },
    });
    const countMap = new Map(counts.map((c) => [c.userId, c._count._all]));

    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        departmentName: u.department?.name ?? null,
        recordsCreated: countMap.get(u.id) ?? 0,
      })),
      departments: departments.map((d) => ({
        id: d.id,
        name: d.name,
        kind: d.kind,
        supervisorId: d.supervisor?.id ?? null,
        supervisorName: d.supervisor?.fullName ?? null,
      })),
    });
  }

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canManageUsers)
    return NextResponse.json({ error: "Not permitted to manage staff" }, { status: 403 });

  try {
    const body = await req.json();
    const { userId, action } = body;
    if (!userId || !action)
      return NextResponse.json({ error: "userId and action required" }, { status: 400 });

    const target = await prisma.appUser.findFirst({ where: { id: userId, tenantId: sTid(session) } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.username === "admin" && action !== "deactivate" && action !== "reactivate")
      return NextResponse.json(
        { error: "The primary admin account cannot be modified this way" },
        { status: 400 }
      );

    // Resend first password: for accounts created with a system one-time
    // password that have not completed first sign-in yet (lost the slip, for
    // example). The old temporary password stops working; the new one is
    // shown once. The permanent password is never known to anyone but the
    // account holder.
    if (action === "reissueFirstPassword") {
      if (!target.mustChangePassword)
        return NextResponse.json({ error: "This account already completed first sign-in — there is no first password to resend" }, { status: 400 });
      const pw = generatedDefaultPassword();
      await prisma.appUser.update({
        where: { id: userId },
        data: { passwordHash: await bcrypt.hash(pw, 10), mustChangePassword: true },
      });
      await audit(session.sub, "PASSWORD_REISSUED", "app_user", userId, { username: target.username }, sTid(session));
      return NextResponse.json({ ok: true, created: { username: target.username, fullName: target.fullName, defaultPassword: pw } });
    }
    // Free-plan staff cap: approving a new staff consumes a seat.
    if (action === "approve") {
      const tenant = await prisma.tenant.findUnique({
        where: { id: sTid(session) },
        select: { staffSeatLimit: true, name: true },
      });
      const activeStaff = await prisma.appUser.count({
        where: { tenantId: sTid(session), role: "STAFF", active: true, approvedAt: { not: null } },
      });
      if (tenant && activeStaff >= tenant.staffSeatLimit)
        return NextResponse.json(
          {
            error: `The free plan holds ${tenant.staffSeatLimit} staff accounts (${tenant.name} has ${activeStaff}). Request more staff seats under Admin > Services.`,
          },
          { status: 403 }
        );
    }
    if (target.id === session.sub && (action === "deactivate"))
      return NextResponse.json(
        { error: "You cannot deactivate your own account" },
        { status: 400 }
      );

    let data: Record<string, unknown> = {};
    switch (action) {
      case "approve": data = { active: true, role: "STAFF", adminLevel: null, approvedAt: new Date() }; break;
      case "makeAdmin":
        data = {
          active: true,
          approvedAt: new Date(),
          role: "ADMIN",
          adminLevel: ADMIN_LEVELS.includes(body.adminLevel as AdminLevel)
            ? body.adminLevel
            : "EDITOR", // default to EDITOR when not specified
        };
        break;
      case "setAdminLevel":
        if (!ADMIN_LEVELS.includes(body.adminLevel as AdminLevel))
          return NextResponse.json({ error: "Invalid admin level" }, { status: 400 });
        if (target.username === "admin")
          return NextResponse.json({ error: "The primary admin is always FULL" }, { status: 400 });
        data = { adminLevel: body.adminLevel };
        break;
      case "reject": data = { active: false, approvedAt: new Date() }; break; // decision MADE — stays out of the approvals queue
      case "deactivate": data = { active: false }; break;
      case "reactivate": data = { active: true }; break;
      case "delete":
        // Real deletion — admin only, never self, never primary admin.
        if (target.username === "admin")
          return NextResponse.json({ error: "The primary admin account cannot be deleted" }, { status: 400 });
        if (target.id === me.id)
          return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 });
        await prisma.$transaction(async (tx) => {
          await tx.auditLog.updateMany({ where: { userId: target.id }, data: { userId: null } });
          await tx.auditLog.updateMany({ where: { entityId: target.id }, data: { entityId: null } });
          await tx.pendingEdit.updateMany({ where: { requestedBy: target.id }, data: { status: "REJECTED" } });
          await tx.appUser.delete({ where: { id: target.id } });
          await tx.auditLog.create({
            data: {
              tenantId: sTid(session),
              userId: me.id,
              action: "USER_DELETED",
              entityType: "app_user",
              entityId: null,
              details: { deletedUsername: target.username, deletedFullName: target.fullName },
            },
          });
        });
        return NextResponse.json({ ok: true, deleted: target.username });
      case "setViewerAreas":
        if (!Array.isArray(body.areas))
          return NextResponse.json({ error: "areas must be a list of electoral area names" }, { status: 400 });
        data = {
          viewerAreas: body.areas
            .filter((x: unknown) => typeof x === "string")
            .map((x: string) => x.trim())
            .filter((x: string) => x.length > 0)
            .slice(0, 40),
        };
        break;
      case "demoteToStaff":
        if (target.username === "admin")
          return NextResponse.json({ error: "The primary admin cannot be demoted" }, { status: 400 });
        data = { role: "STAFF", adminLevel: null };
        break;
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.appUser.update({ where: { id: userId }, data });
      await tx.auditLog.create({
        data: {
          tenantId: await sTid(session),
          userId: session.sub,
          action: `USER_${String(action).toUpperCase()}`,
          entityType: "app_user",
          entityId: userId,
          details: { targetUsername: target.username, before: { active: target.active, role: target.role } },
        },
      });
      return u;
    });

    return NextResponse.json({
      ok: true,
      user: { id: updated.id, username: updated.username, role: updated.role, active: updated.active },
    });
  } catch (e) {
    console.error("admin users error", e);
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}