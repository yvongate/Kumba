import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { Prisma } from '@prisma/client'

// Désactiver le cache pour cette route
export const dynamic = 'force-dynamic'
export const revalidate = 0

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_PAGE_SIZE = 50

// GET /api/commandes?date=YYYY-MM-DD&page=1&pageSize=50
export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams

    // Filtre par jour (optionnel). Côte d'Ivoire = UTC → le jour local == jour UTC.
    const dateParam = sp.get('date')
    const validDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : null

    // Pagination (bornée pour éviter les abus)
    const page = Math.max(1, Number(sp.get('page')) || 1)
    const pageSize = Math.min(200, Math.max(1, Number(sp.get('pageSize')) || DEFAULT_PAGE_SIZE))

    // where de la LISTE (filtrée par jour si demandé)
    const listWhere: Prisma.ConversionWhereInput = {}
    if (validDate) {
      const start = new Date(`${validDate}T00:00:00.000Z`)
      const end = new Date(start.getTime() + DAY_MS)
      listWhere.createdAt = { gte: start, lt: end }
    }

    // Stats GLOBALES (toute la base) — inchangées, indépendantes du filtre/pagination
    const [
      pageItems,
      listTotal,
      totalCommandes,
      totalPurchases,
      revenuAgg,
      nonExportees,
      annulees,
    ] = await Promise.all([
      prisma.conversion.findMany({
        where: listWhere,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.conversion.count({ where: listWhere }),
      prisma.conversion.count({ where: { eventName: 'InitiateCheckout' } }),
      prisma.conversion.count({ where: { eventName: 'Purchase' } }),
      prisma.conversion.aggregate({
        where: { eventName: 'Purchase' },
        _sum: { orderValue: true },
      }),
      prisma.conversion.count({ where: { exportedAt: null } }),
      // Fuite COD : commandes refusées/annulées à la livraison
      prisma.conversion.count({
        where: { eventName: 'InitiateCheckout', deliveryStatus: 'cancelled' },
      }),
    ])

    // Transformer pour l'affichage
    const commandes = pageItems.map((conv) => ({
      id: conv.id,
      eventName: conv.eventName,
      customerPhone: conv.customerPhoneRaw || 'N/A',
      customerName: conv.customerName || 'N/A',
      city: conv.city || 'N/A',
      deliveryAddress: conv.deliveryAddress || 'N/A',
      deliveryZone: conv.deliveryZone || null,
      deliveryFee: conv.deliveryFee,
      orderValue: conv.orderValue,
      orderQuantity: conv.orderQuantity,
      currency: conv.currency,
      deliveryStatus: conv.deliveryStatus || 'pending',
      exportedAt: conv.exportedAt?.toISOString() || null,
      sentToCapiAt: conv.sentToCapiAt?.toISOString() || null,
      createdAt: conv.createdAt.toISOString(),
    }))

    return NextResponse.json({
      commandes,
      // Pagination de la liste (éventuellement filtrée par jour)
      pagination: {
        page,
        pageSize,
        total: listTotal,
        totalPages: Math.max(1, Math.ceil(listTotal / pageSize)),
      },
      date: validDate,
      stats: {
        totalCommandes,
        totalPurchases,
        totalRevenu: revenuAgg._sum.orderValue || 0,
        commandesNonExportees: nonExportees,
        commandesAnnulees: annulees,
      },
    })
  } catch (error) {
    console.error('Erreur API commandes:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
