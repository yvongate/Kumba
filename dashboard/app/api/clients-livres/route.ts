import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// GET /api/clients-livres?status=active|inactive|all - Clients livrés avec conversations
export async function GET(request: NextRequest) {
  try {
    // Filtre actif/inactif (défaut: actifs uniquement)
    const status = request.nextUrl.searchParams.get('status') || 'active'
    // Liste blanche : une valeur inconnue renverrait silencieusement TOUS les
    // clients (inactifs compris), ce que le défaut "active" est censé cacher
    if (!['active', 'inactive', 'all'].includes(status)) {
      return NextResponse.json({ error: 'status invalide (active|inactive|all)' }, { status: 400 })
    }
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

    // Résumés de conversation en 2 requêtes groupées (au lieu de 2 PAR client) :
    // - groupBy : nombre de messages par numéro
    // - DISTINCT ON : dernier message de chaque numéro
    const phones = Array.from(
      new Set(deliveredOrders.map((o) => o.customerPhoneRaw).filter((p): p is string => !!p))
    )

    let groups: Array<{ customerPhone: string; _count: { _all: number } }> = []
    let lasts: Array<{ customerPhone: string; content: string; createdAt: Date }> = []
    if (phones.length > 0) {
      ;[groups, lasts] = await Promise.all([
        prisma.conversation.groupBy({
          by: ['customerPhone'],
          where: { customerPhone: { in: phones } },
          _count: { _all: true },
        }),
        prisma.$queryRaw<Array<{ customerPhone: string; content: string; createdAt: Date }>>`
          SELECT DISTINCT ON ("customerPhone") "customerPhone", content, "createdAt"
          FROM "Conversation"
          WHERE "customerPhone" IN (${Prisma.join(phones)})
          ORDER BY "customerPhone", "createdAt" DESC
        `,
      ])
    }

    const countByPhone = new Map(groups.map((g) => [g.customerPhone, g._count._all]))
    const lastByPhone = new Map(lasts.map((l) => [l.customerPhone, l]))

    const clientsWithConversations = deliveredOrders.map((order) => {
      const phone = order.customerPhoneRaw || ''
      const last = lastByPhone.get(phone)
      return {
        ...order,
        phone,
        lastMessage: last?.content || '',
        lastMessageAt: last ? new Date(last.createdAt).toISOString() : order.deliveredAt,
        messageCount: countByPhone.get(phone) || 0,
      }
    })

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
