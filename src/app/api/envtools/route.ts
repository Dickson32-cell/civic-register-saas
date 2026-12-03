// POST /api/envtools — create an environmental-services record (inspection,
// complaint, survey, reading, surveillance or logbook entry). Same engine
// logic as the fee register: tenant-scoped, per-kind serial from an atomic
// counter that never reuses a number, and an audit row for every create.
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma, audit } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";

const KINDS: Record<string, string> = {
  INSPECTION: "INSP",
  COMPLAINT: "NUIS",
  SURVEY: "SURV",
  READING: "READ",
  SURVEILLANCE: "VECT",
  LOGBOOK: "LOG",
};

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);

  const body = await req.json().catch(() => ({}));
  const kind = String(body.kind || "").trim();
  const area = String(body.area || "").trim();
  const premises = String(body.premises || "").trim();
  const contact = String(body.contact || "").trim();
  const title = String(body.title || "").trim();
  const details = String(body.details || "").trim();

  const errors: string[] = [];
  if (!KINDS[kind]) errors.push("Choose a record type");
  if (!area || area.length > 80) errors.push("Choose an area or branch");
  if (!premises || premises.length < 2 || premises.length > 150)
    errors.push("The premises or subject is required (2-150 characters)");
  if (!title || title.length < 3 || title.length > 120)
    errors.push("A short title is required (3-120 characters)");
  if (details.length > 2000) errors.push("Details are limited to 2000 characters");
  if (contact && !/^[0-9+\s()-]{9,20}$/.test(contact))
    errors.push("The contact number does not look right");
  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const uid = (session as { sub?: string }).sub!;
  const areas = await prisma.tenant.findUnique({
    where: { id: tid },
    select: { areas: true },
  });
  const areaList: string[] = Array.isArray(areas?.areas)
    ? (areas!.areas as { area: string }[]).map((a) => a.area)
    : [];
  if (areaList.length && !areaList.includes(area))
    return NextResponse.json({ errors: ["Choose one of your registered areas or branches: " + areaList.join(", ")] }, { status: 400 });

  // Atomic serial: increment the tenant+kind counter in one statement; the
  // unique index on (tenant, kind, serial) makes any race retry instead of duplicate.
  for (let attempt = 0; attempt < 3; attempt++) {
    const bumped = await prisma.$queryRaw<{ last_number: number }[]>(
      Prisma.sql`INSERT INTO env_counter (tenant_id, kind, last_number)
            VALUES (${tid}, ${kind}, 1)
            ON CONFLICT (tenant_id, kind) DO UPDATE SET last_number = env_counter.last_number + 1
            RETURNING last_number`,
    );
    const n = bumped?.[0]?.last_number ?? 0;
    const candidate = `${KINDS[kind]}/${String(n).padStart(5, "0")}`;
    try {
      const row = await prisma.envCase.create({
        data: {
          tenantId: tid,
          kind,
          serialNumber: candidate,
          electoralArea: area,
          premises,
          contactPhone: contact || null,
          title,
          details,
          status: "OPEN",
          createdBy: uid,
        },
      });
      await audit(uid, "ENV_CASE_CREATED", "env_case", row.id, {
        kind, serial: candidate, area, premises, title,
      }, tid);
      return NextResponse.json({ ok: true, record: { ...row, officer: (session as { username?: string }).username } }, { status: 201 });
    } catch (e: unknown) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  return NextResponse.json({ error: "Could not assign a serial — try again" }, { status: 500 });
}
