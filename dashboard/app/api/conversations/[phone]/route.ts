import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(
  request: Request,
  { params }: { params: Promise<{ phone: string }> }
) {
  try {
    const { phone } = await params
    const decodedPhone = decodeURIComponent(phone)

    const messages = await prisma.conversation.findMany({
      where: {
        customerPhone: decodedPhone,
      },
      orderBy: {
        createdAt: 'asc',
      },
    })

    return NextResponse.json(messages)
  } catch (error) {
    console.error('Erreur API messages:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
