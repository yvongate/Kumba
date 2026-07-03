import { NextRequest, NextResponse } from 'next/server'
import { backendFetch } from '@/lib/backend'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ phone: string }> }
) {
  try {
    const { phone } = await params
    let decodedPhone: string
    try {
      decodedPhone = decodeURIComponent(phone)
    } catch {
      return NextResponse.json({ error: 'Paramètre phone invalide' }, { status: 400 })
    }
    const { message } = await request.json()

    if (!message || message.trim() === '') {
      return NextResponse.json(
        { error: 'Message requis' },
        { status: 400 }
      )
    }

    // Appeler le backend Express pour envoyer le message
    const response = await backendFetch('/api/send-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: decodedPhone,
        message: message.trim(),
      }),
    })

    if (!response.ok) {
      throw new Error(`Backend error: ${response.statusText}`)
    }

    const data = await response.json()

    return NextResponse.json({
      success: true,
      message: 'Message envoyé avec succès',
    })
  } catch (error) {
    console.error('Erreur API send-manual:', error)
    return NextResponse.json(
      { error: 'Erreur lors de l\'envoi du message' },
      { status: 500 }
    )
  }
}
