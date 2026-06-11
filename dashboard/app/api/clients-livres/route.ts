import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// GET /api/clients-livres - Obtenir les clients livrés avec leurs conversations
export async function GET() {
  try {
    // Récupérer les conversions livrées
    const deliveredOrders = await prisma.conversion.findMany({
      where: {
        deliveryStatus: 'delivered'
      },
      orderBy: {
        deliveredAt: 'desc'
      },
      select: {
        id: true,
        customerPhone: true,
        customerPhoneRaw: true,
        customerName: true,
        deliveryAddress: true,
        orderValue: true,
        orderQuantity: true,
        deliveredAt: true,
        createdAt: true
      }
    })

    // Pour chaque client livré, récupérer le résumé de conversation
    const clientsWithConversations = await Promise.all(
      deliveredOrders.map(async (order) => {
        const phone = order.customerPhoneRaw || order.customerPhone

        // Récupérer le dernier message et le compte
        const messages = await prisma.conversation.findMany({
          where: { customerPhone: phone },
          orderBy: { createdAt: 'desc' },
          take: 1
        })

        const messageCount = await prisma.conversation.count({
          where: { customerPhone: phone }
        })

        return {
          ...order,
          phone: phone,
          lastMessage: messages[0]?.content || '',
          lastMessageAt: messages[0]?.createdAt || order.deliveredAt,
          messageCount
        }
      })
    )

    return NextResponse.json(clientsWithConversations)
  } catch (error) {
    console.error('Erreur API clients-livres:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
