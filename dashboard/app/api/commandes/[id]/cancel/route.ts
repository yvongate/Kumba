import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// POST /api/commandes/[id]/cancel - Marquer une commande refusée/annulée (fuite COD)
// Body optionnel { restore: true } pour réactiver (retour en attente) après erreur de clic
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const conversionId = parseInt(params.id)
    if (isNaN(conversionId) || conversionId <= 0) {
      return NextResponse.json({ error: 'ID de commande invalide' }, { status: 400 })
    }

    let restore = false
    try {
      const body = await request.json()
      restore = body?.restore === true
    } catch {
      // pas de body → annulation simple
    }

    const target = await prisma.conversion.findUnique({ where: { id: conversionId } })
    if (!target) {
      return NextResponse.json({ error: 'Commande introuvable' }, { status: 404 })
    }
    if (target.eventName !== 'InitiateCheckout') {
      return NextResponse.json(
        { error: "Cette ligne n'est pas une commande (InitiateCheckout)" },
        { status: 400 }
      )
    }

    if (restore) {
      // Réactiver : uniquement depuis l'état annulé (garde atomique)
      const updated = await prisma.conversion.updateMany({
        where: { id: conversionId, deliveryStatus: 'cancelled' },
        data: { deliveryStatus: 'pending' },
      })
      if (updated.count === 0) {
        return NextResponse.json(
          { error: "Cette commande n'est pas annulée" },
          { status: 400 }
        )
      }
      return NextResponse.json({ success: true, deliveryStatus: 'pending' })
    }

    // Annuler : impossible sur une commande déjà livrée (garde atomique)
    const updated = await prisma.conversion.updateMany({
      where: {
        id: conversionId,
        deliveryStatus: { notIn: ['delivered', 'cancelled'] },
      },
      data: { deliveryStatus: 'cancelled' },
    })
    if (updated.count === 0) {
      return NextResponse.json(
        { error: 'Commande déjà livrée ou déjà annulée' },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true, deliveryStatus: 'cancelled' })
  } catch (error) {
    console.error('Erreur annulation commande:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
