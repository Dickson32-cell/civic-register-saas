// POST /api/records/[id]/payments — record a cash payment (partial or full)
// PATCH semantics kept simple: this endpoint only ADDS cash received.
import { NextRequest, NextResponse } from "next/server";
import { prisma, tenantId, payerTotals, audit, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { permsFor } from "@/lib/perms";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const me = await getFullUser(session);
  if (!me || !permsFor(me.role, me.adminLevel).canRecordPayments)
    return NextResponse.json(
      { error: "Your account cannot record payments" },
      { status: 403 }
    );

  const { id } = await params;
  try {
    const body = await req.json();
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0)
      return NextResponse.json({ errors: ["Amount must be a positive number"] }, { status: 400 });

    const payer = await prisma.feePayer.findFirst({ where: { id, tenantId: sTid(session) } });
    if (!payer || payer.recordStatus !== "ACTIVE")
      return NextResponse.json({ error: "Record not found" }, { status: 404 });

    // OWNERSHIP: staff can only record payments on records THEY created.
    // Admins (FULL/EDITOR) can pay on any record.
    const isAdminUser = me.role === "ADMIN";
    if (!isAdminUser && payer.createdBy && payer.createdBy !== session.sub)
      return NextResponse.json(
        { error: "This entry belongs to another staff member. Only they can record payments on it." },
        { status: 403 }
      );

    const totals = await payerTotals(sTid(session), id);
    if (amount > totals.balance + 0.001) {
      return NextResponse.json(
        { errors: [`Payment exceeds outstanding balance (GH\u20B5 ${totals.balance.toFixed(2)})`] },
        { status: 400 }
      );
    }

    // Declared outside the transaction so the response can report them.
    let payStatus = "APPROVED";
    let pendingNote: string | undefined;
    const payment = await prisma.$transaction(async (tx) => {
      // Finance workflow: field officers' payment entries wait for the Finance
      // department's approval (see /api/finance). The main admin and editor
      // admins record trusted money directly; staff entries go PENDING when a
      // FINANCE department with a supervisor exists.
      if (!isAdminUser && me.role !== "ADMIN") {
        const fin = await tx.department.findFirst({
          where: { tenantId: sTid(session), type: "FINANCE", active: true, supervisorId: { not: null } },
          select: { id: true },
        });
        if (fin) {
          payStatus = "PENDING";
          pendingNote = "Payment recorded — it is waiting for Finance approval before it counts.";
        }
      }
      const created = await tx.payment.create({
        data: {
          tenantId: sTid(session),
          feePayerId: id,
          amount: amount.toFixed(2),
          method: "CASH",
          receiptNo: body.receiptNo || null,
          receivedBy: session.sub,
          status: payStatus,
        },
      });
      // If this APPROVED payment clears the balance, flip status to PAID
      const newBalance = payStatus === "APPROVED" ? Number((totals.balance - amount).toFixed(2)) : totals.balance;
      if (payStatus === "APPROVED" && newBalance <= 0.009) {
        await tx.feePayer.update({ where: { id }, data: { status: "PAID" } });
      }
      await tx.auditLog.create({
        data: {
          tenantId: sTid(session),
          userId: session.sub,
          action: payStatus === "PENDING" ? "PAYMENT_SUBMITTED" : "RECORD_PAYMENT",
          entityType: "payment",
          entityId: created.id,
          details: { feePayerId: id, amount, newBalance, status: payStatus },
        },
      });
      return created;
    });

    const after = await payerTotals(sTid(session), id);
    const updated = await prisma.feePayer.findFirst({ where: { id, tenantId: sTid(session) } });
    return NextResponse.json({
      ok: true,
      payment: { id: payment.id, amount: Number(payment.amount), status: payStatus },
      totals: after,
      status: updated?.status,
      pending: payStatus === "PENDING" ? true : undefined,
      pendingNote,
    });
  } catch (e) {
    console.error("payment error", e);
    return NextResponse.json({ error: "Could not record payment" }, { status: 500 });
  }
}