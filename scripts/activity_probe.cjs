// Debug probe for the activity endpoint on prod.
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
(async () => {
  const login = await fetch(BASE + "/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "Admin2026demo" }),
  });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  console.log("login:", login.status);
  for (const t of ["/api/envtools/activity", "/api/envtools/activity?x=1"]) {
    const r = await fetch(BASE + t, { headers: { cookie } });
    const text = await r.text();
    console.log(t, r.status, (r.headers.get("content-type") || "").slice(0, 30), "::", text.slice(0, 240));
  }
})();
