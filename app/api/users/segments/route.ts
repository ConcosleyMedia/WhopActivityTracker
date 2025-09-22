import { NextRequest } from 'next/server'
import { UserSegmentationService } from '@/lib/segmentation'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get('companyId')

    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }

    const segmentationService = new UserSegmentationService(companyId)
    const [segments, totalUsers, offeringOptions] = await Promise.all([
      segmentationService.getPreDefinedSegments(),
      segmentationService.getTotalUserCount(),
      segmentationService.getOfferingOptions()
    ])

    return Response.json({
      segments,
      totalUsers,
      offerings: offeringOptions
    })

  } catch (error) {
    console.error('Segmentation error:', error)
    return Response.json({
      error: 'Failed to get user segments',
      details: error.message
    }, { status: 500 })
  }
}
