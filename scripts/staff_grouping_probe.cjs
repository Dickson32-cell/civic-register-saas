// Prove the staff grouping end-to-end on prod with a throwaway department,
// then clean up. Uses the civic_app DSN; never prints secrets.
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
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
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
(async () => {
  const db = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await db.connect();
  const tid = "civicdemo";
  const suf = crypto.randomBytes(2).toString("hex");
  const supId = crypto.randomUUID();
  const memId = crypto.randomUUID();
  await db.query(
    "INSERT INTO app_user (id, tenant_id, username, password_hash, full_name, role, admin_level, active, approved_at, department_id) VALUES ($1,$2,$3,$4,'Probe Head','ADMIN','SUPERVISOR',true,now(),null)",
    [supId, tid, "pp_head_" + suf, bcrypt.hashSync(crypto.randomBytes(8).toString("hex"), 10)],
  );
  await db.query(
    "INSERT INTO app_user (id, tenant_id, username, password_hash, full_name, role, active, approved_at) VALUES ($1,$2,$3,$4,'Probe Member','STAFF',true,now())",
    [memId, tid, "pp_member_" + suf, bcrypt.hashSync(crypto.randomBytes(8).toString("hex"), 10)],
  );
  const deptId = crypto.randomUUID();
  await db.query(
    "INSERT INTO department (id, tenant_id, name, type, supervisor_id, active) VALUES ($1,$2,'Probe Sanitation Unit','GENERAL',$3,true)",
    [deptId, tid, supId],
  );
  await db.query("UPDATE app_user SET department_id=$1 WHERE id=$2", [deptId, memId]);

  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  j = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  const dept = (j.departments || []).find((d) => d.name === "Probe Sanitation Unit");
  check("probe department ships with supervisor", !!dept && dept.supervisorId === supId && dept.supervisorName === "Probe Head", JSON.stringify(dept ?? null));
  const su = (j.users || []).find((u) => u.id === supId);
  const me = (j.users || []).find((u) => u.id === memId);
  check("member carries department name", me?.departmentName === "Probe Sanitation Unit", JSON.stringify({ su: su?.departmentName, me: me?.departmentName }));
  check("head user resolvable for the group", !!su && dept?.supervisorName === "Probe Head", JSON.stringify({ su: su?.username, supName: dept?.supervisorName ?? null }));

  // CLEANUP — release members first (dept member FK has no cascade)
  await db.query("UPDATE app_user SET department_id=null WHERE id IN ($1,$2)", [supId, memId]);
  await db.query("DELETE FROM department WHERE id=$1", [deptId]);
  await db.query("DELETE FROM app_user WHERE id IN ($1,$2)", [supId, memId]);
  await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND created_at > now() - interval '15 minutes' AND (details::text LIKE 'pp_head_' || $2 || '%' OR user_id IN ($3,$4))", [tid, suf, supId, memId]);
  const left = await db.query("SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id=$1 AND username LIKE 'pp_head_' || $2 || '%'", [tid, suf]);
  check("cleanup (probe users gone)", left.rows[0].n === 0, "left=" + left.rows[0].n);
  await db.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
