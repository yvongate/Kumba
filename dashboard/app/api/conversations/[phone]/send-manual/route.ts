import { NextRequest, NextResponse } from 'next/server'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

// URL du backend Express (à ajuster selon ton déploiement)
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ phone: string }> }
) {
  try {
    const { phone } = await params
    const decodedPhone = decodeURIComponent(phone)
    const { message } = await request.json()

    if (!message || message.trim() === '') {
      return NextResponse.json(
        { error: 'Message requis' },
        { status: 400 }
      )
    }

    // Appeler le backend Express pour envoyer le message
    const response = await fetch(`${BACKEND_URL}/api/send-manual`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.INTERNAL_API_KEY || '',
      },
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
