const fs = require('fs');
const path = require('path');
const YD = 'E:/RameTech Consultancy jobs/Youth Desk/youth-desk';
(async () => {
  const creds = fs.readFileSync(path.join(YD, 'YOUTHDESK-CREDS-LOCAL.txt'), 'utf8');
  const pick = (k) => { const m = creds.match(new RegExp('^' + k + '="([^"]*)"', 'm')); if (!m) throw new Error('missing ' + k); return m[1]; };
  const dbUrl = pick('DATABASE_URL');
  const dirUrl = pick('DIRECT_URL');
  const { Client } = require('pg');
  const mo = dirUrl.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const mp = dbUrl.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const own = new Client({ host: mo[3], port: 5432, user: mo[1], password: mo[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await own.connect();
  console.log('current_user (owner session):', (await own.query('SELECT current_user')).rows[0].current_user);
  const t = await own.query(`SELECT tablename, tableowner FROM pg_tables WHERE schemaname='public' ORDER BY tablename`);
  console.log('owners:', t.rows.map(r => `${r.tablename}=${r.tableowner}`).join(', '));
  const g = await own.query(`SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name='Officer' AND grantee IN ('youthdesk_app')`);
  console.log('app grants on Officer:', g.rows.length ? g.rows.map(r => r.privilege_type).join(',') : 'NONE');
  console.log('rls on tables:', (await own.query(`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind='r'`)).rows.map(r => `${r.relname}:${r.relrowsecurity}/${r.relforcerowsecurity}`).join(', '));
  await own.end();
  const app = new Client({ host: mp[3], port: 5432, user: mp[1], password: mp[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await app.connect();
  console.log('current_user (app session):', (await app.query('SELECT current_user')).rows[0].current_user);
  try { console.log('app count Officer ->', (await app.query('SELECT count(*)::int AS n FROM "Officer"')).rows[0].n); }
  catch (e) { console.log('reprobe Officer:', String(e.message).split('\n')[0]); }
  await app.end();
})().catch((e) => { console.error('DIAG FAILED:', e.message); process.exit(1); });
