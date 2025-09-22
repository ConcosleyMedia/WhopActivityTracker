import { NextRequest } from 'next/server'
import { CampaignManager } from '@/lib/data/campaign-manager'
import { prisma } from '@/lib/database'
import { getMainExperienceId } from '@/lib/whop-sdk'

export async function POST(request: NextRequest) {
  try {
    const { campaignId, experienceId } = await request.json()

    if (!campaignId) {
      return Response.json({ error: 'Campaign ID required' }, { status: 400 })
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId }
    })

    if (!campaign) {
      return Response.json({ error: 'Campaign not found' }, { status: 404 })
    }

    const resolvedExperienceId = experienceId || await getMainExperienceId(campaign.companyId)

    if (!resolvedExperienceId) {
      return Response.json({ error: 'Unable to determine experience to send notification to' }, { status: 400 })
    }

    const campaignManager = new CampaignManager(campaign.companyId)
    const result = await campaignManager.sendCampaign(campaignId, resolvedExperienceId)

    return Response.json(result)

  } catch (error) {
    console.error('Campaign send error:', error)
    return Response.json({
      error: 'Failed to send campaign',
      details: error.message
    }, { status: 500 })
  }
}
