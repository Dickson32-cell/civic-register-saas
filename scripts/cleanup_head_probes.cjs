// Cleanup: remove the two browser-probe heads and their probe units.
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
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  const users = await c.query(`SELECT username FROM app_user WHERE username IN ('kofi.head','ama.head')`);
  for (const u of users.rows) {
    await c.query(`UPDATE app_user SET department_id=null WHERE username=$1`, [u.username]);
    await c.query(`UPDATE department SET supervisor_id=null WHERE supervisor_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c.query(`DELETE FROM app_user WHERE username=$1`, [u.username]);
    console.log("deleted probe user", u.username);
  }
  const del = await c.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND (name='Head Test Unit' OR name='Head Test 2') RETURNING name`);
  console.log("deleted probe units:", del.rows.map((r) => r.name).join(", ") || "none");
  const left = await c.query(`SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo'`);
  const ul = await c.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE username IN ('kofi.head','ama.head')`);
  console.log("left:", left.rows[0].n, "depts,", ul.rows[0].n, "probe users");
  await c.end();
  if (left.rows[0].n !== 0 || ul.rows[0].n !== 0) process.exit(1);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
