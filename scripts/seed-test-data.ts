import 'dotenv/config'
import { prisma } from '../lib/database'

async function main() {
  const companyId = process.argv[2] || 'biz_TL66Q5P2766ocX'

  console.log(`Seeding test data for company: ${companyId}`)

  // Create company
  await prisma.company.upsert({
    where: { id: companyId },
    update: {},
    create: {
      id: companyId,
      name: 'Test Community'
    }
  })

  // Create test users
  const testUsers = [
    {
      id: 'user_1',
      whopUserId: 'whop_user_1',
      name: 'Alice Johnson',
      username: 'alice_j',
      email: 'alice@example.com',
      memberStatus: 'joined',
      accessLevel: 'customer',
      offering: 'AutomationFlow',
      totalSpent: 299.99,
      mrr: 49.99,
      engagementScore: 85,
      riskLevel: 'low',
      coursesStarted: 3,
      coursesCompleted: 2,
      lessonsCompleted: 15,
      messagesThisWeek: 8,
      forumPostsThisWeek: 2,
      memberSince: new Date('2024-01-15'),
      lastActivityAt: new Date()
    },
    {
      id: 'user_2',
      whopUserId: 'whop_user_2',
      name: 'Bob Smith',
      username: 'bob_smith',
      email: 'bob@example.com',
      memberStatus: 'joined',
      accessLevel: 'customer',
      offering: 'AutomationFlow',
      totalSpent: 99.99,
      mrr: 19.99,
      engagementScore: 35,
      riskLevel: 'high',
      coursesStarted: 1,
      coursesCompleted: 0,
      lessonsCompleted: 2,
      messagesThisWeek: 0,
      forumPostsThisWeek: 0,
      memberSince: new Date('2024-06-01'),
      lastActivityAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000) // 15 days ago
    },
    {
      id: 'user_3',
      whopUserId: 'whop_user_3',
      name: 'Carol Davis',
      username: 'carol_d',
      email: 'carol@example.com',
      memberStatus: 'joined',
      accessLevel: 'customer',
      offering: 'AutomationFlow Pro',
      totalSpent: 199.99,
      mrr: 29.99,
      engagementScore: 72,
      riskLevel: 'low',
      coursesStarted: 2,
      coursesCompleted: 1,
      lessonsCompleted: 8,
      messagesThisWeek: 12,
      forumPostsThisWeek: 3,
      memberSince: new Date('2024-03-20'),
      lastActivityAt: new Date()
    },
    {
      id: 'user_4',
      whopUserId: 'whop_user_4',
      name: 'David Wilson',
      username: 'david_w',
      email: 'david@example.com',
      memberStatus: 'joined',
      accessLevel: 'customer',
      offering: 'AutomationFlow',
      totalSpent: 49.99,
      mrr: 9.99,
      engagementScore: 15,
      riskLevel: 'high',
      coursesStarted: 0,
      coursesCompleted: 0,
      lessonsCompleted: 0,
      messagesThisWeek: 1,
      forumPostsThisWeek: 0,
      memberSince: new Date('2024-08-15'),
      lastActivityAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) // 5 days ago
    },
    {
      id: 'user_5',
      whopUserId: 'whop_user_5',
      name: 'Emma Thompson',
      username: 'emma_t',
      email: 'emma@example.com',
      memberStatus: 'joined',
      accessLevel: 'customer',
      offering: 'AutomationFlow Elite',
      totalSpent: 399.99,
      mrr: 79.99,
      engagementScore: 92,
      riskLevel: 'low',
      coursesStarted: 4,
      coursesCompleted: 4,
      lessonsCompleted: 28,
      messagesThisWeek: 15,
      forumPostsThisWeek: 5,
      memberSince: new Date('2024-01-01'),
      lastActivityAt: new Date()
    }
  ]

  for (const userData of testUsers) {
    await prisma.user.upsert({
      where: { whopUserId: userData.whopUserId },
      update: userData,
      create: {
        ...userData,
        companyId
      }
    })
  }

  console.log(`✅ Seeded ${testUsers.length} test users`)
  console.log('App should now be accessible at http://localhost:3000')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
