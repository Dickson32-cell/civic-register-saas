// one-off cleanup of manual probe users from the delete-sequence tests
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
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND (username LIKE 'seq2head%' OR username LIKE 'seqhead%' OR username LIKE 'pp_head%' OR username LIKE 'pw_probe%'))");
  await c.query("DELETE FROM app_user WHERE tenant_id='civicdemo' AND (username LIKE 'seq2head%' OR username LIKE 'seqhead%' OR username LIKE 'pp_head%' OR username LIKE 'pw_probe%')");
  const r = await c.query("SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id='civicdemo' AND (username LIKE 'seq2head%' OR username LIKE 'seqhead%' OR username LIKE 'pp_head%' OR username LIKE 'pw_probe%')");
  console.log("probe users left:", r.rows[0].n);
  // verify no probe departments remain
  const d = await c.query("SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Probe%'");
  console.log("probe departments left:", d.rows[0].n);
  const users = await c.query("SELECT username, full_name, role, admin_level FROM app_user WHERE tenant_id='civicdemo' ORDER BY created_at");
  console.log("civicdemo users now:", users.rows.map((x) => x.username + ":" + (x.full_name || "") + ":" + x.role + ":" + (x.admin_level || "-")).join(" | "));
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
