// POST /api/auth/forgot — signed-out "I forgot my password" lane.
// The person types their username; a FORGOT request lands in the company
// admin's Password queue (or CivicData Support's queue when the account is
// the company's primary administrator). Approval sets a fresh system one-time
// password; the person then signs in and chooses their own. The response is
// neutral either way — it never reveals whether a username is registered.
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma, audit } from "@/lib/db";
import { loginRateCheck } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const { username } = await req.json();
    if (!username || typeof username !== "string")
      return NextResponse.json({ error: "Type your username" }, { status: 400 });

    // Flood guard: 8 forgotten-password asks per username|IP per 15 minutes.
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const rl = loginRateCheck(`forgot:${username.toLowerCase()}|${ip}`);
    if (!rl.ok)
      return NextResponse.json({ error: `Too many attempts. Try again in ${rl.retryInMin} minutes.` }, { status: 429 });

    // Usernames are lowercase and space-free — phones auto-capitalize the
    // first letter, so match forgivingly (lowercase + spaces stripped).
    const wanted = String(username).toLowerCase().replace(/\s+/g, "").trim();
    const user =
      (await prisma.appUser.findFirst({ where: { username: { equals: wanted, mode: "insensitive" } } })) ||
      null;

    if (user && user.active) {
      const dup = await prisma.passwordChangeRequest.findFirst({
        where: { userId: user.id, status: "PENDING", kind: "FORGOT" },
      });
      if (!dup) {
        // Unusable random hash: FORGOT approval never uses new_hash — it
        // generates a fresh system one-time at approval time.
        const junk = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
        await prisma.$transaction(async (tx) => {
          await tx.passwordChangeRequest.create({
            data: { tenantId: user.tenantId, userId: user.id, newHash: junk, status: "PENDING", kind: "FORGOT" },
          });
          await tx.auditLog.create({
            data: {
              tenantId: user.tenantId,
              userId: user.id,
              action: "PASSWORD_FORGOT_REQUESTED",
              entityType: "app_user",
              entityId: user.id,
              details: { username: user.username },
            },
          });
        });
      }
    }

    // Same reply whether the username exists or not (no account enumeration).
    return NextResponse.json({
      ok: true,
      message:
        "If that username is registered, your company administrator has been notified — they will issue you a one-time password. Note: the username is your sign-in name (lowercase letters and numbers), not your full name. If the request does not appear with your administrator, check the spelling with them. (The company's main administrator should contact CivicData support instead.)",
    });
  } catch (e) {
    console.error("forgot error", e);
    return NextResponse.json({ error: "Could not send the request — try again" }, { status: 500 });
  }
}
