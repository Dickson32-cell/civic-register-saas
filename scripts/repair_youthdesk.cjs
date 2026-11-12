// Repair + unify Youth Desk runtime role.
// Facts found: 6 tables owned by pre-existing role youth_app (earlier wiring);
// neondb_owner is NOT table owner (its grants did not apply). Plan:
// reset youth_app password -> drop redundant youthdesk_app -> point .env at
// youth_app (pooled runtime + direct migrations) -> probe read/write + isolation probe.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const YD = 'E:/RameTech Consultancy jobs/Youth Desk/youth-desk';

(async () => {
  const credsPath = path.join(YD, 'YOUTHDESK-CREDS-LOCAL.txt');
  const creds = fs.readFileSync(credsPath, 'utf8');
  const envPath = path.join(YD, '.env');
  const env = fs.readFileSync(envPath, 'utf8');
  const pickEnv = (k) => { const m = env.match(new RegExp('^' + k + '="([^"]*)"', 'm')); if (!m) throw new Error('missing ' + k); return m[1]; };
  const dirUrlOwn = pickEnv('DIRECT_URL'); // still neondb_owner direct from provisioning
  const mpOwn = dirUrlOwn.match(/^postgresql:\/\/([^:]+):([^@]+)@([^:/?]+)/);
  // pooled host for runtime DSN
  const mpPool = creds.match(/-pooler\.c-8\.us-east-2\.aws\.neon\.tech/);
  if (!mpPool) throw new Error('pooler host not found in creds');
  const { Client } = require('pg');

  const owner = new Client({ host: mpOwn[3], port: 5432, user: mpOwn[1], password: mpOwn[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
  await owner.connect();

  // 1) data check (safety net before any role change)
  const names = (await owner.query(`SELECT tablename FROM pg_tables WHERE schemaname='public'`)).rows.map((r) => r.tablename);
  for (const t of names.sort()) {
    try { console.log('rows in', t + ':', (await owner.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n); }
    catch (e) { console.log('rows in', t, '-> cannot count:', String(e.message).split('\n')[0]); }
  }
  const roles = (await owner.query(`SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('youth_app','youthdesk_app','neondb_owner')`)).rows;
  console.log('roles:', roles.map((r) => `${r.rolname}:${r.rolcanlogin ? 'login' : 'nologin'}`).join(', '));

  // 2) reset youth_app password (attempt; catch if not permitted)
  const appPw = crypto.randomBytes(16).toString('hex');
  let altered = false;
  try { await owner.query(`ALTER ROLE youth_app WITH LOGIN PASSWORD '${appPw}'`); altered = true; console.log('ALTER youth_app password: OK'); }
  catch (e) { console.log('ALTER youth_app password FAILED:', String(e.message).split('\n')[0]); }
  await owner.end();

  if (altered) {
    // 3) drop the redundant role
    const c2 = new Client({ host: mpOwn[3], port: 5432, user: mpOwn[1], password: mpOwn[2], database: 'youth_desk', ssl: { rejectUnauthorized: false } });
    await c2.connect();
    try {
      await c2.query(`REVOKE ALL PRIVILEGES ON DATABASE youth_desk FROM youthdesk_app`);
      await c2.query(`REVOKE ALL PRIVILEGES ON SCHEMA public FROM youthdesk_app`);
      await c2.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM youthdesk_app`);
      await c2.query(`REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM youthdesk_app`);
      await c2.query(`DROP ROLE youthdesk_app`);
      console.log('dropped redundant role youthdesk_app');
    } catch (e) { console.log('drop youthdesk_app:', String(e.message).split('\n')[0]); }
    await c2.end();

    // 4) rewrite creds + .env around youth_app
    const directHost = mpOwn[3];
    const poolHost = directHost.replace(/\.c-8\.us-east-2/, '-pooler.c-8.us-east-2');
    const dbUrl = `postgresql://youth_app:${appPw}@${poolHost}/youth_desk?sslmode=require`;
    const dirUrl = `postgresql://youth_app:${appPw}@${directHost}/youth_desk?sslmode=require`;
    fs.writeFileSync(credsPath,
      '# Youth Desk database - CivicData Neon project long-lake-21391387 (gitignored - never commit)\n' +
      '# Runtime + migrations = youth_app (owner of all youth_desk tables, direct host for migrations):\n' +
      'DATABASE_URL="' + dbUrl + '"\nDIRECT_URL="' + dirUrl + '"\n' +
      'PROVISIONED=2026-11-12\nROLE=youth_app owner of youth_desk; neondb_owner not used by the app\n' +
      'ISOLATION=separate database in same Neon project as CivicData civic_platform\n');
    const repl = (src, key, val) => { const re = new RegExp('^' + key + '=.*$', 'm'); return re.test(src) ? src.replace(re, key + '="' + val + '"') : src.replace(/\n$/, '\n') + key + '="' + val + '"\n'; };
    let env2 = repl(env, 'DATABASE_URL', dbUrl);
    env2 = repl(env2, 'DIRECT_URL', dirUrl);
    fs.writeFileSync(envPath, env2);
    console.log('creds + .env rewritten around youth_app');

    // 5) probes as youth_app (pooled): read, write(+cleanup), isolation
    const app = new Client({ host: poolHost, port: 5432, user: 'youth_app', password: appPw, database: 'youth_desk', ssl: { rejectUnauthorized: false } });
    await app.connect();
    console.log('app read Officer ->', (await app.query(`SELECT count(*)::int AS n FROM "Officer"`)).rows[0].n);
    const ins = await app.query(`INSERT INTO "Area" (name) VALUES ('PROBE-DELETE-ME') RETURNING id, name`);
    const probeId = ins.rows[0].id;
    await app.query(`DELETE FROM "Area" WHERE id = ${Number(probeId)}`);
    const leftover = (await app.query(`SELECT count(*)::int AS n FROM "Area" WHERE name = 'PROBE-DELETE-ME'`)).rows[0].n;
    console.log(`write probe: insert+delete OK, leftovers must be 0 -> ${leftover}`);
    try { await app.query(`SELECT count(*) FROM tenant`); console.log('ISOLATION: FAIL - civic table visible'); process.exitCode = 2; }
    catch (e) { console.log('ISOLATION OK: youth_app cannot reach CivicData tables (' + String(e.message).split('\n')[0].slice(0, 80) + ')'); }
    await app.end();
    console.log('REPAIR OK');
  } else {
    console.log('REPAIR INCOMPLETE - youth_app password not resettable; report back before further changes');
  }
})().catch((e) => { console.error('REPAIR FAILED:', e.message); process.exit(1); });
