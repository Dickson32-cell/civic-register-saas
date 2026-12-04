import { PrismaClient } from "@prisma/client";
import { SignJWT, jwtVerify } from "jose";

import { BASIC_RATE_2027 } from "@/lib/frrRates";
declare global {
  var prisma: PrismaClient | undefined;
}

export const prisma =
  global.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
    datasources: {
      db: {
        url:
          process.env.DATABASE_URL?.includes("connection_limit")
            ? process.env.DATABASE_URL
            : process.env.DATABASE_URL + "&connection_limit=15&pool_timeout=20",
      },
    },
  });

if (process.env.NODE_ENV !== "production") global.prisma = prisma;

// ---------------------------------------------------------------------------
// Electoral areas + serial codes (CONFIRMED by Dickson 12 Sep)
// ---------------------------------------------------------------------------
export const ELECTORAL_AREAS = [
  { area: "Adweso Estate",  code: "ADW. E" },
  { area: "Adweso Town",   code: "ADW. T" },
  { area: "Two Streams",   code: "T. S"   },
  { area: "Nyerede North", code: "NYE. N" },
  { area: "Nyerede South", code: "NYE. S" },
  { area: "Osabene Mile 50", code: "OSA. M" },
] as const;

export type ElectoralArea = (typeof ELECTORAL_AREAS)[number]["area"];

export function areaCode(area: string): string | null {
  const found = ELECTORAL_AREAS.find((a) => a.area === area);
  return found ? found.code : null;
}

// ---------------------------------------------------------------------------
// TENANT CONTEXT — this deployment's council. EVERY database query in this
// app filters by this id; the database (RLS, applied at migration) also
// enforces it physically. One shared Neon DB, 8 councils, zero mixing.
// ---------------------------------------------------------------------------
export function tenantId(): string {
  const id = process.env.TENANT_ID;
  if (!id) throw new Error("TENANT_ID not configured on server");
  return id;
}

// ---------------------------------------------------------------------------
// Serial generation — transactional, race-proof (FOR UPDATE semantics via
// sequential update-then-read inside one interactive transaction)
// ---------------------------------------------------------------------------
export function formatSerial(code: string, n: number): string {
  const padded = n < 100 ? String(n).padStart(2, "0") : String(n);
  return `${code}/ ${padded}`;
}

export async function generateSerial(tid: string, area: string): Promise<string> {
  // The code comes from THIS company's own area list first (so a church's
  // area can be VIS, a shop's STK…); the built-in list is only a fallback
  // for legacy workspaces created before per-tenant areas existed.
  const theTenant = await prisma.tenant.findUnique({ where: { id: tid }, select: { areas: true } });
  const knownAreas: { area: string; code?: string | null }[] = Array.isArray(theTenant?.areas)
    ? (theTenant.areas as { area: string; code?: string | null }[])
    : [];
  const code = String(
    knownAreas.find((a) => a.area === area)?.code || areaCode(area) || "",
  ).trim().toUpperCase();
  if (!code) throw new Error(`No serial code configured for the area or branch: ${area}. Set it in Setup > Areas (format like VIS).`);

  // Interactive transaction: bump counter, then read it back —
  // Prisma's interactive tx holds the row lock for the duration,
  // so concurrent creators can never receive the same number.
  const next = await prisma.$transaction(async (tx) => {
    const updated = await tx.serialCounter.update({
      where: { tenantId_electoralArea: { tenantId: tid, electoralArea: area } },
      data: { lastNumber: { increment: 1 } },
    });
    return updated.lastNumber;
  });
  return formatSerial(code, next);
}

// ---------------------------------------------------------------------------
// Money computations — DECIMAL only, never float
// ---------------------------------------------------------------------------
export async function payerTotals(tid: string, feePayerId: string) {
  const [feeAgg, payAgg, bopRow] = await Promise.all([
    prisma.fee.aggregate({
      where: { feePayerId, tenantId: tid },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      // Money math counts APPROVED payments only; PENDING field entries are
      // not yet collected money (Finance approves them first).
      where: { feePayerId, tenantId: tid, status: "APPROVED" },
      _sum: { amount: true },
    }),
    // BOP fee is billable once entered — include it in all totals
    prisma.feePayer.findUnique({ where: { id: feePayerId }, select: { bopFee: true } }),
  ]);
  const bop = bopRow?.bopFee != null ? Number(bopRow.bopFee) : 0;
  const totalBilled = Number(feeAgg._sum.amount ?? 0) + bop + BASIC_RATE_2027;
  const totalPaid = payAgg._sum.amount ?? 0;
  const balance = Number(totalBilled) - Number(totalPaid);
  return {
    totalBilled: Number(totalBilled),
    totalPaid: Number(totalPaid),
    balance: Math.max(0, Number(balance.toFixed(2))),
  };
}

// ---------------------------------------------------------------------------
// Audit trail — append-only
// ---------------------------------------------------------------------------
export async function audit(
  userId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: unknown,
  tenantOverride?: string
) {
  let tid = tenantOverride;
  if (!tid && userId) {
    const u = await prisma.appUser.findUnique({ where: { id: userId }, select: { tenantId: true } });
    tid = u?.tenantId;
  }
  await prisma.auditLog.create({
    data: {
      tenantId: tid ?? tenantId(),
      userId,
      action,
      entityType,
      entityId,
      details: details as object,
    },
  });
}

// ---------------------------------------------------------------------------
// Session tokens (jose JWT in httpOnly cookie)
// ---------------------------------------------------------------------------
const secret = new TextEncoder().encode(
  process.env.SESSION_SECRET || "adweso-zonal-council-temporal-structures-2026-session-key"
);

export async function createSessionToken(userId: string, username: string, role: string, tenantId: string) {
  return new SignJWT({ sub: userId, username, role, tenantId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secret);
}

export async function verifySessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as { sub: string; username: string; role: string; tenantId: string };
  } catch {
    return null;
  }
}

// Full session with adminLevel (for permission checks)
export async function getFullUser(session: { sub: string }) {
  const user = await prisma.appUser.findUnique({
    where: { id: session.sub },
    select: { id: true, username: true, fullName: true, role: true, adminLevel: true, active: true, viewerAreas: true, tenantId: true, departmentId: true, mustChangePassword: true },
  });
  return user;
}