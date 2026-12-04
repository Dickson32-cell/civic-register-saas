const { Client } = require('pg');const c = new Client({ connectionString: process.env.OWNER_URL });
(async()=>{await c.connect();
const r = await c.query("SELECT column_name, data_type, character_maximum_length FROM information_schema.columns WHERE table_name='audit_log' ORDER BY ordinal_position");
console.log(r.rows.map(x=>x.column_name+':'+x.data_type+(x.character_maximum_length?x.character_maximum_length:'')).join(' | '));
await c.end();})().catch(e=>{console.error(e.message);process.exit(1)})