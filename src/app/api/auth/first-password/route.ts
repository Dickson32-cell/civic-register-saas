// POST /api/auth/first-password — the forced change at first sign-in.
// Session required. The user proves they hold the current (default) password
// by typing it, then sets their own. Clears mustChangePassword.
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma, audit } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const current = String(body.current || "");
  const nextPassword = String(body.next || "");
  const confirm = String(body.confirm || "");

  const user = await prisma.appUser.findUnique({ where: { id: session.sub } });
  if (!user || !user.active) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (!user.mustChangePassword)
    return NextResponse.json({ error: "This account has already set its own password" }, { status: 400 });

  if (!(await bcrypt.compare(current, user.passwordHash)))
    return NextResponse.json({ error: "That is not the current password you were given" }, { status: 401 });
  if (nextPassword.length < 8 || nextPassword.length > 72)
    return NextResponse.json({ error: "Choose a password of at least 8 characters" }, { status: 400 });
  if (nextPassword !== confirm)
    return NextResponse.json({ error: "The two new passwords do not match" }, { status: 400 });
  if (nextPassword === current)
    return NextResponse.json({ error: "Choose a password different from the one you were given" }, { status: 400 });

  await prisma.appUser.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(nextPassword, 10), mustChangePassword: false },
  });
  await audit(user.id, "PASSWORD_FIRST_SET", "app_user", user.id, { username: user.username }, user.tenantId);
  return NextResponse.json({ ok: true });
}
