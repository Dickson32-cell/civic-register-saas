
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const p = new PrismaClient({ datasources: { db: { url: process.env.PU } } });
(async () => {
  const hash = await bcrypt.hash('SupProbe2026pw', 10);
  const u = await p.appUser.create({ data: {
    id: 'b7e3f2a1-0000-4000-8000-00000000aa01',
    tenantId: 'civicdemo', username: 'supprobe', fullName: 'Amoako Mensah (probe)',
    passwordHash: hash, role: 'STAFF', active: false, approvedAt: null,
  } });
  console.log('SEEDED', u.id);
  await p.$disconnect();
})().catch(e => { console.error('SEEDERR', e.message.slice(0, 160)); process.exit(1); });
