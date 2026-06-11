import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// GET /api/pdfs/calendar - Obtenir le calendrier des PDFs validés
export async function GET() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pdfs/calendar`)

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'Erreur serveur' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API calendar:', error)
    return NextResponse.json(
      { error: 'Erreur de connexion au backend' },
      { status: 500 }
    )
  }
}
