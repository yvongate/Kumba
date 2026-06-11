import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// GET /api/pdfs/generated/:id/preview - Prévisualiser le HTML d'un PDF
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const response = await fetch(`${BACKEND_URL}/api/pdfs/generated/${id}/preview`)

    if (!response.ok) {
      return new NextResponse('PDF non trouvé', { status: 404 })
    }

    const html = await response.text()

    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    })
  } catch (error) {
    console.error('Erreur API preview:', error)
    return new NextResponse('Erreur serveur', { status: 500 })
  }
}
