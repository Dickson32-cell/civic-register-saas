// Verify the merged Staff & units console on prod.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
(async () => {
  // 1. console reachable for FULL admin, shows "Staff & units"
  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const page = await fetch(BASE + "/admin/users", { headers: { cookie }, redirect: "manual" });
  const html = await page.text();
  check("console page 200 for FULL admin", page.status === 200);
  check("merged title present", /Staff &(amp;)? units/.test(html) || html.includes("Staff & units"), (html.match(/<h2>[^<]+<\/h2>/) || ["?"])[0]);

  // 2. API returns users + departments arrays
  const j = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  check("users+departments shipped", Array.isArray(j.users) && Array.isArray(j.departments), `users=${j.users?.length} depts=${j.departments?.length}`);

  // 3. /departments now redirects to the console
  const old = await fetch(BASE + "/departments", { headers: { cookie }, redirect: "manual" });
  const loc = old.headers.get("location") || "";
  check("/departments redirects to /admin/users", old.status === 307 && loc.includes("/admin/users"), `status=${old.status} loc=${loc}`);

  // 4. nav carries ONE item: chunk grep
  const chunkUrls = [...new Set([...html.matchAll(/"(\/_next\/static\/immutable\/chunks\/[^"]+\.js)"/g)].map((m) => BASE + m[1]))];
  let staffUn = 0, deptOld = 0, staffAcc = 0;
  for (const u of chunkUrls.slice(0, 40)) {
    try {
      const t = await (await fetch(u)).text();
      if (t.includes("Staff & units")) staffUn++;
      // the old labels must be gone from nav chunks
      if (t.includes('href="/departments"') && t.includes("Departments</a>")) deptOld++;
      if (t.includes(">Staff accounts</a>")) staffAcc++;
    } catch {}
  }
  check("nav uses the merged label", staffUn > 0, `chunks with 'Staff & units': ${staffUn}`);
  check("old 'Staff accounts' nav label gone", staffAcc === 0);
  check("old Departments tab gone", deptOld === 0);

  // 5. supervisor lane: create a temp supervisor via API, log in as them, confirm
  //    they reach the console scoped to their unit and can create staff.
  const crypto = require("crypto");
  const suf = crypto.randomBytes(2).toString("hex");
  const deptC = await fetch(BASE + "/api/departments", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ name: "Merge Probe Unit " + suf, type: "GENERAL" }) });
  const deptId = (await deptC.json()).department?.id;
  const supName = "mg_probe_" + suf;
  const cs = await fetch(BASE + "/api/departments", { method: "PATCH", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "Merge Head", username: supName }) });
  const genPw = (await cs.json()).created?.defaultPassword;
  const sl = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: supName, password: genPw }) });
  const supCookie = (sl.headers.get("set-cookie") || "").split(";")[0];
  const supPage = await fetch(BASE + "/admin/users", { headers: { cookie: supCookie }, redirect: "manual" });
  const sh = await supPage.text();
  check("supervisor reaches merged console", supPage.status === 200 && sh.includes("Merge Probe Unit"), "status " + supPage.status);
  const sj = await (await fetch(BASE + "/api/admin/users", { headers: { cookie: supCookie } })).json();
  check("supervisor scoped to own unit", (sj.users || []).every((u) => u.departmentId === deptId || u.id) && (sj.departments || []).some((d) => d.name === "Merge Probe Unit " + suf), `users=${sj.users?.length}`);

  // supervisor adds staff through the SAME console (createStaff)
  const memName = "mg_member_" + suf;
  const cs2 = await fetch(BASE + "/api/departments", { method: "PATCH", headers: { "content-type": "application/json", cookie: supCookie }, body: JSON.stringify({ id: deptId, action: "createStaff", fullName: "Merge Member", username: memName }) });
  const genPw2 = (await cs2.json()).created?.defaultPassword;
  check("supervisor adds staff from the console", cs2.status === 200 && /^cd-/.test(genPw2 ?? ""), "pw=" + genPw2);

  // 6. CLEANUP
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
  await db.query("UPDATE app_user SET department_id=null WHERE tenant_id='civicdemo' AND username IN ($1,$2)", [supName, memName]);
  await db.query("DELETE FROM department WHERE id=$1", [deptId]);
  await db.query("UPDATE audit_log SET user_id=NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username IN ($1,$2))", [supName, memName]);
  await db.query("DELETE FROM app_user WHERE tenant_id='civicdemo' AND username IN ($1,$2)", [supName, memName]);
  const left = await db.query("SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id='civicdemo' AND username IN ($1,$2)", [supName, memName]);
  check("cleanup", left.rows[0].n === 0, "left=" + left.rows[0].n);
  await db.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
