import 'dotenv/config'
import { WhopServerSdk } from "@whop/api"

async function testWhopAPI() {
  console.log('🔍 Testing Whop API connectivity...\n')

  // Show configuration
  console.log('Configuration:')
  console.log('- App ID:', process.env.NEXT_PUBLIC_WHOP_APP_ID)
  console.log('- API Key:', process.env.WHOP_API_KEY?.substring(0, 10) + '...')
  console.log('- Company ID:', process.env.NEXT_PUBLIC_WHOP_COMPANY_ID)
  console.log('- Agent User ID:', process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID)
  console.log('')

  // Test different SDK configurations
  const configs = [
    { name: 'appApiKey', config: { appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!, appApiKey: process.env.WHOP_API_KEY! } },
    { name: 'apiKey', config: { appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!, apiKey: process.env.WHOP_API_KEY! } },
    { name: 'token', config: { appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!, token: process.env.WHOP_API_KEY! } },
  ]

  for (const { name, config } of configs) {
    console.log(`\n🧪 Testing SDK with '${name}' parameter:`)
    try {
      const baseSdk = WhopServerSdk(config)
      const sdk = baseSdk
        .withCompany(process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!)
        .withUser(process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID!)

      // Test 1: Basic company info
      console.log('  📋 Testing company info...')
      const companyInfo = await sdk.companies.getCompany({
        companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!
      })
      console.log('  ✅ Company info:', companyInfo ? 'SUCCESS' : 'NULL RESPONSE')
      if ((companyInfo as any)?._error) {
        console.log('     ⚠️  Company error:', (companyInfo as any)._error.message)
      }
      if (companyInfo) {
        console.log('     Company keys:', Object.keys(companyInfo))
        console.log('     Company ID:', companyInfo.id)
      }

      // Test 2: List members
      console.log('  👥 Testing list members...')
      const members = await sdk.companies.listMembers({
        companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!,
        first: 5
      })
      console.log('     Members value:', members)
      const memberNodes = members?.members?.nodes ?? []
      console.log('  ✅ Members response:', members ? 'SUCCESS' : 'NULL RESPONSE')
      if ((members as any)?._error) {
        console.log('     ⚠️  Members error:', (members as any)._error.message)
      }
      if (memberNodes.length) {
        console.log(`     Found ${memberNodes.length} members`)
      }

      // Test 3: List experiences
      console.log('  🎯 Testing list experiences...')
      const experiences = await sdk.experiences.listExperiences({
        companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!,
        first: 5
      })
      console.log('     Experiences value:', experiences)
      const experienceNodes = experiences?.experiencesV2?.nodes ?? []
      console.log('  ✅ Experiences response:', experiences ? 'SUCCESS' : 'NULL RESPONSE')
      if ((experiences as any)?._error) {
        console.log('     ⚠️  Experiences error:', (experiences as any)._error.message)
      }
      if (experienceNodes.length) {
        console.log(`     Found ${experienceNodes.length} experiences`)
      }

      // If we get here without errors, this config works
      console.log(`  🎉 SUCCESS: '${name}' configuration works!`)
      break

    } catch (error) {
      console.log(`  ❌ FAILED with '${name}':`, error.message)
    }
  }

  console.log('\n🏁 API test complete')
}

testWhopAPI().catch(console.error)
