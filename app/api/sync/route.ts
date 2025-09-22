import { NextRequest } from 'next/server'
import { UserSyncService } from '@/lib/data/user-sync'

export async function POST(request: NextRequest) {
  try {
    const { companyId } = await request.json()

    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }

    const syncService = new UserSyncService(companyId)
    await syncService.syncAllUsers()

    return Response.json({
      success: true,
      message: 'User data synchronized successfully'
    })

  } catch (error) {
    console.error('Sync error:', error)
    return Response.json({
      error: 'Failed to sync user data',
      details: error.message
    }, { status: 500 })
  }
}