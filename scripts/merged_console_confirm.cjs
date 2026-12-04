// One-shot confirm: after the temp supervisor completes /first-password, the
// merged console shows their own unit. Then cleanup.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const crypto = require("crypto");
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
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (l.headers.get("set-cookie") || "").split(";")[0] };
  const suf = crypto.randomBytes(2).toString("hex");
  const deptId = (await (await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "MergeConfirm " + suf, type: "GENERAL" }) })).json()).department.id;
  const uname = "mgc_" + suf;
  const pw = (await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "MGC Head", username: uname }) })).json()).created.defaultPassword;
  const sl = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: uname, password: pw }) });
  const sc = (sl.headers.get("set-cookie") || "").split(";")[0];
  const before = await fetch(BASE + "/admin/users", { headers: { cookie: sc }, redirect: "manual" });
  const fp = await fetch(BASE + "/api/auth/first-password", { method: "POST", headers: { "content-type": "application/json", cookie: sc }, body: JSON.stringify({ current: pw, next: "Own9Pass", confirm: "Own9Pass" }) });
  const pg = await fetch(BASE + "/admin/users", { headers: { cookie: sc }, redirect: "manual" });
  const tx = await pg.text();
  console.log("page before password set:", before.status, "(307 = forced to /first-password — correct lock)");
  console.log("first-password set:", fp.status);
  console.log("supervisor console after set:", pg.status, "own unit visible:", tx.includes("MergeConfirm " + suf));
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  await c.query("UPDATE app_user SET department_id=null WHERE username=$1", [uname]);
  await c.query("DELETE FROM department WHERE id=$1", [deptId]);
  await c.query("UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE username=$1)", [uname]);
  await c.query("DELETE FROM app_user WHERE username=$1", [uname]);
  const r = await c.query("SELECT COUNT(*)::int AS n FROM app_user WHERE username=$1", [uname]);
  console.log("cleanup left:", r.rows[0].n);
  await c.end();
  if (pg.status !== 200 || !tx.includes("MergeConfirm " + suf) || r.rows[0].n !== 0) process.exit(1);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
