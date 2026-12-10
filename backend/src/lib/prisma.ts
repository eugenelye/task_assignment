import { PrismaClient } from '@prisma/client';

// One PrismaClient for the whole process. It holds a pool of database
// connections, so it is created once and shared, never once per request.
//
// Every file that does `import prisma from './lib/prisma'` gets this SAME
// instance: Node runs a module only the first time it is imported and caches
// the result for every later import.
//
// (No global-object caching is needed: `tsx watch` restarts the whole process
// on each save, so there is never a second copy of this module to reuse.)
const prisma = new PrismaClient();

export default prisma;
