// GET   /api/admin/passwords — list password change requests
// PATCH /api/admin/passwords — approve (applies the stored hash) or reject
import { NextRequest, NextResponse } from "next/server";
import { prisma, tenantId, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canReviewPasswords)
    return NextResponse.json({ error: "Not permitted" }, { status: 403 });

  const requests = await prisma.passwordChangeRequest.findMany({
    where: { tenantId: sTid(session) },
    orderBy: { requestedAt: "desc" },
    include: { user: { select: { username: true, fullName: true, active: true } } },
  });

  return NextResponse.json({
    requests: requests
      // The primary administrator's forgotten-password request never lands in
      // the company queue — nobody inside the company can (or should) reset
      // their owner's password; CivicData support handles those. (SELF
      // requests for an admin who is signed in still show here.)
      .filter((r) => !(r.kind === "FORGOT" && r.user.username === "admin"))
      .map((r) => ({
      id: r.id,
      username: r.user.username,
      fullName: r.user.fullName,
      accountActive: r.user.active,
      status: r.status,
      kind: r.kind,
      requestedAt: r.requestedAt,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canReviewPasswords)
    return NextResponse.json({ error: "Not permitted" }, { status: 403 });

  try {
    const { requestId, decision } = await req.json(); // approve | reject
    if (!requestId || !["approve", "reject"].includes(decision))
      return NextResponse.json({ error: "requestId and decision required" }, { status: 400 });

    const reqRow = await prisma.passwordChangeRequest.findFirst({
      where: { id: requestId, tenantId: sTid(session) },
    });
    if (!reqRow) return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (reqRow.status !== "PENDING")
      return NextResponse.json({ error: "Already reviewed" }, { status: 400 });

    // FORGOT approvals: the person is locked out, so the approve action mints a
    // fresh system one-time password (cd-...), locks the account back onto
    // first-sign-in, and the admin relays it once. SELF approvals apply the
    // hash the user personally chose.
    let oneTimePassword: string | null = null;
    await prisma.$transaction(async (tx) => {
      if (decision === "approve") {
        if (reqRow.kind === "FORGOT") {
          const abc = "abcdefghjkmnpqrstuvwxyz23456789";
          const pick = (n: number) => Array.from(randomBytes(n)).map((b) => abc[b % abc.length]).join("");
          oneTimePassword = `cd-${pick(4)}-${pick(4)}`;
          await tx.appUser.update({
            where: { id: reqRow.userId },
            data: { passwordHash: await bcrypt.hash(oneTimePassword, 10), mustChangePassword: true },
          });
        } else {
          await tx.appUser.update({
            where: { id: reqRow.userId },
            data: { passwordHash: reqRow.newHash },
          });
        }
      }
      await tx.passwordChangeRequest.update({
        where: { id: requestId },
        data: {
          status: decision === "approve" ? "APPROVED" : "REJECTED",
          reviewedBy: me.id,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: sTid(session),
        
          userId: me.id,
          action: `PASSWORD_${decision === "approve" ? "APPROVED" : "REJECTED"}`,
          entityType: "app_user",
          entityId: reqRow.userId,
          details: {},
        },
      });
    });

    return NextResponse.json({
      ok: true,
      message: decision === "approve" ? "Password change approved and applied." : "Password change rejected.",
      // FORGOT approvals mint a fresh one-time password: show it once here.
      oneTimePassword,
    });
  } catch (e) {
    console.error("admin passwords error", e);
    return NextResponse.json({ error: "Operation failed" }, { status: 500 });
  }
}