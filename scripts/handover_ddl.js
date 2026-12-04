// additive DDL: admin_change_request table (owner conn)
const { Client } = require("pg");
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  await c.query(`CREATE TABLE IF NOT EXISTS admin_change_request (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id varchar(24) NOT NULL,
    requested_by_id uuid NOT NULL,
    new_admin_user_id uuid NOT NULL,
    new_admin_username varchar(30) NOT NULL,
    letter_name varchar(200) NOT NULL,
    letter_type varchar(60) NOT NULL,
    letter_data bytea NOT NULL,
    note varchar(500),
    status varchar(10) NOT NULL DEFAULT 'PENDING',
    created_at timestamptz(3) NOT NULL DEFAULT now()
  );`);
  await c.query("CREATE INDEX IF NOT EXISTS acr_tenant_ix ON admin_change_request (tenant_id, status)");
  const r = await c.query("SELECT column_name FROM information_schema.columns WHERE table_name='admin_change_request' LIMIT 3");
  console.log("DDL_OK", r.rows.map(x => x.column_name).join(",") || "MISSING");
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
