// Cleanup forgot-password e2e residue + restore demo admin's own password.
const fs = require("fs");
const { Client } = require("pg");
const bcrypt = require("bcryptjs");

function qv(name) {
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
function demoPw() {
  const t = fs.readFileSync("E:/RameTech Consultancy jobs/civic-register-saas/civic-platform/scripts/activity_probe.cjs", "utf8");
  const m = t.match(/password\s*[:=]\s*["']([^"']{6,})["']/);
  return m ? m[1] : process.env.DEMO_PW;
}
(async () => {
  const c = new Client({ connectionString: qv("NEW_OWNER_POOLED").replace("/neondb?", "/civic_platform?"), connectTimeoutMillis: 15000 });
  await c.connect();
  await c.query("UPDATE app_user SET department_id=null WHERE username LIKE 'forgot%'");
  await c.query("UPDATE department SET supervisor_id=null WHERE supervisor_id IN (SELECT id FROM app_user WHERE username LIKE 'forgot%')");
  await c.query("UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username LIKE 'forgot%')");
  await c.query("DELETE FROM password_change_request WHERE user_id IN (SELECT id FROM app_user WHERE username LIKE 'forgot%')");
  await c.query("DELETE FROM app_user WHERE username LIKE 'forgot%'");
  await c.query("DELETE FROM department WHERE name='Forgot Probe Unit'");
  // restore the demo admin's own password (support ACT changed it during the e2e)
  await c.query("UPDATE app_user SET password_hash=$1, must_change_password=false WHERE username='admin'", [bcrypt.hashSync(demoPw(), 10)]);
  const r = await c.query(
    "SELECT (SELECT COUNT(*)::int FROM app_user WHERE username LIKE 'forgot%') u, " +
    "(SELECT COUNT(*)::int FROM department WHERE name='Forgot Probe Unit') d, " +
    "(SELECT COUNT(*)::int FROM app_user WHERE username='admin' AND must_change_password=false) a"
  );
  await c.end();
  console.log("cleanup:", JSON.stringify(r.rows[0]));
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
