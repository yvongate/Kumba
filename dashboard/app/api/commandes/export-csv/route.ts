import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * Echapper une valeur pour le format CSV
 * Protege contre l'injection CSV et les caracteres speciaux
 */
function escapeCsvValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  // Si contient virgule, guillemet, saut de ligne ou commence par =, +, -, @ (injection)
  if (str.includes(',') || str.includes('"') || str.includes('\n') || /^[=+\-@]/.test(str)) {
    // Echapper les guillemets et entourer de guillemets
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Formater le numero de telephone au format E.164 sans le +
 * Meta requiert ce format pour l'upload manuel: 2250701234567
 */
function formatPhoneForMeta(phone: string | null): string {
  if (!phone) return ''
  // Enlever le + au debut, espaces, tirets, parentheses
  return phone.replace(/^\+/, '').replace(/[\s\-\(\)]/g, '')
}

/**
 * Convertir timestamp Unix en format ISO 8601 pour Meta
 */
function formatEventTime(unixTimestamp: number): string {
  return new Date(unixTimestamp * 1000).toISOString()
}

export async function GET() {
  try {
    // Recuperer toutes les conversions non exportees
    const conversions = await prisma.conversion.findMany({
      where: {
        exportedAt: null,
      },
      orderBy: {
        createdAt: 'asc',
      },
    })

    if (conversions.length === 0) {
      return NextResponse.json(
        { error: 'Aucune commande a exporter' },
        { status: 404 }
      )
    }

    // Generer le CSV selon le format Meta Offline Conversions (upload manuel)
    // Pour l'upload manuel, Meta hash les donnees automatiquement
    // Le telephone seul suffit pour un bon matching (~60-70%)
    const headers = [
      'event_name',
      'event_time',
      'order_id',
      'phone',
      'ct',
      'country',
      'value',
      'currency',
    ].join(',')

    const rows = conversions.map((conv) => {
      return [
        escapeCsvValue(conv.eventName),
        escapeCsvValue(formatEventTime(conv.eventTime)),
        escapeCsvValue(conv.eventId), // Utilise comme order_id pour eviter doublons
        escapeCsvValue(formatPhoneForMeta(conv.customerPhoneRaw)),
        escapeCsvValue(conv.city?.toLowerCase()),
        escapeCsvValue(conv.country),
        escapeCsvValue(conv.orderValue),
        escapeCsvValue(conv.currency),
      ].join(',')
    })

    const csv = [headers, ...rows].join('\n')

    // Marquer comme exportees
    const ids = conversions.map((c) => c.id)
    await prisma.conversion.updateMany({
      where: { id: { in: ids } },
      data: { exportedAt: new Date() },
    })

    // Retourner le CSV en fichier telechargeagle
    const date = new Date().toISOString().split('T')[0]
    const filename = `conversions-export-${date}.csv`

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('Erreur export CSV:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
