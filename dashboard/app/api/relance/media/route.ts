import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// POST /api/relance/media?phone=&type= - Transfère un fichier (PDF/vidéo) vers le backend
export async function POST(request: NextRequest) {
  try {
    const phone = request.nextUrl.searchParams.get('phone')
    const type = request.nextUrl.searchParams.get('type')
    if (!phone || !type) {
      return NextResponse.json({ error: 'phone et type requis' }, { status: 400 })
    }

    const mime = request.headers.get('content-type') || 'application/octet-stream'
    const filename = request.headers.get('x-filename') || 'fichier'
    const buf = Buffer.from(await request.arrayBuffer())

    if (buf.length === 0) {
      return NextResponse.json({ error: 'Fichier vide' }, { status: 400 })
    }

    const res = await fetch(
      `${BACKEND_URL}/api/relance/media?phone=${encodeURIComponent(phone)}&type=${encodeURIComponent(type)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': mime,
          'x-filename': filename,
          'x-api-key': process.env.INTERNAL_API_KEY || '',
        },
        body: buf,
      }
    )

    const data = await res.json()
    if (!res.ok) {
      return NextResponse.json({ error: data.error || 'Erreur envoi' }, { status: res.status })
    }
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API relance/media:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
