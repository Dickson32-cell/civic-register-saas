// GET /api/envtools — the environmental-services list. Tenant-scoped with the
// same viewer logic as the fee register (VIEWER admins see only their areas),
// filters by kind, status, area and free text.
import { NextRequest, NextResponse } from "next/server";
import { prisma, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);

  const sp = req.nextUrl.searchParams;
  const kind = (sp.get("kind") || "").trim();
  const area = (sp.get("area") || "").trim();
  const status = (sp.get("status") || "").trim();
  const q = (sp.get("q") || "").trim();

  let viewerScope: string[] = [];
  let supervisorDept: string | null = null;
  let staffDept: string | null = null;
  const _staffDept = (u: { departmentId: string | null } | null) => u?.departmentId ?? null;
  if ((session as { role?: string }).role === "ADMIN") {
    const me = await getFullUser(session);
    if (me && me.adminLevel === "VIEWER" && Array.isArray(me.viewerAreas))
      viewerScope = me.viewerAreas.filter((a) => typeof a === "string" && a.length > 0);
    // A department supervisor sees only their unit's records (and their own).
    if (me && me.adminLevel === "SUPERVISOR" && me.departmentId) supervisorDept = me.departmentId;
  } else {
    // Staff: their unit's records; no unit yet = only their own entries.
    const meStaff = await getFullUser(session);
    staffDept = _staffDept(meStaff);
  }

  const where: Record<string, unknown> = { tenantId: tid };
  if (kind) where.kind = kind;
  if (status) where.status = status;
  if (area) where.electoralArea = area;
  if (viewerScope.length) {
    if (area) where.electoralArea = viewerScope.includes(area) ? area : { in: [] };
    else where.electoralArea = { in: viewerScope };
  }
  if (supervisorDept) {
    // Their unit's records (staff of the department) plus anything they created themselves.
    where.OR = [
      { createdByUser: { departmentId: supervisorDept } },
      { createdBy: (session as { sub?: string }).sub ?? "" },
    ];
  }
  if (staffDept) {
    // Department isolation for staff: their unit's work only.
    where.createdByUser = { departmentId: staffDept };
  }
  if (q) {
    where.OR = [
      { serialNumber: { contains: q, mode: "insensitive" } },
      { premises: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { details: { contains: q, mode: "insensitive" } },
    ];
  }

  const rows = await prisma.envCase.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    take: 400,
    include: { createdByUser: { select: { username: true, department: { select: { name: true } } } } },
  });

  return NextResponse.json({
    ok: true,
    records: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      serialNumber: r.serialNumber,
      electoralArea: r.electoralArea,
      premises: r.premises,
      contactPhone: r.contactPhone,
      title: r.title,
      details: r.details,
      status: r.status,
      finding: r.finding,
      officer: r.createdByUser?.username || null,
      department: r.createdByUser?.department?.name ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  });
}
