import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// GET /api/pdfs - Lister tous les PDFs
export async function GET() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pdfs`, {
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error(`Backend error: ${response.statusText}`)
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API pdfs:', error)
    return NextResponse.json(
      { error: 'Erreur lors du chargement des PDFs', pdfs: [] },
      { status: 500 }
    )
  }
}
