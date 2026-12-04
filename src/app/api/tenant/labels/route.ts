// GET  /api/tenant/labels — the company's own wording for register fields
//      (area label, main-fee label, extra-fee label) + the MMDA suggestions switch.
// POST — primary (FULL) admin only: set them. Empty value = back to the default.
import { NextRequest, NextResponse } from "next/server";
import { audit, getFullUser, prisma } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";

const DEFAULTS = { area: "Area / Branch", mainFee: "Main fee", extraFee: "Extra fee" };
const clean = (v: unknown) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  return s.slice(0, 40);
};

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);
  const t = await prisma.tenant.findUnique({
    where: { id: tid },
    select: { labelsArea: true, labelsMainFee: true, labelsExtraFee: true, feeSuggestions: true },
  });
  return NextResponse.json({
    labels: {
      area: t?.labelsArea || DEFAULTS.area,
      mainFee: t?.labelsMainFee || DEFAULTS.mainFee,
      extraFee: t?.labelsExtraFee || DEFAULTS.extraFee,
    },
    feeSuggestions: t?.feeSuggestions ?? false,
    defaults: DEFAULTS,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canSetAdminLevels)
    return NextResponse.json({ error: "Only the primary administrator can change the wording" }, { status: 403 });
  const tid = sTid(session);

  const body = await req.json().catch(() => ({}));
  const data = {
    labelsArea: clean(body.area),
    labelsMainFee: clean(body.mainFee),
    labelsExtraFee: clean(body.extraFee),
    ...(typeof body.feeSuggestions === "boolean" ? { feeSuggestions: body.feeSuggestions } : {}),
  };
  const updated = await prisma.tenant.update({ where: { id: tid }, data });
  // entityId stays null: the entity here is the tenant row itself and the
  // column is typed as uuid — a tenant slug is not a uuid.
  await audit(session.sub, "TENANT_LABELS_SET", "tenant", null, {
    area: updated.labelsArea, mainFee: updated.labelsMainFee, extraFee: updated.labelsExtraFee,
    suggestions: updated.feeSuggestions,
  }, tid);
  return NextResponse.json({
    ok: true,
    labels: {
      area: updated.labelsArea || DEFAULTS.area,
      mainFee: updated.labelsMainFee || DEFAULTS.mainFee,
      extraFee: updated.labelsExtraFee || DEFAULTS.extraFee,
    },
    feeSuggestions: updated.feeSuggestions,
  });
}
