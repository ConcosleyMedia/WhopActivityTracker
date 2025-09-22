import { NextRequest } from 'next/server'
import { prisma } from '@/lib/database'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get('companyId')
    const riskLevel = searchParams.get('riskLevel')
    const memberStatus = searchParams.get('memberStatus')
    const offering = searchParams.get('offering')
    const joinedAfter = searchParams.get('joinedAfter')
    const joinedBefore = searchParams.get('joinedBefore')
    const sort = searchParams.get('sort') || 'engagement_desc'
    const minEngagement = parseInt(searchParams.get('minEngagement') || '0')

    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }

    const where: any = { companyId }

    if (riskLevel) where.riskLevel = riskLevel
    if (memberStatus) where.memberStatus = memberStatus
    if (offering) where.offering = offering
    if (minEngagement > 0) where.engagementScore = { gte: minEngagement }
    if (joinedAfter || joinedBefore) {
      where.memberSince = {}
      if (joinedAfter) where.memberSince.gte = new Date(joinedAfter)
      if (joinedBefore) {
        const beforeDate = new Date(joinedBefore)
        // Include the full day when only a date string is provided
        beforeDate.setHours(23, 59, 59, 999)
        where.memberSince.lte = beforeDate
      }
    }

    const orderBy = (() => {
      switch (sort) {
        case 'activity_asc':
          return [
            { messagesThisWeek: 'asc' },
            { forumPostsThisWeek: 'asc' },
            { engagementScore: 'asc' }
          ]
        case 'activity_desc':
          return [
            { messagesThisWeek: 'desc' },
            { forumPostsThisWeek: 'desc' },
            { engagementScore: 'desc' }
          ]
        case 'joined_asc':
          return [{ memberSince: 'asc' }]
        case 'joined_desc':
          return [{ memberSince: 'desc' }]
        case 'engagement_asc':
          return [{ engagementScore: 'asc' }]
        case 'engagement_desc':
        default:
          return [{ engagementScore: 'desc' }]
      }
    })()

    const users = await prisma.user.findMany({
      where,
      orderBy,
      take: 500 // Limit for performance
    })

    return Response.json({ users })

  } catch (error) {
    console.error('Users fetch error:', error)
    return Response.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
}
