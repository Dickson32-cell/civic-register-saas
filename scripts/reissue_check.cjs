// Head-button logic + Resend-first-password e2e:
//  - admin console: the unit head's row must NOT offer Change Level / Demote
//  - Resend first password on a pending head: old temp dies, new temp works
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
(async () => {
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const ah = { "content-type": "application/json", cookie: (l.headers.get("set-cookie") || "").split(";")[0] };
  const j = await (await fetch(BASE + "/api/admin/users", { headers: { cookie: ah.cookie } })).json();
  const head = (j.users ?? []).find((u) => u.username === "reissuedd6b");
  if (!head) return console.log("ABORT: reissue head not found");
  console.log("head row:", JSON.stringify({ role: head.role, level: head.adminLevel, mustChange: head.mustChangePassword, dept: head.departmentName }));

  const oldPw = process.argv[2];
  const re = await fetch(BASE + "/api/admin/users", { method: "PATCH", headers: { ...ah }, body: JSON.stringify({ userId: head.id, action: "reissueFirstPassword" }) });
  const rj = await re.json().catch(() => ({}));
  console.log("reissue:", re.status, rj.created ? "new pw " + rj.created.defaultPassword : JSON.stringify(rj).slice(0, 120));

  if (oldPw) {
    const oldLogin = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: head.username, password: oldPw }) });
    console.log("old temp password now:", oldLogin.status, oldLogin.status === 401 ? "(rejected — good)" : "(STILL WORKS — BAD)");
    const newPw = rj.created?.defaultPassword;
    const newLogin = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: head.username, password: newPw }) });
    console.log("new temp password:", newLogin.status, newLogin.status === 200 ? "(accepted)" : "(failed)");
  }
})().catch((e) => console.error("ERR", e.message));
