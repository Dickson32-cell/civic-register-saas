const { Client } = require('pg');const c = new Client({ connectionString: process.env.OWNER_URL });
(async()=>{await c.connect();
const r = await c.query("SELECT id, new_admin_username, status, letter_name, length(letter_data) AS bytes, created_at FROM admin_change_request ORDER BY created_at DESC LIMIT 5");
console.log(JSON.stringify(r.rows));
await c.end();})().catch(e=>{console.error(e.message);process.exit(1)})