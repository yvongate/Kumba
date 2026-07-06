import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const DAY_MS = 24 * 60 * 60 * 1000

// Objectif de CA mensuel minimum (FCFA). Surchargeable via variable d'env.
const MONTHLY_GOAL = Number(process.env.MONTHLY_REVENUE_GOAL) || 200000

function pctDelta(cur: number, prev: number): number {
  if (prev === 0) return cur > 0 ? 100 : 0
  return Math.round(((cur - prev) / prev) * 100)
}

// Clé jour locale YYYY-MM-DD
function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// GET /api/stats?period=7|30|90|all
export async function GET(request: NextRequest) {
  try {
    const periodParam = request.nextUrl.searchParams.get('period') || '30'
    const periodDays = periodParam === 'all' ? null : Math.max(1, Number(periodParam) || 30)

    const now = new Date()
    const since = periodDays ? new Date(now.getTime() - periodDays * DAY_MS) : null
    const prevSince = periodDays ? new Date(now.getTime() - 2 * periodDays * DAY_MS) : null

    // 1) Commandes de la fenêtre analysée (1 ligne par commande = InitiateCheckout).
    // Borné par la période (courante + précédente) pour ne pas charger toute la
    // table à chaque refresh ; « Tout » reste volontairement non borné.
    const orders = await prisma.conversion.findMany({
      where: {
        eventName: 'InitiateCheckout',
        ...(prevSince
          ? { OR: [{ createdAt: { gte: prevSince } }, { deliveredAt: { gte: prevSince } }] }
          : {}),
      },
      select: {
        orderValue: true,
        orderQuantity: true,
        deliveryStatus: true,
        deliveredAt: true,
        createdAt: true,
        customerName: true,
        customerPhoneRaw: true,
        isActive: true,
      },
    })

    const inCur = (d: Date | null) => !!d && (!since || d >= since)
    const inPrev = (d: Date | null) =>
      !!d && !!since && !!prevSince && d >= prevSince && d < since

    // Commandes reçues (par createdAt)
    const ordersCur = orders.filter((o) => inCur(o.createdAt))
    const ordersPrev = orders.filter((o) => inPrev(o.createdAt))

    // Livrées + CA réalisé (par deliveredAt, paiement à la livraison)
    const isDelivered = (o: (typeof orders)[number]) =>
      o.deliveryStatus === 'delivered' && o.deliveredAt
    const deliveredCur = orders.filter((o) => isDelivered(o) && inCur(o.deliveredAt))
    const deliveredPrev = orders.filter((o) => isDelivered(o) && inPrev(o.deliveredAt))

    const sum = (arr: typeof orders) => arr.reduce((t, o) => t + (o.orderValue || 0), 0)
    const revenueCur = sum(deliveredCur)
    const revenuePrev = sum(deliveredPrev)

    // 2) Conversations uniques (personnes qui ont écrit) = haut du funnel
    const [convCurRows, convPrevRows] = await Promise.all([
      prisma.conversation.findMany({
        where: { role: 'user', ...(since ? { createdAt: { gte: since } } : {}) },
        select: { customerPhone: true },
        distinct: ['customerPhone'],
      }),
      since && prevSince
        ? prisma.conversation.findMany({
            where: { role: 'user', createdAt: { gte: prevSince, lt: since } },
            select: { customerPhone: true },
            distinct: ['customerPhone'],
          })
        : Promise.resolve([]),
    ])
    const conversationsCur = convCurRows.length
    const conversationsPrev = convPrevRows.length

    // 3) Clients actifs (état courant, toutes périodes confondues) — requête
    // dédiée car `orders` est désormais borné à la fenêtre analysée
    const activeRows = await prisma.conversion.findMany({
      where: {
        eventName: 'InitiateCheckout',
        deliveryStatus: 'delivered',
        isActive: true,
        customerPhoneRaw: { not: null },
      },
      select: { customerPhoneRaw: true },
      distinct: ['customerPhoneRaw'],
    })
    const activePhones = new Set(activeRows.map((r) => r.customerPhoneRaw))

    const convRateCur = conversationsCur > 0 ? (ordersCur.length / conversationsCur) * 100 : 0
    const convRatePrev = conversationsPrev > 0 ? (ordersPrev.length / conversationsPrev) * 100 : 0

    // 3b) Objectif du MOIS calendaire courant (indépendant du sélecteur de
    // période) : CA réalisé (commandes livrées) depuis le 1er du mois.
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthDelivered = await prisma.conversion.findMany({
      where: {
        eventName: 'InitiateCheckout',
        deliveryStatus: 'delivered',
        deliveredAt: { gte: startOfMonth },
      },
      select: { orderValue: true },
    })
    const monthRevenue = monthDelivered.reduce((t, o) => t + (o.orderValue || 0), 0)

    // 4) Série temporelle pour le graphique
    const chartDays = periodDays ?? 90
    const series: Array<{ date: string; revenue: number; orders: number }> = []
    const byDayRevenue = new Map<string, number>()
    const byDayOrders = new Map<string, number>()
    for (const o of orders) {
      if (isDelivered(o) && o.deliveredAt) {
        const k = dayKey(o.deliveredAt)
        byDayRevenue.set(k, (byDayRevenue.get(k) || 0) + (o.orderValue || 0))
      }
      if (o.createdAt) {
        const k = dayKey(o.createdAt)
        byDayOrders.set(k, (byDayOrders.get(k) || 0) + 1)
      }
    }
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * DAY_MS)
      const k = dayKey(d)
      series.push({ date: k, revenue: byDayRevenue.get(k) || 0, orders: byDayOrders.get(k) || 0 })
    }

    // 5) Activité récente
    const events: Array<{ kind: 'delivered' | 'order'; name: string; value: number; at: Date }> = []
    for (const o of orders) {
      const name = o.customerName || o.customerPhoneRaw || 'Client'
      if (isDelivered(o) && o.deliveredAt) {
        events.push({ kind: 'delivered', name, value: o.orderValue || 0, at: o.deliveredAt })
      }
      if (o.createdAt) {
        events.push({ kind: 'order', name, value: o.orderValue || 0, at: o.createdAt })
      }
    }
    events.sort((a, b) => b.at.getTime() - a.at.getTime())
    const recent = events.slice(0, 8).map((e) => ({ ...e, at: e.at.toISOString() }))

    return NextResponse.json({
      period: periodParam,
      kpis: {
        revenue: { value: revenueCur, prev: revenuePrev, deltaPct: pctDelta(revenueCur, revenuePrev) },
        orders: {
          value: ordersCur.length,
          prev: ordersPrev.length,
          deltaPct: pctDelta(ordersCur.length, ordersPrev.length),
        },
        delivered: {
          value: deliveredCur.length,
          prev: deliveredPrev.length,
          deltaPct: pctDelta(deliveredCur.length, deliveredPrev.length),
        },
        conversations: {
          value: conversationsCur,
          prev: conversationsPrev,
          deltaPct: pctDelta(conversationsCur, conversationsPrev),
        },
        conversionRate: {
          value: Math.round(convRateCur * 10) / 10,
          prev: Math.round(convRatePrev * 10) / 10,
          deltaPct: pctDelta(convRateCur, convRatePrev),
        },
        avgBasket: {
          value: deliveredCur.length > 0 ? Math.round(revenueCur / deliveredCur.length) : 0,
        },
        activeClients: { value: activePhones.size },
      },
      monthGoal: {
        goal: MONTHLY_GOAL,
        revenue: monthRevenue,
        reached: monthRevenue >= MONTHLY_GOAL,
        pct: MONTHLY_GOAL > 0 ? Math.round((monthRevenue / MONTHLY_GOAL) * 100) : 0,
        month: startOfMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
      },
      funnel: {
        conversations: conversationsCur,
        orders: ordersCur.length,
        delivered: deliveredCur.length,
        // Fuite COD : commandes de la période refusées/annulées à la livraison
        cancelled: ordersCur.filter((o) => o.deliveryStatus === 'cancelled').length,
      },
      series,
      recent,
    })
  } catch (error) {
    console.error('Erreur API stats:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
