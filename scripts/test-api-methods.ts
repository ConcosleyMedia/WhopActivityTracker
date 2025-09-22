import 'dotenv/config'
import { WhopServerSdk } from "@whop/api"

async function testAPIMethods() {
  console.log('🔍 Testing actual Whop API methods...\n')

  const sdk = WhopServerSdk({
    appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!,
    appApiKey: process.env.WHOP_API_KEY!
  })

  const companyId = process.env.NEXT_PUBLIC_WHOP_COMPANY_ID!

  try {
    // Test 1: Get company info
    console.log('📋 Testing companies.getCompany...')
    const company = await sdk.companies.getCompany({ id: companyId })
    console.log('✅ Company:', company ? 'SUCCESS' : 'NULL')
    if (company) {
      console.log(`   Name: ${company.name}`)
      console.log(`   ID: ${company.id}`)
    }
    console.log('')

    // Test 2: List members
    console.log('👥 Testing companies.listMembers...')
    const membersResponse = await sdk.companies.listMembers({
      companyId: companyId,
      first: 5
    })
    console.log('✅ Members response:', membersResponse ? 'SUCCESS' : 'NULL')
    if (membersResponse) {
      console.log('   Response keys:', Object.keys(membersResponse))
      if (membersResponse.data) {
        console.log(`   Found ${membersResponse.data.length} members`)
        if (membersResponse.data.length > 0) {
          console.log('   First member:', membersResponse.data[0].user?.username || 'No username')
        }
      }
    }
    console.log('')

    // Test 3: List experiences
    console.log('🎯 Testing experiences.listExperiences...')
    const experiencesResponse = await sdk.experiences.listExperiences({
      companyId: companyId,
      first: 5
    })
    console.log('✅ Experiences response:', experiencesResponse ? 'SUCCESS' : 'NULL')
    if (experiencesResponse) {
      console.log('   Response keys:', Object.keys(experiencesResponse))
      if (experiencesResponse.data) {
        console.log(`   Found ${experiencesResponse.data.length} experiences`)
        if (experiencesResponse.data.length > 0) {
          console.log('   First experience:', experiencesResponse.data[0].name || 'No name')
        }
      }
    }
    console.log('')

    // Test 4: List courses
    console.log('📚 Testing courses.listCoursesForCompany...')
    const coursesResponse = await sdk.courses.listCoursesForCompany({
      companyId: companyId,
      first: 5
    })
    console.log('✅ Courses response:', coursesResponse ? 'SUCCESS' : 'NULL')
    if (coursesResponse) {
      console.log('   Response keys:', Object.keys(coursesResponse))
    }

  } catch (error) {
    console.error('❌ Error:', error.message)
    console.error('   Stack:', error.stack)
  }

  console.log('\n🏁 API method test complete')
}

testAPIMethods().catch(console.error)