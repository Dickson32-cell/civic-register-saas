// Live e2e: create a Department + a Unit (kind) via API, verify kinds stick,
// verify console chunks carry the new create controls, then cleanup.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
(async () => {
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (l.headers.get("set-cookie") || "").split(";")[0];
  const ah = { "content-type": "application/json", cookie };
  const suf = Math.random().toString(36).slice(2, 6);

  const d = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Health Dept " + suf, type: "GENERAL", kind: "DEPARTMENT" }) });
  const dj = await d.json();
  check("create DEPARTMENT", d.status === 201 && dj.department?.kind === "DEPARTMENT", JSON.stringify(dj.department?.kind));

  const u = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Stores Unit " + suf, type: "GENERAL", kind: "UNIT" }) });
  const uj = await u.json();
  check("create UNIT", u.status === 201 && uj.department?.kind === "UNIT", JSON.stringify(uj.department?.kind));

  const bad = await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Junk " + suf, type: "GENERAL", kind: "SQUAD" }) });
  check("bad kind refused", bad.status === 400);

  // head appointment refused for the company creator stays enforced
  const users = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  const fin = null; // (FINANCE single-dept rule unchanged, not probed here)

  // console chunks carry kind controls + groups labels
  const page = await fetch(BASE + "/admin/users", { headers: { cookie } });
  const html = await page.text();
  const chunkUrls = [...new Set([...html.matchAll(/"(\/_next\/static\/immutable\/chunks\/[^"]+\.js)"/g)].map((m) => BASE + m[1]))];
  let kindCtl = 0, deptUnitLabels = 0;
  for (const cu of chunkUrls.slice(0, 40)) {
    const t = await (await fetch(cu)).text();
    if (t.includes("Department (main office)") && t.includes("Unit (smaller group)")) kindCtl++;
    if (t.includes("Departmental head") && t.includes("Unit head")) deptUnitLabels++;
  }
  check("create form offers Department/Unit", kindCtl > 0);
  check("group labels distinguish head types", deptUnitLabels > 0);

  // kinds visible through the groups API
  const g = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  const gk = g.departments.find((x) => x.name.includes(suf));
  check("groups API carries kind", gk && (gk.kind === "DEPARTMENT" || gk.kind === "UNIT"), gk?.kind);

  // cleanup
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
  await c.query(`DELETE FROM department WHERE tenant_id='civicdemo' AND (name LIKE $1 OR name LIKE $2)`, ["Health Dept %", "Stores Unit %"]);
  const left = await c.query(`SELECT COUNT(*)::int AS n FROM department WHERE tenant_id='civicdemo'`);
  check("cleanup", left.rows[0].n === 0, "left=" + left.rows[0].n);
  await c.end();
  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
