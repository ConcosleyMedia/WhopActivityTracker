import { prisma } from '@/lib/database'
import { subDays, format } from 'date-fns'

export class EngagementAnalytics {
  constructor(private companyId: string) {}

  async getEngagementTrends(days: number = 30) {
    const endDate = new Date()
    const startDate = subDays(endDate, days)

    // Get daily engagement snapshots
    const trends = []

    for (let i = 0; i < days; i++) {
      const date = subDays(endDate, i)
      const dateStr = format(date, 'yyyy-MM-dd')

      const users = await prisma.user.findMany({
        where: {
          companyId: this.companyId,
          memberSince: { lte: date }
        }
      })

      const totalUsers = users.length
      const activeUsers = users.filter(u =>
        u.lastActivityAt && u.lastActivityAt >= subDays(date, 7)
      ).length

      const avgEngagement = totalUsers > 0
        ? users.reduce((sum, u) => sum + u.engagementScore, 0) / totalUsers
        : 0

      trends.unshift({
        date: dateStr,
        totalUsers,
        activeUsers,
        engagementScore: Math.round(avgEngagement),
        activityRate: totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0
      })
    }

    return trends
  }

  async getCampaignPerformance(campaignId?: string) {
    const where = campaignId
      ? { id: campaignId }
      : { companyId: this.companyId }

    const campaigns = await prisma.campaign.findMany({
      where,
      include: {
        recipients: true
      },
      orderBy: { sentAt: 'desc' }
    })

    return campaigns.map(campaign => {
      const recipients = campaign.recipients
      const totalSent = recipients.length
      const delivered = recipients.filter(r => r.delivered).length
      const opened = recipients.filter(r => r.opened).length
      const responded = recipients.filter(r => r.responded).length

      return {
        id: campaign.id,
        name: campaign.name,
        title: campaign.title,
        sentAt: campaign.sentAt,
        segmentType: campaign.segmentType,
        metrics: {
          totalSent,
          delivered,
          opened,
          responded,
          deliveryRate: totalSent ? ((delivered / totalSent) * 100).toFixed(1) : '0',
          openRate: delivered ? ((opened / delivered) * 100).toFixed(1) : '0',
          responseRate: delivered ? ((responded / delivered) * 100).toFixed(1) : '0'
        }
      }
    })
  }

  async getSegmentHealth() {
    const users = await prisma.user.findMany({
      where: { companyId: this.companyId }
    })

    const total = users.length
    const segments = {
      powerUsers: users.filter(u => u.engagementScore >= 80 && u.riskLevel === 'low'),
      atRisk: users.filter(u => u.riskLevel === 'high' && u.memberStatus === 'joined'),
      newMembers: users.filter(u => {
        const daysSince = Math.floor((Date.now() - u.memberSince.getTime()) / (1000 * 60 * 60 * 24))
        return daysSince <= 7
      }),
      highValue: users.filter(u => u.totalSpent >= 200 && u.memberStatus === 'joined'),
      churned: users.filter(u => u.memberStatus === 'left'),
      courseActive: users.filter(u => u.coursesStarted > 0 && u.coursesCompleted < u.coursesStarted),
      socialActive: users.filter(u => u.messagesThisWeek > 0 || u.forumPostsThisWeek > 0)
    }

    return {
      total,
      segments: Object.entries(segments).map(([name, users]) => ({
        name,
        count: users.length,
        percentage: total > 0 ? ((users.length / total) * 100).toFixed(1) : '0',
        avgEngagement: users.length > 0
          ? Math.round(users.reduce((sum, u) => sum + u.engagementScore, 0) / users.length)
          : 0
      }))
    }
  }

  async getUserJourney(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        lessonInteractions: {
          orderBy: { createdAt: 'asc' }
        },
        campaignRecipients: {
          include: { campaign: true },
          orderBy: { deliveredAt: 'desc' }
        }
      }
    })

    if (!user) return null

    const journey = []

    // Membership start
    journey.push({
      date: user.memberSince,
      type: 'membership',
      event: 'Joined community',
      details: `Started as ${user.memberStatus} member`
    })

    // Course interactions
    user.lessonInteractions.forEach(interaction => {
      journey.push({
        date: interaction.createdAt,
        type: 'learning',
        event: interaction.completed ? 'Completed lesson' : 'Started lesson',
        details: `Course: ${interaction.courseId}, Lesson: ${interaction.lessonId}`
      })
    })

    // Campaign interactions
    user.campaignRecipients.forEach(recipient => {
      if (recipient.deliveredAt) {
        journey.push({
          date: recipient.deliveredAt,
          type: 'communication',
          event: 'Received message',
          details: recipient.campaign.title
        })
      }

      if (recipient.respondedAt) {
        journey.push({
          date: recipient.respondedAt,
          type: 'engagement',
          event: 'Responded to message',
          details: recipient.campaign.title
        })
      }
    })

    // Sort by date
    journey.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    return {
      user: {
        name: user.name,
        username: user.username,
        memberSince: user.memberSince,
        engagementScore: user.engagementScore,
        riskLevel: user.riskLevel,
        totalSpent: user.totalSpent
      },
      journey
    }
  }
}