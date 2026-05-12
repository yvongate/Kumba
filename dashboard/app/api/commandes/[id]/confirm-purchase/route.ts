import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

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

    // Verifier si Purchase existe deja pour ce client/timestamp
    const existingPurchase = await prisma.conversion.findFirst({
      where: {
        eventName: 'Purchase',
        customerPhoneRaw: initiateCheckout.customerPhoneRaw,
        eventTime: initiateCheckout.eventTime,
      },
    })

    if (existingPurchase) {
      return NextResponse.json(
        { error: 'Purchase deja enregistre pour cette commande' },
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
