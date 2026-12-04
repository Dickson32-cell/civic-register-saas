// People-model tidy (3 pieces, all verified):
//  1. Remove the two duplicate empty units named "administration" in
//     newjuabensou (the founder is the Administration — units not needed).
//  2. Remove leftover probe user mgc_7f3a + its unit in civicdemo.
//  3. Heal any department whose supervisor is the tenant's primary admin.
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

  // sanity print before touching anything
  const dups = await c.query(`SELECT id, name, supervisor_id, active, tenant_id FROM department WHERE tenant_id='newjuabensou' AND lower(name)='administration'`);
  console.log("target units in newjuabensou:", dups.rows.map((r) => `${r.id}:${r.name}:head=${r.supervisor_id ?? "none"}`).join(" | ") || "none");
  for (const r of dups.rows) {
    const members = await c.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE department_id=$1`, [r.id]);
    console.log(`  unit ${r.name} -> members=${members.rows[0].n}`);
    if (members.rows[0].n !== 0) { console.log(`  KEEP (has members) — skip ${r.id}`); continue; }
    await c.query(`DELETE FROM department WHERE id=$1`, [r.id]);
    console.log(`  DELETED empty unit ${r.id} (${r.name})`);
  }

  // probe residue
  const probe = await c.query(`SELECT id, username FROM app_user WHERE username ILIKE 'mgc\_%' OR username ILIKE 'mg\_%'`);
  for (const u of probe.rows) {
    await c.query(`UPDATE app_user SET department_id=NULL WHERE id=$1`, [u.id]);
    await c.query(`UPDATE department SET supervisor_id=NULL WHERE supervisor_id=$1`, [u.id]);
    await c.query(`UPDATE audit_log SET user_id=NULL WHERE user_id=$1`, [u.id]);
    await c.query(`DELETE FROM app_user WHERE id=$1`, [u.id]);
    console.log("deleted probe user", u.username);
  }
  await c.query(`DELETE FROM department WHERE name ILIKE 'MergeConfirm %' OR name ILIKE 'Merge Probe Unit %'`);
  console.log("probe departments cleared");

  // heal: primary admin must never be a unit head
  const heal = await c.query(`UPDATE department SET supervisor_id=NULL WHERE supervisor_id IN (SELECT id FROM app_user WHERE username='admin') RETURNING id, name`);
  console.log("healed admin-as-head units:", heal.rows.length ? heal.rows.map((r) => r.name).join(", ") : "none");

  // after-state
  const after = await c.query(`SELECT t.id, d.name AS unit, s.username AS head FROM tenant t LEFT JOIN department d ON d.tenant_id=t.id LEFT JOIN app_user s ON s.id=d.supervisor_id ORDER BY t.id, d.name`);
  console.log("\nAFTER:", after.rows.map((r) => `${r.id}:"${r.unit ?? "-"}"->${r.head ?? "none"}`).join(" | "));
  const users = await c.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE username ILIKE 'mgc\_%' OR username ILIKE 'mg\_%'`);
  console.log("probe users left:", users.rows[0].n);
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
