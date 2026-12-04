
const { Client } = require('pg');
function check(url, label) {
  const c = new Client({ connectionString: url });
  return c.connect().then(async () => {
    const q = await c.query("SELECT u.tenant_id, u.role, u.admin_level, u.active, t.name, t.areas FROM app_user u LEFT JOIN tenant t ON t.id = u.tenant_id WHERE u.username = 'admin'");
    console.log(label, "->", JSON.stringify(q.rows));
    await c.end();
  }).catch((e) => { console.log(label, "ERR", e.message.slice(0, 100)); });
}
(async () => {
  await check(process.env.NEW_URL, "NEW-civic_platform");
  await check(process.env.OLD_URL, "OTHER");
})().catch(() => process.exit(1));
