import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache pour cette route
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    // Liste limitée aux 500 plus récentes + stats calculées EN BASE
    // (évite de charger toute la table à chaque rafraîchissement)
    const [conversions, totalCommandes, totalPurchases, revenuAgg, nonExportees, annulees] =
      await Promise.all([
        prisma.conversion.findMany({ orderBy: { createdAt: 'desc' }, take: 500 }),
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
    const commandes = conversions.map((conv) => ({
      id: conv.id,
      eventName: conv.eventName,
      customerPhone: conv.customerPhoneRaw || 'N/A',
      customerName: conv.customerName || 'N/A',
      city: conv.city || 'N/A',
      deliveryAddress: conv.deliveryAddress || 'N/A',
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
