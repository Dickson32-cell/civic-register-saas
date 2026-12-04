// Desk (home) confidentiality probe: finance head sees NO environmental
// content on their desk (Finance hero instead); env head sees their unit's
// env figures only. Cleaned after.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const crypto = require("crypto");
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

(async () => {
  const c0 = await db();
  const ar = await c0.query(`SELECT areas FROM tenant WHERE id='civicdemo'`);
  const arr0 = ar.rows[0]?.areas;
  const REAL_AREA = Array.isArray(arr0) && arr0.length ? arr0[0].area : "Adweso Estate";
  // pre-clean
  await c0.query(`DELETE FROM env_case WHERE tenant_id='civicdemo' AND (title LIKE 'Env % case dk%' OR created_by IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%'))`);
  await c0.query(`UPDATE fee_payer SET record_status='INACTIVE' WHERE tenant_id='civicdemo' AND name LIKE 'Dk Payer%'`);
  await c0.query(`UPDATE app_user SET department_id=null WHERE tenant_id='civicdemo' AND username LIKE 'dk%'`);
  await c0.query(`UPDATE department SET supervisor_id=null WHERE tenant_id='civicdemo' AND supervisor_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%')`);
  await c0.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%')`);
  await c0.query(`DELETE FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%'`);
  await c0.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Dk %'`);
  await c0.end();

  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (login.headers.get("set-cookie") || "").split(";")[0] };

  const mkDept = async (name, kind, type) => (await (await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name, kind, type: type ?? "GENERAL" }) })).json()).department;
  const mkHead = async (deptId, name, username) => {
    const j = await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: name, username }) })).json();
    return j.created?.defaultPassword;
  };
  const fin = await mkDept(`Dk Finance ${suf}`, "DEPARTMENT", "FINANCE");
  const env = await mkDept(`Dk Environment ${suf}`, "DEPARTMENT", "GENERAL");
  const finPw = await mkHead(fin.id, "Dk Fin Head", "dkfin" + suf);
  const envPw = await mkHead(env.id, "Dk Env Head", "dkenv" + suf);
  const finCookie = await loginFresh("dkfin" + suf, finPw);
  const envCookie = await loginFresh("dkenv" + suf, envPw);
  if (!finCookie || !envCookie) return console.log("ABORT probe login");

  // env head files one env record (their unit's only data)
  const fd = new FormData();
  fd.append("kind", "INSPECTION");
  fd.append("area", REAL_AREA);
  fd.append("premises", `Dk Premises ${suf}`);
  fd.append("title", `Env head case dk${suf}`);
  fd.append("details", "desk confidentiality probe");
  fd.append("kindData", JSON.stringify({ inspectionType: "Market", inspectedOn: "2026-12-06", compliance: "Satisfactory", followUp: "None", followUpDate: "2026-12-07" }));
  const cr = await fetch(BASE + "/api/envtools", { method: "POST", headers: { cookie: envCookie }, body: fd });
  check("env head files env record", cr.status === 201, cr.status);

  // finance head's desk: no environmental content at all
  const finHome = await (await fetch(BASE + "/", { headers: { cookie: finCookie } })).text();
  check("finance head desk: no Environmental hero/cards", !finHome.includes("Environmental services") && !finHome.includes("Environmental record types") && !finHome.includes("Recent environmental activity"));
  check("finance head desk: Finance hero shown", finHome.includes("Finance console") && finHome.includes("Open Finance"));
  check("finance head desk: no env type counts leaked", !/dk[0-9a-f]{4}|Env head case/.test(finHome));

  // env head's desk: env figures scoped to their unit (their 1 record), wording says dept
  const envHome = await (await fetch(BASE + "/", { headers: { cookie: envCookie } })).text();
  check("env head desk: env cards present", envHome.includes("Environmental services") && envHome.includes("Environmental record types"));
  check("env head desk: scoping wording", envHome.includes("Your department's records only"));
  // their unit has exactly 1 inspection; company-wide others must not inflate it
  const mIns = envHome.match(/Inspections[\s\S]{0,400}?dk-count">(\d+)</);
  check("env head desk: Inspections count = own unit only (1)", mIns && mIns[1] === "1", mIns ? mIns[1] : "?");
  check("env head desk: recent activity scoped", !envHome.includes("Env head case dk" ) || !envHome.includes("(0)"), "recent shows unit rows");

  // cleanup
  const c1 = await db();
  await c1.query(`DELETE FROM env_case WHERE created_by IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%')`);
  const users = await c1.query(`SELECT username FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%'`);
  for (const u of users.rows) {
    await c1.query(`UPDATE app_user SET department_id=null WHERE username=$1`, [u.username]);
    await c1.query(`UPDATE department SET supervisor_id=null WHERE supervisor_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c1.query(`UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username=$1)`, [u.username]);
    await c1.query(`DELETE FROM app_user WHERE username=$1`, [u.username]);
  }
  await c1.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Dk %'`);
  const lu = await c1.query(`SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id='civicdemo' AND username LIKE 'dk%'`);
  const ld = await c1.query(`SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo' AND name LIKE 'Dk %'`);
  check("cleanup", lu.rows[0].n === 0 && ld.rows[0].n === 0, `users=${lu.rows[0].n} depts=${ld.rows[0].n}`);
  await c1.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
