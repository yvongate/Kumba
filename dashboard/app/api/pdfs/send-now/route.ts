import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// POST /api/pdfs/send-now - Déclencher l'envoi des PDFs
export async function POST() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pdfs/send-now`, {
      method: 'POST',
    })

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'Erreur envoi' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API send-now:', error)
    return NextResponse.json(
      { error: 'Erreur lors de l\'envoi' },
      { status: 500 }
    )
  }
}
