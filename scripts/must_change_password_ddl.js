// Additive DDL: first-login forced password change flag on app_user.
const fs = require("fs");
const { Client } = require("pg");
const credsFile = "E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt";
function quotedVar(name) {
  for (const line of fs.readFileSync(credsFile, "utf8").split(/\r?\n/)) {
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
  const pooled = new URL(quotedVar("NEW_OWNER_POOLED"));
  const c = new Client({ host: pooled.hostname, port: 5432, user: decodeURIComponent(pooled.username), password: decodeURIComponent(pooled.password), database: "civic_platform", ssl: { rejectUnauthorized: false } });
  await c.connect();
  await c.query("ALTER TABLE app_user ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false");
  const cols = await c.query("SELECT column_name FROM information_schema.columns WHERE table_name='app_user' AND column_name='must_change_password'");
  console.log("col added:", cols.rows.map((r) => r.column_name).join(", "));
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
