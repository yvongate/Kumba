import { NextRequest, NextResponse } from 'next/server';

// Désactiver le cache
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';

/**
 * POST /api/relances/send
 * Envoyer une relance a un ou plusieurs clients
 * Body: { clients: [{phone, conversionId}] } ou { phone, conversionId } pour un seul
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Mode bulk ou individuel
    if (body.clients && Array.isArray(body.clients)) {
      // Mode bulk - plusieurs clients
      const response = await fetch(`${BACKEND_URL}/api/follow-up/bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.INTERNAL_API_KEY || '',
        },
        body: JSON.stringify({ clients: body.clients }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erreur backend');
      }

      const data = await response.json();
      return NextResponse.json(data);

    } else if (body.phone && body.conversionId) {
      // Mode individuel - un seul client
      const response = await fetch(`${BACKEND_URL}/api/follow-up`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.INTERNAL_API_KEY || '',
        },
        body: JSON.stringify({
          phone: body.phone,
          conversionId: body.conversionId,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erreur backend');
      }

      const data = await response.json();
      return NextResponse.json(data);

    } else {
      return NextResponse.json(
        { error: 'Parametres invalides. Fournir {phone, conversionId} ou {clients: [...]}' },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Erreur API relances/send:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erreur serveur' },
      { status: 500 }
    );
  }
}
