import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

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

    // Generer le CSV selon le format Meta Offline Conversions
    const headers = [
      'event_name',
      'event_time',
      'event_id',
      'phone',
      'fn',
      'ln',
      'ct',
      'country',
      'value',
      'currency',
      'content_type',
      'content_ids',
    ].join(',')

    const rows = conversions.map((conv) => {
      return [
        escapeCsvValue(conv.eventName),
        escapeCsvValue(conv.eventTime),
        escapeCsvValue(conv.eventId),
        escapeCsvValue(conv.customerPhoneHash),
        escapeCsvValue(conv.firstNameHash),
        escapeCsvValue(conv.lastNameHash),
        escapeCsvValue(conv.city?.toLowerCase()),
        escapeCsvValue(conv.country),
        escapeCsvValue(conv.orderValue),
        escapeCsvValue(conv.currency),
        escapeCsvValue(conv.contentType),
        escapeCsvValue(conv.contentId),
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
