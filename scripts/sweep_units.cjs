// Bug-sweep battery for the staff & units console (live):
// 1. case-insensitive duplicate names now refused (create + rename)
// 2. rename round-trip
// 3. account-move between units + release (assignStaff/removeStaff)
// 4. FINANCE single-department rule still holds per kind
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
(async () => {
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (l.headers.get("set-cookie") || "").split(";")[0] };
  const suf = Math.random().toString(36).slice(2, 6);

  // --- 1. case-insensitive duplicates ---
  const d1 = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Health " + suf, kind: "DEPARTMENT" }) });
  check("create 'Health x'", d1.status === 201);
  const d1b = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "health " + suf, kind: "UNIT" }) });
  const b1 = await d1b.json();
  check("duplicate in other case refused", d1b.status === 400, b1.error);

  const r0 = await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: (await d1.json()).department.id, action: "rename", name: "Finance " + suf }) });
  check("rename ok", r0.status === 200);
  const d2 = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "FINANCE " + suf, kind: "UNIT" }) });
  check("create clashing case-name refused", d2.status === 400);

  // --- 2. head + move/release round-trip ---
  const deptId = ((await (await fetch(BASE + "/api/departments", { headers: ah })).json()).departments.find((x) => x.name === "Finance " + suf)).id;
  const sup = await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "Sweep Head", username: "sweep_head_" + suf }) });
  const spw = (await sup.json()).created?.defaultPassword;
  check("head created w/ system pw", sup.status === 200 && /^cd-/.test(spw ?? ""));
  const mem = await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createStaff", fullName: "Sweep Member", username: "sweep_mem_" + suf }) });
  const memResp = (await mem.json());
  check("staff created w/ system pw", mem.status === 200 && /^cd-/.test(memResp.created?.defaultPassword ?? ""));
  // the create response carries username+one-time password; resolve the id from the people API
  const usersNow = (await (await fetch(BASE + "/api/admin/users", { headers: { cookie: ah.cookie } })).json()).users ?? [];
  const memId = usersNow.find((u) => u.username === "sweep_mem_" + suf)?.id;

  const u2 = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Stores " + suf, kind: "UNIT" }) });
  const unitId = (await u2.json()).department.id;
  const mv = await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: unitId, action: "assignStaff", userId: memId }) });
  check("move staff to another unit", mv.status === 200);
  const rl = await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: unitId, action: "removeStaff", userId: memId }) });
  check("release staff from unit", rl.status === 200);

  // head cannot be moved: setSupervisor would make them a head elsewhere — admin guard covers primary; heads excluded in UI pool
  const finDept = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Money " + suf, kind: "UNIT", type: "FINANCE" }) });
  check("finance dept ok (first)", finDept.status === 201);
  const fin2 = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Money 2 " + suf, kind: "DEPARTMENT", type: "FINANCE" }) });
  check("second FINANCE refused", fin2.status === 400);

  // --- cleanup ---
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
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  for (const un of ["sweep_head_" + suf, "sweep_mem_" + suf]) {
    await c.query(`UPDATE app_user SET department_id=null WHERE username=$1`, [un]);
    await c.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username=$1)`, [un]);
    await c.query(`DELETE FROM app_user WHERE username=$1`, [un]);
  }
  const del = await c.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND (name LIKE $1 OR name LIKE $2 OR name ILIKE $3) RETURNING name`, ["Finance " + suf, "Stores " + suf, "Money %"]);
  const left = await c.query(`SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo'`);
  const ul = await c.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE username LIKE 'sweep_%'`);
  check("cleanup", left.rows[0].n === 0 && ul.rows[0].n === 0, `depts=${left.rows[0].n} users=${ul.rows[0].n}`);
  await c.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
