import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Désactiver le cache
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * DELETE /api/commandes/[id]
 * Supprimer un événement de conversion
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const commandeId = parseInt(params.id);

    if (isNaN(commandeId)) {
      return NextResponse.json(
        { error: 'ID invalide' },
        { status: 400 }
      );
    }

    // Vérifier que l'événement existe
    const conversion = await prisma.conversion.findUnique({
      where: { id: commandeId },
    });

    if (!conversion) {
      return NextResponse.json(
        { error: 'Événement introuvable' },
        { status: 404 }
      );
    }

    // Supprimer l'événement
    await prisma.conversion.delete({
      where: { id: commandeId },
    });

    return NextResponse.json({
      success: true,
      message: 'Événement supprimé avec succès',
    });
  } catch (error) {
    console.error('Erreur suppression événement:', error);
    return NextResponse.json(
      { error: 'Erreur serveur lors de la suppression' },
      { status: 500 }
    );
  }
}
