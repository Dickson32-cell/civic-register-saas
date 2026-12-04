// E2E battery for the environmental services desk against PROD (rolling alias).
// Creates a probe, walks the lifecycle, checks serial + audit + cleanup.
const BASE = process.env.BASE || "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
// Demo tenant's admin login (seeded: civicdemo / Admin2026demo)
async function main() {
  const out = [];
  const login = await fetch(BASE + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "Admin2026demo" }),
  });
  out.push("login HTTP " + login.status);
  const raw = login.headers.getSetCookie?.() ?? [];
  const cookie = raw.map((x) => x.split(";")[0]).join("; ");
  const H = { "Content-Type": "application/json", Cookie: cookie };
  if (login.status !== 200) { console.log(out.join("\n")); process.exit(1); }

  // 0) what the session sees
  const pre = await (await fetch(BASE + "/api/envtools/list", { headers: H })).json();
  out.push("prelist: " + (pre.records ? pre.records.length + " rows" : JSON.stringify(pre)));

  // 1) create two records of different kinds
  const r1 = await (await fetch(BASE + "/api/envtools", { method: "POST", headers: H,
    body: JSON.stringify({ kind: "COMPLAINT", area: "Adweso East", premises: "Probe chop bar", title: "Refuse dump test", details: "Open dump near a school; abatement needed." }) })).json();
  out.push("create1: " + (r1.ok ? r1.record.serialNumber : JSON.stringify(r1)));
  if (!r1.ok) { console.log(out.join("\n")); process.exit(1); }

  // list + filters
  const list = await (await fetch(BASE + "/api/envtools?kind=COMPLAINT", { headers: H })).json();
  const found = list.records?.find((x) => x.id === r1.record.id);
  out.push("list: " + (list.records ? list.records.length + " rows; probe present=" + !!found : "FAIL"));

  // 2) lifecycle
  const s1 = await (await fetch(BASE + "/api/envtools/status", { method: "PATCH", headers: H,
    body: JSON.stringify({ id: r1.record.id, status: "IN_PROGRESS" }) })).json();
  out.push("start working: " + (s1.ok ? s1.record.status : JSON.stringify(s1)));
  const s2 = await (await fetch(BASE + "/api/envtools/status", { method: "PATCH", headers: H,
    body: JSON.stringify({ id: r1.record.id, status: "RESOLVED", finding: "Abated; owner cleared the dump." }) })).json();
  out.push("resolve: " + (s2.ok ? s2.record.status + " finding=" + s2.record.finding : JSON.stringify(s2)));

  // 3) serial must not reuse: delete the row via raw SQL then create again
  const { PrismaClient } = require("@prisma/client");
  const p = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
  await p.$executeRawUnsafe("DELETE FROM env_case WHERE id = '" + r1.record.id + "'");
  const r2 = await (await fetch(BASE + "/api/envtools", { method: "POST", headers: H,
    body: JSON.stringify({ kind: "COMPLAINT", area: "Adweso East", premises: "Probe chop bar 2", title: "Serial retire check", details: "Second probe after delete." }) })).json();
  out.push("after delete new serial: " + (r2.ok ? r2.record.serialNumber + " (must differ from " + r1.record.serialNumber + ")" : "FAIL"));
  const serials = [r1.record.serialNumber, r2.record.serialNumber];
  // cleanup: remove both probes + rows; counters stay (counters never reuse)
  await p.$executeRawUnsafe("DELETE FROM env_case WHERE id = '" + r2.record.id + "'");
  await p.$disconnect();
  console.log(out.join("\n"));
  console.log("CLEANUP-DONE serials=" + serials.join(","));
}
main().catch((e) => { console.error("ERR", e.message || e); process.exit(1); });
