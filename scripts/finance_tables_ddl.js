// additive DDL: department.type + payment.status (owner conn, NULL-safe defaults)
const { Client } = require("pg");
const c = new Client({ connectionString: process.env.OWNER_URL });
(async () => {
  await c.connect();
  await c.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='department' AND column_name='type') THEN ALTER TABLE department ADD COLUMN type varchar(10) NOT NULL DEFAULT 'GENERAL'; END IF; END $$;");
  await c.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payment' AND column_name='status') THEN ALTER TABLE payment ADD COLUMN status varchar(10) NOT NULL DEFAULT 'APPROVED'; END IF; END $$;");
  const r = await c.query("SELECT column_name FROM information_schema.columns WHERE (table_name='department' AND column_name='type') OR (table_name='payment' AND column_name='status')");
  console.log("DDL_OK cols:", r.rows.map(x => x.column_name).join(","));
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
