// Which database+tenant does the 'admin' login actually resolve to? Check both
// candidate projects: long-lake (current) and autumn-water (old councils).
const { PrismaClient } = require("@prisma/client");
function check(url, label) {
  const p = new PrismaClient({ datasources: { db: { url } } });
  return p.appUser
    .findMany({ where: { username: "admin" }, select: { tenantId: true, role: true, adminLevel: true, active: true, tenant: { select: { name: true, areas: true, template: true } } } })
    .then((rows) => { console.log(label, "->", JSON.stringify(rows)); return p.$disconnect(); })
    .catch((e) => { console.log(label, "ERR", e.message.slice(0, 120)); return p.$disconnect(); });
}
(async () => {
  await check(process.env.NEW_URL, "NEW(long-lake)");
  await check(process.env.OLD_URL, "OLD(autumn)");
})().catch(() => process.exit(1));
