const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: process.env.PU } } });
(async () => {
  await p.appUser.update({ where: { username: 'supprobe' }, data: { active: true, approvedAt: new Date() } });
  const d = await p.department.findFirst({ where: { tenantId: 'civicdemo', name: 'Waste Management' } });
  console.log('DEPTID', d.id);
  await p.$disconnect();
})().catch(e => { console.error('ERR', e.message.slice(0,140)); process.exit(1); });