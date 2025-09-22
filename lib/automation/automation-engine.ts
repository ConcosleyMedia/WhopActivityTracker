import { prisma } from '@/lib/database'
import { whopSdk } from '@/lib/whop-sdk'
import { CampaignManager } from '@/lib/data/campaign-manager'

export class AutomationEngine {
  constructor(private companyId: string) {}

  async processAutomationRules() {
    const rules = await prisma.automationRule.findMany({
      where: {
        companyId: this.companyId,
        isActive: true
      }
    })

    console.log(`Processing ${rules.length} automation rules`)

    for (const rule of rules) {
      try {
        await this.processRule(rule)
      } catch (error) {
        console.error(`Failed to process rule ${rule.id}:`, error)
      }
    }
  }

  private async processRule(rule: any) {
    const eligibleUsers = await this.findEligibleUsers(rule)

    if (eligibleUsers.length === 0) {
      console.log(`No eligible users for rule: ${rule.name}`)
      return
    }

    // Check if we've already sent to these users based on frequency
    const filteredUsers = await this.filterByFrequency(eligibleUsers, rule)

    if (filteredUsers.length === 0) {
      console.log(`All users already contacted for rule: ${rule.name}`)
      return
    }

    // Create and send campaign
    const campaignManager = new CampaignManager(this.companyId)
    const campaign = await campaignManager.createCampaign({
      name: `Auto: ${rule.name} - ${new Date().toISOString()}`,
      title: rule.messageTitle,
      content: rule.messageContent,
      segmentType: 'automation',
      userIds: filteredUsers.map(u => u.whopUserId)
    })

    // Add delay if specified
    if (rule.delayMinutes > 0) {
      setTimeout(async () => {
        await campaignManager.sendCampaign(campaign.id, 'exp_main')
      }, rule.delayMinutes * 60 * 1000)
    } else {
      await campaignManager.sendCampaign(campaign.id, 'exp_main')
    }

    console.log(`Sent automation message to ${filteredUsers.length} users: ${rule.name}`)
  }

  private async findEligibleUsers(rule: any) {
    const now = new Date()

    switch (rule.trigger) {
      case 'user_joined':
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            memberSince: {
              gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) // Last 24 hours
            }
          }
        })

      case 'no_activity_7_days':
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            lastActivityAt: {
              lte: sevenDaysAgo
            },
            engagementScore: {
              lt: 50 // Low engagement
            }
          }
        })

      case 'course_completed':
        // Users who completed a course in the last 24 hours
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            lessonInteractions: {
              some: {
                completed: true,
                createdAt: {
                  gte: new Date(now.getTime() - 24 * 60 * 60 * 1000)
                }
              }
            }
          }
        })

      case 'high_value_inactive':
        const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            totalSpent: {
              gte: 200 // High value
            },
            lastActivityAt: {
              lte: fourteenDaysAgo
            }
          }
        })

      default:
        return []
    }
  }

  private async filterByFrequency(users: any[], rule: any) {
    if (rule.frequency === 'once') {
      // Check if users have already received this automation
      const previouslySent = await prisma.campaignRecipient.findMany({
        where: {
          userId: { in: users.map(u => u.id) },
          campaign: {
            segmentType: 'automation',
            name: { contains: rule.name }
          }
        },
        select: { userId: true }
      })

      const sentUserIds = new Set(previouslySent.map(r => r.userId))
      return users.filter(u => !sentUserIds.has(u.id))
    }

    if (rule.frequency === 'weekly') {
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      const recentlySent = await prisma.campaignRecipient.findMany({
        where: {
          userId: { in: users.map(u => u.id) },
          deliveredAt: { gte: oneWeekAgo },
          campaign: {
            segmentType: 'automation',
            name: { contains: rule.name }
          }
        },
        select: { userId: true }
      })

      const sentUserIds = new Set(recentlySent.map(r => r.userId))
      return users.filter(u => !sentUserIds.has(u.id))
    }

    return users
  }
}