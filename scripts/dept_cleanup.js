const { Client } = require('pg');
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id = 'b7e3f2a1-0000-4000-8000-00000000aa01'");
  await c.query("DELETE FROM audit_log WHERE entity_id::text IN (SELECT id::text FROM department WHERE tenant_id='civicdemo')");
  await c.query("DELETE FROM env_case WHERE tenant_id='civicdemo'");
  await c.query("DELETE FROM app_user WHERE username='supprobe'");
  await c.query("DELETE FROM department WHERE tenant_id='civicdemo'");
  const r1 = await c.query("SELECT count(*)::int n FROM env_case");
  const r2 = await c.query("SELECT count(*)::int n FROM department");
  const r3 = await c.query("SELECT count(*)::int n FROM app_user WHERE username='supprobe'");
  console.log('CLEANUP env=', r1.rows[0].n, 'depts=', r2.rows[0].n, 'probe_user=', r3.rows[0].n);
  await c.end();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });