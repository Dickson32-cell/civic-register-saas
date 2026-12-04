// /api/envtools/kinds — the company's environmental record types.
// GET   — built-in six + this company's custom types (any signed-in user reads).
// POST  — FULL admin only: create a custom record type (name, serial code,
//         form fields, photo slots). This is how churches, shops, schools and
//         firms bend the desk to their own language without us.
// PATCH — FULL admin only: rename / re-code / deactivate / reactivate a type.
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";
import { sanitizeCustomFields, BUILTIN_KINDS } from "@/lib/envForms";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const custom = await prisma.envKind.findMany({ where: { tenantId: tid }, orderBy: { createdAt: "asc" } });
  return NextResponse.json({
    ok: true,
    canManage: permsFor(me.role, me.adminLevel).canSetAdminLevels, // FULL = primary admin
    kinds: [
      ...BUILTIN_KINDS,
      ...custom.map((k) => ({
        key: `CUSTOM:${k.id}`,
        builtin: false,
        name: k.name,
        tag: k.code,
        hint: k.active ? "Company record type" : "Company record type (hidden)",
        colour: "#1c3f6e",
        uploads: k.uploads,
        fields: sanitizeCustomFields(k.fields),
        active: k.active,
      })),
    ],
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canSetAdminLevels)
    return NextResponse.json({ error: "Only the primary administrator can create record types" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const code = String(body.code || "").trim().toUpperCase();
  const uploads = Math.max(0, Math.min(2, Number(body.uploads) || 0));
  const fields = sanitizeCustomFields(body.fields);

  if (name.length < 2 || name.length > 40)
    return NextResponse.json({ error: "Type name: 2-40 characters" }, { status: 400 });
  if (!/^[A-Z0-9]{2,8}$/.test(code))
    return NextResponse.json({ error: "Serial code: 2-8 capital letters or digits (e.g. VISIT, MTG)" }, { status: 400 });
  if (fields.length === 0)
    return NextResponse.json({ error: "Add at least one question to the form" }, { status: 400 });

  const dupCode = await prisma.envKind.findFirst({ where: { tenantId: tid, code } });
  if (dupCode) return NextResponse.json({ error: `The serial code ${code} is already used by "${dupCode.name}"` }, { status: 400 });
  const dupName = await prisma.envKind.findFirst({ where: { tenantId: tid, name } });
  if (dupName) return NextResponse.json({ error: `A record type named "${name}" already exists` }, { status: 400 });

  for (let i = 0; i < 5; i++) {
    const serialKey = "K" + Buffer.from(crypto.getRandomValues(new Uint8Array(4))).toString("hex");
    try {
      // generate id client-side via prisma default
      const row = await prisma.envKind.create({
        data: {
          tenantId: tid, name, code, serialKey,
          fields: fields as unknown as object,
          uploads,
          active: true,
        },
      });
      await audit(session.sub, "ENV_KIND_CREATED", "env_kind", row.id, { name, code, fields: fields.length }, tid);
      return NextResponse.json({ ok: true, kind: { key: `CUSTOM:${row.id}`, builtin: false, name, tag: code, hint: "Company record type", colour: "#1c3f6e", uploads, fields, active: true } }, { status: 201 });
    } catch (e) {
      const err = e as { code?: string };
      if (err.code === "P2002") continue; // serialKey collision — extremely rare
      throw e;
    }
  }
  return NextResponse.json({ error: "Could not allocate a counter key — try again" }, { status: 500 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canSetAdminLevels)
    return NextResponse.json({ error: "Only the primary administrator can change record types" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const row = await prisma.envKind.findUnique({ where: { id } });
  if (!row || row.tenantId !== tid) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const data: { active?: boolean; name?: string; uploads?: number; fields?: Prisma.InputJsonValue } = {};
  if (typeof body.active === "boolean") data.active = body.active;
  if (typeof body.name === "string" && body.name.trim().length >= 2) data.name = body.name.trim().slice(0, 40);
  if (body.uploads !== undefined) data.uploads = Math.max(0, Math.min(2, Number(body.uploads) || 0));
  if (body.fields !== undefined) {
    const fields = sanitizeCustomFields(body.fields);
    if (!fields.length) return NextResponse.json({ error: "Add at least one question to the form" }, { status: 400 });
    data.fields = fields as unknown as Prisma.InputJsonValue;
  }
  const updated = await prisma.envKind.update({ where: { id }, data });
  await audit(session.sub, "ENV_KIND_UPDATED", "env_kind", id, { active: updated.active, name: updated.name }, tid);
  return NextResponse.json({ ok: true, kind: { key: `CUSTOM:${updated.id}`, builtin: false, name: updated.name, tag: updated.code, uploads: updated.uploads, fields: sanitizeCustomFields(updated.fields), active: updated.active } });
}
