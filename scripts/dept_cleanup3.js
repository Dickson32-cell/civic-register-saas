const { Client } = require('pg');
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  const r0 = await c.query("SELECT role, admin_level, department_id FROM app_user WHERE username='supamoko'");
  console.log('released supervisor state:', JSON.stringify(r0.rows));
  await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username='supamoko')");
  await c.query("DELETE FROM password_change_request WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username='supamoko')");
  await c.query("DELETE FROM password_change_request WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username='staffkofi')");
  await c.query("DELETE FROM audit_log WHERE entity_id IN (SELECT id FROM department WHERE tenant_id='civicdemo')");
  await c.query("DELETE FROM app_user WHERE tenant_id='civicdemo' AND username IN ('supamoko','staffkofi')");
  await c.query("DELETE FROM department WHERE tenant_id='civicdemo'");
  const r = await c.query("SELECT (SELECT count(*) FROM department WHERE tenant_id='civicdemo')::int d, (SELECT count(*) FROM app_user WHERE tenant_id='civicdemo' AND username IN ('supamoko','staffkofi','supkofi'))::int u, (SELECT count(*) FROM env_case WHERE tenant_id='civicdemo')::int e");
  console.log('CLEANUP_OK depts=', r.rows[0].d, 'probe_users=', r.rows[0].u, 'env_rows=', r.rows[0].e);
  await c.end();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });