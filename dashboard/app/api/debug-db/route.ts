import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    // Tester la connexion et compter les conversations
    const conversationCount = await prisma.conversation.count()
    const conversionCount = await prisma.conversion.count()

    // Récupérer 3 dernières conversations pour debug
    const lastConversations = await prisma.conversation.findMany({
      take: 3,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        customerPhone: true,
        role: true,
        content: true,
        createdAt: true,
      }
    })

    return NextResponse.json({
      status: 'ok',
      database: 'connected',
      counts: {
        conversations: conversationCount,
        conversions: conversionCount,
      },
      lastConversations,
      databaseUrl: process.env.DATABASE_URL?.substring(0, 30) + '...',
    })
  } catch (error: any) {
    return NextResponse.json({
      status: 'error',
      message: error.message,
      databaseUrl: process.env.DATABASE_URL?.substring(0, 30) + '...',
    }, { status: 500 })
  }
}
