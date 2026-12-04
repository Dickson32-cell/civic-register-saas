const { Client } = require('pg');
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  // probes of THIS battery only: my records (Probe Kiosk 9, Ama Probe Shop%), their fees/payments
  const recs = await c.query("SELECT id FROM fee_payer WHERE tenant_id='civicdemo' AND (name LIKE 'Ama Probe%' OR name LIKE 'Probe Kiosk 9%')");
  for (const r of recs.rows) {
    await c.query("DELETE FROM payment WHERE fee_payer_id = $1", [r.id]);
    await c.query("DELETE FROM fee WHERE fee_payer_id = $1", [r.id]);
    await c.query("DELETE FROM pending_edit WHERE fee_payer_id = $1", [r.id]);
    await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username IN ('finsup','gensup','officerama'))");
    await c.query("DELETE FROM audit_log WHERE entity_id = $1", [r.id]);
  }
  await c.query("DELETE FROM fee_payer WHERE tenant_id='civicdemo' AND (name LIKE 'Ama Probe%' OR name LIKE 'Probe Kiosk 9%')");
  await c.query("UPDATE audit_log SET user_id = NULL WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username IN ('finsup','gensup','officerama'))");
  await c.query("DELETE FROM password_change_request WHERE user_id IN (SELECT id FROM app_user WHERE tenant_id='civicdemo' AND username IN ('finsup','gensup','officerama'))");
  await c.query("DELETE FROM audit_log WHERE entity_id IN (SELECT id FROM department WHERE tenant_id='civicdemo')");
  await c.query("DELETE FROM app_user WHERE tenant_id='civicdemo' AND username IN ('finsup','gensup','officerama')");
  await c.query("DELETE FROM department WHERE tenant_id='civicdemo'");
  const r2 = await c.query("SELECT (SELECT count(*) FROM department WHERE tenant_id='civicdemo')::int d, (SELECT count(*) FROM fee_payer WHERE tenant_id='civicdemo')::int r, (SELECT count(*) FROM app_user WHERE tenant_id='civicdemo')::int u");
  console.log('CLEANUP_OK depts=', r2.rows[0].d, 'records=', r2.rows[0].r, 'users=', r2.rows[0].u);
  await c.end();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });