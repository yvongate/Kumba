import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// POST /api/pdfs/upload - Uploader un PDF
export async function POST(request: NextRequest) {
  try {
    const filename = request.headers.get('x-filename')

    if (!filename) {
      return NextResponse.json(
        { error: 'Nom de fichier requis (header x-filename)' },
        { status: 400 }
      )
    }

    // Lire le body comme ArrayBuffer
    const body = await request.arrayBuffer()

    // Transférer au backend
    const response = await fetch(`${BACKEND_URL}/api/pdfs/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/pdf',
        'x-filename': filename,
      },
      body: Buffer.from(body),
    })

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'Erreur upload' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API upload:', error)
    return NextResponse.json(
      { error: 'Erreur lors de l\'upload' },
      { status: 500 }
    )
  }
}
