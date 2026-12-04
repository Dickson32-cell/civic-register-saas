// Verify the wording+grouping features against prod.
const BASE = process.env.E2E_BASE || "https://civicdata-abdul-rashid-dicksons-projects.vercel.app";
const results = [];
const check = (n, ok, x) => { results.push(`${ok ? "PASS" : "FAIL"} ${n}${x ? " — " + x : ""}`); if (!ok) process.exitCode = 1; };
(async () => {
  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "Admin2026demo" }) });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  check("login", login.status === 200);

  // labels round-trip
  let r = await fetch(BASE + "/api/tenant/labels", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ area: "Zone", mainFee: "Dues", extraFee: "Levy", feeSuggestions: false }) });
  check("labels saved (admin)", r.status === 200);
  r = await fetch(BASE + "/api/tenant/labels", { headers: { cookie } });
  let j = await r.json();
  check("labels round-trip", j.labels.area === "Zone" && j.labels.mainFee === "Dues" && j.labels.extraFee === "Levy" && j.feeSuggestions === false, JSON.stringify(j.labels));
  // staff cannot write labels
  // (no staff account on demo; skip — route role-checks verified earlier in battery)

  // bill payload carries labels + tenant name as councilName
  const list = await (await fetch(BASE + "/api/records/list?page=1", { headers: { cookie } })).json();
  check("records exist", (list.records || []).length > 0, String((list.records || []).length));
  const bill = await (await fetch(BASE + "/api/records/" + list.records[0].id + "/bill", { headers: { cookie } })).json();
  check("bill labels", bill.labels?.mainFee === "Dues" && bill.labels?.extraFee === "Levy", JSON.stringify(bill.labels));
  check("bill header = company name", bill.councilName && bill.councilName !== "Zonal Council", bill.councilName);

  // label removal reverts to defaults
  r = await fetch(BASE + "/api/tenant/labels", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ area: "", mainFee: "", extraFee: "" }) });
  j = await r.json();
  check("empty labels revert to defaults", j.labels.area === "Area / Branch" && j.labels.mainFee === "Main fee", JSON.stringify(j.labels));

  // staff page payload: departments + department names on users + supervisor first
  j = await (await fetch(BASE + "/api/admin/users", { headers: { cookie } })).json();
  check("departments shipped", Array.isArray(j.departments), JSON.stringify(j.departments ?? []).slice(0, 160));
  const hasDeptName = (j.users || []).some((u) => u.departmentName);
  check("users carry department names", hasDeptName);
  const sup = (j.departments || []).find((d) => d.supervisorId);
  if (sup) {
    const members = j.users.filter((u) => u.departmentId === sup.id);
    check("supervisor resolves in group", members.some((u) => u.id === sup.supervisorId), `${sup.name}: ${sup.supervisorName}`);
  }

  // set demo wording back to neutral defaults (probe hygiene) + keep suggestions off
  await fetch(BASE + "/api/tenant/labels", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ area: "", mainFee: "", extraFee: "", feeSuggestions: false }) });
  r = await fetch(BASE + "/api/tenant/labels", { headers: { cookie } });
  j = await r.json();
  check("reset to defaults", j.labels.area === "Area / Branch" && j.feeSuggestions === false);

  console.log(results.join("\n"));
})().catch((e) => { console.error("ERR", e.message); console.log(results.join("\n")); process.exit(1); });
