// Forgot-password lane DDL: password_change_request.kind
//  SELF   = the existing flow (signed-in user picks a new password; admin approves the hash)
//  FORGOT = signed-out person cannot remember their password; the approve action
//           generates a fresh system one-time password instead of using new_hash.
// Also nullable-safe: new_hash stays NOT NULL — FORGOT rows store an unusable
// random hash and approve ignores it and generates a real one.
const fs = require("fs");
const { Client } = require("pg");
function quotedVar(name) {
  for (const line of fs.readFileSync("E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt", "utf8").split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    if (line.slice(0, eq).trim() !== name) continue;
    let v = line.slice(eq + 1).trim();
    if (v.length > 1 && v[0] === '"' && v.slice(-1) === '"') v = v.slice(1, -1);
    return v;
  }
  return null;
}
(async () => {
  // owner role owns the table
  const owner = quotedVar("NEW_OWNER_POOLED");
  const url = owner ? owner.replace(/\/neondb(\?|$)/, "/civic_platform$1") : null;
  const c = new Client({ connectionString: url ?? quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  await c.query(`ALTER TABLE password_change_request ADD COLUMN IF NOT EXISTS kind varchar(10) NOT NULL DEFAULT 'SELF'`);
  const r = await c.query(`SELECT column_name, column_default FROM information_schema.columns WHERE table_name='password_change_request' AND column_name='kind'`);
  console.log("kind column:", r.rows[0]?.column_name, "default", r.rows[0]?.column_default);
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
