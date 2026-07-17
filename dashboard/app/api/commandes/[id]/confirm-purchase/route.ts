import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { backendFetch } from '@/lib/backend'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const conversionId = parseInt(params.id)

    // Valider que l'ID est un nombre valide
    if (isNaN(conversionId) || conversionId <= 0) {
      return NextResponse.json(
        { error: 'ID de commande invalide' },
        { status: 400 }
      )
    }

    // Recuperer la commande InitiateCheckout
    const initiateCheckout = await prisma.conversion.findUnique({
      where: { id: conversionId },
    })

    if (!initiateCheckout) {
      return NextResponse.json(
        { error: 'Commande introuvable' },
        { status: 404 }
      )
    }

    if (initiateCheckout.eventName !== 'InitiateCheckout') {
      return NextResponse.json(
        { error: 'Cette commande n\'est pas un InitiateCheckout' },
        { status: 400 }
      )
    }

    // Verifier si cet InitiateCheckout a deja ete livre
    if (initiateCheckout.deliveryStatus === 'delivered') {
      return NextResponse.json(
        { error: 'Cette commande a deja ete marquee comme livree' },
        { status: 400 }
      )
    }

    // Transaction + garde ATOMIQUE : deux clics concurrents passaient tous deux
    // le test ci-dessus et creaient DEUX Purchase (revenu compte double).
    // updateMany conditionne sur "pas encore livre" : un seul des deux gagne.
    const eventTime = Math.floor(Date.now() / 1000)
    const eventId = `Purchase_${initiateCheckout.customerPhoneRaw}_${eventTime}`

    const result = await prisma.$transaction(async (tx) => {
      const flipped = await tx.conversion.updateMany({
        where: { id: conversionId, deliveryStatus: { not: 'delivered' } },
        data: {
          deliveryStatus: 'delivered',
          deliveredAt: new Date(),
        },
      })

      // Une autre requete a deja livre cette commande → ne pas creer de doublon
      if (flipped.count === 0) {
        return null
      }

      const purchase = await tx.conversion.create({
        data: {
          eventId,
          eventName: 'Purchase',
          eventTime,
          customerPhoneHash: initiateCheckout.customerPhoneHash,
          customerPhoneRaw: initiateCheckout.customerPhoneRaw,
          firstNameHash: initiateCheckout.firstNameHash,
          lastNameHash: initiateCheckout.lastNameHash,
          city: initiateCheckout.city,
          country: initiateCheckout.country,
          customerName: initiateCheckout.customerName,
          deliveryAddress: initiateCheckout.deliveryAddress,
          deliveryPhone: initiateCheckout.deliveryPhone,
          deliveryZone: initiateCheckout.deliveryZone,
          deliveryFee: initiateCheckout.deliveryFee,
          orderValue: initiateCheckout.orderValue,
          orderQuantity: initiateCheckout.orderQuantity,
          currency: initiateCheckout.currency,
          productName: initiateCheckout.productName,
          contentType: initiateCheckout.contentType,
          contentId: initiateCheckout.contentId,
          ctwaClid: initiateCheckout.ctwaClid,
          deliveryStatus: 'delivered',
          deliveredAt: new Date(),
        },
      })

      const updatedCheckout = await tx.conversion.findUnique({
        where: { id: conversionId },
      })

      return { purchase, updatedCheckout }
    })

    if (!result) {
      return NextResponse.json(
        { error: 'Cette commande a deja ete marquee comme livree' },
        { status: 400 }
      )
    }

    // Le Purchase sera exporté via CSV (upload manuel sur Facebook)

    // Passation Konan : best-effort, ne doit jamais faire échouer la confirmation
    // de livraison elle-même. N'envoie que si la fenêtre 24h est ouverte ;
    // sinon Konan se présentera normalement au prochain message du client.
    if (result.updatedCheckout?.customerPhoneRaw) {
      try {
        await backendFetch('/api/handoff-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: result.updatedCheckout.customerPhoneRaw }),
        })
      } catch (handoffError) {
        console.error('⚠️ Notif passation Konan échouée (non-bloquant):', handoffError)
      }
    }

    return NextResponse.json({
      success: true,
      purchase: result.purchase,
      initiateCheckout: result.updatedCheckout,
    })
  } catch (error) {
    console.error('Erreur confirmation Purchase:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
