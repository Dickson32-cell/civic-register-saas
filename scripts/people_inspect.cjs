// Read-only inspection: who is an admin, who is a unit head, any duplication.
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
  const rows = await c.query(`
    SELECT t.id AS tid, t.name AS company,
           u.id AS uid, u.username, u.full_name, u.role, u.admin_level, u.active,
           u.department_id, d.name AS dept_name
    FROM tenant t
    JOIN app_user u ON u.tenant_id = t.id
    LEFT JOIN department d ON d.id = u.department_id
    ORDER BY t.id, u.role DESC, u.username`);
  const sups = await c.query(`
    SELECT d.tenant_id, d.name AS unit, s.username AS head_username, s.role AS head_role
    FROM department d LEFT JOIN app_user s ON s.id = d.supervisor_id
    ORDER BY d.tenant_id, d.name`);
  const t = await c.query(`SELECT id, name, created_at FROM tenant ORDER BY created_at`);
  console.log("TENANTS:", t.rows.map((r) => `${r.id}("${r.name}" created ${r.created_at?.toISOString?.().slice(0, 10)})`).join(" | "));
  let cur = null;
  for (const r of rows.rows) {
    if (r.tid !== cur) { cur = r.tid; console.log(`\n== ${r.tid} (${r.company}) ==`); }
    console.log(`${r.username} | ${r.full_name} | role=${r.role} | level=${r.admin_level ?? "-"} | ${r.active ? "active" : "INACTIVE"} | dept=${r.dept_name ?? "none"}`);
  }
  console.log("\nUNIT HEADS:");
  for (const s of sups.rows) console.log(`${s.tenant_id} · "${s.unit}" -> head=${s.head_username ?? "none"} (role=${s.head_role ?? "-"})`);
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
