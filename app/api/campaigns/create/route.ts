import { NextRequest } from 'next/server'
import { CampaignManager } from '@/lib/data/campaign-manager'

export async function POST(request: NextRequest) {
  try {
    const { companyId, name, title, content, segmentType, userIds } = await request.json()

    if (!companyId || !name || !title || !content || !userIds?.length) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const campaignManager = new CampaignManager(companyId)
    const campaign = await campaignManager.createCampaign({
      name,
      title,
      content,
      segmentType: segmentType || 'custom',
      userIds
    })

    return Response.json({
      success: true,
      campaign: {
        id: campaign.id,
        name: campaign.name,
        targetCount: userIds.length
      }
    })

  } catch (error) {
    console.error('Campaign creation error:', error)
    return Response.json({
      error: 'Failed to create campaign',
      details: error.message
    }, { status: 500 })
  }
}