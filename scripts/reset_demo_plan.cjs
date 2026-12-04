// one-off: reset civicdemo plan to branding=true seats=2 after battery residue
const fs = require("fs");
const { Client } = require("pg");
const t = fs.readFileSync("E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt", "utf8");
function quotedVar(name) {
  for (const line of t.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    if (line.slice(0, eq).trim() !== name) continue;
    let v = line.slice(eq + 1).trim();
    if (v.length > 1 && v[0] === '"' && v.slice(-1) === '"') v = v.slice(1, -1);
    return v;
  }
  return null;
}
const url = quotedVar("DATABASE_URL_PLATFORM");
(async () => {
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query("UPDATE tenant SET branding_unlocked=true, staff_seat_limit=2 WHERE id='civicdemo'");
  const r = await c.query("SELECT branding_unlocked, staff_seat_limit FROM tenant WHERE id='civicdemo'");
  console.log("plan reset:", JSON.stringify(r.rows[0]));
  const left = await c.query("SELECT COUNT(*)::int AS n FROM env_case WHERE tenant_id='civicdemo' AND title LIKE 'Support-battery%'");
  console.log("stale probe rows:", left.rows[0].n);
  const staleSerials = (await c.query("SELECT serial_number FROM env_case WHERE tenant_id='civicdemo' AND title LIKE 'Support-battery%'")).rows.map((x) => x.serial_number);
  for (const ser of staleSerials) await c.query("DELETE FROM audit_log WHERE tenant_id='civicdemo' AND details->>'serial'=$1", [ser]);
  await c.query("DELETE FROM audit_log WHERE tenant_id='civicdemo' AND action LIKE 'ENV\\_CASE\\_%' AND details->>'premises'='E2E probe kiosk'");
  await c.query("DELETE FROM env_case WHERE tenant_id='civicdemo' AND title LIKE 'Support-battery%'");
  const l2 = await c.query("SELECT COUNT(*)::int AS n FROM env_case WHERE tenant_id='civicdemo' AND title LIKE 'Support-battery%'");
  console.log("probe rows after cleanup:", l2.rows[0].n);
  await c.end();
})().catch((e) => { console.error("ERR", e.code || e.message.slice(0, 150)); process.exit(1); });
