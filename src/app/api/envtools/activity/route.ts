// GET /api/envtools/activity — the oversight feed.
// A department supervisor sees every environmental action by their unit's
// staff (records created, edited, moved, deleted). A full/editor administrator
// sees the whole company's feed. Each row names who did what, to which serial.
import { NextRequest, NextResponse } from "next/server";
import { prisma, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";

const ENV_ACTIONS = ["ENV_CASE_CREATED", "ENV_CASE_EDITED", "ENV_CASE_DELETED", "ENV_CASE_STATUS"];

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);

  // Staff do not get the oversight feed — that is the department head's console.
  if (me.role === "STAFF") return NextResponse.json({ ok: true, scope: "none", feed: [] });

  const actions = { in: ENV_ACTIONS };
  if (me.role === "ADMIN" && me.adminLevel === "SUPERVISOR") {
    const members = await prisma.appUser.findMany({
      where: { tenantId: tid, departmentId: me.departmentId ?? "__none__" },
      select: { id: true },
    });
    const ids = members.map((m) => m.id);
    if (me.id) ids.push(me.id);
    const rows = await prisma.auditLog.findMany({
      where: { tenantId: tid, action: actions, userId: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 80,
    });
    return NextResponse.json({ ok: true, scope: "unit", feed: await decorate(rows) });
  }

  if (me.role === "ADMIN" && me.adminLevel === "VIEWER")
    return NextResponse.json({ ok: true, scope: "none", feed: [] });

  const rows = await prisma.auditLog.findMany({
    where: { tenantId: tid, action: actions },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  return NextResponse.json({ ok: true, scope: "company", feed: await decorate(rows) });
}

async function decorate(rows: { id: bigint; userId: string | null; action: string; entityId: string | null; details: unknown; createdAt: Date }[]) {
  const userIds = [...new Set(rows.map((r) => r.userId).filter((x): x is string => !!x))];
  const users = userIds.length
    ? await prisma.appUser.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true, fullName: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u.fullName ? `${u.fullName} (${u.username})` : u.username]));
  return rows.map((r) => ({
    id: Number(r.id),
    action: r.action,
    by: r.userId ? byId.get(r.userId) ?? "unknown" : "CivicData Support",
    entityId: r.entityId,
    details: r.details,
    at: r.createdAt,
  }));
}
