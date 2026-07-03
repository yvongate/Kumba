import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * GET /api/conversations/[phone]/ai-toggle
 * Récupérer le statut IA pour une conversation
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { phone: string } }
) {
  try {
    let phone: string
    try {
      phone = decodeURIComponent(params.phone)
    } catch {
      return NextResponse.json({ error: 'Paramètre phone invalide' }, { status: 400 })
    }

    const settings = await prisma.conversationSettings.findUnique({
      where: { customerPhone: phone },
    })

    return NextResponse.json({
      aiEnabled: settings?.aiEnabled ?? true, // true par défaut
    })
  } catch (error) {
    console.error('Erreur GET ai-toggle:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

/**
 * POST /api/conversations/[phone]/ai-toggle
 * Activer/désactiver l'IA pour une conversation
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { phone: string } }
) {
  try {
    let phone: string
    try {
      phone = decodeURIComponent(params.phone)
    } catch {
      return NextResponse.json({ error: 'Paramètre phone invalide' }, { status: 400 })
    }
    const body = await request.json()
    const { aiEnabled } = body

    if (typeof aiEnabled !== 'boolean') {
      return NextResponse.json(
        { error: 'aiEnabled doit être un booléen' },
        { status: 400 }
      )
    }

    // Upsert: créer ou mettre à jour
    const settings = await prisma.conversationSettings.upsert({
      where: { customerPhone: phone },
      update: { aiEnabled },
      create: { customerPhone: phone, aiEnabled },
    })

    console.log(`🤖 IA ${aiEnabled ? 'activée' : 'désactivée'} pour ${phone.slice(-4)}`)

    return NextResponse.json({
      success: true,
      aiEnabled: settings.aiEnabled,
    })
  } catch (error) {
    console.error('Erreur POST ai-toggle:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
