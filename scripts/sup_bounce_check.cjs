// Why does /admin/users bounce a supervisor? Check status + where.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
(async () => {
  const l = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "loginchkdd6b", password: "OwnSupPass1" }) });
  const cookie = (l.headers.get("set-cookie") || "").split(";")[0];
  console.log("login:", l.status);
  const users = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  console.log("api/admin/users:", users.users ? `users=${users.users.length} depts=${(users.departments||[]).length}` : JSON.stringify(users).slice(0, 120));
  const pg = await fetch(BASE + "/admin/users", { headers: { cookie }, redirect: "manual" });
  console.log("page /admin/users:", pg.status, "location:", pg.headers.get("location"));
  const me = await (await fetch(BASE + "/api/finance", { headers: { cookie } })).status;
  console.log("(finance probe status for context):", me);
})().catch((e) => console.error("ERR", e.message));
