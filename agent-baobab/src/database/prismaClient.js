import { PrismaClient } from '@prisma/client';

// Singleton Prisma Client
const prisma = new PrismaClient({
  log: ['error', 'warn'],
});

// Test de connexion au démarrage
prisma.$connect()
  .then(() => {
    console.log('✅ Prisma connecté à la base de données');
  })
  .catch((error) => {
    console.error('❌ Erreur connexion Prisma:', error.message);
  });

export default prisma;
