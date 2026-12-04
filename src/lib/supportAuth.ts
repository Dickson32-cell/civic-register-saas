// CivicData Support — platform-side session for the staff who acts on the
// companies' requests (primary-admin handovers, paid-service unlocks).
// Separate passcode + cookie from the tenant workspace sessions; verified in
// every /api/support route with supportSession().
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

export const SUPPORT_COOKIE = "civic_support";

const secret = new TextEncoder().encode(
  (process.env.SESSION_SECRET || "adweso-zonal-council-temporal-structures-2026-session-key") + "::support",
);

export async function createSupportToken() {
  return new SignJWT({ scope: "support" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret);
}

export async function supportSession(): Promise<{ ok: boolean } | null> {
  const store = await cookies();
  const token = store.get(SUPPORT_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload.scope === "support" ? { ok: true } : null;
  } catch {
    return null;
  }
}
