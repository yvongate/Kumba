import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    // Tester la connexion et compter les conversations
    const conversationCount = await prisma.conversation.count()
    const conversionCount = await prisma.conversion.count()

    // Compter par type
    const initiateCheckoutCount = await prisma.conversion.count({
      where: { eventName: 'InitiateCheckout' }
    })
    const purchaseCount = await prisma.conversion.count({
      where: { eventName: 'Purchase' }
    })

    // Récupérer toutes les conversions pour debug
    const allConversions = await prisma.conversion.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        eventName: true,
        customerName: true,
        orderValue: true,
        deliveryStatus: true,
        deliveredAt: true,
        createdAt: true,
      }
    })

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
        initiateCheckout: initiateCheckoutCount,
        purchase: purchaseCount,
      },
      allConversions,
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
