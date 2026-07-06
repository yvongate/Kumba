import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache pour cette route
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    // Agrégation côté base (au lieu de charger TOUS les messages en mémoire) :
    // - groupBy : nombre de messages par numéro
    // - DISTINCT ON : le dernier message de chaque numéro (1 ligne par numéro)
    const [groups, lasts, orderPhones] = await Promise.all([
      prisma.conversation.groupBy({
        by: ['customerPhone'],
        _count: { _all: true },
      }),
      prisma.$queryRaw<Array<{ customerPhone: string; content: string; createdAt: Date }>>`
        SELECT DISTINCT ON ("customerPhone") "customerPhone", content, "createdAt"
        FROM "Conversation"
        ORDER BY "customerPhone", "createdAt" DESC
      `,
      // Numéros ayant passé au moins une commande (pour marquer les convs "abouties")
      prisma.conversion.findMany({
        where: { eventName: 'InitiateCheckout', customerPhoneRaw: { not: null } },
        select: { customerPhoneRaw: true },
        distinct: ['customerPhoneRaw'],
      }),
    ])

    const countByPhone = new Map(groups.map((g) => [g.customerPhone, g._count._all]))
    const orderedSet = new Set(orderPhones.map((o) => o.customerPhoneRaw))

    const summaries = lasts
      .map((l) => ({
        customerPhone: l.customerPhone,
        lastMessage: l.content.slice(0, 50) + (l.content.length > 50 ? '...' : ''),
        lastMessageAt: new Date(l.createdAt).toISOString(),
        messageCount: countByPhone.get(l.customerPhone) || 0,
        hasOrder: orderedSet.has(l.customerPhone),
      }))
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())

    return NextResponse.json(summaries)
  } catch (error) {
    console.error('Erreur API conversations:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
