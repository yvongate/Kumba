import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Désactiver le cache
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * GET /api/relances
 * Liste des mois avec des purchases, groupés par mois
 */
export async function GET() {
  try {
    // Récupérer tous les purchases
    const purchases = await prisma.conversion.findMany({
      where: {
        eventName: 'Purchase',
      },
      select: {
        id: true,
        createdAt: true,
        followUpSentAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Grouper par mois
    const monthsMap = new Map<string, {
      month: string;
      year: number;
      monthNum: number;
      totalClients: number;
      relancedClients: number;
      oldestDate: Date;
    }>();

    for (const purchase of purchases) {
      // Getters UTC : cohérent avec les bornes UTC de /api/relances/[month]
      const date = new Date(purchase.createdAt);
      const year = date.getUTCFullYear();
      const monthNum = date.getUTCMonth() + 1;
      const key = `${year}-${monthNum.toString().padStart(2, '0')}`;

      const monthNames = [
        'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
        'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
      ];

      if (!monthsMap.has(key)) {
        monthsMap.set(key, {
          month: monthNames[monthNum - 1],
          year,
          monthNum,
          totalClients: 0,
          relancedClients: 0,
          oldestDate: date,
        });
      }

      const monthData = monthsMap.get(key)!;
      monthData.totalClients++;
      if (purchase.followUpSentAt) {
        monthData.relancedClients++;
      }
      if (date < monthData.oldestDate) {
        monthData.oldestDate = date;
      }
    }

    // Convertir en array et trier par date (plus récent en premier)
    const months = Array.from(monthsMap.entries())
      .map(([key, data]) => ({
        key,
        ...data,
        daysSinceOldest: Math.floor((Date.now() - data.oldestDate.getTime()) / (1000 * 60 * 60 * 24)),
      }))
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        return b.monthNum - a.monthNum;
      });

    return NextResponse.json(months);
  } catch (error) {
    console.error('Erreur API relances:', error);
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    );
  }
}
