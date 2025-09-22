import { NextRequest } from 'next/server'
import { UserSyncService } from '@/lib/data/user-sync'
import { AutomationEngine } from '@/lib/automation/automation-engine'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { event, data } = body

    console.log(`Webhook received: ${event}`)

    switch (event) {
      case 'membership_went_valid':
        await handleMembershipValid(data)
        break

      case 'membership_went_invalid':
        await handleMembershipInvalid(data)
        break

      case 'payment_succeeded':
        await handlePaymentSucceeded(data)
        break

      case 'app_membership_went_valid':
        await handleAppMembershipValid(data)
        break

      default:
        console.log(`Unhandled webhook event: ${event}`)
    }

    return new Response('OK', { status: 200 })

  } catch (error) {
    console.error('Webhook error:', error)
    return new Response('Error', { status: 500 })
  }
}

async function handleMembershipValid(data: any) {
  const { company_id, user_id } = data

  // Trigger user sync for this specific user
  const syncService = new UserSyncService(company_id)
  await syncService.syncSpecificUser(user_id)

  // Trigger welcome automation
  const automationEngine = new AutomationEngine(company_id)
  await automationEngine.processAutomationRules()
}

async function handleMembershipInvalid(data: any) {
  const { company_id, user_id } = data

  // Update user status in our database
  const syncService = new UserSyncService(company_id)
  await syncService.syncSpecificUser(user_id)

  console.log(`User ${user_id} membership invalid for company ${company_id}`)
}

async function handlePaymentSucceeded(data: any) {
  const { company_id, user_id, amount } = data

  // Update user financial data
  const syncService = new UserSyncService(company_id)
  await syncService.syncSpecificUser(user_id)

  console.log(`Payment succeeded: ${amount} for user ${user_id}`)
}

async function handleAppMembershipValid(data: any) {
  const { company_id, user_id } = data

  // User has access to our app - trigger welcome sequence
  const automationEngine = new AutomationEngine(company_id)
  await automationEngine.processAutomationRules()

  console.log(`App access granted for user ${user_id}`)
}