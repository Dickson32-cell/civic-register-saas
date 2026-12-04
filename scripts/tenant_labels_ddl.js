// Additive DDL: per-company record wording (labels) + the MMDA fee-suggestions switch.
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
  await c.query("ALTER TABLE tenant ADD COLUMN IF NOT EXISTS labels_area varchar(40)");
  await c.query("ALTER TABLE tenant ADD COLUMN IF NOT EXISTS labels_main_fee varchar(40)");
  await c.query("ALTER TABLE tenant ADD COLUMN IF NOT EXISTS labels_extra_fee varchar(40)");
  await c.query("ALTER TABLE tenant ADD COLUMN IF NOT EXISTS fee_suggestions boolean NOT NULL DEFAULT false");
  const cols = await c.query("SELECT column_name FROM information_schema.columns WHERE table_name='tenant' AND column_name IN ('labels_area','labels_main_fee','labels_extra_fee','fee_suggestions') ORDER BY 1");
  console.log("tenant cols added:", cols.rows.map((r) => r.column_name).join(", "));
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
