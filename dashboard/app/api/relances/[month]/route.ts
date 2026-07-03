import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Désactiver le cache
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * GET /api/relances/[month]
 * Liste des clients ayant acheté pendant un mois donné
 * Format month: "2024-01"
 */
export async function GET(
  request: Request,
  { params }: { params: { month: string } }
) {
  try {
    const { month } = params;

    // Parser le mois (format: "2024-01")
    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr);
    const monthNum = parseInt(monthStr);

    if (isNaN(year) || isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      return NextResponse.json(
        { error: 'Format de mois invalide. Utilisez YYYY-MM' },
        { status: 400 }
      );
    }

    // Calculer les dates de début et fin du mois en UTC (les timestamps
    // Prisma sont en UTC ; des bornes locales décaleraient les bordures de mois)
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1));
    const endDate = new Date(Date.UTC(year, monthNum, 1));

    // Récupérer les purchases du mois
    const purchases = await prisma.conversion.findMany({
      where: {
        eventName: 'Purchase',
        createdAt: {
          gte: startDate,
          lt: endDate,
        },
      },
      select: {
        id: true,
        customerPhoneRaw: true,
        customerName: true,
        deliveryAddress: true,
        deliveryPhone: true,
        orderValue: true,
        orderQuantity: true,
        city: true,
        createdAt: true,
        followUpSentAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Formater les données pour le frontend
    const clients = purchases.map(p => ({
      id: p.id,
      phone: p.customerPhoneRaw || 'N/A',
      name: p.customerName || 'N/A',
      address: p.deliveryAddress || 'N/A',
      deliveryPhone: p.deliveryPhone || p.customerPhoneRaw || 'N/A',
      orderValue: p.orderValue,
      orderQuantity: p.orderQuantity,
      city: p.city || 'N/A',
      purchaseDate: p.createdAt,
      followUpSentAt: p.followUpSentAt,
      isRelanced: !!p.followUpSentAt,
    }));

    // Stats du mois
    const stats = {
      totalClients: clients.length,
      relancedClients: clients.filter(c => c.isRelanced).length,
      totalValue: clients.reduce((sum, c) => sum + c.orderValue, 0),
      totalQuantity: clients.reduce((sum, c) => sum + c.orderQuantity, 0),
    };

    return NextResponse.json({
      month: month,
      stats,
      clients,
    });
  } catch (error) {
    console.error('Erreur API relances/[month]:', error);
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    );
  }
}
