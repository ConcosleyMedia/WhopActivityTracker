import 'dotenv/config'
import { WhopServerSdk } from "@whop/api"

async function debugWhopSDK() {
  console.log('🔍 Debugging Whop SDK structure...\n')

  try {
    const sdk = WhopServerSdk({
      appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!,
      appApiKey: process.env.WHOP_API_KEY!
    })

    console.log('📦 SDK object created successfully')
    console.log('🔧 Available top-level properties:')

    const properties = Object.getOwnPropertyNames(sdk)
    properties.forEach(prop => {
      console.log(`  - ${prop}: ${typeof sdk[prop]}`)
    })

    // Check if companies exists and what it contains
    if (sdk.companies) {
      console.log('\n👥 sdk.companies methods:')
      const companiesMethods = Object.getOwnPropertyNames(sdk.companies)
      companiesMethods.forEach(method => {
        console.log(`  - companies.${method}: ${typeof sdk.companies[method]}`)
      })
    }

    // Check if experiences exists
    if (sdk.experiences) {
      console.log('\n🎯 sdk.experiences methods:')
      const experiencesMethods = Object.getOwnPropertyNames(sdk.experiences)
      experiencesMethods.forEach(method => {
        console.log(`  - experiences.${method}: ${typeof sdk.experiences[method]}`)
      })
    }

    // Try to find any list/get methods
    console.log('\n🔍 Looking for member-related methods...')
    const allMethods = []

    function findMethods(obj, prefix = '') {
      for (const key in obj) {
        if (typeof obj[key] === 'function') {
          allMethods.push(prefix + key)
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          findMethods(obj[key], prefix + key + '.')
        }
      }
    }

    findMethods(sdk)

    const memberMethods = allMethods.filter(method =>
      method.toLowerCase().includes('member') ||
      method.toLowerCase().includes('user') ||
      method.toLowerCase().includes('list') ||
      method.toLowerCase().includes('get')
    )

    console.log('📋 Found potential member/user/list methods:')
    memberMethods.forEach(method => console.log(`  - ${method}`))

  } catch (error) {
    console.error('❌ Error creating SDK:', error.message)
  }
}

debugWhopSDK().catch(console.error)