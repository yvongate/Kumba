import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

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

    // Marquer la commande comme livree dans la DB
    const updatedCheckout = await prisma.conversion.update({
      where: { id: conversionId },
      data: {
        deliveryStatus: 'delivered',
        deliveredAt: new Date(),
      },
    })

    // Creer l'evenement Purchase avec les memes donnees
    const eventTime = Math.floor(Date.now() / 1000)
    const eventId = `Purchase_${initiateCheckout.customerPhoneRaw}_${eventTime}`

    const purchase = await prisma.conversion.create({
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

    // TODO: Envoyer a Meta CAPI en temps reel (optionnel)
    // Pour l'instant, le Purchase sera exporte via CSV comme InitiateCheckout

    // Initialiser le tracking PDF pour ce client (envoi hebdomadaire)
    try {
      await prisma.pdfTracking.upsert({
        where: { customerPhone: initiateCheckout.customerPhoneRaw || '' },
        update: {}, // Ne pas écraser si déjà existant (client récurrent)
        create: {
          customerPhone: initiateCheckout.customerPhoneRaw || '',
          customerName: initiateCheckout.customerName || null,
          firstPurchaseAt: new Date(),
          lastPdfNumber: 0,
          status: 'active',
        },
      })
      console.log(`📋 PDF tracking initialisé pour ${initiateCheckout.customerPhoneRaw?.slice(-4)}`)
    } catch (pdfError) {
      console.error('⚠️ Erreur init PDF tracking (non-bloquant):', pdfError)
      // Non-bloquant, on continue
    }

    return NextResponse.json({
      success: true,
      purchase,
      initiateCheckout: updatedCheckout,
    })
  } catch (error) {
    console.error('Erreur confirmation Purchase:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
