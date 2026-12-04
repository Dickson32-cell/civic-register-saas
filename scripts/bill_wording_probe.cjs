// quick: render a real bill page on prod and check the neutral wording landed
const BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
(async () => {
  const login = await fetch(BASE + "/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "Admin2026demo" }),
  });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  const list = await (await fetch(BASE + "/api/records/list?page=1", { headers: { cookie } })).json();
  const rows = list.records || [];
  console.log("records:", rows.length);
  if (!rows.length) return;
  const r = await fetch(BASE + "/bill/" + rows[0].id, { headers: { cookie } });
  const html = await r.text();
  console.log("bill page:", r.status);
  console.log("has OFFICIAL BILL:", html.includes("OFFICIAL BILL"));
  console.log("has ZONAL COUNCIL STAMP:", html.includes("ZONAL COUNCIL STAMP"));
  console.log("has coat-of-arms img:", html.includes("coat-of-arms"));
  console.log("has assembly-logo:", html.includes("assembly-logo"));
  console.log("has TEMPORAL STRUCTURES:", html.includes("TEMPORAL STRUCTURES"));
  console.log("has ZONE footer:", html.includes("ACCELERATED DEVELOPMENT"));
  console.log("has AUTHORISED STAMP:", html.includes("AUTHORISED STAMP"));
})();
