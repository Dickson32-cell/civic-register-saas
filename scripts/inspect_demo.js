// Inspect the demo tenant: areas + users (run from the repo so prisma resolves)
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
(async () => {
  const t = await p.tenant.findUnique({ where: { id: "civicdemo" }, select: { areas: true } });
  console.log("AREAS=" + JSON.stringify(t?.areas));
  const u = await p.appUser.findMany({ where: { tenantId: "civicdemo" }, select: { username: true, role: true, adminLevel: true, active: true } });
  console.log("USERS=" + JSON.stringify(u));
  await p.$disconnect();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
