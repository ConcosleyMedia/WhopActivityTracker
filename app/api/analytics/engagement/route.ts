import { NextRequest } from 'next/server'
import { EngagementAnalytics } from '@/lib/analytics/engagement-analytics'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get('companyId')
    const days = parseInt(searchParams.get('days') || '30')

    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }

    const analytics = new EngagementAnalytics(companyId)
    const data = await analytics.getEngagementTrends(days)

    return Response.json({ data })

  } catch (error) {
    console.error('Analytics error:', error)
    return Response.json({ error: 'Failed to get analytics' }, { status: 500 })
  }
}