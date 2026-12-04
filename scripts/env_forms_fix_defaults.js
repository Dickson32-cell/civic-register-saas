// One-off: uuid defaults on the new tables (raw SQL inserts).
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
  await c.query("ALTER TABLE platform_access ALTER COLUMN id SET DEFAULT gen_random_uuid()");
  await c.query("ALTER TABLE env_kind ALTER COLUMN id SET DEFAULT gen_random_uuid()");
  await c.query("ALTER TABLE env_attachment ALTER COLUMN id SET DEFAULT gen_random_uuid()");
  console.log("DEFAULTS SET");
  const r = await c.query("SELECT table_name, column_name, column_default FROM information_schema.columns WHERE table_name IN ('platform_access','env_kind','env_attachment') AND column_name='id'");
  console.log(r.rows.map((x) => x.table_name + ": " + (x.column_default ? "default ok" : "MISSING")).join(", "));
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
