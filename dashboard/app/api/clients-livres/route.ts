import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// GET /api/clients-livres?status=active|inactive|all - Clients livrés avec conversations
export async function GET(request: NextRequest) {
  try {
    // Filtre actif/inactif (défaut: actifs uniquement)
    const status = request.nextUrl.searchParams.get('status') || 'active'
    // eventName 'InitiateCheckout' : 1 seule ligne par commande (la livraison crée
    // aussi un Purchase 'delivered' qu'on ne veut PAS compter en double ici)
    const where: { deliveryStatus: string; eventName: string; isActive?: boolean } = {
      deliveryStatus: 'delivered',
      eventName: 'InitiateCheckout'
    }
    if (status === 'active') where.isActive = true
    else if (status === 'inactive') where.isActive = false
    // status === 'all' → pas de filtre isActive

    // Récupérer les conversions livrées
    const deliveredOrders = await prisma.conversion.findMany({
      where,
      orderBy: {
        deliveredAt: 'desc'
      },
      select: {
        id: true,
        customerPhoneRaw: true,
        customerName: true,
        deliveryAddress: true,
        orderValue: true,
        orderQuantity: true,
        deliveredAt: true,
        isActive: true,
        createdAt: true
      }
    })

    // Pour chaque client livré, récupérer le résumé de conversation
    const clientsWithConversations = await Promise.all(
      deliveredOrders.map(async (order) => {
        const phone = order.customerPhoneRaw || ''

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

    // Dé-doublonnage par client (un client peut avoir plusieurs commandes livrées) :
    // on garde la plus récente (déjà trié par deliveredAt desc) → 1 ligne par client.
    const seen = new Set<string>()
    const uniqueClients = clientsWithConversations.filter((c) => {
      if (!c.phone || seen.has(c.phone)) return false
      seen.add(c.phone)
      return true
    })

    return NextResponse.json(uniqueClients)
  } catch (error) {
    console.error('Erreur API clients-livres:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
