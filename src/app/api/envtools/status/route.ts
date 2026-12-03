// PATCH /api/envtools — move a case through its lifecycle (OPEN -> IN_PROGRESS
// -> RESOLVED). Staff move only their own records; admins move any. A finding
// line is recorded at resolution. Audited like everything else.
import { NextRequest, NextResponse } from "next/server";
import { prisma, audit } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";

const NEXT: Record<string, string[]> = {
  OPEN: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: [],
};

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);
  const role = (session as { role?: string }).role;
  const uid = (session as { sub?: string }).sub!;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  const to = String(body.status || "").trim();
  const finding = String(body.finding || "").trim();

  if (!NEXT[to]) return NextResponse.json({ error: "Choose a valid new status" }, { status: 400 });
  if (finding.length > 600) return NextResponse.json({ error: "The finding is limited to 600 characters" }, { status: 400 });

  const row = await prisma.envCase.findUnique({ where: { id } });
  if (!row || row.tenantId !== tid)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (role !== "ADMIN" && row.createdBy !== uid)
    return NextResponse.json({ error: "Only the officer who created this record, or an administrator, can move it" }, { status: 403 });
  if (!NEXT[row.status].includes(to))
    return NextResponse.json({ error: `A case that is ${row.status} cannot move to ${to}` }, { status: 400 });
  if (to === "RESOLVED" && !finding)
    return NextResponse.json({ error: "Write the finding to resolve a case" }, { status: 400 });

  const updated = await prisma.envCase.update({
    where: { id },
    data: { status: to, ...(to === "RESOLVED" ? { finding } : {}) },
  });
  await audit(uid, "ENV_CASE_STATUS", "env_case", id, {
    serial: row.serialNumber, from: row.status, to, finding: finding || undefined,
  }, tid);

  return NextResponse.json({ ok: true, record: updated });
}
