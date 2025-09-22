import { prisma } from '@/lib/database'
import { User } from '@prisma/client'

export interface UserSegment {
  name: string
  description: string
  count: number
  users: User[]
  criteria: SegmentCriteria
}

export interface SegmentCriteria {
  engagementScore?: { min?: number, max?: number }
  riskLevel?: string[]
  daysSinceActivity?: { min?: number, max?: number }
  totalSpent?: { min?: number, max?: number }
  coursesCompleted?: { min?: number, max?: number }
  memberStatus?: string[]
  messagesThisWeek?: { min?: number, max?: number }
  daysSinceJoined?: { min?: number, max?: number }
  coursesStarted?: { min?: number, max?: number }
  lessonsCompleted?: { min?: number, max?: number }
}

export class UserSegmentationService {
  constructor(private companyId: string) {}

  async getPreDefinedSegments(): Promise<UserSegment[]> {
    const segments = await Promise.all([
      this.getSegment('powerUsers', {
        engagementScore: { min: 80 },
        riskLevel: ['low'],
        coursesCompleted: { min: 2 }
      }),

      this.getSegment('atRisk', {
        riskLevel: ['high'],
        memberStatus: ['joined'],
        daysSinceActivity: { min: 14 }
      }),

      this.getSegment('courseJunkies', {
        coursesCompleted: { min: 3 },
        messagesThisWeek: { max: 2 }
      }),

      this.getSegment('socialButterflies', {
        messagesThisWeek: { min: 5 },
        coursesCompleted: { max: 1 }
      }),

      this.getSegment('newMembers', {
        daysSinceJoined: { max: 7 },
        coursesCompleted: { max: 0 }
      }),

      this.getSegment('highValue', {
        totalSpent: { min: 200 },
        memberStatus: ['joined']
      }),

      this.getSegment('courseStalled', {
        coursesStarted: { min: 1 },
        lessonsCompleted: { max: 3 },
        daysSinceActivity: { min: 7 }
      })
    ])

    return segments.filter(segment => segment.count > 0)
  }

  async getTotalUserCount(): Promise<number> {
    return prisma.user.count({
      where: { companyId: this.companyId }
    })
  }

  async getOfferingOptions(): Promise<string[]> {
    const results = await prisma.user.findMany({
      where: { companyId: this.companyId },
      select: { offering: true },
      distinct: ['offering']
    })

    return results
      .map(result => result.offering)
      .filter((offering): offering is string => Boolean(offering))
      .sort((a, b) => a.localeCompare(b))
  }

  async getSegment(name: string, criteria: SegmentCriteria): Promise<UserSegment> {
    const where = this.buildWhereClause(criteria)

    const users = await prisma.user.findMany({
      where: {
        companyId: this.companyId,
        ...where
      },
      orderBy: { engagementScore: 'desc' }
    })

    return {
      name,
      description: this.getSegmentDescription(name, criteria),
      count: users.length,
      users,
      criteria
    }
  }

  private buildWhereClause(criteria: SegmentCriteria) {
    const where: any = {}

    if (criteria.engagementScore) {
      where.engagementScore = {}
      if (criteria.engagementScore.min !== undefined) {
        where.engagementScore.gte = criteria.engagementScore.min
      }
      if (criteria.engagementScore.max !== undefined) {
        where.engagementScore.lte = criteria.engagementScore.max
      }
    }

    if (criteria.riskLevel) {
      where.riskLevel = { in: criteria.riskLevel }
    }

    if (criteria.memberStatus) {
      where.memberStatus = { in: criteria.memberStatus }
    }

    if (criteria.daysSinceJoined) {
      const now = new Date()
      const conditions: any = {}
      if (criteria.daysSinceJoined.min !== undefined) {
        const minDate = new Date(now)
        minDate.setDate(now.getDate() - criteria.daysSinceJoined.min)
        conditions.gte = minDate
      }
      if (criteria.daysSinceJoined.max !== undefined) {
        const maxDate = new Date(now)
        maxDate.setDate(now.getDate() - criteria.daysSinceJoined.max)
        conditions.lte = maxDate
      }
      where.memberSince = conditions
    }

    if (criteria.daysSinceActivity) {
      const now = new Date()
      if (criteria.daysSinceActivity.min !== undefined) {
        const maxDate = new Date()
        maxDate.setDate(now.getDate() - criteria.daysSinceActivity.min)
        where.lastActivityAt = { lte: maxDate }
      }
      if (criteria.daysSinceActivity.max !== undefined) {
        const minDate = new Date()
        minDate.setDate(now.getDate() - criteria.daysSinceActivity.max)
        where.lastActivityAt = { gte: minDate }
      }
    }

    if (criteria.daysSinceJoined) {
      const now = new Date()
      if (criteria.daysSinceJoined.min !== undefined) {
        const maxDate = new Date()
        maxDate.setDate(now.getDate() - criteria.daysSinceJoined.min)
        where.memberSince = { lte: maxDate }
      }
      if (criteria.daysSinceJoined.max !== undefined) {
        const minDate = new Date()
        minDate.setDate(now.getDate() - criteria.daysSinceJoined.max)
        where.memberSince = { gte: minDate }
      }
    }

    if (criteria.totalSpent) {
      where.totalSpent = {}
      if (criteria.totalSpent.min !== undefined) {
        where.totalSpent.gte = criteria.totalSpent.min
      }
      if (criteria.totalSpent.max !== undefined) {
        where.totalSpent.lte = criteria.totalSpent.max
      }
    }

    if (criteria.coursesCompleted) {
      where.coursesCompleted = {}
      if (criteria.coursesCompleted.min !== undefined) {
        where.coursesCompleted.gte = criteria.coursesCompleted.min
      }
      if (criteria.coursesCompleted.max !== undefined) {
        where.coursesCompleted.lte = criteria.coursesCompleted.max
      }
    }

    if (criteria.coursesStarted) {
      where.coursesStarted = {}
      if (criteria.coursesStarted.min !== undefined) {
        where.coursesStarted.gte = criteria.coursesStarted.min
      }
      if (criteria.coursesStarted.max !== undefined) {
        where.coursesStarted.lte = criteria.coursesStarted.max
      }
    }

    if (criteria.lessonsCompleted) {
      where.lessonsCompleted = {}
      if (criteria.lessonsCompleted.min !== undefined) {
        where.lessonsCompleted.gte = criteria.lessonsCompleted.min
      }
      if (criteria.lessonsCompleted.max !== undefined) {
        where.lessonsCompleted.lte = criteria.lessonsCompleted.max
      }
    }

    if (criteria.messagesThisWeek) {
      where.messagesThisWeek = {}
      if (criteria.messagesThisWeek.min !== undefined) {
        where.messagesThisWeek.gte = criteria.messagesThisWeek.min
      }
      if (criteria.messagesThisWeek.max !== undefined) {
        where.messagesThisWeek.lte = criteria.messagesThisWeek.max
      }
    }

    return where
  }

  private getSegmentDescription(name: string, criteria: SegmentCriteria): string {
    const descriptions: Record<string, string> = {
      powerUsers: "High engagement users with completed courses",
      atRisk: "Active subscribers with low recent activity",
      courseJunkies: "Focus on learning, low social engagement",
      socialButterflies: "Active in chats but haven't completed courses",
      newMembers: "Recently joined, need onboarding",
      highValue: "High spending active members",
      courseStalled: "Started courses but haven't progressed"
    }

    return descriptions[name] || "Custom user segment"
  }
}
