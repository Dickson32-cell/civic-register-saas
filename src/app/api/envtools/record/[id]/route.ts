// /api/envtools/record/[id] — edit and delete one environmental record.
// PATCH: the officer who created it, a department supervisor for their unit's
//        records, or a non-viewer administrator. Type-defined questions are
//        re-validated; photos can be added (up to the type's slots).
// DELETE: same permission set. Both actions are audited so the supervisor's
//        console and the record trail stay honest.
import { NextRequest, NextResponse } from "next/server";
import { prisma, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { builtinKind, validateKindData, sanitizeCustomFields, type EnvKindDef } from "@/lib/envForms";
import { envBlocked, ENV_BLOCKED_MSG } from "@/lib/envAccess";

const MAX_FILE = 4 * 1024 * 1024;
const SAFE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };

function magicOk(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "application/pdf") return buf.slice(0, 5).toString("latin1") === "%PDF-";
  return false;
}

function canTouch(
  me: { role: string; adminLevel: string | null; departmentId: string | null },
  meId: string,
  row: { createdBy: string; createdByUser: { departmentId: string | null } | null },
): boolean {
  if (me.role !== "ADMIN") return row.createdBy === meId; // staff: own records only
  if (me.adminLevel === "VIEWER") return false;
  if (me.adminLevel === "SUPERVISOR")
    return row.createdBy === meId || row.createdByUser?.departmentId === me.departmentId;
  return true; // FULL / EDITOR: any record in the company
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // The Finance department does not touch Environmental records.
  if (await envBlocked(session))
    return NextResponse.json({ error: ENV_BLOCKED_MSG, blocked: "finance" }, { status: 403 });
  const tid = sTid(session);
  const { id } = await params;

  const row = await prisma.envCase.findUnique({
    where: { id },
    include: { createdByUser: { select: { departmentId: true } } },
  });
  if (!row || row.tenantId !== tid) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canTouch(me, session.sub, row))
    return NextResponse.json({ error: "You can only edit records you created" + (me.adminLevel === "SUPERVISOR" ? ", or those of your unit" : "") }, { status: 403 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Send the form" }, { status: 400 });

  const premises = String(form.get("premises") ?? row.premises).trim();
  const contact = String(form.get("contact") ?? "").trim();
  const title = String(form.get("title") ?? row.title).trim();
  const details = String(form.get("details") ?? row.details).trim();
  let kindDataInput: unknown = undefined;
  const kdRaw = form.get("kindData");
  if (typeof kdRaw === "string") {
    try { kindDataInput = JSON.parse(kdRaw); } catch { kindDataInput = undefined; }
  }

  const errors: string[] = [];
  if (!premises || premises.length < 2 || premises.length > 150) errors.push("The premises or subject is required (2-150 characters)");
  if (!title || title.length < 3 || title.length > 120) errors.push("A short title is required (3-120 characters)");
  if (details.length > 2000) errors.push("Details are limited to 2000 characters");
  if (contact && !/^[0-9+\s()-]{9,20}$/.test(contact)) errors.push("The contact number does not look right");

  // Re-validate the type questions against the record's type definition.
  let def: EnvKindDef | null = null;
  if (row.kindId) {
    const kindRow = await prisma.envKind.findUnique({ where: { id: row.kindId } });
    if (kindRow) def = { key: `CUSTOM:${kindRow.id}`, builtin: false, name: kindRow.name, tag: kindRow.code, hint: "", colour: "#1c3f6e", uploads: kindRow.uploads, fields: sanitizeCustomFields(kindRow.fields) };
  } else {
    def = builtinKind(row.kind);
  }
  let kindData: Record<string, string | number> | null = null;
  if (def && kindDataInput !== undefined) {
    const check = validateKindData(def, kindDataInput ?? {});
    if (check.errors.length) errors.push(...check.errors);
    else kindData = check.data;
  }

  // New photos (add-only; existing evidence is kept).
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in (f as object));
  const defUpl = def?.uploads ?? 0;
  const existing = await prisma.envAttachment.count({ where: { envCaseId: id } });
  if (files.length) {
    if (existing + files.length > defUpl) errors.push(`This record type accepts up to ${defUpl} files (it already has ${existing})`);
    for (const f of files) {
      if (Number(f.size) > MAX_FILE) errors.push(`${f.name} is larger than 4MB`);
      if (!SAFE_EXT[f.type || ""]) errors.push(`${f.name}: use JPG, PNG or PDF`);
    }
  }

  if (errors.length) return NextResponse.json({ errors }, { status: 400 });

  const changed: string[] = [];
  if (premises !== row.premises) changed.push("premises");
  if (title !== row.title) changed.push("title");
  if (details !== row.details) changed.push("details");
  if ((contact || null) !== row.contactPhone) changed.push("contact");
  if (kindData && JSON.stringify(kindData) !== JSON.stringify(row.kindData ?? {})) changed.push("type details");
  if (files.length) changed.push("evidence added");

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.envCase.update({
      where: { id },
      data: {
        premises, title, details,
        contactPhone: contact || null,
        ...(kindData ? { kindData } : {}),
      },
    });
    for (const f of files) {
      const bytes = Buffer.from(await f.arrayBuffer());
      if (!magicOk(bytes, f.type || "")) throw Object.assign(new Error(`${f.name} is not a valid file`), { userError: true });
      await tx.envAttachment.create({ data: { tenantId: tid, envCaseId: id, name: (f.name || "file").slice(0, 180), mime: f.type, bytes } });
    }
    return u;
  });

  await audit(session.sub, "ENV_CASE_EDITED", "env_case", id, {
    serial: row.serialNumber, kind: row.kind,
    changed: changed.length ? changed : ["re-saved without changes"],
  }, tid);
  return NextResponse.json({ ok: true, record: { ...updated, officer: me.username } });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !me.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // The Finance department does not touch Environmental records.
  if (await envBlocked(session))
    return NextResponse.json({ error: ENV_BLOCKED_MSG, blocked: "finance" }, { status: 403 });
  const tid = sTid(session);
  const { id } = await params;

  const row = await prisma.envCase.findUnique({
    where: { id },
    include: { createdByUser: { select: { departmentId: true } } },
  });
  if (!row || row.tenantId !== tid) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canTouch(me, session.sub, row))
    return NextResponse.json({ error: "You can only delete records you created" + (me.adminLevel === "SUPERVISOR" ? ", or those of your unit" : "") }, { status: 403 });

  const del = await prisma.envCase.delete({ where: { id } }); // attachments cascade with it
  await audit(session.sub, "ENV_CASE_DELETED", "env_case", id, {
    serial: row.serialNumber, kind: row.kind, title: row.title, premises: row.premises,
    officer: del.createdBy,
  }, tid);
  return NextResponse.json({ ok: true });
}
