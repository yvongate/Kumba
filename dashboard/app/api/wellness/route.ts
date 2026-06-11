import { NextResponse } from 'next/server'

const BACKEND_URL = process.env.BACKEND_URL || 'https://agent-baobab-backend.onrender.com'

export const dynamic = 'force-dynamic'

// GET /api/wellness - Obtenir les stats wellness
export async function GET() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/wellness/stats`, {
      cache: 'no-store',
    })

    if (!res.ok) {
      throw new Error('Erreur backend')
    }

    const data = await res.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API wellness stats:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}

// POST /api/wellness - Declencher les wellness checks manuellement
export async function POST() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/wellness/send-now`, {
      method: 'POST',
      cache: 'no-store',
    })

    if (!res.ok) {
      throw new Error('Erreur backend')
    }

    const data = await res.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API wellness send:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
