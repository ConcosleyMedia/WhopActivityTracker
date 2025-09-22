import 'dotenv/config'
import { UserSyncService } from '../lib/data/user-sync'

async function main() {
  const companyId = process.argv[2]

  if (!companyId) {
    console.error('Usage: npm run sync <companyId>')
    process.exit(1)
  }

  console.log(`Starting manual sync for company: ${companyId}`)

  const syncService = new UserSyncService(companyId)
  await syncService.syncAllUsers()

  console.log('Sync completed successfully')
}

main().catch(console.error)