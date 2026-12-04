// E2E: system-generated default password + forced change at first sign-in.
const crypto = require("crypto");
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
const suf = crypto.randomBytes(2).toString("hex");
const uname = "pw_probe_" + suf;
(async () => {
  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  check("admin login", login.status === 200);

  // temp department
  const createDept = await fetch(BASE + "/api/departments", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ name: "Probe Password Unit " + suf, type: "GENERAL" }) });
  const dj = await createDept.json();
  check("temp department created", createDept.status === 201 && !!dj.department?.id, JSON.stringify(dj).slice(0, 120));
  const deptId = dj.department.id;

  // create supervisor — NO password sent
  const cs = await fetch(BASE + "/api/departments", { method: "PATCH", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "Probe Head", username: uname }) });
  const cj = await cs.json();
  const genPw = cj.created?.defaultPassword;
  check("system generates the default password", cs.status === 200 && typeof genPw === "string" && /^cd-[a-z2-9]{4}-[a-z2-9]{4}$/.test(genPw ?? ""), `pw=${genPw ?? "MISSING"}`);

  // first login with the generated password → mustChangePassword true
  const l1 = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: uname, password: genPw }) });
  const j1 = await l1.json();
  const c1 = (l1.headers.get("set-cookie") || "").split(";")[0];
  check("first login ok + flag set", l1.status === 200 && j1.mustChangePassword === true, JSON.stringify(j1));

  // the workspace is locked until the password is changed
  const home = await fetch(BASE + "/", { headers: { cookie: c1 }, redirect: "manual" });
  check("workspace redirects to /first-password", home.status === 307 && String(home.headers.get("location") || "").includes("/first-password"), `status=${home.status} loc=${home.headers.get("location")}`);

  // wrong current password rejected
  const fpBad = await fetch(BASE + "/api/auth/first-password", { method: "POST", headers: { "content-type": "application/json", cookie: c1 }, body: JSON.stringify({ current: "cd-wrong-pass", next: "MyOwn9pw", confirm: "MyOwn9pw" }) });
  check("wrong current rejected", fpBad.status === 401, "status " + fpBad.status);

  // mismatch rejected
  const fpMis = await fetch(BASE + "/api/auth/first-password", { method: "POST", headers: { "content-type": "application/json", cookie: c1 }, body: JSON.stringify({ current: genPw, next: "MyOwn9pw", confirm: "MyOwn8pw" }) });
  check("mismatch rejected", fpMis.status === 400, "status " + fpMis.status);

  // change succeeds
  const fp = await fetch(BASE + "/api/auth/first-password", { method: "POST", headers: { "content-type": "application/json", cookie: c1 }, body: JSON.stringify({ current: genPw, next: "MyOwn9pw", confirm: "MyOwn9pw" }) });
  check("password set", fp.status === 200, "status " + fp.status);

  // next login: new password works, flag cleared, old refused
  const l2 = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: uname, password: "MyOwn9pw" }) });
  const j2 = await l2.json();
  check("new password works + flag cleared", l2.status === 200 && j2.mustChangePassword === false, JSON.stringify(j2));
  const l3 = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: uname, password: genPw }) });
  check("default password now refused", l3.status === 401, "status " + l3.status);

  // CLEANUP: release, remove department, delete probe user
  const rel = await fetch(BASE + "/api/departments", { method: "PATCH", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ id: deptId, action: "deleteSupervisor" }) });
  const del = await fetch(BASE + "/api/departments", { method: "DELETE", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ id: deptId }) });
  check("cleanup department", rel.status === 200 && del.status === 200, `rel=${rel.status} del=${del.status}`);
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
  const db = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await db.connect();
  await db.query("DELETE FROM app_user WHERE tenant_id='civicdemo' AND username=$1", [uname]);
  await db.query("DELETE FROM audit_log WHERE tenant_id='civicdemo' AND created_at > now() - interval '20 minutes' AND details->>'username' = $1", [uname]);
  const left = await db.query("SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id='civicdemo' AND username=$1", [uname]);
  check("cleanup user gone", left.rows[0].n === 0, "left=" + left.rows[0].n);
  await db.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
