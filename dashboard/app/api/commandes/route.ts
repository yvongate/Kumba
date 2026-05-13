import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache pour cette route
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    // Recuperer toutes les conversions (commandes)
    const conversions = await prisma.conversion.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    })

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

    return NextResponse.json(commandes)
  } catch (error) {
    console.error('Erreur API commandes:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
