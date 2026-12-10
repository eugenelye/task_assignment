import { PrismaClient } from '@prisma/client';

// Create a Prisma client instance to talk to the database
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // ─── Skills ──────────────────────────────────────────────────────────────
  // upsert = insert if not exists, update if exists
  // This makes the seed safe to run multiple times without crashing
  const frontend = await prisma.skill.upsert({
    where:  { name: 'Frontend' }, // look for a skill with this name
    update: {},                   // if found, do nothing (empty update)
    create: { name: 'Frontend' }, // if not found, create it
  });

  const backend = await prisma.skill.upsert({
    where:  { name: 'Backend' },
    update: {},
    create: { name: 'Backend' },
  });

  console.log(`Skills ready: Frontend (id=${frontend.id}), Backend (id=${backend.id})`);

  // ─── Developers ──────────────────────────────────────────────────────────
  // Each developer is defined with their name and which skill IDs they have
  const developers = [
    { name: 'Alice', skillIds: [frontend.id] },
    { name: 'Bob',   skillIds: [backend.id] },
    { name: 'Carol', skillIds: [frontend.id, backend.id] },
    { name: 'Dave',  skillIds: [backend.id] },
  ];

  for (const dev of developers) {
    // Check if this developer already exists
    const existing = await prisma.developer.findFirst({
      where: { name: dev.name },
    });

    if (existing) {
      // Already seeded — skip to avoid duplicates
      console.log(`  ${dev.name} already exists, skipping.`);
      continue;
    }

    // Create the developer and their skill associations in one operation.
    // The "create" inside developerSkills is a nested write —
    // Prisma inserts into developer_skills automatically.
    await prisma.developer.create({
      data: {
        name: dev.name,
        developerSkills: {
          create: dev.skillIds.map((skillId) => ({ skillId })),
        },
      },
    });

    console.log(`  Created ${dev.name}`);
  }

  console.log('Seeding complete.');
}

// Run main(), and always disconnect from the database when done
main()
  .catch((e) => {
    console.error(e);
    process.exit(1); // exit with error code so Docker/CI knows something went wrong
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
