import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// PATCH /api/clients-livres/[id] - Basculer le statut actif/inactif d'un client
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = parseInt(params.id, 10)
    if (Number.isNaN(id)) {
      return NextResponse.json({ error: 'ID invalide' }, { status: 400 })
    }

    const body = await request.json()
    const { isActive } = body

    if (typeof isActive !== 'boolean') {
      return NextResponse.json(
        { error: 'isActive (boolean) requis' },
        { status: 400 }
      )
    }

    // Récupérer le client de cette ligne, puis appliquer le statut à TOUTES
    // ses commandes (le statut actif/inactif est par CLIENT, pas par commande)
    const target = await prisma.conversion.findUnique({
      where: { id },
      select: { customerPhoneRaw: true }
    })

    if (!target) {
      return NextResponse.json({ error: 'Client introuvable' }, { status: 404 })
    }

    if (target.customerPhoneRaw) {
      await prisma.conversion.updateMany({
        where: { customerPhoneRaw: target.customerPhoneRaw },
        data: { isActive }
      })
    } else {
      await prisma.conversion.update({ where: { id }, data: { isActive } })
    }

    return NextResponse.json({ success: true, id, isActive })
  } catch (error) {
    console.error('Erreur PATCH clients-livres:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
