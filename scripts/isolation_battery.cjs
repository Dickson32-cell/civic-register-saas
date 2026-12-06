// Department-isolation battery (live):
//  [A] finance supervisor: envtools 403 blocked:finance, /envtools -> /finance, feed unit-only, register scoped
//  [B] environmental supervisor: sees own unit's 2 env records; ANOTHER unit's head sees none
//  [C] staff: oversight feed none; env list dept-scoped; register dept-scoped
// Every probe account is cleaned (pre-clean + end clean).
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const crypto = require("crypto");
let REAL_AREA = "Area";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
const suf = crypto.randomBytes(2).toString("hex");

function quotedVar(name) {
  const fs = require("fs");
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
async function db() {
  const { Client } = require("pg");
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  return c;
}

(async () => {
  // ===== pre-clean residue from earlier aborted runs =====
  const c0 = await db();
  const ar = await c0.query(`SELECT areas FROM tenant WHERE id='civicdemo'`);
  const arr0 = ar.rows[0]?.areas;
  if (Array.isArray(arr0) && arr0.length) REAL_AREA = arr0[0].area;
  console.log("REAL_AREA:", REAL_AREA);
  await c0.query(`DELETE FROM env_case WHERE tenant_id='civicdemo' AND (title LIKE 'Env % case %' OR premises LIKE 'Iso Premises %' OR created_by IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%'))`);
  await c0.query(`UPDATE fee_payer SET record_status='INACTIVE' WHERE tenant_id='civicdemo' AND (name LIKE 'Iso Payer %' OR name LIKE 'Iso Register Payer %')`);
  await c0.query(`UPDATE fee_payer SET record_status='INACTIVE' WHERE tenant_id='civicdemo' AND name LIKE 'Iso %'`);
  await c0.query(`UPDATE app_user SET department_id=null WHERE tenant_id='civicdemo' AND username LIKE 'iso%'`);
  await c0.query(`UPDATE department SET supervisor_id=null WHERE tenant_id='civicdemo' AND supervisor_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%')`);
  await c0.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%')`);
  await c0.query(`DELETE FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%'`);
  await c0.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Iso %'`);
  await c0.end();

  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (login.headers.get("set-cookie") || "").split(";")[0] };

  const mkDept = async (name, kind, type) => (await (await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name, kind, type: type ?? "GENERAL" }) })).json()).department;
  const mkHead = async (deptId, name, username) => {
    const j = await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: name, username }) })).json();
    return j.created?.defaultPassword;
  };
  const mkStaff = async (deptId, name, username) => {
    const j = await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createStaff", fullName: name, username }) })).json();
    return j.created?.defaultPassword;
  };

  function loginAs(username, password) {
    return fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) })
      .then((r) => ((r.status === 200 && r.headers.get("set-cookie")) ? (r.headers.get("set-cookie") || "").split(";")[0] : null));
  }
  const loginFresh = async (username, password) => {
    const ck = await loginAs(username, password);
    if (!ck) return null;
    await fetch(BASE + "/api/auth/first-password", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ current: password, next: "Own9Pass", confirm: "Own9Pass" }) });
    return loginAs(username, "Own9Pass");
  };

  const fin = await mkDept("Iso Finance " + suf, "DEPARTMENT", "FINANCE");
  const env = await mkDept("Iso Environment " + suf, "DEPARTMENT", "GENERAL");
  const other = await mkDept("Iso Other " + suf, "UNIT", "GENERAL");
  if (!fin?.id || !env?.id || !other?.id) return console.log("ABORT: dept creation failed");
  const finPw = await mkHead(fin.id, "Iso Fin Head", "isofin" + suf);
  const envPw = await mkHead(env.id, "Iso Env Head", "isoenv" + suf);
  const stPw = await mkStaff(env.id, "Iso Env Staff", "isost" + suf);
  const othPw = await mkHead(other.id, "Iso Other Head", "isooth" + suf);
  if (!finPw || !envPw || !stPw || !othPw) return console.log("ABORT: head/staff creation failed");

  const finCookie = await loginFresh("isofin" + suf, finPw);
  const envCookie = await loginFresh("isoenv" + suf, envPw);
  const stCookie = await loginFresh("isost" + suf, stPw);
  const othCookie = await loginFresh("isooth" + suf, othPw);
  if (!finCookie || !envCookie || !stCookie || !othCookie) return console.log("ABORT: a probe login failed");

  // ===== [A] finance supervisor =====
  const el = await fetch(BASE + "/api/envtools/list", { headers: { cookie: finCookie } });
  const elBody = await el.json().catch(() => ({}));
  check("[A] finance head: env list 403 blocked:finance", el.status === 403 && elBody.blocked === "finance", JSON.stringify(elBody).slice(0, 80));
  const ep = await fetch(BASE + "/envtools", { headers: { cookie: finCookie }, redirect: "manual" });
  check("[A] finance head: /envtools redirects to /finance", ep.status === 307 && (ep.headers.get("location") || "").includes("/finance"), ep.status + " " + (ep.headers.get("location") || ""));
  const finAct = await (await fetch(BASE + "/api/envtools/activity", { headers: { cookie: finCookie } })).json();
  check("[A] finance head: feed = own unit only", finAct.scope === "unit", finAct.scope);
  const finList = await (await fetch(BASE + "/api/records/list", { headers: { cookie: finCookie } })).json();
  check("[A] finance head: register shows no other dept rows", (finList.records ?? []).length === 0, "rows=" + (finList.records ?? []).length);

  // ===== [B] env dept creates 2 env records; other head sees none =====
  const fd = new FormData();
  fd.append("kind", "INSPECTION");
  fd.append("area", REAL_AREA);
  fd.append("premises", "Iso Premises A " + suf);
  fd.append("title", "Env head case " + suf);
  fd.append("details", "department isolation battery");
  fd.append("kindData", JSON.stringify({ inspectionType: "Market", inspectedOn: "2026-12-05", compliance: "Satisfactory", followUp: "None", followUpDate: "2026-12-06" }));
  const r1 = await fetch(BASE + "/api/envtools", { method: "POST", headers: { cookie: envCookie }, body: fd });
  check("[B] env head creates env record", r1.status === 201, r1.status + " " + JSON.stringify(await r1.json().catch(() => ({}))).slice(0, 90));

  const fd2 = new FormData();
  fd2.append("kind", "COMPLAINT");
  fd2.append("area", REAL_AREA);
  fd2.append("premises", "Iso Premises B " + suf);
  fd2.append("title", "Env staff case " + suf);
  fd2.append("details", "department isolation battery");
  fd2.append("kindData", JSON.stringify({ category: "Refuse / waste", receivedOn: "2026-12-05" }));
  const r2 = await fetch(BASE + "/api/envtools", { method: "POST", headers: { cookie: stCookie }, body: fd2 });
  check("[B] env staff creates env record", r2.status === 201, r2.status + " " + JSON.stringify(await r2.json().catch(() => ({}))).slice(0, 90));

  const envHeadList = await (await fetch(BASE + "/api/envtools/list", { headers: { cookie: envCookie } })).json();
  const titles = (envHeadList.records ?? []).map((r) => r.title);
  check("[B] env head sees the unit's 2 records", titles.filter((s) => s?.includes(suf)).length === 2, JSON.stringify(titles));
  const othList = await (await fetch(BASE + "/api/envtools/list", { headers: { cookie: othCookie } })).json();
  check("[B] OTHER dept head sees none of env's records", !(othList.records ?? []).some((r) => r.title?.includes(suf)), JSON.stringify((othList.records ?? []).map((r) => r.title)));

  // ===== [C] staff =====
  const stAct = await (await fetch(BASE + "/api/envtools/activity", { headers: { cookie: stCookie } })).json();
  check("[C] staff: oversight feed = none", stAct.scope === "none" && (stAct.feed ?? []).length === 0, stAct.scope);
  const stEnv = await (await fetch(BASE + "/api/envtools/list", { headers: { cookie: stCookie } })).json();
  const stT = (stEnv.records ?? []).map((r) => r.title);
  check("[C] staff env list = dept rows only", stT.filter((s) => s?.includes(suf)).length === 2 && !stT.some((s) => !s?.includes(suf)), JSON.stringify(stT));

  // register: env staff creates a record; finance + other heads must not see it
  const body = { name: "Iso Register Payer " + suf, businessName: "Iso Shop " + suf, telephone: "0244" + String(100000 + Math.floor(Math.random() * 899999)).slice(0, 6), electoralArea: REAL_AREA, streetName: "Iso Street", businessType: "Kiosk", fee: 50 };
  const rec = await fetch(BASE + "/api/records", { method: "POST", headers: { cookie: stCookie, "content-type": "application/json" }, body: JSON.stringify(body) });
  check("[C] env staff creates register record", rec.status === 200 || rec.status === 201, rec.status + " " + JSON.stringify(await rec.json().catch(() => ({}))).slice(0, 100));
  const stList = await (await fetch(BASE + "/api/records/list", { headers: { cookie: stCookie } })).json();
  check("[C] staff register list shows own record", (stList.records ?? []).some((r) => r.name?.includes(suf)), "rows=" + (stList.records ?? []).length);
  const finReg = await (await fetch(BASE + "/api/records/list", { headers: { cookie: finCookie } })).json();
  check("[C] finance head register excludes env staff's record", !(finReg.records ?? []).some((r) => r.name?.includes(suf)), "rows=" + (finReg.records ?? []).length);
  const othReg = await (await fetch(BASE + "/api/records/list", { headers: { cookie: othCookie } })).json();
  check("[C] other head register excludes env staff's record", !(othReg.records ?? []).some((r) => r.name?.includes(suf)), "rows=" + (othReg.records ?? []).length);
  const envSupReg = await (await fetch(BASE + "/api/records/list", { headers: { cookie: envCookie } })).json();
  check("[C] env head register shows the unit's record", (envSupReg.records ?? []).some((r) => r.name?.includes(suf)), "rows=" + (envSupReg.records ?? []).length);

  // ===== end clean =====
  const c1 = await db();
  await c1.query(`DELETE FROM env_case WHERE tenant_id='civicdemo' AND created_by IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%')`);
  const users = await c1.query(`SELECT username FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%'`);
  for (const u of users.rows) {
    await c1.query(`UPDATE app_user SET department_id=null WHERE username=$1`, [u.username]);
    await c1.query(`UPDATE department SET supervisor_id=null WHERE supervisor_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c1.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c1.query(`DELETE FROM app_user WHERE username=$1`, [u.username]);
  }
  await c1.query(`DELETE FROM env_case WHERE tenant_id='civicdemo' AND (title LIKE '%${suf}' OR premises LIKE '%${suf}')`);
  await c1.query(`UPDATE fee_payer SET record_status='INACTIVE' WHERE tenant_id='civicdemo' AND name LIKE '%${suf}'`);
  await c1.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Iso %'`);
  const lu = await c1.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'iso%'`);
  const ld = await c1.query(`SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Iso %'`);
  check("cleanup", lu.rows[0].n === 0 && ld.rows[0].n === 0, `users=${lu.rows[0].n} depts=${ld.rows[0].n}`);
  await c1.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
// home-desk checks appended by the 6 Dec run
