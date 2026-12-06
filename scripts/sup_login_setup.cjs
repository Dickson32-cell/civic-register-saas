// Supervisor onboarding + head-button logic e2e:
//  A. create dept + supervisor (system pw) -> REAL UI login -> first-password -> lands on desk
//  B. head row shows NO Change Level / Demote to Staff
//  C. second (pending) supervisor -> Resend first password -> old pw dies, new pw works
// Cleanup after.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const crypto = require("crypto");
const suf = crypto.randomBytes(2).toString("hex");
const UN1 = "loginchk" + suf, UN2 = "reissue" + suf;
let GEN1 = "", GEN2 = "";
const done = [];
const check = (n, ok, x) => { done.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };

(async () => {
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (l.headers.get("set-cookie") || "").split(";")[0] };
  const deptId = (await (await fetch(BASE + "/api/departments", { method: "POST", headers: ah, body: JSON.stringify({ name: "Login Check Unit " + suf, type: "GENERAL" }) })).json()).department.id;
  GEN1 = (await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "Login Checker", username: UN1 }) })).json()).created.defaultPassword;
  GEN2 = (await (await fetch(BASE + "/api/departments", { method: "PATCH", headers: ah, body: JSON.stringify({ id: deptId, action: "createSupervisor", fullName: "Reissue Checker", username: UN2 }) })).json()).created.defaultPassword;
  if (!GEN1 || !GEN2) return console.log("ABORT creation");
  console.log("probe supervisors created:", UN1, UN2);
  console.log("USE THESE IN BROWSER — UN1 pw:", GEN1);
})().catch((e) => console.error("ERR", e.message));
