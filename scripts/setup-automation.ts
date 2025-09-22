import { prisma } from '../lib/database'

async function setupDefaultAutomations(companyId: string) {
  const defaultRules = [
    {
      name: 'Welcome New Members',
      trigger: 'user_joined',
      delayMinutes: 60, // 1 hour delay
      messageTitle: 'Welcome to our community! 🎉',
      messageContent: 'Hi {{name}}, welcome to our community! We\'re excited to have you here. Check out our getting started guide to make the most of your membership.',
      frequency: 'once'
    },
    {
      name: 'Re-engage Inactive Users',
      trigger: 'no_activity_7_days',
      delayMinutes: 0,
      messageTitle: 'We miss you! Come back and see what\'s new',
      messageContent: 'Hi {{name}}, we noticed you haven\'t been active lately. We\'ve added some exciting new content that we think you\'ll love. Come check it out!',
      frequency: 'weekly'
    },
    {
      name: 'Course Completion Congratulations',
      trigger: 'course_completed',
      delayMinutes: 30,
      messageTitle: 'Congratulations on completing the course! 🎓',
      messageContent: 'Amazing work {{name}}! You\'ve completed another course. Ready for the next challenge? Here are some recommended next steps...',
      frequency: 'once'
    },
    {
      name: 'High Value User Check-in',
      trigger: 'high_value_inactive',
      delayMinutes: 0,
      messageTitle: 'How can we help you get back on track?',
      messageContent: 'Hi {{name}}, we noticed you haven\'t been active recently. As one of our valued members, we want to make sure you\'re getting the most out of your membership. Is there anything we can help you with?',
      frequency: 'once'
    }
  ]

  for (const rule of defaultRules) {
    await prisma.automationRule.upsert({
      where: {
        companyId_name: {
          companyId,
          name: rule.name
        }
      },
      update: rule,
      create: {
        ...rule,
        companyId
      }
    })
  }

  console.log(`Setup ${defaultRules.length} default automation rules`)
}

async function main() {
  const companyId = process.argv[2]

  if (!companyId) {
    console.error('Usage: tsx scripts/setup-automation.ts <companyId>')
    process.exit(1)
  }

  await setupDefaultAutomations(companyId)
}

main().catch(console.error)