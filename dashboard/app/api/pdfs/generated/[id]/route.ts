import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'

// GET /api/pdfs/generated/:id - Obtenir un PDF
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const response = await fetch(`${BACKEND_URL}/api/pdfs/generated/${id}`)

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'PDF non trouvé' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API get PDF:', error)
    return NextResponse.json(
      { error: 'Erreur de connexion au backend' },
      { status: 500 }
    )
  }
}

// DELETE /api/pdfs/generated/:id - Supprimer un PDF
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const response = await fetch(`${BACKEND_URL}/api/pdfs/generated/${id}`, {
      method: 'DELETE',
    })

    if (!response.ok) {
      const error = await response.json()
      return NextResponse.json(
        { error: error.error || 'Erreur suppression' },
        { status: response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Erreur API delete PDF:', error)
    return NextResponse.json(
      { error: 'Erreur de connexion au backend' },
      { status: 500 }
    )
  }
}
