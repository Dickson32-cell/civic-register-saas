// POST /api/support/login — passcode check for the CivicData Support console.
// 5 failed attempts per IP per 15 minutes (loginRateCheck); clears on success.
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { createSupportToken, SUPPORT_COOKIE } from "@/lib/supportAuth";
import { loginRateCheck, loginRateClear } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const check = loginRateCheck("support:" + ip);
  if (!check.ok)
    return NextResponse.json({ error: `Too many attempts — try again in ${check.retryInMin} min` }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const passcode = String(body.passcode || "");
  if (!passcode) return NextResponse.json({ error: "Enter the support passcode" }, { status: 400 });

  const row = await prisma.platformAccess.findFirst({ where: { name: "CivicData Support" } });
  if (!row || !bcrypt.compareSync(passcode, row.passHash)) {
    return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  }

  loginRateClear("support:" + ip);
  const token = await createSupportToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SUPPORT_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 12, path: "/",
  });
  return res;
}
