import { whopSdk } from '@/lib/whop-sdk'
import { prisma } from '@/lib/database'

export interface CampaignData {
  name: string
  title: string
  content: string
  segmentType: string
  userIds: string[]
}

export class CampaignManager {
  constructor(private companyId: string) {}

  async createCampaign(data: CampaignData) {
    const campaign = await prisma.campaign.create({
      data: {
        companyId: this.companyId,
        name: data.name,
        title: data.title,
        content: data.content,
        segmentType: data.segmentType,
        userIds: data.userIds,
        status: 'draft'
      }
    })

    return campaign
  }

  async sendCampaign(campaignId: string, experienceId: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { company: true }
    })

    if (!campaign || campaign.status !== 'draft') {
      throw new Error('Campaign not found or already sent')
    }

    try {
      // Send via Whop notifications API
      const response = await whopSdk.notifications.sendPushNotification({
        title: campaign.title,
        content: campaign.content,
        experienceId: experienceId,
        userIds: campaign.userIds
      })

      if (response?._error) {
        throw response._error
      }

      // Update campaign status
      await prisma.campaign.update({
        where: { id: campaignId },
        data: {
          status: 'sent',
          sentAt: new Date(),
          totalSent: campaign.userIds.length
        }
      })

      // Create recipient records for tracking
      const recipientData = campaign.userIds.map(userId => ({
        campaignId: campaignId,
        userId: userId,
        delivered: true,
        deliveredAt: new Date()
      }))

      await prisma.campaignRecipient.createMany({
        data: recipientData,
        skipDuplicates: true
      })

      return { success: true, messagesSent: campaign.userIds.length }

    } catch (error) {
      // Update campaign with error status
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'failed' }
      })

      throw error
    }
  }

  async getCampaignAnalytics(campaignId: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        recipients: true
      }
    })

    if (!campaign) return null

    const totalSent = campaign.recipients.length
    const delivered = campaign.recipients.filter(r => r.delivered).length
    const opened = campaign.recipients.filter(r => r.opened).length
    const responded = campaign.recipients.filter(r => r.responded).length

    return {
      campaign: {
        name: campaign.name,
        sentAt: campaign.sentAt,
        status: campaign.status
      },
      metrics: {
        totalSent,
        delivered,
        opened,
        responded,
        deliveryRate: totalSent ? (delivered / totalSent * 100).toFixed(1) : '0',
        openRate: delivered ? (opened / delivered * 100).toFixed(1) : '0',
        responseRate: delivered ? (responded / delivered * 100).toFixed(1) : '0'
      }
    }
  }
}
