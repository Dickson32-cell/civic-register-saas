// Seeds the CivicData Support passcode (platform_access table).
// Generates a fresh passcode, stores its bcrypt hash in the DB and the
// passcode itself ONLY in the gitignored credentials file. Prints no secret.
const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { Client } = require("pg");

const credsFile = "E:/RameTech Consultancy jobs/civic-register-saas/PLATFORM-CREDS-LOCAL.txt";
function quotedVar(name) {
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
function upsertVar(name, val) {
  const lines = fs.readFileSync(credsFile, "utf8").split(/\r?\n/);
  let found = false;
  for (let i = 0; i < lines.length; i++) {
    const eq = (lines[i] || "").indexOf("=");
    if (eq > 0 && lines[i].slice(0, eq).trim() === name) { lines[i] = name + '="' + val + '"'; found = true; break; }
  }
  if (!found) { while (lines.length && lines[lines.length - 1].trim() === "") lines.pop(); lines.push(name + '="' + val + '"'); }
  fs.writeFileSync(credsFile, lines.filter((l) => l !== "" || true).join("\n").replace(/\n{2,}/g, "\n").trimEnd() + "\n");
}

(async () => {
  const passcode = "CD-" + crypto.randomBytes(8).toString("hex").toUpperCase().slice(0, 15);
  const hash = bcrypt.hashSync(passcode, 10);
  const pooled = new URL(quotedVar("NEW_OWNER_POOLED"));
  const c = new Client({
    host: pooled.hostname, port: 5432,
    user: decodeURIComponent(pooled.username), password: decodeURIComponent(pooled.password),
    database: "civic_platform", ssl: { rejectUnauthorized: false },
  });
  await c.connect();
  await c.query("INSERT INTO platform_access (name, pass_hash) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET pass_hash = excluded.pass_hash", ["CivicData Support", hash]);
  await c.end();
  upsertVar("SUPPORT_PASSCODE", passcode);
  console.log("SEEDED: support passcode rotated and stored in PLATFORM-CREDS-LOCAL.txt");
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
