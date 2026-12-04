// Adds department.kind (DEPARTMENT | UNIT) — additive, defaulting existing
// rows to DEPARTMENT. Grants stay table-wide so civic_app sees the new column.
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
  // The department table is owned by the platform owner role; structural
  // changes run on the owner connection (db civic_platform).
  let url = quotedVar("DATABASE_URL_PLATFORM");
  try {
    const probe = new Client({ connectionString: url });
    await probe.connect();
    const who = await probe.query(`SELECT current_user`);
    await probe.end();
    if (!String(who.rows[0].current_user).includes("owner")) url = null;
  } catch { url = null; }
  if (!url) {
    const owner = quotedVar("NEW_OWNER_POOLED");
    url = owner ? owner.replace(/\/neondb(\?|$)/, "/civic_platform$1") : null;
  }
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query(`ALTER TABLE department ADD COLUMN IF NOT EXISTS kind varchar(12) NOT NULL DEFAULT 'DEPARTMENT'`);
  const r = await c.query(`SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name='department' AND column_name='kind'`);
  console.log("column:", r.rows[0]?.column_name, r.rows[0]?.data_type, "default", r.rows[0]?.column_default);
  const k = await c.query(`SELECT kind, COUNT(*)::int AS n FROM department GROUP BY kind`);
  console.log("rows by kind:", k.rows.map((x) => `${x.kind}:${x.n}`).join(", ") || "none");
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
