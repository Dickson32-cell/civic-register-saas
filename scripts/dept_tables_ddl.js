const { Client } = require("pg");
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  await c.query(`CREATE TABLE IF NOT EXISTS department (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id varchar(24) NOT NULL,
    name varchar(80) NOT NULL,
    supervisor_id uuid,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz(3) NOT NULL DEFAULT now()
  );`);
  await c.query("CREATE UNIQUE INDEX IF NOT EXISTS department_tenant_name_uq ON department (tenant_id, name)");
  await c.query("CREATE INDEX IF NOT EXISTS department_tenant_ix ON department (tenant_id)");
  await c.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='app_user' AND column_name='department_id') THEN
      ALTER TABLE app_user ADD COLUMN department_id uuid REFERENCES department(id);
    END IF; END $$;`);
  const r = await c.query("SELECT count(*)::int n FROM department");
  console.log("DDL_OK departments_now=", r.rows[0].n);
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });