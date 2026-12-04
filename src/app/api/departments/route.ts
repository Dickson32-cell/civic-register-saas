// /api/departments — the department & supervisor structure.
// GET   — list: full admin sees all (with counts); a supervisor sees only their own unit.
// POST  — create a department (full admin only).
// PATCH — rename / setSupervisor / assignStaff / removeStaff (full admin only).
// DELETE — deactivate a department (full admin only; blocked while staff are in it).
// setSupervisor promotes the user to role ADMIN + adminLevel SUPERVISOR and puts
// them in the unit; appointing the supervisor is the main admin's oversight job.
import bcrypt from "bcryptjs";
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
    return NextResponse.json({ departments: [] }); // other admin levels: none to manage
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

  const existing = await prisma.department.findFirst({ where: { tenantId: tid, name } });
  if (existing) return NextResponse.json({ error: "A department with that name already exists" }, { status: 400 });

  const row = await prisma.department.create({ data: { tenantId: tid, name } });
  await audit(session.sub, "DEPARTMENT_CREATED", "department", row.id, { name }, tid);
  return NextResponse.json({ ok: true, department: row }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canManageUsers)
    return NextResponse.json({ error: "Only the main administrator manages departments" }, { status: 403 });
  const tid = sTid(session);

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const dept = await prisma.department.findFirst({ where: { id, tenantId: tid } });
  if (!dept) return NextResponse.json({ error: "Department not found" }, { status: 404 });

  if (action === "rename") {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Name must be 2-80 characters" }, { status: 400 });
    const dup = await prisma.department.findFirst({ where: { tenantId: tid, name, NOT: { id } } });
    if (dup) return NextResponse.json({ error: "A department with that name already exists" }, { status: 400 });
    const row = await prisma.department.update({ where: { id }, data: { name } });
    await audit(session.sub, "DEPARTMENT_UPDATED", "department", id, { rename: name }, tid);
    return NextResponse.json({ ok: true, department: row });
  }

  if (action === "setSupervisor") {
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
    const fullName = String(body.fullName || "").trim();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (fullName.length < 2 || fullName.length > 80)
      return NextResponse.json({ error: "Write the supervisor's full name (2-80 characters)" }, { status: 400 });
    if (!/^[a-z0-9._-]{3,30}$/i.test(username))
      return NextResponse.json({ error: "Username: 3-30 letters, numbers, dots, dashes or underscores" }, { status: 400 });
    if (password.length < 8 || password.length > 72)
      return NextResponse.json({ error: "The default password must be at least 8 characters" }, { status: 400 });
    const clash = await prisma.appUser.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
    if (clash)
      return NextResponse.json({ error: "That username is already taken (even by an inactive account) — choose another" }, { status: 400 });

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
    return NextResponse.json({ ok: true, created: { username, fullName } });
  }

  if (action === "assignStaff") {
    const userId = String(body.userId || "");
    const user = await prisma.appUser.findFirst({ where: { id: userId, tenantId: tid } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (user.username === "admin") return NextResponse.json({ error: "The primary admin belongs to no department" }, { status: 400 });
    await prisma.appUser.update({ where: { id: userId }, data: { departmentId: id } });
    await audit(session.sub, "DEPARTMENT_STAFF_ASSIGNED", "department", id, { userId, username: user.username }, tid);
    return NextResponse.json({ ok: true });
  }

  if (action === "removeStaff") {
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
  if (dept._count.members > 0)
    return NextResponse.json({ error: `Move the ${dept._count.members} staff member(s) out of ${dept.name} first` }, { status: 400 });
  await prisma.department.delete({ where: { id } });
  await audit(session.sub, "DEPARTMENT_DELETED", "department", id, { name: dept.name }, tid);
  return NextResponse.json({ ok: true });
}
