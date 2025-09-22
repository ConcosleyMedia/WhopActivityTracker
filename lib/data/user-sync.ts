import { whopSdk } from '@/lib/whop-sdk'
import { prisma } from '@/lib/database'
import { calculateEngagementScore } from './engagement-calculator'

export class UserSyncService {
  constructor(private companyId: string) {}

  async syncAllUsers() {
    console.log(`Starting full user sync for company ${this.companyId}`)

    // 1. Fetch all members from Whop
    const members = await this.fetchAllMembers()

    // 1b. Fetch membership offerings for each user
    const membershipOfferings = await this.fetchMembershipOfferings()

    // 2. Fetch all experiences/apps
    const experiences = await this.fetchAllExperiences()

    // 3. Sync course data for each user
    const courseData = await this.fetchAllCourseProgress()

    // 4. Sync chat/forum activity
    const socialActivity = await this.fetchSocialActivity(experiences)

    // 5. Update database with enriched user data
    await this.updateUsersInDatabase(members, courseData, socialActivity, membershipOfferings)

    console.log(`Sync complete: ${members.length} users updated`)
  }

  async syncSpecificUser(userId: string) {
    console.log(`Syncing specific user: ${userId}`)

    try {
      const member = await this.fetchMemberByUserId(userId)

      if (!member) {
        console.log(`User ${userId} not found`)
        return
      }

      const membershipOfferings = await this.fetchMembershipOfferings()

      // Sync this specific user
      await this.updateUsersInDatabase([member], new Map(), new Map(), membershipOfferings)
      console.log(`User ${userId} synced successfully`)
    } catch (error) {
      console.error(`Failed to sync user ${userId}:`, error)
    }
  }

  private async fetchAllMembers() {
    let allMembers = []
    let hasNextPage = true
    let cursor = null

    try {
      while (hasNextPage) {
        console.log(`Fetching members page${cursor ? ` after ${cursor}` : ''}...`)

        const response = await whopSdk.companies.listMembers({
          companyId: this.companyId,
          first: 100,
          after: cursor,
          order: "most_recent_action",
          filters: {
            // Get all statuses
            statuses: ["joined", "left", "drafted"],
          }
        })

        console.log('Response received:', !!response)

        const membersConnection = response?.members
        if (!membersConnection) {
          console.warn('Invalid response structure:', response)
          break
        }

        const members = membersConnection.nodes || []
        console.log(`Found ${members.length} members in this page`)

        allMembers.push(...members)
        hasNextPage = membersConnection.pageInfo?.hasNextPage || false
        cursor = membersConnection.pageInfo?.endCursor || null
      }
    } catch (error) {
      console.error('Error fetching members:', error)
      throw error
    }

    console.log(`Total members fetched: ${allMembers.length}`)
    return allMembers
  }

  private async fetchMemberByUserId(userId: string) {
    let cursor: string | null = null

    try {
      while (true) {
        const response = await whopSdk.companies.listMembers({
          companyId: this.companyId,
          first: 100,
          after: cursor ?? undefined,
          order: "most_recent_action",
          filters: {
            statuses: ["joined", "left", "drafted"],
          }
        })

        const membersConnection = response?.members
        if (!membersConnection) {
          console.warn('Invalid response structure while fetching specific user:', response)
          return null
        }

        const match = membersConnection.nodes?.find(member => member.user?.id === userId)
        if (match) {
          return match
        }

        if (!membersConnection.pageInfo?.hasNextPage) {
          return null
        }

        cursor = membersConnection.pageInfo?.endCursor ?? null
      }
    } catch (error) {
      console.error('Error fetching member by user ID:', error)
      throw error
    }
  }

  private async fetchAllExperiences() {
    const response = await whopSdk.experiences.listExperiences({
      companyId: this.companyId,
      first: 100
    })

    return response?.experiencesV2?.nodes ?? []
  }

  private async fetchAllCourseProgress() {
    const courses = await whopSdk.courses.listCoursesForCompany({
      companyId: this.companyId,
      first: 50
    })

    const courseProgress = new Map()

    for (const course of courses?.courses?.nodes ?? []) {
      if (!course?.id) continue
      try {
        const interactions = await whopSdk.courses.getUserLessonInteractions({
          courseId: course.id
        })

        // Process lesson interactions per user
        interactions.chapters.forEach(chapter => {
          chapter.lessons.forEach(lesson => {
            if (lesson.lessonInteraction) {
              const userId = lesson.lessonInteraction.userId || 'current_user'
              if (!courseProgress.has(userId)) {
                courseProgress.set(userId, {
                  coursesStarted: new Set(),
                  coursesCompleted: new Set(),
                  lessonsCompleted: 0,
                  interactions: []
                })
              }

              const userProgress = courseProgress.get(userId)
              userProgress.coursesStarted.add(course.id)
              userProgress.interactions.push({
                lessonId: lesson.id,
                courseId: course.id,
                completed: lesson.lessonInteraction.completed,
                createdAt: this.toDate(lesson.lessonInteraction.createdAt)
              })

              if (lesson.lessonInteraction.completed) {
                userProgress.lessonsCompleted++
                userProgress.coursesCompleted.add(course.id)
              }
            }
          })
        })
      } catch (error) {
        console.warn(`Could not fetch course progress for ${course.id}:`, error.message)
      }
    }

    return courseProgress
  }

  private async fetchSocialActivity(experiences) {
    const socialActivity = new Map()

    for (const experience of experiences) {
      if (!experience?.id) continue
      if (experience?.app?.name === "Chat" || experience?.app?.name === "Forums") {
        try {
          const messages = await whopSdk.messages.listMessagesFromChat({
            chatExperienceId: experience.id
          })

          const posts = Array.isArray(messages?.posts) ? messages.posts : []
          if (!posts.length) continue

          // Count messages per user in last 7 days
          const oneWeekAgo = new Date()
          oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)

          posts.forEach(post => {
            if (!post?.user?.id) return

            const postDate = this.toDate(post.createdAt)
            if (postDate >= oneWeekAgo) {
              const userId = post.user.id
              if (!socialActivity.has(userId)) {
                socialActivity.set(userId, {
                  messagesThisWeek: 0,
                  forumPostsThisWeek: 0,
                  lastMessageAt: null
                })
              }

              const activity = socialActivity.get(userId)
              if (experience.app.name === "Chat") {
                activity.messagesThisWeek++
              } else {
                activity.forumPostsThisWeek++
              }

              if (!activity.lastMessageAt || postDate > activity.lastMessageAt) {
                activity.lastMessageAt = postDate
              }
            }
          })
        } catch (error) {
          console.warn(`Could not fetch messages for ${experience.id}:`, error.message)
        }
      }
    }

    return socialActivity
  }

  private async updateUsersInDatabase(members, courseProgress, socialActivity, membershipOfferings = new Map()) {
    for (const member of members) {
      const memberUser = member?.user
      const userId = memberUser?.id
      if (!userId) continue

      const totalSpent = this.parseNumeric(member.totalSpent)
      const mrr = this.parseNumeric(member.mrr)
      const memberSince = this.toDate(member.joinedAt)
      const lastActivityAt = this.toDate(member.updatedAtMs)
      const memberStatus = member.status ?? 'joined'
      const accessLevel = member.accessLevel ?? 'customer'
      const offering = membershipOfferings.get(userId) ?? 'Unknown'

      const courseData = courseProgress.get(userId) || {
        coursesStarted: new Set(),
        coursesCompleted: new Set(),
        lessonsCompleted: 0,
        interactions: []
      }

      const coursesStartedCount = courseData.coursesStarted instanceof Set ? courseData.coursesStarted.size : 0
      const coursesCompletedCount = courseData.coursesCompleted instanceof Set ? courseData.coursesCompleted.size : 0
      const lessonsCompleted = courseData.lessonsCompleted ?? 0
      const interactions = Array.isArray(courseData.interactions) ? courseData.interactions : []

      const socialData = socialActivity.get(userId) || {
        messagesThisWeek: 0,
        forumPostsThisWeek: 0,
        lastMessageAt: null
      }

      const messagesThisWeek = socialData.messagesThisWeek ?? 0
      const forumPostsThisWeek = socialData.forumPostsThisWeek ?? 0
      const lastMessageAt = socialData.lastMessageAt ? this.toDate(socialData.lastMessageAt) : null

      // Calculate engagement score
      const engagementScore = calculateEngagementScore({
        totalSpent,
        memberSince,
        lastActivityAt,
        coursesCompleted: coursesCompletedCount,
        lessonsCompleted,
        messagesThisWeek,
        forumPostsThisWeek,
        memberStatus
      })

      const displayName = memberUser.name?.trim() || memberUser.username || 'Whop Member'

      // Upsert user data
      await prisma.user.upsert({
        where: { whopUserId: userId },
        update: {
          email: memberUser.email || null,
          name: displayName,
          username: memberUser.username,
          phone: member.phone || null,
          memberStatus,
          accessLevel,
          offering,
          totalSpent,
          mrr,
          lastActivityAt,
          engagementScore: engagementScore.score,
          riskLevel: engagementScore.riskLevel,
          coursesStarted: coursesStartedCount,
          coursesCompleted: coursesCompletedCount,
          lessonsCompleted,
          messagesThisWeek,
          forumPostsThisWeek,
          lastMessageAt,
          updatedAt: new Date()
        },
        create: {
          id: userId,
          whopUserId: userId,
          companyId: this.companyId,
          email: memberUser.email || null,
          name: displayName,
          username: memberUser.username,
          phone: member.phone || null,
          memberStatus,
          accessLevel,
          offering,
          totalSpent,
          mrr,
          memberSince,
          lastActivityAt,
          engagementScore: engagementScore.score,
          riskLevel: engagementScore.riskLevel,
          coursesStarted: coursesStartedCount,
          coursesCompleted: coursesCompletedCount,
          lessonsCompleted,
          messagesThisWeek,
          forumPostsThisWeek,
          lastMessageAt
        }
      })

      // Sync lesson interactions
      for (const interaction of interactions) {
        await prisma.lessonInteraction.upsert({
          where: {
            userId_lessonId: {
              userId: userId,
              lessonId: interaction.lessonId
            }
          },
          update: {
            completed: interaction.completed
          },
          create: {
            userId: userId,
            lessonId: interaction.lessonId,
            courseId: interaction.courseId,
            completed: interaction.completed,
            createdAt: interaction.createdAt
          }
        })
      }
    }
  }

  private async fetchMembershipOfferings() {
    const offerings = new Map()
    let cursor: string | null = null
    let hasNextPage = true

    const activeStatuses = new Set([
      'active',
      'trialing',
      'past_due',
      'pending',
      'completed',
      'paused'
    ])

    try {
      while (hasNextPage) {
        const response = await whopSdk.companies.listMemberships({
          companyId: this.companyId,
          first: 100,
          after: cursor ?? undefined
        })

        const membershipsConnection = response?.memberships
        if (!membershipsConnection) {
          console.warn('Invalid response structure while fetching memberships:', response)
          break
        }

        for (const membership of membershipsConnection.nodes ?? []) {
          const userId = membership?.member?.id
          if (!userId) continue

          const status = (membership.status || '').toLowerCase()
          const passTitle = membership?.accessPass?.title?.trim()
          const planId = membership?.plan?.id
          const offeringName = passTitle || planId || 'Unknown'

          if (!offerings.has(userId)) {
            offerings.set(userId, offeringName)
            continue
          }

          if (activeStatuses.has(status)) {
            offerings.set(userId, offeringName)
          }
        }

        hasNextPage = membershipsConnection.pageInfo?.hasNextPage ?? false
        cursor = membershipsConnection.pageInfo?.endCursor ?? null
      }
    } catch (error) {
      console.error('Error fetching membership offerings:', error)
    }

    return offerings
  }

  private parseNumeric(value: unknown): number {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : 0
    }

    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (!trimmed) return 0

      const direct = Number(trimmed)
      if (!Number.isNaN(direct)) return direct

      const cleaned = Number(trimmed.replace(/[^0-9.-]/g, ''))
      return Number.isNaN(cleaned) ? 0 : cleaned
    }

    return 0
  }

  private toDate(value: unknown): Date {
    if (!value) {
      return new Date()
    }

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? new Date() : value
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return new Date()
      const ms = value > 1e12 ? value : value * 1000
      return new Date(ms)
    }

    if (typeof value === 'string') {
      const numeric = Number(value)
      if (!Number.isNaN(numeric)) {
        return this.toDate(numeric)
      }

      const parsed = new Date(value)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed
      }
    }

    return new Date()
  }
}
