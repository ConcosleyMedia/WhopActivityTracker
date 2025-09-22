import { NextRequest } from 'next/server'
import { whopSdk } from '@/lib/whop-sdk'
import { prisma } from '@/lib/database'

interface DirectMessageRequest {
  fromUserId?: string
  userIds: string[]
  title?: string
  content: string
}

export async function POST(request: NextRequest) {
  try {
    const { fromUserId, userIds, title, content } = (await request.json()) as DirectMessageRequest

    if (!userIds?.length || !content?.trim()) {
      return Response.json({ error: 'Recipients and message content are required' }, { status: 400 })
    }

    const senderUserId = fromUserId || process.env.WHOP_DEFAULT_SENDER_USER_ID || process.env.NEXT_PUBLIC_WHOP_DEFAULT_SENDER_USER_ID || process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID

    if (!senderUserId) {
      return Response.json({ error: 'No sender user ID configured' }, { status: 400 })
    }

    const senderSdk = whopSdk.withUser(senderUserId)

    const results: Array<{ userId: string; success: boolean; error?: string }> = []

    for (const userId of userIds) {
      try {
        const userRecord = await prisma.user.findUnique({
          where: { whopUserId: userId },
          select: { name: true, username: true }
        })

        const name = userRecord?.name || userRecord?.username || 'there'
        const username = userRecord?.username || userRecord?.name || 'member'

        const baseMessage = title?.trim() ? `${title.trim()}\n\n${content.trim()}` : content.trim()
        const personalizedMessage = baseMessage
          .replace(/\{\{name\}\}/gi, name)
          .replace(/\{\{username\}\}/gi, username)

        const response = await senderSdk.messages.sendDirectMessageToUser({
          toUserIdOrUsername: userId,
          message: personalizedMessage
        })

        if (response && typeof response === 'object' && '_error' in response && response._error instanceof Error) {
          throw response._error
        }

        results.push({ userId, success: true })
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'
        results.push({ userId, success: false, error: message })
      }
    }

    const successful = results.filter(r => r.success).length
    const failed = results.length - successful

    return Response.json({
      success: failed === 0,
      summary: {
        attempted: results.length,
        successful,
        failed
      },
      results
    })

  } catch (error) {
    console.error('Direct message error:', error)
    return Response.json({
      error: 'Failed to send direct messages',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
