import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// GET /api/relance?phone=... - Historique des relances par type
export async function GET(request: NextRequest) {
  try {
    const phone = request.nextUrl.searchParams.get('phone')
    if (!phone) {
      return NextResponse.json({ error: 'phone requis' }, { status: 400 })
    }

    const res = await fetch(
      `${BACKEND_URL}/api/relance/history?phone=${encodeURIComponent(phone)}`,
      { cache: 'no-store', headers: { 'x-api-key': process.env.INTERNAL_API_KEY || '' } }
    )

    if (!res.ok) throw new Error('Erreur backend')
    const data = await res.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API relance (GET):', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

// POST /api/relance - Envoyer une relance { phone, type, mediaUrl? }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { phone, type, mediaUrl } = body

    if (!phone || !type) {
      return NextResponse.json({ error: 'phone et type requis' }, { status: 400 })
    }

    const res = await fetch(`${BACKEND_URL}/api/relance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.INTERNAL_API_KEY || '',
      },
      body: JSON.stringify({ phone, type, mediaUrl: mediaUrl || null }),
    })

    const data = await res.json()
    if (!res.ok) {
      return NextResponse.json({ error: data.error || 'Erreur envoi' }, { status: res.status })
    }
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API relance (POST):', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
