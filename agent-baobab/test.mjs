import prisma from './src/database/prismaClient.js';

async function test() {
  try {
    console.log('Test connexion Prisma...');
    await prisma.$connect();
    console.log('✅ CONNECT OK');
    
    const count = await prisma.conversation.count();
    console.log('📊 Conversations count:', count);
    
    const testMsg = await prisma.conversation.create({ 
      data: { 
        customerPhone: '+225TEST' + Date.now(), 
        role: 'user', 
        content: 'Test message' 
      } 
    });
    console.log('💾 Message created:', testMsg.id);
    
    await prisma.$disconnect();
    process.exit(0);
  } catch(e) {
    console.error('❌ ERROR:', e.message);
    console.error('Stack:', e.stack);
    process.exit(1);
  }
}

test();
