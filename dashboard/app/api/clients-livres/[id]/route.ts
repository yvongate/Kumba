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

    const updated = await prisma.conversion.update({
      where: { id },
      data: { isActive },
      select: { id: true, isActive: true }
    })

    return NextResponse.json({ success: true, ...updated })
  } catch (error) {
    console.error('Erreur PATCH clients-livres:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
