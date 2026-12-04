// Additive DDL for per-type environmental forms + attachments + support console.
// env_case gains kind_id + kind_data; new tables env_kind, env_attachment,
// platform_access. Nothing existing is dropped or altered destructively.
const fs = require("fs");
const { Client } = require("pg");

const credsFile = "E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt";
function readVar(name) {
  for (const line of fs.readFileSync(credsFile, "utf8").split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    if (line.slice(0, eq).trim() !== name) continue;
    let v = line.slice(eq + 1).trim();
    if (v.length > 1 && v[0] === '"' && v.slice(-1) === '"') v = v.slice(1, -1);
    return v;
  }
  return null;
}

(async () => {
  const pooled = new URL(readVar("NEW_OWNER_POOLED"));
  const c = new Client({
    host: pooled.hostname, port: 5432,
    user: decodeURIComponent(pooled.username), password: decodeURIComponent(pooled.password),
    database: "civic_platform", ssl: { rejectUnauthorized: false },
  });
  await c.connect();

  await c.query(`ALTER TABLE env_case ADD COLUMN IF NOT EXISTS kind_id uuid`);
  await c.query(`ALTER TABLE env_case ADD COLUMN IF NOT EXISTS kind_data jsonb`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS env_kind (
      id uuid PRIMARY KEY,
      tenant_id varchar(24) NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
      name varchar(80) NOT NULL,
      code varchar(8) NOT NULL,
      serial_key varchar(16) NOT NULL,
      fields jsonb NOT NULL DEFAULT '[]'::jsonb,
      uploads integer NOT NULL DEFAULT 0,
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz(3) NOT NULL DEFAULT now()
    )`);
  await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS env_kind_code_uq ON env_kind (tenant_id, code)`);
  await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS env_kind_name_uq ON env_kind (tenant_id, name)`);
  await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS env_kind_serial_uq ON env_kind (tenant_id, serial_key)`);
  await c.query(`CREATE INDEX IF NOT EXISTS env_kind_active_ix ON env_kind (tenant_id, active)`);

  await c.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'env_case_kind_fk') THEN
        ALTER TABLE env_case ADD CONSTRAINT env_case_kind_fk
          FOREIGN KEY (kind_id) REFERENCES env_kind(id);
      END IF;
    END $$;`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS env_attachment (
      id uuid PRIMARY KEY,
      tenant_id varchar(24) NOT NULL,
      env_case_id uuid NOT NULL REFERENCES env_case(id) ON DELETE CASCADE,
      name varchar(200) NOT NULL,
      mime varchar(60) NOT NULL,
      bytes bytea NOT NULL,
      created_at timestamptz(3) NOT NULL DEFAULT now()
    )`);
  await c.query(`CREATE INDEX IF NOT EXISTS env_attachment_case_ix ON env_attachment (env_case_id)`);
  await c.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'env_attachment_tenant_fk') THEN
        ALTER TABLE env_attachment ADD CONSTRAINT env_attachment_tenant_fk
          FOREIGN KEY (tenant_id) REFERENCES tenant(id) ON DELETE CASCADE;
      END IF;
    END $$;`);

  await c.query(`
    CREATE TABLE IF NOT EXISTS platform_access (
      id uuid PRIMARY KEY,
      name varchar(40) UNIQUE NOT NULL,
      pass_hash varchar(70) NOT NULL,
      created_at timestamptz(3) NOT NULL DEFAULT now()
    )`);

  await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON env_kind TO civic_app`);
  await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON env_attachment TO civic_app`);
  await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON platform_access TO civic_app`);

  const cols = await c.query(`SELECT column_name FROM information_schema.columns WHERE table_name='env_case'`);
  const tabs = await c.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('env_kind','env_attachment','platform_access')`);
  console.log("env_case cols:", cols.rows.map(r => r.column_name).join(", "));
  console.log("tables:", tabs.rows.map(r => r.table_name).join(", "));
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
