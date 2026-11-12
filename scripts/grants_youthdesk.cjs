// Grants + isolation proof for youth_desk (run AFTER prisma db push).
// Grants the runtime role full DML on the Youth Desk tables it needs, then proves
// the app role cannot see CivicData tables.
const fs = require('fs');
const path = require('path');
const YD = 'E:/RameTech Consultancy jobs/Youth Desk/youth-desk';

(async () => {
  const creds = fs.readFileSync(path.join(YD, 'YOUTHDESK-CREDS-LOCAL.txt'), 'utf8');
  const pick = (k) => {
    const m = creds.match(new RegExp('^' + k + '="([^"]*)"', 'm'));
    if (!m) throw new Error('missing ' + k);
    return m[1];
  };
  const dbUrl = pick('DATABASE_URL');
  const dirUrl = pick('DIRECT_URL');

  const mo = dirUrl.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const { Client } = require('pg');
  const owner = new Client({ host: mo[3], port: 5432, user: mo[1], password: mo[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await owner.connect();
  const tbls = await owner.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`);
  console.log('tables:', tbls.rows.map((r) => r.table_name).join(', '));
  await owner.query(`GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO youthdesk_app`);
  await owner.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO youthdesk_app`);
  await owner.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO youthdesk_app`);
  await owner.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO youthdesk_app`);
  console.log('grants: ALL on tables + USAGE,SELECT on sequences (+ default privileges for future tables)');
  await owner.end();

  const mp = dbUrl.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const app = new Client({ host: mp[3], port: 5432, user: mp[1], password: mp[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await app.connect();
  const r = await app.query(`SELECT count(*)::int AS n FROM "Officer"`);
  console.log('runtime role read Officer -> rows:', r.rows[0].n);
  try {
    await app.query(`SELECT count(*) FROM tenant`);
    console.log('ISOLATION: FAIL - civic tables visible to runtime role');
    process.exitCode = 2;
  } catch (e) {
    console.log('ISOLATION OK: runtime role cannot see CivicData tables (' + String(e.message).split('\n')[0].slice(0, 100) + ')');
  }
  await app.end();
  console.log('GRANTS OK');
})().catch((e) => { console.error('GRANTS FAILED:', e.message); process.exit(1); });
