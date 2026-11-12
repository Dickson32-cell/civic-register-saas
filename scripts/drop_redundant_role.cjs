const fs = require('fs'); const path = require('path');
const YD = 'E:/RameTech Consultancy jobs/Youth Desk/youth-desk';
(async () => {
  const env = fs.readFileSync(path.join(YD, '.env'), 'utf8');
  const pick = (k) => { const m = env.match(new RegExp('^' + k + '="([^"]*)"', 'm')); if (!m) throw new Error('missing ' + k); return m[1]; };
  const dirUrl = pick('DIRECT_URL');
  const mo = dirUrl.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  // owner session (Neon admin) for the DDL-only cleanup:
  const creds = fs.readFileSync(path.join(YD, 'YOUTHDESK-CREDS-LOCAL.txt'), 'utf8');
  // neondb_owner pw is only in the platform creds file - read it without echoing
  const plat = fs.readFileSync('E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt', 'utf8');
  const pmo = plat.match(/NEW_OWNER_URL_DIRECT="postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const { Client } = require('pg');
  const c = new Client({ host: pmo[3], port: 5432, user: pmo[1], password: pmo[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await c.connect();
  try {
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM youthdesk_app`);
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM youthdesk_app`);
    await c.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM youthdesk_app`);
    await c.query(`DROP ROLE youthdesk_app`);
    console.log('dropped youthdesk_app: OK');
  } catch (e) { console.log('drop failed:', String(e.message).split('\n')[0]); }
  const roles = (await c.query(`SELECT rolname FROM pg_roles WHERE rolname LIKE 'youth%'`)).rows.map((r) => r.rolname);
  console.log('youth* roles now:', roles.join(', '));
  await c.end();
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
