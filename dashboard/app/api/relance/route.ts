import { NextRequest, NextResponse } from 'next/server'
import { backendFetch } from '@/lib/backend'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// GET /api/relance?phone=... - Historique des relances par type
export async function GET(request: NextRequest) {
  try {
    const phone = request.nextUrl.searchParams.get('phone')
    if (!phone) {
      return NextResponse.json({ error: 'phone requis' }, { status: 400 })
    }

    const res = await backendFetch(
      `/api/relance/history?phone=${encodeURIComponent(phone)}`,
      { cache: 'no-store' }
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

    const res = await backendFetch('/api/relance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
