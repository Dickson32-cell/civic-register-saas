// Live verification: console shows a single Administration group; support
// console (provider) queue reachable; handover filing route alive.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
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
  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  // chunk labels: exactly one Administration-group marker, no dup unit text
  const page = await fetch(BASE + "/admin/users", { headers: { cookie } });
  const html = await page.text();
  const chunkUrls = [...new Set([...html.matchAll(/"(\/_next\/static\/immutable\/chunks\/[^"]+\.js)"/g)].map((m) => BASE + m[1]))];
  let adminGroup = 0, primaryOld = 0;
  for (const u of chunkUrls.slice(0, 40)) {
    const t = await (await fetch(u)).text();
    if (t.includes("Administration") && t.includes("oversees every unit")) adminGroup++;
    if (t.includes("Primary administrator")) primaryOld++;
  }
  console.log("chunk with new Administration group:", adminGroup, "| old 'Primary administrator' gone:", primaryOld === 0);

  // support console alive (provider console for handover + service requests)
  const pass = quotedVar("SUPPORT_PASSCODE");
  const sl = await fetch(BASE + "/api/support/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode: pass }) });
  const sc = (sl.headers.get("set-cookie") || "").split(";")[0];
  const q = await (await fetch(BASE + "/api/support/requests", { headers: { cookie: sc } })).json();
  console.log("support login:", sl.status, "| queues: changeRequests =", (q.changeRequests ?? []).length, "serviceRequests =", (q.serviceRequests ?? []).length);
  // filing route alive for tenants
  const hr = await fetch(BASE + "/api/admin/handover", { headers: { cookie } });
  console.log("tenant handover route:", hr.status, hr.status === 200 ? "(primary admin can file)" : "");
  // workspaces now unit-free; newjuabensou users intact
  const c = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await c.connect();
  const w = await c.query(`SELECT t.id, COUNT(u.id)::int AS users FROM tenant t LEFT JOIN app_user u ON u.tenant_id=t.id GROUP BY t.id ORDER BY t.id`);
  console.log("users per workspace:", w.rows.map((r) => `${r.id}:${r.users}`).join(" | "));
  const d = await c.query(`SELECT COUNT(*)::int AS n FROM department`);
  console.log("units left system-wide:", d.rows[0].n);
  await c.end();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
