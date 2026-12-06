// GET  /api/support/requests — both request queues (support session required):
//   changeRequests: primary-admin handover letters from every company
//   serviceRequests: paid-service asks (staff seats / branding)
//   passwordRequests: forgotten-password requests from main administrators —
//     companies cannot act on their own owner's password; support mints a
//     fresh one-time password and relays it to the owner once.
// POST /api/support/requests — act on one:
//   { kind: "HANDOVER", id, decision: "ACT" | "REJECT", note }
//   { kind: "SERVICE",   id, decision: "APPROVE" | "REJECT", note }
//   { kind: "PASSWORD",  id, decision: "ACT" | "REJECT" }
// HANDOVER ACT promotes the named user to primary (FULL) and moves the
// former primary down to EDITOR; nothing in the company's data changes.
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma, audit } from "@/lib/db";
import { supportSession } from "@/lib/supportAuth";

export async function GET() {
  if (!(await supportSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [change, service, pwForgot] = await Promise.all([
    // FORGOT password requests on the account that registered the company:
    // the company cannot act on these itself (the locked-out admin IS the
    // approver) — CivicData support mints a fresh one-time password instead.
    prisma.adminChangeRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
      include: {
        tenant: { select: { name: true } },
      },
    }),
    prisma.serviceRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
      include: { tenant: { select: { name: true, staffSeatLimit: true, brandingUnlocked: true } } },
    }),
    prisma.passwordChangeRequest.findMany({
      where: { kind: "FORGOT", status: "PENDING", user: { username: "admin" } },
      orderBy: { requestedAt: "desc" },
      take: 80,
      include: { user: { select: { username: true, tenantId: true } } },
    }),
  ]);
  const pwTenantIds = [...new Set(pwForgot.map((r) => r.user.tenantId))];
  const pwTenants = pwTenantIds.length
    ? await prisma.tenant.findMany({ where: { id: { in: pwTenantIds } }, select: { id: true, name: true } })
    : [];
  const byTenant = new Map(pwTenants.map((tn) => [tn.id, tn.name]));

  // resolve requester + target usernames for the handover queue
  const userIds = new Set<string>();
  for (const r of change) { userIds.add(r.requestedById); userIds.add(r.newAdminUserId); }
  const users = userIds.size
    ? await prisma.appUser.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, username: true, fullName: true, role: true, adminLevel: true, tenantId: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));

  return NextResponse.json({
    ok: true,
    changeRequests: change.map((r) => ({
      id: r.id,
      company: r.tenant?.name ?? r.tenantId,
      requestedBy: byId.get(r.requestedById)?.username ?? "?",
      requestedByName: byId.get(r.requestedById)?.fullName ?? null,
      requestedByLevel: byId.get(r.requestedById)?.adminLevel ?? null,
      newAdmin: r.newAdminUsername,
      newAdminLevel: byId.get(r.newAdminUserId)?.adminLevel ?? null,
      letterName: r.letterName,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt,
    })),
    serviceRequests: service.map((r) => ({
      id: r.id,
      company: r.tenant?.name ?? r.tenantId,
      kind: r.kind,
      seats: r.seats,
      note: r.note,
      contactPhone: r.contactPhone,
      status: r.status,
      decidedNote: r.decidedNote,
      currentSeats: r.tenant?.staffSeatLimit ?? 2,
      brandingUnlocked: r.tenant?.brandingUnlocked ?? false,
      createdAt: r.createdAt,
    })),
    passwordRequests: pwForgot.map((r) => ({
      id: r.id,
      company: byTenant.get(r.user.tenantId) ?? r.user.tenantId,
      username: r.user.username,
      status: r.status,
      requestedAt: r.requestedAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!(await supportSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const kind = String(body.kind || "");
  const id = String(body.id || "");
  const decision = String(body.decision || "");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : null;

  if (kind === "PASSWORD") {
    const row = await prisma.passwordChangeRequest.findFirst({
      where: { id, kind: "FORGOT", status: "PENDING" },
      include: { user: true },
    });
    if (!row) return NextResponse.json({ error: "No such pending forgotten-password request" }, { status: 404 });
    if (row.user.username !== "admin") return NextResponse.json({ error: "Tenant-side request — the company admin handles it" }, { status: 400 });
    if (decision === "REJECT") {
      await prisma.passwordChangeRequest.update({ where: { id }, data: { status: "REJECTED", reviewedAt: new Date() } });
      await audit(null, "SUPPORT_PASSWORD_REJECTED", "app_user", row.user.id, { username: row.user.username });
      return NextResponse.json({ ok: true, message: "Request rejected." });
    }
    // ACT: mint a fresh one-time password and put the account back on first sign-in.
    const abc = "abcdefghjkmnpqrstuvwxyz23456789";
    const pick = (n: number) => Array.from(randomBytes(n)).map((b) => abc[b % abc.length]).join("");
    const oneTime = `cd-${pick(4)}-${pick(4)}`;
    await prisma.$transaction(async (tx) => {
      await tx.appUser.update({
        where: { id: row.userId },
        data: { passwordHash: await bcrypt.hash(oneTime, 10), mustChangePassword: true },
      });
      await tx.passwordChangeRequest.update({ where: { id }, data: { status: "APPROVED", reviewedAt: new Date() } });
      await tx.auditLog.create({
        data: {
          tenantId: row.user.tenantId,
          userId: row.user.id,
          action: "SUPPORT_PASSWORD_ISSUED",
          entityType: "app_user",
          entityId: row.user.id,
          details: { username: row.user.username },
        },
      });
    });
    // The one-time password returns EXACTLY once, in this response — support
    // relays it to the company owner, who sets their own at sign-in.
    return NextResponse.json({ ok: true, message: "One-time password issued.", oneTimePassword: oneTime });
  }

  if (kind === "HANDOVER") {
    if (!["ACT", "REJECT"].includes(decision))
      return NextResponse.json({ error: "Decide: confirm the handover or reject it" }, { status: 400 });
    const row = await prisma.adminChangeRequest.findUnique({
      where: { id },
      include: { tenant: { select: { name: true } } },
    });
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (row.status !== "PENDING")
      return NextResponse.json({ error: `This request is already ${row.status}` }, { status: 400 });

    if (decision === "REJECT") {
      await prisma.adminChangeRequest.update({ where: { id }, data: { status: "REJECTED" } });
      await audit(null, "SUPPORT_HANDOVER_REJECTED", "admin_change_request", id, {
        support: true, company: row.tenant?.name, newAdmin: row.newAdminUsername, note: note || undefined,
      }, row.tenantId);
      return NextResponse.json({ ok: true, status: "REJECTED" });
    }

    const target = await prisma.appUser.findUnique({ where: { id: row.newAdminUserId } });
    const requester = await prisma.appUser.findUnique({ where: { id: row.requestedById } });
    if (!target || !target.active || target.tenantId !== row.tenantId)
      return NextResponse.json({ error: "The named new admin no longer has an active account in this company" }, { status: 400 });
    if (!requester || requester.adminLevel !== "FULL")
      return NextResponse.json({ error: "The requester is no longer the primary administrator" }, { status: 400 });

    // The handover: named user becomes primary (FULL); former primary steps
    // down to EDITOR so the company keeps an administrator for day-to-day.
    await prisma.appUser.update({
      where: { id: target.id },
      data: { role: "ADMIN", adminLevel: "FULL", approvedAt: target.approvedAt ?? new Date(), active: true },
    });
    await prisma.appUser.update({
      where: { id: requester.id },
      data: { adminLevel: "EDITOR" },
    });
    await prisma.adminChangeRequest.update({ where: { id }, data: { status: "ACTED" } });
    await audit(null, "SUPPORT_HANDOVER_ACTED", "admin_change_request", id, {
      support: true, company: row.tenant?.name, promoted: target.username, steppedDownTo: "EDITOR", note: note || undefined,
    }, row.tenantId);
    return NextResponse.json({ ok: true, status: "ACTED" });
  }

  if (kind === "SERVICE") {
    if (!["APPROVE", "REJECT"].includes(decision))
      return NextResponse.json({ error: "Decide: approve or reject the request" }, { status: 400 });
    const row = await prisma.serviceRequest.findUnique({
      where: { id },
      include: { tenant: { select: { name: true } } },
    });
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (row.status !== "PENDING")
      return NextResponse.json({ error: `This request is already ${row.status}` }, { status: 400 });

    if (decision === "APPROVE") {
      // Approval applies the service: seats raise the company's staff cap;
      // branding opens the logo/interface editor. Money is settled out-of-band.
      if (row.kind === "STAFF_SEATS" && row.seats) {
        await prisma.tenant.update({ where: { id: row.tenantId }, data: { staffSeatLimit: row.seats } });
      } else if (row.kind === "BRANDING") {
        await prisma.tenant.update({ where: { id: row.tenantId }, data: { brandingUnlocked: true } });
      }
      await prisma.serviceRequest.update({
        where: { id },
        data: { status: "APPROVED", decidedBy: "CivicData Support", decidedNote: note, decidedAt: new Date() },
      });
      await audit(null, "SUPPORT_SERVICE_APPROVED", "service_request", id, {
        support: true, company: row.tenant?.name, service: row.kind, seats: row.seats ?? undefined, note: note || undefined,
      }, row.tenantId);
      return NextResponse.json({ ok: true, status: "APPROVED" });
    }

    await prisma.serviceRequest.update({
      where: { id },
      data: { status: "REJECTED", decidedBy: "CivicData Support", decidedNote: note, decidedAt: new Date() },
    });
    await audit(null, "SUPPORT_SERVICE_REJECTED", "service_request", id, {
      support: true, company: row.tenant?.name, service: row.kind, note: note || undefined,
    }, row.tenantId);
    return NextResponse.json({ ok: true, status: "REJECTED" });
  }

  return NextResponse.json({ error: "Unknown request type" }, { status: 400 });
}
