// /api/departments — the department & supervisor structure.
// GET   — list: full admin sees all (with counts); a supervisor sees only their own unit.
// POST  — create a department (full admin only).
// PATCH — rename / setSupervisor / assignStaff / removeStaff (full admin only).
// DELETE — deactivate a department (full admin only; blocked while staff are in it).
// setSupervisor promotes the user to role ADMIN + adminLevel SUPERVISOR and puts
// them in the unit; appointing the supervisor is the main admin's oversight job.
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

// System-generated default password, e.g. cd-3f9k-2x7m (8 chars from a
// no-lookalike alphabet). Shown once on creation, changed at first sign-in.
function generatedDefaultPassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = (n: number) => Array.from(randomBytes(n)).map((b) => abc[b % abc.length]).join("");
  return `cd-${pick(4)}-${pick(4)}`;
}
import { NextRequest, NextResponse } from "next/server";
import { prisma, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Administrators only" }, { status: 403 });
  const tid = sTid(session);

  const where: Record<string, unknown> = { tenantId: tid, active: true };
  if (me.adminLevel === "SUPERVISOR" && me.departmentId) where.id = me.departmentId;
  else if (me.adminLevel !== "FULL") {
    return NextResponse.json({ departments: [], staffWithoutDept: [], users: [] }); // other admin levels: none to manage
  }

  const [departments, users] = await Promise.all([
    prisma.department.findMany({
      where,
      include: { supervisor: { select: { id: true, username: true, fullName: true } }, members: { select: { id: true, username: true, fullName: true, role: true, active: true } } },

      orderBy: { createdAt: "asc" },
    }),
    prisma.appUser.findMany({
      where: { tenantId: tid, active: true },
      select: { id: true, username: true, fullName: true, role: true, adminLevel: true, departmentId: true },
    }),
  ]);

  const deptOpen = await prisma.envCase.groupBy({
    by: ["createdBy"],
    where: { tenantId: tid, status: { in: ["OPEN", "IN_PROGRESS"] }, createdByUser: { departmentId: { not: null } } },
    _count: { _all: true },
  });
  const userToOpen = new Map(deptOpen.map((r) => [r.createdBy, r._count._all]));

  const staffWithoutDept = users.filter((u) => !u.departmentId && u.role === "STAFF");

  return NextResponse.json({
    departments: departments.map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      kind: d.kind,
      createdAt: d.createdAt,
      supervisor: d.supervisor ? { id: d.supervisor.id, username: d.supervisor.username, fullName: d.supervisor.fullName } : null,
      members: d.members.map((m) => ({ id: m.id, username: m.username, fullName: m.fullName, role: m.role, active: m.active })),
      openCases: d.members.reduce((a, m) => a + (userToOpen.get(m.id) ?? 0), 0),
    })),
    staffWithoutDept,
    users: users.map((u) => ({ id: u.id, username: u.username, fullName: u.fullName, role: u.role, adminLevel: u.adminLevel, departmentId: u.departmentId })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canManageUsers)
    return NextResponse.json({ error: "Only the main administrator can create departments" }, { status: 403 });
  const tid = sTid(session);

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (name.length < 2 || name.length > 80)
    return NextResponse.json({ error: "Give the department a name (2-80 characters)" }, { status: 400 });

  const type = String(body.type || "GENERAL").toUpperCase();
  if (!["GENERAL", "FINANCE"].includes(type))
    return NextResponse.json({ error: "Type must be GENERAL or FINANCE" }, { status: 400 });
  // Kind: a Department is a main office of the company; a Unit is a smaller
  // group inside or alongside the departments. The admin picks at creation.
  const kind = String(body.kind || "DEPARTMENT").toUpperCase();
  if (!["DEPARTMENT", "UNIT"].includes(kind))
    return NextResponse.json({ error: "Kind must be DEPARTMENT or UNIT" }, { status: 400 });
  // One FINANCE department per company: the money figures and the approvals
  // authority belong to a single unit.
  if (type === "FINANCE") {
    const fin = await prisma.department.findFirst({ where: { tenantId: tid, type: "FINANCE", active: true } });
    if (fin) return NextResponse.json({ error: `The company already has a Finance department (${fin.name})` }, { status: 400 });
  }
  const exists = await prisma.department.findFirst({ where: { tenantId: tid, name: { equals: name, mode: "insensitive" } } });
  if (exists) return NextResponse.json({ error: "A department or unit with that name already exists" }, { status: 400 });

  const row = await prisma.department.create({ data: { tenantId: tid, name, type, kind } });
  await audit(session.sub, "DEPARTMENT_CREATED", "department", row.id, { name }, tid);
  return NextResponse.json({ ok: true, department: row }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  // Administrators only; each action enforces its own level (FULL admin vs the
  // unit's supervisor) below. Department supervisors may create and delete the
  // staff of their own unit.
  if (!me || me.role !== "ADMIN") return NextResponse.json({ error: "Administrators only" }, { status: 403 });
  const tid = sTid(session);

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const dept = await prisma.department.findFirst({ where: { id, tenantId: tid } });
  if (!dept) return NextResponse.json({ error: "Department not found" }, { status: 404 });

  if (action === "rename") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Name must be 2-80 characters" }, { status: 400 });
    const dup = await prisma.department.findFirst({ where: { tenantId: tid, name: { equals: name, mode: "insensitive" }, NOT: { id } } });
    if (dup) return NextResponse.json({ error: "A department or unit with that name already exists" }, { status: 400 });
    let type: string | undefined = undefined;
    if (body.type !== undefined) {
      type = String(body.type).toUpperCase();
      if (!["GENERAL", "FINANCE"].includes(type))
        return NextResponse.json({ error: "Type must be GENERAL or FINANCE" }, { status: 400 });
      if (type === "FINANCE") {
        const fin = await prisma.department.findFirst({ where: { tenantId: tid, type: "FINANCE", active: true, NOT: { id } } });
        if (fin) return NextResponse.json({ error: `The company already has a Finance department (${fin.name})` }, { status: 400 });
      }
    }
    const row = await prisma.department.update({ where: { id }, data: { name, ...(type ? { type } : {}) } });
    await audit(session.sub, "DEPARTMENT_UPDATED", "department", id, { rename: name, ...(type ? { type } : {}) }, tid);
    return NextResponse.json({ ok: true, department: row });
  }

  if (action === "setSupervisor") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    const userId = String(body.userId || "");
    const user = await prisma.appUser.findFirst({ where: { id: userId, tenantId: tid } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (user.username === "admin")
      return NextResponse.json({ error: "The primary admin oversees everything and cannot head one department" }, { status: 400 });
    // One person supervises one unit: pull them out of any other unit first.
    await prisma.$transaction([
      prisma.appUser.update({ where: { id: userId }, data: { role: "ADMIN", adminLevel: "SUPERVISOR", departmentId: id } }),
      prisma.department.updateMany({ where: { supervisorId: userId, NOT: { id } }, data: { supervisorId: null } }),
      prisma.department.update({ where: { id }, data: { supervisorId: userId } }),
    ]);
    await audit(session.sub, "DEPARTMENT_SUPERVISOR_SET", "department", id, { userId, username: user.username }, tid);
    return NextResponse.json({ ok: true });
  }

  if (action === "createSupervisor") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    const fullName = String(body.fullName || "").trim();
    const username = String(body.username || "").trim();
    if (fullName.length < 2 || fullName.length > 80)
      return NextResponse.json({ error: "Write the supervisor's full name (2-80 characters)" }, { status: 400 });
    if (!/^[a-z0-9._-]{3,30}$/i.test(username))
      return NextResponse.json({ error: "Username: 3-30 letters, numbers, dots, dashes or underscores" }, { status: 400 });
    const clash = await prisma.appUser.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
    if (clash)
      return NextResponse.json({ error: "That username is already taken (even by an inactive account) — choose another" }, { status: 400 });

    // The system creates the default password itself, shows it ONCE to the
    // administrator here, and forces the new supervisor to change it at
    // their first sign-in.
    const password = generatedDefaultPassword();
    const hash = await bcrypt.hash(password, 10);
    const supervisor = await prisma.appUser.create({
      data: {
        tenantId: tid,
        username,
        fullName,
        passwordHash: hash,
        role: "ADMIN",
        adminLevel: "SUPERVISOR",
        active: true,
        approvedAt: new Date(),
        departmentId: id,
        mustChangePassword: true,
      },
    });
    // Release any previous supervisor of this unit back to the staff pool.
    if (dept.supervisorId && dept.supervisorId !== supervisor.id) {
      const prev = await prisma.appUser.findUnique({ where: { id: dept.supervisorId } });
      if (prev && prev.adminLevel === "SUPERVISOR")
        await prisma.appUser.update({ where: { id: prev.id }, data: { role: "STAFF", adminLevel: null, departmentId: null } });
    }
    await prisma.department.update({ where: { id }, data: { supervisorId: supervisor.id } });
    // The password itself is never written to the audit trail.
    await audit(session.sub, "DEPARTMENT_SUPERVISOR_CREATED", "department", id, { userId: supervisor.id, username, fullName }, tid);
    return NextResponse.json({ ok: true, created: { username, fullName, defaultPassword: password } });
  }

  if (action === "createStaff") {
    const fullName = String(body.fullName || "").trim();
    const username = String(body.username || "").trim();
    // Only the unit's own supervisor — or the main administrator — creates staff here.
    if (!(me.adminLevel === "FULL" || (me.adminLevel === "SUPERVISOR" && me.departmentId === id)))
      return NextResponse.json({ error: "Only the department's supervisor or the main administrator can add staff to this unit" }, { status: 403 });
    if (fullName.length < 2 || fullName.length > 80)
      return NextResponse.json({ error: "Write the staff member's full name (2-80 characters)" }, { status: 400 });
    if (!/^[a-z0-9._-]{3,30}$/i.test(username))
      return NextResponse.json({ error: "Username: 3-30 letters, numbers, dots, dashes or underscores" }, { status: 400 });
    const clash = await prisma.appUser.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
    if (clash)
      return NextResponse.json({ error: "That username is already taken (even by an inactive account) — choose another" }, { status: 400 });
    // Free-plan staff-seat cap, same rule as the approval flow.
    const tenant = await prisma.tenant.findUnique({ where: { id: tid }, select: { staffSeatLimit: true, name: true } });
    const activeStaff = await prisma.appUser.count({
      where: { tenantId: tid, role: "STAFF", active: true, approvedAt: { not: null } },
    });
    if (tenant && activeStaff >= tenant.staffSeatLimit)
      return NextResponse.json({
        error: `The free plan holds ${tenant.staffSeatLimit} staff accounts (${tenant.name} has ${activeStaff}). Request more staff seats under Admin > Services.`,
      }, { status: 403 });
    // System-generated default password, shown once, changed at first sign-in.
    const password = generatedDefaultPassword();
    const hash = await bcrypt.hash(password, 10);
    const staff = await prisma.appUser.create({
      data: {
        tenantId: tid,
        username,
        fullName,
        passwordHash: hash,
        role: "STAFF",
        active: true,
        approvedAt: new Date(),
        departmentId: id,
        mustChangePassword: true,
      },
    });
    // The default password is never written to the audit trail.
    await audit(session.sub, "DEPARTMENT_STAFF_CREATED", "department", id, { userId: staff.id, username, fullName }, tid);
    return NextResponse.json({ ok: true, created: { username, fullName, defaultPassword: password } });
  }

  if (action === "deleteStaff") {
    const userId = String(body.userId || "");
    if (!(me.adminLevel === "FULL" || (me.adminLevel === "SUPERVISOR" && me.departmentId === id)))
      return NextResponse.json({ error: "Only the department's supervisor or the main administrator can delete staff from this unit" }, { status: 403 });
    const target = await prisma.appUser.findFirst({ where: { id: userId, tenantId: tid, departmentId: id } });
    if (!target) return NextResponse.json({ error: "That person is not on this department's staff" }, { status: 404 });
    if (target.role !== "STAFF")
      return NextResponse.json({ error: "Only ordinary staff members can be deleted this way — the main administrator removes supervisors" }, { status: 400 });
    if (target.id === me.id)
      return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 });
    // Hard delete with the same audit hygiene as Admin > Staff deletions.
    await prisma.$transaction(async (tx) => {
      await tx.auditLog.updateMany({ where: { userId: target.id }, data: { userId: null } });
      await tx.passwordChangeRequest.deleteMany({ where: { userId: target.id } });
      await tx.appUser.delete({ where: { id: target.id } });
    });
    await audit(session.sub, "DEPARTMENT_STAFF_DELETED", "department", id, { username: target.username, fullName: target.fullName }, tid);
    return NextResponse.json({ ok: true });
  }

  if (action === "deleteSupervisor") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    // Full admin releases the unit's supervisor: the account becomes ordinary staff.
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator removes a supervisor" }, { status: 403 });
    if (!dept.supervisorId) return NextResponse.json({ error: "This unit has no supervisor yet" }, { status: 400 });
    const prev = await prisma.appUser.findUnique({ where: { id: dept.supervisorId } });
    if (prev) {
      await prisma.appUser.update({ where: { id: prev.id }, data: { role: "STAFF", adminLevel: null, departmentId: null } });
      await audit(session.sub, "DEPARTMENT_SUPERVISOR_REMOVED", "department", id, { userId: prev.id, username: prev.username }, tid);
    }
    await prisma.department.update({ where: { id }, data: { supervisorId: null } });
    return NextResponse.json({ ok: true });
  }

  if (action === "assignStaff") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    const userId = String(body.userId || "");
    const user = await prisma.appUser.findFirst({ where: { id: userId, tenantId: tid } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (user.username === "admin") return NextResponse.json({ error: "The primary admin belongs to no department" }, { status: 400 });
    await prisma.appUser.update({ where: { id: userId }, data: { departmentId: id } });
    await audit(session.sub, "DEPARTMENT_STAFF_ASSIGNED", "department", id, { userId, username: user.username }, tid);
    return NextResponse.json({ ok: true });
  }

  if (action === "removeStaff") {
    if (me.adminLevel !== "FULL")
      return NextResponse.json({ error: "Only the main administrator can do that" }, { status: 403 });
    const userId = String(body.userId || "");
    const user = await prisma.appUser.findFirst({ where: { id: userId, tenantId: tid, departmentId: id } });
    if (!user) return NextResponse.json({ error: "That user is not in this department" }, { status: 404 });
    await prisma.appUser.update({ where: { id: userId }, data: { departmentId: null } });
    await audit(session.sub, "DEPARTMENT_STAFF_REMOVED", "department", id, { userId, username: user.username }, tid);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canManageUsers)
    return NextResponse.json({ error: "Only the main administrator manages departments" }, { status: 403 });
  const tid = sTid(session);
  const id = new URL(req.url).searchParams.get("id") || "";
  const dept = await prisma.department.findFirst({
    where: { id, tenantId: tid },
    include: { _count: { select: { members: true } } },
  });
  if (!dept) return NextResponse.json({ error: "Department not found" }, { status: 404 });
  // Deleting a unit releases its people: the supervisor returns to the staff
  // pool and every member is unassigned, then the unit itself is removed.
  const full = await prisma.department.findUnique({ where: { id }, include: { members: { select: { id: true, username: true, role: true, adminLevel: true, departmentId: true } } } });
  if (full) {
    for (const m of full.members) {
      if (m.adminLevel === "SUPERVISOR")
        await prisma.appUser.update({ where: { id: m.id }, data: { role: "STAFF", adminLevel: null, departmentId: null } });
      else if (m.departmentId === id && m.username !== "admin")
        await prisma.appUser.update({ where: { id: m.id }, data: { departmentId: null } });
    }
  }
  await prisma.department.delete({ where: { id } });
  await audit(session.sub, "DEPARTMENT_DELETED", "department", id, { name: dept.name, released: (full?.members ?? []).map((m) => m.username) }, tid);
  return NextResponse.json({ ok: true });
}
