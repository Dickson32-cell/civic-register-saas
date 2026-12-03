// additive DDL for the environmental services tables - run from the repo so pg resolves
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DIRECT_URL });
(async () => {
  await c.connect();
  const r = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('env_case','env_counter','serial_release') ORDER BY 1");
  console.log('present before:', r.rows.map(x => x.table_name).join(', ') || 'none');
  await c.query(`
    CREATE TABLE IF NOT EXISTS env_case (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id varchar(24) NOT NULL,
      kind varchar(16) NOT NULL,
      serial_number varchar(40) NOT NULL,
      electoral_area varchar(80) NOT NULL,
      premises varchar(150) NOT NULL,
      contact_phone varchar(24),
      title varchar(120) NOT NULL,
      details varchar(2000) NOT NULL,
      status varchar(12) NOT NULL DEFAULT 'OPEN',
      finding varchar(600),
      created_by uuid NOT NULL,
      created_at timestamptz(3) NOT NULL DEFAULT now(),
      updated_at timestamptz(3) NOT NULL DEFAULT now(),
      CONSTRAINT env_case_tenant_created_fk FOREIGN KEY (created_by) REFERENCES app_user(id)
    );`);
  await c.query("CREATE UNIQUE INDEX IF NOT EXISTS env_case_serial_uq ON env_case (tenant_id, kind, serial_number)");
  await c.query("CREATE INDEX IF NOT EXISTS env_case_tenant_kind_status_ix ON env_case (tenant_id, kind, status)");
  await c.query("CREATE INDEX IF NOT EXISTS env_case_tenant_area_ix ON env_case (tenant_id, electoral_area)");
  await c.query(`CREATE TABLE IF NOT EXISTS env_counter (
      tenant_id varchar(24) NOT NULL,
      kind varchar(16) NOT NULL,
      last_number integer NOT NULL DEFAULT 0,
      CONSTRAINT env_counter_pk PRIMARY KEY (tenant_id, kind)
    );`);
  const r2 = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('env_case','env_counter') ORDER BY 1");
  console.log('present after:', r2.rows.map(x => x.table_name).join(', '));
  await c.end();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
