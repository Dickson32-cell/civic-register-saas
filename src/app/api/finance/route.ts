// GET  /api/finance — the finance console: grand figures, per-area money
// summary, the payment ledger and PENDING field-officer payment entries.
// PATCH /api/finance — approve or reject a pending payment (finance
// department's supervisor, or the main administrator). Approving applies the
// money (totals recompute, PAID flips when it clears); rejecting keeps it out
// of the money math for good.
import { NextRequest, NextResponse } from "next/server";
import { prisma, getFullUser } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { consoleFor, permsFor } from "@/lib/financeAuth";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = permsFor(me.role, me.adminLevel);
  const con = await consoleFor(me.id, sTid(session), me.role, me.adminLevel, perms, me.departmentId ?? null);
  if (!con.canSeeMoney) return NextResponse.json({ error: "Only the Finance department and the main administrator see the money figures" }, { status: 403 });
  const tid = sTid(session);

  // One pass over approved fees + payments for the grand tiles and per-area rows.
  const [fees, payers, payAgg, pendingPays, recentPays] = await Promise.all([
    prisma.fee.findMany({ where: { tenantId: tid }, select: { amount: true, feePayerId: true } }),
    prisma.feePayer.findMany({
      where: { tenantId: tid, recordStatus: "ACTIVE" },
      select: { id: true, electoralArea: true, bopFee: true, status: true },
    }),
    prisma.payment.aggregate({
      where: { tenantId: tid, status: "APPROVED" },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      where: { tenantId: tid, status: "PENDING" },
      include: { feePayer: { select: { serialNumber: true, name: true } } },
      orderBy: { receivedAt: "desc" },
      take: 100,
    }),
    prisma.payment.findMany({
      where: { tenantId: tid },
      include: { feePayer: { select: { serialNumber: true, name: true } } },
      orderBy: { receivedAt: "desc" },
      take: 30,
    }),
  ]);

  const receivedByNames = await prisma.appUser.findMany({
    where: { tenantId: tid, id: { in: [...new Set(recentPays.map((p) => p.receivedBy).filter(Boolean) as string[])] } },
    select: { id: true, username: true },
  });
  const nameMap = new Map(receivedByNames.map((u) => [u.id, u.username]));

  const { BASIC_RATE_2027 } = await import("@/lib/frrRates");
  const feeSumByPayer = new Map<string, number>();
  for (const f of fees) feeSumByPayer.set(f.feePayerId, (feeSumByPayer.get(f.feePayerId) ?? 0) + Number(f.amount));
  const payerById = new Map(payers.map((p) => [p.id, p]));

  let totalBilled = 0;
  const byArea = new Map<string, { records: number; billed: number; collected: number }>();
  for (const p of payers) {
    const area = p.electoralArea || "—";
    const row = byArea.get(area) ?? { records: 0, billed: 0, collected: 0 };
    row.records += 1;
    const billed = (feeSumByPayer.get(p.id) ?? 0) + (p.bopFee != null ? Number(p.bopFee) : 0) + BASIC_RATE_2027;
    row.billed += billed;
    byArea.set(area, row);
  }

  // approved payments per payer
  const approvedByPayer = await prisma.payment.groupBy({
    by: ["feePayerId"],
    where: { tenantId: tid, status: "APPROVED" },
    _sum: { amount: true },
  });
  for (const r of approvedByPayer) {
    const p = payerById.get(r.feePayerId);
    if (!p) continue;
    const area = p.electoralArea || "—";
    const row = byArea.get(area)!;
    row.collected += Number(r._sum.amount ?? 0);
  }
  for (const row of byArea.values()) totalBilled += row.billed;
  const totalCollected = Number(payAgg._sum.amount ?? 0);
  const outstanding = Math.max(0, Number((totalBilled - totalCollected).toFixed(2)));

  return NextResponse.json({
    ok: true,
    finance: con.financeApprover && !con.fullAdmin ? "SUPERVISOR" : "FULL",
    tiles: { records: payers.length, totalBilled: Number(totalBilled.toFixed(2)), totalCollected, outstanding },
    byArea: [...byArea.entries()].sort((a, b) => b[1].billed - a[1].billed).map(([area, v]) => ({ area, ...v, outstanding: Math.max(0, Number((v.billed - v.collected).toFixed(2))) })),
    pendingPayments: pendingPays.map((p) => ({
      id: p.id, serial: p.feePayer.serialNumber, payerName: p.feePayer.name,
      amount: Number(p.amount), receiptNo: p.receiptNo, receivedBy: nameMap.get(p.receivedBy ?? "") ?? null, receivedAt: p.receivedAt,
    })),
    ledger: recentPays.map((p) => ({
      id: p.id, serial: p.feePayer.serialNumber, payerName: p.feePayer.name,
      amount: Number(p.amount), status: p.status, receiptNo: p.receiptNo,
      receivedBy: nameMap.get(p.receivedBy ?? "") ?? null, receivedAt: p.receivedAt,
    })),
    canReview: con.canReviewSubmissions,
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await getFullUser(session);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = permsFor(me.role, me.adminLevel);
  const con = await consoleFor(me.id, sTid(session), me.role, me.adminLevel, perms, me.departmentId ?? null);
  if (!con.canReviewSubmissions)
    return NextResponse.json({ error: "Only the Finance department's supervisor or the main administrator approves payments" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const paymentId = String(body.paymentId || "");
  const decision = String(body.decision || "");
  if (!paymentId || !["approve", "reject"].includes(decision))
    return NextResponse.json({ error: "paymentId and decision (approve|reject) required" }, { status: 400 });

  const pay = await prisma.payment.findFirst({
    where: { id: paymentId, tenantId: sTid(session) },
    include: { feePayer: { select: { id: true, serialNumber: true } } },
  });
  if (!pay) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  if (pay.status !== "PENDING")
    return NextResponse.json({ error: "This payment was already reviewed" }, { status: 400 });

  if (decision === "approve") {
    // The approved amount must still fit inside the record's outstanding
    // balance (PENDING entries never reserved balance).
    const totals = await (await import("@/lib/db")).payerTotals(sTid(session), pay.feePayerId);
    const newPaid = totals.totalPaid + Number(pay.amount);
    if (newPaid > totals.totalBilled + 0.001)
      return NextResponse.json({ error: `Approving GH₵ ${Number(pay.amount).toFixed(2)} would exceed the record's outstanding balance (GH₵ ${totals.balance.toFixed(2)})` }, { status: 400 });

    const newBalance = Number((totals.totalBilled - newPaid).toFixed(2));
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: paymentId }, data: { status: "APPROVED" } });
      if (newBalance <= 0.009) await tx.feePayer.update({ where: { id: pay.feePayerId }, data: { status: "PAID" } });
      await tx.auditLog.create({
        data: { tenantId: sTid(session), userId: session.sub, action: "PAYMENT_APPROVED", entityType: "payment", entityId: paymentId,
          details: { serial: pay.feePayer.serialNumber, amount: Number(pay.amount), newBalance } },
      });
    });
    return NextResponse.json({ ok: true, applied: true, newBalance: Math.max(0, newBalance) });
  }

  // reject — stays on the ledger for the record, never counted
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: paymentId }, data: { status: "REJECTED" } });
    await tx.auditLog.create({
      data: { tenantId: sTid(session), userId: session.sub, action: "PAYMENT_REJECTED", entityType: "payment", entityId: paymentId,
        details: { serial: pay.feePayer.serialNumber, amount: Number(pay.amount) } },
    });
  });
  return NextResponse.json({ ok: true, applied: false });
}
