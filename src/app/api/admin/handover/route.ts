// /api/admin/handover — primary-admin change requests ("admin succession").
// The company's main admin uploads a LETTER requesting a handover to a named
// user; CivicData support reviews the letter and acts out-of-band. GET lists
// this company's requests; POST files a new one (letter PDF/image ≤ 8MB).
import { NextRequest, NextResponse } from "next/server";
import { prisma, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canSetAdminLevels)
    return NextResponse.json({ error: "Only the primary administrator can see handover requests" }, { status: 403 });

  const rows = await prisma.adminChangeRequest.findMany({
    where: { tenantId: sTid(session) },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, newAdminUsername: true, letterName: true, note: true, status: true, createdAt: true },
  });
  return NextResponse.json({ requests: rows });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canSetAdminLevels)
    return NextResponse.json({ error: "Only the primary administrator can file a handover request" }, { status: 403 });
  const tid = sTid(session);

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Attach the signed letter (PDF or image)" }, { status: 400 });
  const username = String(form.get("username") || "").trim();
  const note = String(form.get("note") || "").trim();
  const letter = form.get("letter");

  if (!/^[a-z0-9._-]{3,30}$/i.test(username))
    return NextResponse.json({ error: "New admin username: 3-30 letters, numbers, dots, dashes or underscores" }, { status: 400 });
  if (!letter || typeof letter === "string")
    return NextResponse.json({ error: "Attach the signed letter (PDF, JPG or PNG, max 8MB)" }, { status: 400 });
  if (Number(letter.size) > 8 * 1024 * 1024)
    return NextResponse.json({ error: "The letter file is larger than 8MB" }, { status: 400 });
  const safeTypes = ["application/pdf", "image/jpeg", "image/png"];
  if (!safeTypes.includes(letter.type || ""))
    return NextResponse.json({ error: "The letter must be a PDF, JPG or PNG" }, { status: 400 });

  // The named person must exist in THIS company and be active.
  const target = await prisma.appUser.findFirst({
    where: { tenantId: tid, username: { equals: username, mode: "insensitive" }, active: true },
  });
  if (!target)
    return NextResponse.json({ error: `No active account named "${username}" in this company. Create their account first.` }, { status: 400 });
  if (target.username === me.username)
    return NextResponse.json({ error: "You are already the primary administrator" }, { status: 400 });

  const bytes = Buffer.from(await letter.arrayBuffer());
  const row = await prisma.adminChangeRequest.create({
    data: {
      tenantId: tid,
      requestedById: session.sub,
      newAdminUserId: target.id,
      newAdminUsername: target.username,
      letterName: letter.name || "letter",
      letterType: letter.type,
      letterData: bytes,
      note: note || null,
      status: "PENDING",
    },
  });
  // The stored request + letter are the evidence; an audit hiccup must not
  // fail the submission. Catch, log, continue.
  try {
    await audit(session.sub, "HANDOVER_REQUESTED", "admin_change_request", row.id, {
      newAdmin: target.username, letter: row.letterName,
    }, tid);
  } catch (auditErr) {
    console.error("handover audit failed", auditErr);
  }

  return NextResponse.json({
    ok: true,
    request: { id: row.id, newAdminUsername: row.newAdminUsername, letterName: row.letterName, status: row.status, createdAt: row.createdAt },
  }, { status: 201 });
}
