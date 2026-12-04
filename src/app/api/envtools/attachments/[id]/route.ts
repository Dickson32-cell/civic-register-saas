// GET /api/envtools/attachments/[id] — stream one uploaded file. Same-tenant
// session required; the file is only served to people who may see its record:
// the creator, their unit (staff + supervisor), or a non-viewer admin.
import { NextRequest, NextResponse } from "next/server";
import { prisma, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { envBlocked, ENV_BLOCKED_MSG } from "@/lib/envAccess";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // The Finance department does not view Environmental evidence.
  if (await envBlocked(session))
    return NextResponse.json({ error: ENV_BLOCKED_MSG, blocked: "finance" }, { status: 403 });
  const tid = sTid(session);
  const { id } = await params;

  const row = await prisma.envAttachment.findUnique({
    where: { id },
    include: { envCase: { select: { tenantId: true, electoralArea: true, createdBy: true, createdByUser: { select: { departmentId: true } } } } },
  });
  if (!row || row.envCase.tenantId !== tid) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const c = row.envCase;
  let ok = false;
  if (me.role === "ADMIN") {
    if (me.adminLevel === "VIEWER") ok = !Array.isArray(me.viewerAreas) || !me.viewerAreas.length || me.viewerAreas.includes(c.electoralArea);
    else if (me.adminLevel === "SUPERVISOR") ok = c.createdBy === me.id || c.createdByUser?.departmentId === me.departmentId;
    else ok = true;
  } else {
    ok = c.createdBy === me.id || c.createdByUser?.departmentId === me.departmentId;
  }
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return new NextResponse(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": row.mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${(row.name || "file").replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
