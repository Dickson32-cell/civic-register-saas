// POST /api/envtools — create an environmental-services record. The form is
// defined by the record type: built-in types (inspection, complaint, survey,
// reading, vector surveillance, logbook) and company-created types each bring
// their own questions; types with photo slots store uploaded evidence.
// Same engine logic as the fee register: tenant-scoped, per-type audited
// serials from an atomic counter that never reuses a number, full audit trail.
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma, audit } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { builtinKind, validateKindData, sanitizeCustomFields, type EnvKindDef } from "@/lib/envForms";
import { envBlocked, ENV_BLOCKED_MSG } from "@/lib/envAccess";

const MAX_FILE = 4 * 1024 * 1024; // 4MB per photo/document
const SAFE_EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf",
};
function magicOk(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "application/pdf") return buf.slice(0, 5).toString("latin1") === "%PDF-";
  return false;
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tid = sTid(session);

  // The Finance department does not create Environmental records.
  if (await envBlocked(session))
    return NextResponse.json({ error: ENV_BLOCKED_MSG, blocked: "finance" }, { status: 403 });

  const uid = (session as { sub?: string }).sub!;

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Send the record as a form (type, fields, photos)" }, { status: 400 });

  const kindRaw = String(form.get("kind") || "").trim();
  const area = String(form.get("area") || "").trim();
  const premises = String(form.get("premises") || "").trim();
  const contact = String(form.get("contact") || "").trim();
  const title = String(form.get("title") || "").trim();
  const details = String(form.get("details") || "").trim();
  let kindDataInput: unknown = {};
  try { kindDataInput = JSON.parse(String(form.get("kindData") || "{}")); } catch { kindDataInput = null; }
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in (f as object));

  const errors: string[] = [];
  if (!area || area.length > 80) errors.push("Choose an area or branch");
  if (!premises || premises.length < 2 || premises.length > 150)
    errors.push("The premises or subject is required (2-150 characters)");
  if (!title || title.length < 3 || title.length > 120)
    errors.push("A short title is required (3-120 characters)");
  if (details.length > 2000) errors.push("Details are limited to 2000 characters");
  if (contact && !/^[0-9+\s()-]{9,20}$/.test(contact))
    errors.push("The contact number does not look right");
  if (kindDataInput === null) errors.push("The type fields could not be read — save again");

  // Resolve the record type: built-in key or CUSTOM:<envkind id>
  let def: EnvKindDef | null = null;
  let kindKey = kindRaw; // stored value in env_case.kind
  let kindId: string | null = null;
  let counterKey = kindRaw;

  if (kindRaw.startsWith("CUSTOM:")) {
    const id = kindRaw.slice(7);
    const row = await prisma.envKind.findUnique({ where: { id } });
    if (!row || row.tenantId !== tid || !row.active) {
      errors.push("Choose a valid record type");
    } else {
      kindId = row.id;
      def = {
        key: kindRaw, builtin: false, name: row.name, tag: row.code, hint: "", colour: "#1c3f6e",
        uploads: row.uploads, fields: sanitizeCustomFields(row.fields),
      };
      counterKey = row.serialKey; // per-company counter key
    }
  } else {
    def = builtinKind(kindRaw);
    if (!def) errors.push("Choose a record type");
  }

  if (!errors.length && def) {
    if (files.length > def.uploads)
      errors.push(`This record type accepts up to ${def.uploads} file${def.uploads === 1 ? "" : "s"}`);
    for (const f of files) {
      if (Number(f.size) > MAX_FILE) errors.push(`${f.name} is larger than 4MB`);
      const mime = f.type || "";
      if (!SAFE_EXT[mime]) errors.push(`${f.name}: use JPG, PNG or PDF`);
    }
  }

  if (errors.length) return NextResponse.json({ errors }, { status: 400 });
  const defFinal = def!;
  const { data: kindData, errors: kdErrors } = validateKindData(defFinal, kindDataInput ?? {});
  if (kdErrors.length) return NextResponse.json({ errors: kdErrors }, { status: 400 });
  if (kindKey.startsWith("CUSTOM:")) kindKey = "CUSTOM";

  const areas = await prisma.tenant.findUnique({ where: { id: tid }, select: { areas: true } });
  const areaList: string[] = Array.isArray(areas?.areas)
    ? (areas!.areas as { area: string }[]).map((a) => a.area)
    : [];
  if (areaList.length && !areaList.includes(area))
    return NextResponse.json({ errors: ["Choose one of your registered areas or branches: " + areaList.join(", ")] }, { status: 400 });

  // Read photo bytes ONCE, before the serial loop (a retry must reuse them).
  const payload: { name: string; mime: string; bytes: Buffer }[] = [];
  for (const f of files) {
    const bytes = Buffer.from(await f.arrayBuffer());
    if (!magicOk(bytes, f.type || "")) {
      return NextResponse.json({ errors: [`${f.name} is not a valid ${SAFE_EXT[f.type] ? SAFE_EXT[f.type].toUpperCase() : "document"} file`] }, { status: 400 });
    }
    payload.push({ name: (f.name || "file").slice(0, 180), mime: f.type, bytes });
  }

  const prefix = defFinal.tag;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const row = await prisma.$transaction(async (tx) => {
        const bumped = await tx.$queryRaw<{ last_number: number }[]>(
          Prisma.sql`INSERT INTO env_counter (tenant_id, kind, last_number)
                VALUES (${tid}, ${counterKey}, 1)
                ON CONFLICT (tenant_id, kind) DO UPDATE SET last_number = env_counter.last_number + 1
                RETURNING last_number`,
        );
        const n = bumped?.[0]?.last_number ?? 0;
        const candidate = `${prefix}/${String(n).padStart(5, "0")}`;
        const created = await tx.envCase.create({
          data: {
            tenantId: tid,
            kind: kindKey,
            kindId,
            kindData: (kindData ?? {}) as object,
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
        for (const p of payload) {
          await tx.envAttachment.create({
            data: { tenantId: tid, envCaseId: created.id, name: p.name, mime: p.mime, bytes: p.bytes },
          });
        }
        return created;
      });
      await audit(uid, "ENV_CASE_CREATED", "env_case", row.id, {
        kind: defFinal.name, serial: row.serialNumber, area, premises, title, uploads: payload.length,
      }, tid);
      return NextResponse.json({ ok: true, record: { ...row, officer: (session as { username?: string }).username } }, { status: 201 });
    } catch (e: unknown) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  return NextResponse.json({ error: "Could not assign a serial — try again" }, { status: 500 });
}
