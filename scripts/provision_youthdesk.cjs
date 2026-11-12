// Provision Youth Desk database inside the CivicData Neon project (long-lake-21391387).
// CivicData civic_platform stays untouched: Youth Desk gets its OWN database youth_desk
// + own runtime role youthdesk_app. Never prints secrets; writes creds to youth repo only.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');

const ROOT = 'E:/RameTech Consultancy jobs/civic-register-saas';
const YD = 'E:/RameTech Consultancy jobs/Youth Desk/youth-desk';

(async () => {
  const creds = fs.readFileSync(path.join(ROOT, 'PLATFORM-CREDS-LOCAL.txt'), 'utf8');
  const pick = (key) => {
    const re = new RegExp('^' + key + '="([^"]*)"', 'm');
    const m = creds.match(re);
    if (!m) throw new Error('missing ' + key);
    return m[1];
  };
  const ownerDirect = pick('NEW_OWNER_URL_DIRECT');
  const ownerPooled = pick('NEW_OWNER_POOLED');
  const md = ownerDirect.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  const mp = ownerPooled.match(/@([^:/?]+)/);
  if (!md || !mp) throw new Error('could not parse creds file');
  const ownerUser = md[1], ownerPw = md[2], directHost = md[3], pooledHost = mp[1];
  console.log('host direct :', directHost);
  console.log('host pooled :', pooledHost);

  await new Promise((res, rej) => {
    const s = net.connect(5432, directHost, () => { s.end(); res(); });
    s.setTimeout(10000, () => s.destroy(new Error('TCP 5432 unreachable')));
    s.on('error', rej);
  });
  console.log('TCP 5432: reachable');

  const { Client } = require('pg');
  const appPw = crypto.randomBytes(16).toString('hex');
  const mk = (db) => new Client({ host: directHost, port: 5432, user: ownerUser, password: ownerPw, database: db, ssl: { rejectUnauthorized: false } });

  let c = mk('neondb');
  await c.connect();
  const exists = await c.query(`SELECT 1 FROM pg_database WHERE datname = 'youth_desk'`);
  if (exists.rowCount === 0) { await c.query(`CREATE DATABASE youth_desk`); console.log('database created: youth_desk'); }
  else console.log('database exists already: youth_desk');
  await c.end();

  c = mk('youth_desk');
  await c.connect();
  const role = await c.query(`SELECT 1 FROM pg_roles WHERE rolname = 'youthdesk_app'`);
  if (role.rowCount === 0) { await c.query(`CREATE ROLE youthdesk_app LOGIN PASSWORD '${appPw}'`); console.log('role created: youthdesk_app'); }
  else { await c.query(`ALTER ROLE youthdesk_app WITH LOGIN PASSWORD '${appPw}'`); console.log('role existed; password reset'); }
  await c.query(`GRANT CONNECT ON DATABASE youth_desk TO youthdesk_app`);
  await c.query(`GRANT USAGE, CREATE ON SCHEMA public TO youthdesk_app`);
  const pre = await c.query(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`);
  console.log('tables in youth_desk now:', pre.rows[0].n);
  await c.end();

  const dbUrl = `postgresql://youthdesk_app:${appPw}@${pooledHost}/youth_desk?sslmode=require`;
  const dirUrl = `postgresql://${ownerUser}:${ownerPw}@${directHost}/youth_desk?sslmode=require`;
  const credsPath = path.join(YD, 'YOUTHDESK-CREDS-LOCAL.txt');
  fs.writeFileSync(credsPath,
    '# Youth Desk database - CivicData Neon project long-lake-21391387 (gitignored - never commit)\n' +
    '# Runtime (youthdesk_app on youth_desk, pooled):\nDATABASE_URL="' + dbUrl + '"\n' +
    '# Migrations / provisioning (owner, direct):\nDIRECT_URL="' + dirUrl + '"\n' +
    'PROVISIONED=2026-11-12\nISOLATION=separate database in same Neon project as CivicData civic_platform\n');
  console.log('creds written:', path.basename(credsPath));

  const envPath = path.join(YD, '.env');
  let env = fs.readFileSync(envPath, 'utf8');
  const repl = (src, key, val) => {
    const re = new RegExp('^' + key + '=.*$', 'm');
    return re.test(src) ? src.replace(re, key + '="' + val + '"') : src + (src.endsWith('\n') ? '' : '\n') + key + '="' + val + '"\n';
  };
  env = repl(env, 'DATABASE_URL', dbUrl);
  env = repl(env, 'DIRECT_URL', dirUrl);
  fs.writeFileSync(envPath, env);
  const keys = env.split(/\r?\n/).filter((l) => /^[A-Za-z_]+ =?/.test(l) && !l.startsWith('#')).map((l) => l.split('=')[0].trim());
  console.log('.env keys now:', keys.join(', '));

  const giPath = path.join(YD, '.gitignore');
  let gi = fs.readFileSync(giPath, 'utf8');
  let changed = false;
  if (!/YOUTHDESK-CREDS/.test(gi)) { gi += '\n# local secrets (never commit)\nYOUTHDESK-CREDS-LOCAL.txt\n'; changed = true; }
  if (!/^\.env\b/m.test(gi)) { gi += '\n.env\n'; changed = true; }
  if (changed) { fs.writeFileSync(giPath, gi); console.log('.gitignore updated (secrets + .env ignored)'); }
  console.log('PROVISION OK');
})().catch((e) => { console.error('PROVISION FAILED:', e.message); process.exit(1); });
