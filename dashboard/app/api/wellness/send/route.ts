import { NextRequest, NextResponse } from 'next/server'

const BACKEND_URL = process.env.BACKEND_URL || 'https://agent-baobab-backend.onrender.com'

export const dynamic = 'force-dynamic'

// POST /api/wellness/send - Envoyer un wellness check a un client
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { phone } = body

    if (!phone) {
      return NextResponse.json(
        { error: 'Phone requis' },
        { status: 400 }
      )
    }

    const res = await fetch(`${BACKEND_URL}/api/wellness/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
      cache: 'no-store',
    })

    if (!res.ok) {
      const error = await res.json()
      throw new Error(error.error || 'Erreur backend')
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
