import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// POST /api/pdfs/ideas/regenerate - Régénérer de nouvelles idées avec Claude
export async function POST() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pdfs/ideas/regenerate`, {
      method: 'POST',
    })

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'Erreur régénération' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API regenerate:', error)
    return NextResponse.json(
      { error: 'Erreur de connexion au backend' },
      { status: 500 }
    )
  }
}
