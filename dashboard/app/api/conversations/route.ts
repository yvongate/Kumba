import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// Désactiver le cache pour cette route
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    // Recuperer toutes les conversations groupees par numero de telephone
    const conversations = await prisma.conversation.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    })

    // Grouper par numero de telephone
    const grouped = conversations.reduce((acc, conv) => {
      if (!acc[conv.customerPhone]) {
        acc[conv.customerPhone] = []
      }
      acc[conv.customerPhone].push(conv)
      return acc
    }, {} as Record<string, typeof conversations>)

    // Transformer en liste avec resume
    const summaries = Object.entries(grouped).map(([phone, messages]) => {
      const sorted = messages.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      const lastMessage = sorted[0]

      return {
        customerPhone: phone,
        lastMessage: lastMessage.content.slice(0, 50) + (lastMessage.content.length > 50 ? '...' : ''),
        lastMessageAt: lastMessage.createdAt.toISOString(),
        messageCount: messages.length,
      }
    })

    // Trier par dernier message
    summaries.sort((a, b) =>
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    )

    return NextResponse.json(summaries)
  } catch (error) {
    console.error('Erreur API conversations:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
