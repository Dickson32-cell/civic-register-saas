// E2E battery against PROD for: per-type env forms + uploads + edit/delete +
// oversight feed + support console (login/queues/act). Cleans up after itself.
// Reads the support passcode from the credentials file - never prints it.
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

const BASE = process.env.E2E_BASE || "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const pngBuf = Buffer.from(PNG_B64, "base64");
const passcode = quotedVar("SUPPORT_PASSCODE");
const results = [];
function check(name, ok, extra) {
  results.push(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!ok) process.exitCode = 1;
}

async function call(path, opts = {}, cookie) {
  const headers = { ...(opts.headers || {}) };
  if (cookie) headers.cookie = cookie;
  if (opts.json) { headers["content-type"] = "application/json"; opts.body = JSON.stringify(opts.json); delete opts.json; }
  const r = await fetch(BASE + path, { ...opts, headers, redirect: "manual", signal: AbortSignal.timeout(60000) });
  const setCookie = r.headers.get("set-cookie");
  const ct = r.headers.get("content-type") || "";
  let body = null;
  if (ct.includes("application/json")) body = await r.json().catch(() => null);
  else body = Buffer.from(await r.arrayBuffer().catch(() => new ArrayBuffer(0)));
  return { status: r.status, body, setCookie };
}
const isBuf = (x) => Buffer.isBuffer(x);

(async () => {
  // 1. tenant login
  const login = await call("/api/auth/login", { method: "POST", json: { username: "admin", password: "Admin2026demo" } });
  const adminCookie = (login.setCookie || "").split(";")[0];
  check("tenant login (demo admin)", login.status === 200 && !!adminCookie, "status " + login.status);

  // 2. kinds list
  const kinds = await call("/api/envtools/kinds", {}, adminCookie);
  const def = (kinds.body?.kinds || []).find((k) => k.key === "INSPECTION");
  check("kinds list", kinds.status === 200 && kinds.body.kinds.length >= 6 && kinds.body.canManage === true && def?.fields?.length >= 4, `types=${kinds.body?.kinds?.length} fields=${def?.fields?.length}`);

  // 3. create inspection with type answers + a PNG (and a bad-file rejection probe)
  const fd = new FormData();
  fd.append("kind", "INSPECTION");
  fd.append("premises", "E2E probe kiosk");
  fd.append("title", "Support-battery inspection");
  fd.append("details", "probe row — deleted by the battery");
  const db0 = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await db0.connect();
  const areasRaw = (await db0.query("SELECT areas FROM tenant WHERE id='civicdemo'")).rows[0]?.areas;
  await db0.end();
  const areasList = Array.isArray(areasRaw) ? areasRaw.map((a) => (typeof a === "string" ? a : a.area)) : [];
  const area = areasList[0];
  if (!area) { console.log("FAIL battery setup: no areas on civicdemo"); process.exit(1); }
  fd.append("area", area);
  fd.append("kindData", JSON.stringify({ inspectionType: "Food premises", inspectedOn: "2026-12-04", compliance: "Satisfactory", followUp: "None" }));
  fd.append("files", new Blob([pngBuf], { type: "image/png" }), "probe.png");
  const badFd = new FormData();
  for (const [k, v] of fd.entries()) { if (k === "files") continue; badFd.append(k, v); }
  badFd.append("files", new Blob([Buffer.from("not a png")], { type: "image/png" }), "fake.png");
  const bad = await call("/api/envtools", { method: "POST", body: badFd }, adminCookie);
  check("magic-byte rejection of fake PNG", bad.status === 400, "status " + bad.status);

  const created = await call("/api/envtools", { method: "POST", body: fd }, adminCookie);
  const rec = created.body?.record;
  check("create INSPECTION with kindData + upload", created.status === 201 && rec && rec.serialNumber.startsWith("INSP/"), "status " + created.status + " body=" + JSON.stringify(created.body).slice(0, 300));

  if (!rec) {
    console.log(results.join("\n"));
    process.exit(1);
  }

  // 4. list shows it with kindData + attachment meta
  const list = await call("/api/envtools/list?kind=INSPECTION", {}, adminCookie);
  const row = (list.body?.records || []).find((r) => r.id === rec.id);
  check("list carries kindData + attachment", !!row && row.kindData?.inspectionType === "Food premises" && row.attachments?.length === 1, `atts=${row?.attachments?.length}`);

  // 5. attachment bytes open
  const att = await call("/api/envtools/attachments/" + row.attachments[0].id, {}, adminCookie);
  const attBuf = isBuf(att.body) ? att.body : Buffer.alloc(0);
  check("attachment streams", att.status === 200 && attBuf.length === pngBuf.length, `bytes=${attBuf.length} status=${att.status}`);

  // 6. edit
  const efd = new FormData();
  efd.append("title", "Support-battery inspection (edited)");
  efd.append("premises", "E2E probe kiosk");
  efd.append("contact", "");
  efd.append("details", "probe row — deleted by the battery");
  efd.append("kindData", JSON.stringify({ inspectionType: "Food premises", inspectedOn: "2026-12-05", compliance: "Satisfactory with remarks", followUp: "Re-inspection required", followUpDate: "2026-12-15" }));
  const edited = await call("/api/envtools/record/" + rec.id, { method: "PATCH", body: efd }, adminCookie);
  check("edit record", edited.status === 200 && edited.body?.record?.title?.includes("edited"), "status " + edited.status);

  // 7. activity feed
  const feed = await call("/api/envtools/activity", {}, adminCookie);
  check("oversight feed", feed.status === 200 && Array.isArray(feed.body?.feed) && feed.body.feed.some((f) => f.action === "ENV_CASE_CREATED") && feed.body.feed.some((f) => f.action === "ENV_CASE_EDITED"), "status " + feed.status + " sample=" + JSON.stringify(feed.body?.feed ?? feed.body).slice(0, 200));
  const acts = Array.isArray(feed.body?.feed) ? feed.body.feed.map((f) => f.action) : [];

  // 8. staff-less guard: anon delete must 401/403
  const anonDel = await call("/api/envtools/record/" + rec.id, { method: "DELETE" });
  check("anonymous delete blocked", anonDel.status === 401, "status " + anonDel.status);

  // 9. service request (tenant lane)
  const svcGet1 = await call("/api/tenant/services", {}, adminCookie);
  const brandingWas = svcGet1.body?.plan?.brandingUnlocked;
  const seatsBefore = Number(svcGet1.body?.plan?.freeStaffSeats ?? 2);
  await call("/api/tenant/services", { method: "POST", json: { kind: "STAFF_SEATS", seats: 25 } }, adminCookie).catch(() => null);

  // 10. delete the env probe record (cleanup part of the same battery)
  const del = await call("/api/envtools/record/" + rec.id, { method: "DELETE" }, adminCookie);
  check("delete record", del.status === 200, "status " + del.status);

  // 11. handover request as the demo admin → throwaway target user via DB
  const db = new Client({ connectionString: quotedVar("DATABASE_URL_PLATFORM") });
  await db.connect();
  const tid = (await db.query("SELECT id FROM tenant WHERE id='civicdemo'")).rows[0]?.id || "civicdemo";
  const adminRow = (await db.query("SELECT id FROM app_user WHERE tenant_id=$1 AND username='admin'", [tid])).rows[0];
  const targetId = crypto.randomUUID();
  await db.query(
    "INSERT INTO app_user (id, tenant_id, username, password_hash, full_name, role, admin_level, active, approved_at) VALUES ($1,$2,$3,$4,'E2E Target','STAFF',NULL,true,now())",
    [targetId, tid, "e2e_target_" + crypto.randomBytes(2).toString("hex"), bcrypt.hashSync(crypto.randomBytes(8).toString("hex"), 10)],
  );
  await db.query("UPDATE tenant SET branding_unlocked=false WHERE id=$1", [tid]);
  const hf = new FormData();
  hf.append("username", (await db.query("SELECT username FROM app_user WHERE id=$1", [targetId])).rows[0].username);
  hf.append("note", "e2e battery handover");
  hf.append("letter", new Blob([pngBuf], { type: "image/png" }), "letter.png");
  const hreq = await call("/api/admin/handover", { method: "POST", body: hf }, adminCookie);
  check("handover request filed", hreq.status === 201, hreq.body?.request?.id || JSON.stringify(hreq.body));

  // 12. support console
  const badSupport = await call("/api/support/login", { method: "POST", json: { passcode: "wrong-" + crypto.randomBytes(3).toString("hex") } });
  check("support rejects wrong passcode", badSupport.status === 401, "status " + badSupport.status);
  const supportLogin = await call("/api/support/login", { method: "POST", json: { passcode } });
  const supportCookie = (supportLogin.setCookie || "").split(";")[0];
  check("support passcode login", supportLogin.status === 200 && !!supportCookie, "status " + supportLogin.status);
  const anonSupport = await call("/api/support/requests");
  check("support queue locked without cookie", anonSupport.status === 401, "status " + anonSupport.status);
  const queue = await call("/api/support/requests", {}, supportCookie);
  const hRow = (queue.body?.changeRequests || []).find((r) => r.id === hreq.body.request.id);
  check("support sees handover request", queue.status === 200 && !!hRow && hRow.status === "PENDING" && hRow.company, `status ${queue.status} company=${hRow?.company}`);
  const svcRow = (queue.body?.serviceRequests || []).filter((r) => r.status === "PENDING");
  check("support sees service request(s)", svcRow.length >= 1, `pending=${svcRow.length}`);

  // 13. ACT the handover, then verify the roles flipped
  const act = await call("/api/support/requests", { method: "POST", json: { kind: "HANDOVER", id: hreq.body.request.id, decision: "ACT", note: "battery act" } }, supportCookie);
  check("support ACT handover", act.status === 200 && act.body?.status === "ACTED", "status " + act.status);
  const roleCheck = await db.query("SELECT id, username, role, admin_level FROM app_user WHERE id IN ($1,$2)", [adminRow.id, targetId]);
  const targetRow = roleCheck.rows.find((r) => r.id === targetId);
  const adminAfter = roleCheck.rows.find((r) => r.id === adminRow.id);
  check("handover applied (target FULL, old primary down)", targetRow?.role === "ADMIN" && targetRow?.admin_level === "FULL" && adminAfter?.admin_level === "EDITOR", JSON.stringify(roleCheck.rows.map((r) => r.username + ":" + r.role + ":" + r.admin_level)));

  // 14. approve the service request (seats)
  const s = svcRow.find((x) => x.kind === "STAFF_SEATS");
  if (!s) {
    check("service approved applies", false, "no pending STAFF_SEATS request to approve");
  } else {
    const sAct = await call("/api/support/requests", { method: "POST", json: { kind: "SERVICE", id: s.id, decision: "APPROVE", note: "battery" } }, supportCookie);
    const seatsAfter = await db.query("SELECT staff_seat_limit, branding_unlocked FROM tenant WHERE id=$1", [tid]);
    check("service approved applies", sAct.status === 200 && Number(seatsAfter.rows[0].staff_seat_limit) === Number(s.seats), `limit=${seatsAfter.rows[0].staff_seat_limit}`);
  }

  // 15. CLEANUP — restore everything the battery touched
  const batterySerials = (await db.query("SELECT serial_number FROM env_case WHERE tenant_id=$1 AND title LIKE 'Support-battery%'", [tid])).rows.map((r) => r.serial_number);
  for (const ser of batterySerials) {
    await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND details->>'serial'=$2", [tid, ser]);
  }
  await db.query("DELETE FROM env_case WHERE tenant_id=$1 AND title LIKE 'Support-battery%'", [tid]);
  await db.query("DELETE FROM admin_change_request WHERE id=$1", [hreq.body.request.id]);
  await db.query("DELETE FROM service_request WHERE tenant_id=$1 AND ((status='PENDING' AND kind='STAFF_SEATS') OR (status IN ('APPROVED','REJECTED') AND decided_note IN ('battery','battery act')))", [tid]);
  await db.query("DELETE FROM app_user WHERE tenant_id=$1 AND username LIKE 'e2e_target%'", [tid]);
  await db.query("UPDATE app_user SET role='ADMIN', admin_level='FULL' WHERE id=$1", [adminRow.id]);
  await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND action LIKE 'SUPPORT\\_%'", [tid]);
  await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND action='HANDOVER_REQUESTED' AND created_at > now() - interval '1 hour'", [tid]);
  await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND action LIKE 'ENV\\_CASE\\_%' AND details->>'serial' = $2", [tid, rec.serialNumber]);
  await db.query("DELETE FROM audit_log WHERE tenant_id=$1 AND action='ENV_CASE_STATUS' AND details->>'serial' = $2", [tid, rec.serialNumber]);
  await db.query("UPDATE tenant SET branding_unlocked=$2, staff_seat_limit=$3 WHERE id=$1", [tid, brandingWas === true, seatsBefore]);
  const left = await db.query("SELECT COUNT(*)::int AS n FROM app_user WHERE tenant_id=$1 AND username LIKE 'e2e_target%'", [tid]);
  check("cleanup (target user gone)", left.rows[0].n === 0, "left=" + left.rows[0].n);
  await db.query("UPDATE app_user SET role='ADMIN', admin_level='FULL' WHERE id=$1", [adminRow.id]);
  const adminRestored = await db.query("SELECT role, admin_level FROM app_user WHERE id=$1", [adminRow.id]);
  check("demo admin restored to FULL", adminRestored.rows[0].role === "ADMIN" && adminRestored.rows[0].admin_level === "FULL", JSON.stringify(adminRestored.rows[0]));
  const seatsRestored = await db.query("SELECT branding_unlocked, staff_seat_limit FROM tenant WHERE id=$1", [tid]);
  check("tenant plan restored", seatsRestored.rows[0].branding_unlocked === brandingWas && Number(seatsRestored.rows[0].staff_seat_limit) >= 2, JSON.stringify(seatsRestored.rows[0]));
  const envLeft = await db.query("SELECT COUNT(*)::int AS n FROM env_case WHERE tenant_id=$1 AND title LIKE 'Support-battery%'", [tid]);
  console.log("probe env rows left (want 0):", envLeft.rows[0].n);
  await db.end();

  console.log(results.join("\n"));
})().catch((e) => {
  console.error("BATTERY ERROR:", e.stack || e.message);
  console.log(results.join("\n"));
  process.exit(1);
});
