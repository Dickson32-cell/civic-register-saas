const { Client } = require('pg');const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => { await c.connect();
await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id IN (SELECT id FROM app_user WHERE username='finsup')");
await c.query("DELETE FROM audit_log WHERE entity_id IN (SELECT id FROM department WHERE tenant_id='civicdemo')");
await c.query("DELETE FROM password_change_request WHERE user_id IN (SELECT id FROM app_user WHERE username='finsup')");
await c.query("DELETE FROM app_user WHERE username='finsup'");
await c.query("DELETE FROM department WHERE tenant_id='civicdemo'");
const r = await c.query("SELECT (SELECT count(*) FROM department WHERE tenant_id='civicdemo')::int d, (SELECT count(*) FROM app_user WHERE tenant_id='civicdemo')::int u");
console.log('CLEANUP_OK', JSON.stringify(r.rows[0])); await c.end(); })().catch(e => { console.error(e.message); process.exit(1); });