import { NextRequest, NextResponse } from 'next/server'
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
  let cleaned = phone.replace(/^\+/, '').replace(/[\s\-\(\)]/g, '')

  // Si le numero ne commence pas par 225 (code CI), l'ajouter
  // Les numeros locaux commencent par 01, 05, 07 etc.
  if (!cleaned.startsWith('225') && cleaned.length <= 10) {
    cleaned = '225' + cleaned
  }

  return cleaned
}

/**
 * Extraire le prenom du nom complet
 * "Marie Koné" -> "marie"
 * "Jean-Pierre Brou" -> "jean-pierre"
 */
function extractFirstName(fullName: string | null): string {
  if (!fullName) return ''
  // Prendre le premier mot, mettre en minuscule
  const firstName = fullName.trim().split(/\s+/)[0]
  return firstName.toLowerCase()
}

/**
 * Convertir timestamp Unix en format ISO 8601 pour Meta
 */
function formatEventTime(unixTimestamp: number): string {
  return new Date(unixTimestamp * 1000).toISOString()
}

// POST (et non GET) : l'export MODIFIE l'etat (marque exportedAt) — un GET
// n'est pas idempotent (prefetch/retry marqueraient des lignes exportees).
export async function POST(request: NextRequest) {
  try {
    // ?all=true -> ré-exporter TOUTES les commandes (même déjà exportées)
    const exportAll = request.nextUrl.searchParams.get('all') === 'true'

    // Transaction : selection + marquage atomiques. Deux exports concurrents
    // recuperaient les MEMES lignes (double upload Meta) sans cette garde.
    const conversions = await prisma.$transaction(async (tx) => {
      // On n'exporte QUE les vraies ventes (Purchase). Les InitiateCheckout
      // restent en base (utiles pour le funnel/les stats) mais ne partent pas
      // vers Meta : l'upload manuel ne sert qu'à optimiser sur les achats.
      const rows = await tx.conversion.findMany({
        where: exportAll
          ? { eventName: 'Purchase' }
          : { eventName: 'Purchase', exportedAt: null },
        orderBy: {
          createdAt: 'asc',
        },
      })

      if (rows.length > 0) {
        await tx.conversion.updateMany({
          where: { id: { in: rows.map((c) => c.id) } },
          data: { exportedAt: new Date() },
        })
      }

      return rows
    })

    if (conversions.length === 0) {
      return NextResponse.json(
        { error: exportAll ? 'Aucune commande en base' : 'Aucune nouvelle commande a exporter' },
        { status: 404 }
      )
    }

    // Generer le CSV selon le format Meta Offline Conversions (upload manuel)
    // Pour l'upload manuel, Meta hash les donnees automatiquement
    // phone + fn (first name) ameliorent le matching (~70-80%)
    const headers = [
      'event_name',
      'event_time',
      'order_id',
      'phone',
      'fn',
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
        escapeCsvValue(extractFirstName(conv.customerName)),
        escapeCsvValue(conv.city?.toLowerCase()),
        escapeCsvValue(conv.country?.toUpperCase()), // Meta veut country en majuscule (CI)
        escapeCsvValue(conv.orderValue),
        escapeCsvValue(conv.currency),
      ].join(',')
    })

    const csv = [headers, ...rows].join('\n')

    // (deja marquees comme exportees dans la transaction ci-dessus)

    // Retourner le CSV en fichier telechargeagle
    const date = new Date().toISOString().split('T')[0]
    const filename = exportAll
      ? `conversions-complet-${date}.csv`
      : `conversions-export-${date}.csv`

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
