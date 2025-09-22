# Whop Community Engagement App - Technical Architecture

## 🏗️ Project Structure

```
whop-engagement-app/
├── app/
│   ├── api/
│   │   ├── sync/route.ts              # Manual data sync endpoint
│   │   ├── webhooks/route.ts          # Whop webhook handler
│   │   ├── campaigns/
│   │   │   ├── create/route.ts        # Create message campaign
│   │   │   └── send/route.ts          # Send bulk messages
│   │   └── users/
│   │       ├── segments/route.ts      # Get user segments
│   │       └── [userId]/route.ts      # Individual user data
│   ├── dashboard/
│   │   ├── page.tsx                   # Main dashboard
│   │   ├── users/page.tsx             # User management
│   │   ├── campaigns/page.tsx         # Campaign management
│   │   └── analytics/page.tsx         # Performance analytics
│   ├── components/
│   │   ├── UserTable.tsx              # Filterable user list
│   │   ├── SegmentBuilder.tsx         # Dynamic segment creation
│   │   ├── MessageComposer.tsx        # Message template editor
│   │   ├── EngagementChart.tsx        # Analytics visualization
│   │   └── AutomationRules.tsx        # Automation configuration
│   └── lib/
│       ├── whop-sdk.ts                # Whop SDK configuration
│       ├── database.ts                # Database operations
│       ├── engagement-scoring.ts      # User scoring algorithms
│       ├── segmentation.ts            # User segmentation logic
│       └── message-templates.ts       # Message template system
├── lib/
│   ├── data/
│   │   ├── user-sync.ts              # Data synchronization
│   │   ├── engagement-calculator.ts   # Engagement metrics
│   │   └── campaign-manager.ts        # Campaign execution
│   ├── types/
│   │   ├── user.ts                   # User data types
│   │   ├── campaign.ts               # Campaign types
│   │   └── whop.ts                   # Whop API types
│   └── utils/
│       ├── date-helpers.ts           # Date utilities
│       ├── analytics.ts              # Analytics helpers
│       └── validation.ts             # Input validation
├── prisma/
│   ├── schema.prisma                 # Database schema
│   └── migrations/                   # Database migrations
├── package.json
├── .env.example
└── README.md
```

## 🗄️ Database Schema (Prisma)

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Company {
  id              String   @id
  name            String
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  
  users           User[]
  campaigns       Campaign[]
  automationRules AutomationRule[]
  
  @@map("companies")
}

model User {
  id                String   @id
  whopUserId        String   @unique
  companyId         String
  email             String?
  name              String
  username          String
  phone             String?
  
  // Membership data
  memberStatus      String   // "joined", "left", "drafted"
  accessLevel       String   // "admin", "customer", "no_access"
  totalSpent        Float    @default(0)
  mrr               Float    @default(0)
  memberSince       DateTime
  lastActivityAt    DateTime
  
  // Engagement metrics (calculated)
  engagementScore   Int      @default(0)
  riskLevel         String   @default("low") // "low", "medium", "high"
  
  // Course data
  coursesStarted    Int      @default(0)
  coursesCompleted  Int      @default(0)
  lessonsCompleted  Int      @default(0)
  
  // Social engagement
  messagesThisWeek  Int      @default(0)
  forumPostsThisWeek Int     @default(0)
  lastMessageAt     DateTime?
  lastForumPostAt   DateTime?
  
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  
  company           Company  @relation(fields: [companyId], references: [id])
  campaignRecipients CampaignRecipient[]
  lessonInteractions LessonInteraction[]
  
  @@map("users")
}

model LessonInteraction {
  id         String   @id @default(cuid())
  userId     String
  lessonId   String
  courseId   String
  completed  Boolean  @default(false)
  createdAt  DateTime @default(now())
  
  user       User     @relation(fields: [userId], references: [id])
  
  @@unique([userId, lessonId])
  @@map("lesson_interactions")
}

model Campaign {
  id          String   @id @default(cuid())
  companyId   String
  name        String
  title       String
  content     String
  
  // Targeting
  segmentType String   // "atRisk", "powerUsers", "courseCompletors", etc.
  userIds     String[] // Specific users targeted
  
  // Status & metrics
  status      String   @default("draft") // "draft", "sent", "scheduled"
  sentAt      DateTime?
  totalSent   Int      @default(0)
  deliveryRate Float   @default(0)
  responseRate Float   @default(0)
  
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  company     Company  @relation(fields: [companyId], references: [id])
  recipients  CampaignRecipient[]
  
  @@map("campaigns")
}

model CampaignRecipient {
  id           String   @id @default(cuid())
  campaignId   String
  userId       String
  delivered    Boolean  @default(false)
  opened       Boolean  @default(false)
  responded    Boolean  @default(false)
  deliveredAt  DateTime?
  openedAt     DateTime?
  respondedAt  DateTime?
  
  campaign     Campaign @relation(fields: [campaignId], references: [id])
  user         User     @relation(fields: [userId], references: [id])
  
  @@unique([campaignId, userId])
  @@map("campaign_recipients")
}

model AutomationRule {
  id              String   @id @default(cuid())
  companyId       String
  name            String
  trigger         String   // "user_joined", "no_activity_7_days", "course_completed"
  delayMinutes    Int      @default(0)
  messageTitle    String
  messageContent  String
  isActive        Boolean  @default(true)
  frequency       String   @default("once") // "once", "daily", "weekly"
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  
  company         Company  @relation(fields: [companyId], references: [id])
  
  @@map("automation_rules")
}
```

## 🔧 Core Data Synchronization

```typescript
// lib/data/user-sync.ts
import { whopSdk } from '@/lib/whop-sdk'
import { prisma } from '@/lib/database'
import { calculateEngagementScore } from './engagement-calculator'

export class UserSyncService {
  constructor(private companyId: string) {}
  
  async syncAllUsers() {
    console.log(`Starting full user sync for company ${this.companyId}`)
    
    // 1. Fetch all members from Whop
    const members = await this.fetchAllMembers()
    
    // 2. Fetch all experiences/apps
    const experiences = await this.fetchAllExperiences()
    
    // 3. Sync course data for each user
    const courseData = await this.fetchAllCourseProgress()
    
    // 4. Sync chat/forum activity
    const socialActivity = await this.fetchSocialActivity(experiences)
    
    // 5. Update database with enriched user data
    await this.updateUsersInDatabase(members, courseData, socialActivity)
    
    console.log(`Sync complete: ${members.length} users updated`)
  }
  
  private async fetchAllMembers() {
    let allMembers = []
    let hasNextPage = true
    let cursor = null
    
    while (hasNextPage) {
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
      
      allMembers.push(...response.members.nodes)
      hasNextPage = response.members.pageInfo.hasNextPage
      cursor = response.members.pageInfo.endCursor
    }
    
    return allMembers
  }
  
  private async fetchAllExperiences() {
    const response = await whopSdk.experiences.listExperiences({
      companyId: this.companyId,
      first: 100
    })
    
    return response.experiencesV2.nodes
  }
  
  private async fetchAllCourseProgress() {
    const courses = await whopSdk.courses.listCoursesForCompany({
      companyId: this.companyId,
      first: 50
    })
    
    const courseProgress = new Map()
    
    for (const course of courses.courses.nodes) {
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
                createdAt: new Date(lesson.lessonInteraction.createdAt)
              })
              
              if (lesson.lessonInteraction.completed) {
                userProgress.lessonsCompleted++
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
      if (experience.app.name === "Chat" || experience.app.name === "Forums") {
        try {
          const messages = await whopSdk.messages.listMessagesFromChat({
            chatExperienceId: experience.id
          })
          
          // Count messages per user in last 7 days
          const oneWeekAgo = new Date()
          oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
          
          messages.posts.forEach(post => {
            const postDate = new Date(parseInt(post.createdAt))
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
  
  private async updateUsersInDatabase(members, courseProgress, socialActivity) {
    for (const member of members) {
      const userId = member.user?.id
      if (!userId) continue
      
      const courseData = courseProgress.get(userId) || {
        coursesStarted: new Set(),
        lessonsCompleted: 0,
        interactions: []
      }
      
      const socialData = socialActivity.get(userId) || {
        messagesThisWeek: 0,
        forumPostsThisWeek: 0,
        lastMessageAt: null
      }
      
      // Calculate engagement score
      const engagementScore = calculateEngagementScore({
        totalSpent: member.totalSpent,
        memberSince: new Date(member.joinedAt),
        lastActivityAt: new Date(parseInt(member.updatedAtMs)),
        coursesCompleted: courseData.coursesStarted.size,
        lessonsCompleted: courseData.lessonsCompleted,
        messagesThisWeek: socialData.messagesThisWeek,
        forumPostsThisWeek: socialData.forumPostsThisWeek,
        memberStatus: member.status
      })
      
      // Upsert user data
      await prisma.user.upsert({
        where: { whopUserId: userId },
        update: {
          email: member.user.email,
          name: member.user.name,
          username: member.user.username,
          phone: member.phone,
          memberStatus: member.status,
          accessLevel: member.accessLevel,
          totalSpent: member.totalSpent,
          mrr: parseFloat(member.mrr?.replace('$', '') || '0'),
          lastActivityAt: new Date(parseInt(member.updatedAtMs)),
          engagementScore: engagementScore.score,
          riskLevel: engagementScore.riskLevel,
          coursesStarted: courseData.coursesStarted.size,
          lessonsCompleted: courseData.lessonsCompleted,
          messagesThisWeek: socialData.messagesThisWeek,
          forumPostsThisWeek: socialData.forumPostsThisWeek,
          lastMessageAt: socialData.lastMessageAt,
          updatedAt: new Date()
        },
        create: {
          whopUserId: userId,
          companyId: this.companyId,
          email: member.user.email,
          name: member.user.name,
          username: member.user.username,
          phone: member.phone,
          memberStatus: member.status,
          accessLevel: member.accessLevel,
          totalSpent: member.totalSpent,
          mrr: parseFloat(member.mrr?.replace('$', '') || '0'),
          memberSince: new Date(member.joinedAt),
          lastActivityAt: new Date(parseInt(member.updatedAtMs)),
          engagementScore: engagementScore.score,
          riskLevel: engagementScore.riskLevel,
          coursesStarted: courseData.coursesStarted.size,
          lessonsCompleted: courseData.lessonsCompleted,
          messagesThisWeek: socialData.messagesThisWeek,
          forumPostsThisWeek: socialData.forumPostsThisWeek,
          lastMessageAt: socialData.lastMessageAt
        }
      })
      
      // Sync lesson interactions
      for (const interaction of courseData.interactions) {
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
}
```

## 🧮 Engagement Scoring Algorithm

```typescript
// lib/data/engagement-calculator.ts
interface UserMetrics {
  totalSpent: number
  memberSince: Date
  lastActivityAt: Date
  coursesCompleted: number
  lessonsCompleted: number
  messagesThisWeek: number
  forumPostsThisWeek: number
  memberStatus: string
}

interface EngagementResult {
  score: number // 0-100
  riskLevel: 'low' | 'medium' | 'high'
  factors: {
    recency: number
    activity: number
    progress: number
    social: number
    financial: number
  }
}

export function calculateEngagementScore(metrics: UserMetrics): EngagementResult {
  const now = new Date()
  const daysSinceMember = Math.floor((now.getTime() - metrics.memberSince.getTime()) / (1000 * 60 * 60 * 24))
  const daysSinceActivity = Math.floor((now.getTime() - metrics.lastActivityAt.getTime()) / (1000 * 60 * 60 * 24))
  
  // Recency Score (0-25 points)
  let recencyScore = 25
  if (daysSinceActivity <= 1) recencyScore = 25
  else if (daysSinceActivity <= 3) recencyScore = 20
  else if (daysSinceActivity <= 7) recencyScore = 15
  else if (daysSinceActivity <= 14) recencyScore = 10
  else if (daysSinceActivity <= 30) recencyScore = 5
  else recencyScore = 0
  
  // Activity Score (0-25 points)
  const weeklyActivity = metrics.messagesThisWeek + metrics.forumPostsThisWeek
  let activityScore = Math.min(weeklyActivity * 2, 25)
  
  // Progress Score (0-25 points)
  let progressScore = 0
  progressScore += Math.min(metrics.coursesCompleted * 8, 15) // Up to 15 points for courses
  progressScore += Math.min(metrics.lessonsCompleted * 0.5, 10) // Up to 10 points for lessons
  
  // Social Score (0-15 points)
  let socialScore = Math.min(metrics.messagesThisWeek * 1.5, 15)
  
  // Financial Score (0-10 points)
  let financialScore = 0
  if (metrics.totalSpent >= 500) financialScore = 10
  else if (metrics.totalSpent >= 200) financialScore = 8
  else if (metrics.totalSpent >= 100) financialScore = 6
  else if (metrics.totalSpent >= 50) financialScore = 4
  else if (metrics.totalSpent > 0) financialScore = 2
  
  // Status penalties
  if (metrics.memberStatus === 'left') {
    recencyScore *= 0.1
    activityScore = 0
  }
  
  const totalScore = Math.round(recencyScore + activityScore + progressScore + socialScore + financialScore)
  
  // Determine risk level
  let riskLevel: 'low' | 'medium' | 'high' = 'low'
  if (totalScore < 30 || daysSinceActivity > 14) riskLevel = 'high'
  else if (totalScore < 60 || daysSinceActivity > 7) riskLevel = 'medium'
  
  return {
    score: Math.min(totalScore, 100),
    riskLevel,
    factors: {
      recency: recencyScore,
      activity: activityScore,
      progress: progressScore,
      social: socialScore,
      financial: financialScore
    }
  }
}
```

## 🎯 User Segmentation Engine

```typescript
// lib/segmentation.ts
import { prisma } from '@/lib/database'

export interface UserSegment {
  name: string
  description: string
  count: number
  users: User[]
  criteria: SegmentCriteria
}

export interface SegmentCriteria {
  engagementScore?: { min?: number, max?: number }
  riskLevel?: string[]
  daysSinceActivity?: { min?: number, max?: number }
  totalSpent?: { min?: number, max?: number }
  coursesCompleted?: { min?: number, max?: number }
  memberStatus?: string[]
  messagesThisWeek?: { min?: number, max?: number }
}

export class UserSegmentationService {
  constructor(private companyId: string) {}
  
  async getPreDefinedSegments(): Promise<UserSegment[]> {
    const segments = await Promise.all([
      this.getSegment('powerUsers', {
        engagementScore: { min: 80 },
        riskLevel: ['low'],
        coursesCompleted: { min: 2 }
      }),
      
      this.getSegment('atRisk', {
        riskLevel: ['high'],
        memberStatus: ['joined'],
        daysSinceActivity: { min: 14 }
      }),
      
      this.getSegment('courseJunkies', {
        coursesCompleted: { min: 3 },
        messagesThisWeek: { max: 2 }
      }),
      
      this.getSegment('socialButterflies', {
        messagesThisWeek: { min: 5 },
        coursesCompleted: { max: 1 }
      }),
      
      this.getSegment('newMembers', {
        daysSinceJoined: { max: 7 },
        coursesCompleted: { max: 0 }
      }),
      
      this.getSegment('highValue', {
        totalSpent: { min: 200 },
        memberStatus: ['joined']
      }),
      
      this.getSegment('courseStalled', {
        coursesStarted: { min: 1 },
        lessonsCompleted: { max: 3 },
        daysSinceActivity: { min: 7 }
      })
    ])
    
    return segments.filter(segment => segment.count > 0)
  }
  
  async getSegment(name: string, criteria: SegmentCriteria): Promise<UserSegment> {
    const where = this.buildWhereClause(criteria)
    
    const users = await prisma.user.findMany({
      where: {
        companyId: this.companyId,
        ...where
      },
      orderBy: { engagementScore: 'desc' }
    })
    
    return {
      name,
      description: this.getSegmentDescription(name, criteria),
      count: users.length,
      users,
      criteria
    }
  }
  
  private buildWhereClause(criteria: SegmentCriteria) {
    const where: any = {}
    
    if (criteria.engagementScore) {
      where.engagementScore = {}
      if (criteria.engagementScore.min !== undefined) {
        where.engagementScore.gte = criteria.engagementScore.min
      }
      if (criteria.engagementScore.max !== undefined) {
        where.engagementScore.lte = criteria.engagementScore.max
      }
    }
    
    if (criteria.riskLevel) {
      where.riskLevel = { in: criteria.riskLevel }
    }
    
    if (criteria.memberStatus) {
      where.memberStatus = { in: criteria.memberStatus }
    }
    
    if (criteria.daysSinceActivity) {
      const now = new Date()
      if (criteria.daysSinceActivity.min !== undefined) {
        const maxDate = new Date()
        maxDate.setDate(now.getDate() - criteria.daysSinceActivity.min)
        where.lastActivityAt = { lte: maxDate }
      }
      if (criteria.daysSinceActivity.max !== undefined) {
        const minDate = new Date()
        minDate.setDate(now.getDate() - criteria.daysSinceActivity.max)
        where.lastActivityAt = { gte: minDate }
      }
    }
    
    if (criteria.totalSpent) {
      where.totalSpent = {}
      if (criteria.totalSpent.min !== undefined) {
        where.totalSpent.gte = criteria.totalSpent.min
      }
      if (criteria.totalSpent.max !== undefined) {
        where.totalSpent.lte = criteria.totalSpent.max
      }
    }
    
    if (criteria.coursesCompleted) {
      where.coursesCompleted = {}
      if (criteria.coursesCompleted.min !== undefined) {
        where.coursesCompleted.gte = criteria.coursesCompleted.min
      }
      if (criteria.coursesCompleted.max !== undefined) {
        where.coursesCompleted.lte = criteria.coursesCompleted.max
      }
    }
    
    if (criteria.messagesThisWeek) {
      where.messagesThisWeek = {}
      if (criteria.messagesThisWeek.min !== undefined) {
        where.messagesThisWeek.gte = criteria.messagesThisWeek.min
      }
      if (criteria.messagesThisWeek.max !== undefined) {
        where.messagesThisWeek.lte = criteria.messagesThisWeek.max
      }
    }
    
    return where
  }
  
  private getSegmentDescription(name: string, criteria: SegmentCriteria): string {
    const descriptions = {
      powerUsers: "High engagement users with completed courses",
      atRisk: "Active subscribers with low recent activity", 
      courseJunkies: "Focus on learning, low social engagement",
      socialButterflies: "Active in chats but haven't completed courses",
      newMembers: "Recently joined, need onboarding",
      highValue: "High spending active members",
      courseStalled: "Started courses but haven't progressed"
    }
    
    return descriptions[name] || "Custom user segment"
  }
}
```

## 📨 Campaign Management System

```typescript
// lib/data/campaign-manager.ts
import { whopSdk } from '@/lib/whop-sdk'
import { prisma } from '@/lib/database'

export interface CampaignData {
  name: string
  title: string
  content: string
  segmentType: string
  userIds: string[]
}

export class CampaignManager {
  constructor(private companyId: string) {}
  
  async createCampaign(data: CampaignData) {
    const campaign = await prisma.campaign.create({
      data: {
        companyId: this.companyId,
        name: data.name,
        title: data.title,
        content: data.content,
        segmentType: data.segmentType,
        userIds: data.userIds,
        status: 'draft'
      }
    })
    
    return campaign
  }
  
  async sendCampaign(campaignId: string, experienceId: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: { company: true }
    })
    
    if (!campaign || campaign.status !== 'draft') {
      throw new Error('Campaign not found or already sent')
    }
    
    try {
      // Send via Whop notifications API
      await whopSdk.notifications.sendPushNotification({
        title: campaign.title,
        content: campaign.content,
        experienceId: experienceId,
        userIds: campaign.userIds
      })
      
      // Update campaign status
      await prisma.campaign.update({
        where: { id: campaignId },
        data: {
          status: 'sent',
          sentAt: new Date(),
          totalSent: campaign.userIds.length
        }
      })
      
      // Create recipient records for tracking
      const recipientData = campaign.userIds.map(userId => ({
        campaignId: campaignId,
        userId: userId,
        delivered: true,
        deliveredAt: new Date()
      }))
      
      await prisma.campaignRecipient.createMany({
        data: recipientData,
        skipDuplicates: true
      })
      
      return { success: true, messagesSent: campaign.userIds.length }
      
    } catch (error) {
      // Update campaign with error status
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'failed' }
      })
      
      throw error
    }
  }
  
  async getCampaignAnalytics(campaignId: string) {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        recipients: true
      }
    })
    
    if (!campaign) return null
    
    const totalSent = campaign.recipients.length
    const delivered = campaign.recipients.filter(r => r.delivered).length
    const opened = campaign.recipients.filter(r => r.opened).length
    const responded = campaign.recipients.filter(r => r.responded).length
    
    return {
      campaign: {
        name: campaign.name,
        sentAt: campaign.sentAt,
        status: campaign.status
      },
      metrics: {
        totalSent,
        delivered,
        opened,
        responded,
        deliveryRate: totalSent ? (delivered / totalSent * 100).toFixed(1) : '0',
        openRate: delivered ? (opened / delivered * 100).toFixed(1) : '0',
        responseRate: delivered ? (responded / delivered * 100).toFixed(1) : '0'
      }
    }
  }
}
```

## 🚀 API Routes

```typescript
// app/api/sync/route.ts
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
```

```typescript
// app/api/users/segments/route.ts
import { NextRequest } from 'next/server'
import { UserSegmentationService } from '@/lib/segmentation'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get('companyId')
    
    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }
    
    const segmentationService = new UserSegmentationService(companyId)
    const segments = await segmentationService.getPreDefinedSegments()
    
    return Response.json({ segments })
    
  } catch (error) {
    console.error('Segmentation error:', error)
    return Response.json({ 
      error: 'Failed to get user segments', 
      details: error.message 
    }, { status: 500 })
  }
}
```

```typescript
// app/api/campaigns/create/route.ts
import { NextRequest } from 'next/server'
import { CampaignManager } from '@/lib/data/campaign-manager'

export async function POST(request: NextRequest) {
  try {
    const { companyId, name, title, content, segmentType, userIds } = await request.json()
    
    if (!companyId || !name || !title || !content || !userIds?.length) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 })
    }
    
    const campaignManager = new CampaignManager(companyId)
    const campaign = await campaignManager.createCampaign({
      name,
      title,
      content,
      segmentType: segmentType || 'custom',
      userIds
    })
    
    return Response.json({ 
      success: true, 
      campaign: {
        id: campaign.id,
        name: campaign.name,
        targetCount: userIds.length
      }
    })
    
  } catch (error) {
    console.error('Campaign creation error:', error)
    return Response.json({ 
      error: 'Failed to create campaign', 
      details: error.message 
    }, { status: 500 })
  }
}
```

```typescript
// app/api/campaigns/send/route.ts
import { NextRequest } from 'next/server'
import { CampaignManager } from '@/lib/data/campaign-manager'

export async function POST(request: NextRequest) {
  try {
    const { campaignId, experienceId } = await request.json()
    
    if (!campaignId || !experienceId) {
      return Response.json({ error: 'Campaign ID and Experience ID required' }, { status: 400 })
    }
    
    const campaignManager = new CampaignManager('') // Company ID retrieved from campaign
    const result = await campaignManager.sendCampaign(campaignId, experienceId)
    
    return Response.json(result)
    
  } catch (error) {
    console.error('Campaign send error:', error)
    return Response.json({ 
      error: 'Failed to send campaign', 
      details: error.message 
    }, { status: 500 })
  }
}
```

## 🎨 Frontend Components

```typescript
// app/components/UserTable.tsx
'use client'

import { useState, useEffect } from 'react'
import { User } from '@prisma/client'

interface UserTableProps {
  companyId: string
  onSelectionChange: (selectedUsers: User[]) => void
}

export function UserTable({ companyId, onSelectionChange }: UserTableProps) {
  const [users, setUsers] = useState<User[]>([])
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
  const [filters, setFilters] = useState({
    riskLevel: '',
    engagementScore: { min: 0, max: 100 },
    memberStatus: ''
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchUsers()
  }, [companyId, filters])

  useEffect(() => {
    const selected = users.filter(user => selectedUsers.has(user.id))
    onSelectionChange(selected)
  }, [selectedUsers, users, onSelectionChange])

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/users?companyId=${companyId}&${new URLSearchParams(filters)}`)
      const data = await response.json()
      setUsers(data.users || [])
    } catch (error) {
      console.error('Failed to fetch users:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSelectUser = (userId: string) => {
    const newSelection = new Set(selectedUsers)
    if (newSelection.has(userId)) {
      newSelection.delete(userId)
    } else {
      newSelection.add(userId)
    }
    setSelectedUsers(newSelection)
  }

  const handleSelectAll = () => {
    if (selectedUsers.size === users.length) {
      setSelectedUsers(new Set())
    } else {
      setSelectedUsers(new Set(users.map(u => u.id)))
    }
  }

  const getRiskLevelColor = (riskLevel: string) => {
    switch (riskLevel) {
      case 'high': return 'text-red-600 bg-red-50'
      case 'medium': return 'text-yellow-600 bg-yellow-50'
      case 'low': return 'text-green-600 bg-green-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  if (loading) {
    return <div className="p-8 text-center">Loading users...</div>
  }

  return (
    <div className="bg-white shadow-sm rounded-lg">
      {/* Filters */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex flex-wrap gap-4">
          <select 
            value={filters.riskLevel} 
            onChange={(e) => setFilters({...filters, riskLevel: e.target.value})}
            className="px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">All Risk Levels</option>
            <option value="low">Low Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="high">High Risk</option>
          </select>

          <select 
            value={filters.memberStatus} 
            onChange={(e) => setFilters({...filters, memberStatus: e.target.value})}
            className="px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">All Statuses</option>
            <option value="joined">Active</option>
            <option value="left">Left</option>
            <option value="drafted">Drafted</option>
          </select>

          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Engagement:</label>
            <input 
              type="range" 
              min="0" 
              max="100" 
              value={filters.engagementScore.min}
              onChange={(e) => setFilters({
                ...filters, 
                engagementScore: {...filters.engagementScore, min: parseInt(e.target.value)}
              })}
              className="w-20"
            />
            <span className="text-sm text-gray-500">{filters.engagementScore.min}+</span>
          </div>
        </div>
      </div>

      {/* Selection Summary */}
      <div className="px-4 py-3 bg-gray-50 border-b">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-600">
            {selectedUsers.size} of {users.length} users selected
          </span>
          <button 
            onClick={handleSelectAll}
            className="text-sm text-blue-600 hover:text-blue-700"
          >
            {selectedUsers.size === users.length ? 'Deselect All' : 'Select All'}
          </button>
        </div>
      </div>

      {/* User Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                <input 
                  type="checkbox" 
                  checked={selectedUsers.size === users.length && users.length > 0}
                  onChange={handleSelectAll}
                  className="rounded border-gray-300"
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                User
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Engagement
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Risk Level
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Activity
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Spend
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map((user) => (
              <tr key={user.id} className="hover:bg-gray-50">
                <td className="px-4 py-4 whitespace-nowrap">
                  <input 
                    type="checkbox" 
                    checked={selectedUsers.has(user.id)}
                    onChange={() => handleSelectUser(user.id)}
                    className="rounded border-gray-300"
                  />
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center">
                      <span className="text-sm font-medium text-gray-600">
                        {user.name?.charAt(0)?.toUpperCase() || '?'}
                      </span>
                    </div>
                    <div className="ml-3">
                      <div className="text-sm font-medium text-gray-900">{user.name}</div>
                      <div className="text-sm text-gray-500">@{user.username}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="w-16 bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-blue-600 h-2 rounded-full" 
                        style={{ width: `${user.engagementScore}%` }}
                      ></div>
                    </div>
                    <span className="ml-2 text-sm text-gray-900">{user.engagementScore}</span>
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getRiskLevelColor(user.riskLevel)}`}>
                    {user.riskLevel}
                  </span>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                  <div>
                    <div>Courses: {user.coursesCompleted}</div>
                    <div>Messages: {user.messagesThisWeek}/week</div>
                  </div>
                </td>
                <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                  <div>
                    <div>${user.totalSpent.toFixed(2)}</div>
                    <div className="text-xs text-gray-500">${user.mrr.toFixed(2)}/mo</div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
```

```typescript
// app/components/MessageComposer.tsx
'use client'

import { useState } from 'react'
import { User } from '@prisma/client'

interface MessageComposerProps {
  selectedUsers: User[]
  onSendMessage: (title: string, content: string) => Promise<void>
}

export function MessageComposer({ selectedUsers, onSendMessage }: MessageComposerProps) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [sending, setSending] = useState(false)

  const messageTemplates = {
    welcome: {
      title: "Welcome to the community! 👋",
      content: "Hi {{name}}, welcome to our community! We're excited to have you here. Start by checking out our onboarding course to get the most out of your membership."
    },
    reEngage: {
      title: "We miss you! Come back and see what's new",
      content: "Hi {{name}}, we noticed you haven't been active lately. We've added some exciting new content that we think you'll love. Check it out!"
    },
    courseComplete: {
      title: "Congratulations on completing the course! 🎉",
      content: "Amazing work {{name}}! You've completed another course. Ready for the next challenge? Here are some recommended next steps..."
    },
    appreciation: {
      title: "Thank you for being an awesome member! ⭐",
      content: "Hi {{name}}, thank you for being such an engaged member of our community. Your participation makes this place special!"
    }
  }

  const handleTemplateSelect = (template: keyof typeof messageTemplates) => {
    const selected = messageTemplates[template]
    setTitle(selected.title)
    setContent(selected.content)
  }

  const handleSend = async () => {
    if (!title.trim() || !content.trim() || selectedUsers.length === 0) return

    setSending(true)
    try {
      await onSendMessage(title, content)
      setTitle('')
      setContent('')
    } catch (error) {
      console.error('Failed to send message:', error)
    } finally {
      setSending(false)
    }
  }

  const getPreviewContent = () => {
    if (selectedUsers.length === 0) return content

    const sampleUser = selectedUsers[0]
    return content
      .replace(/\{\{name\}\}/g, sampleUser.name || sampleUser.username)
      .replace(/\{\{username\}\}/g, sampleUser.username)
  }

  return (
    <div className="bg-white shadow-sm rounded-lg p-6">
      <div className="mb-4">
        <h3 className="text-lg font-medium text-gray-900">Compose Message</h3>
        <p className="text-sm text-gray-600">
          Sending to {selectedUsers.length} selected users
        </p>
      </div>

      {/* Quick Templates */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Quick Templates
        </label>
        <div className="flex flex-wrap gap-2">
          {Object.keys(messageTemplates).map((template) => (
            <button
              key={template}
              onClick={() => handleTemplateSelect(template as keyof typeof messageTemplates)}
              className="px-3 py-1 text-xs bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
            >
              {template.charAt(0).toUpperCase() + template.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Message Title */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Message Title
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter message title..."
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Message Content */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Message Content
        </label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your message here... Use {{name}} for personalization."
          rows={6}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p className="text-xs text-gray-500 mt-1">
          Available variables: {{`{{name}}`}}, {{`{{username}}`}}
        </p>
      </div>

      {/* Preview */}
      {selectedUsers.length > 0 && content && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h4 className="text-sm font-medium text-gray-700 mb-2">
            Preview (for {selectedUsers[0]?.name || selectedUsers[0]?.username}):
          </h4>
          <div className="text-sm">
            <div className="font-medium text-gray-900">{title}</div>
            <div className="text-gray-600 mt-1 whitespace-pre-wrap">{getPreviewContent()}</div>
          </div>
        </div>
      )}

      {/* Send Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSend}
          disabled={!title.trim() || !content.trim() || selectedUsers.length === 0 || sending}
          className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {sending ? 'Sending...' : `Send to ${selectedUsers.length} users`}
        </button>
      </div>
    </div>
  )
}
```

```typescript
// app/components/EngagementChart.tsx
'use client'

import { useEffect, useState } from 'react'

interface EngagementData {
  date: string
  totalUsers: number
  activeUsers: number
  engagementScore: number
}

interface EngagementChartProps {
  companyId: string
}

export function EngagementChart({ companyId }: EngagementChartProps) {
  const [data, setData] = useState<EngagementData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchEngagementData()
  }, [companyId])

  const fetchEngagementData = async () => {
    try {
      const response = await fetch(`/api/analytics/engagement?companyId=${companyId}`)
      const result = await response.json()
      setData(result.data || [])
    } catch (error) {
      console.error('Failed to fetch engagement data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-white p-6 rounded-lg shadow-sm">
        <div className="animate-pulse h-64 bg-gray-200 rounded"></div>
      </div>
    )
  }

  const maxEngagement = Math.max(...data.map(d => d.engagementScore))
  const maxUsers = Math.max(...data.map(d => d.totalUsers))

  return (
    <div className="bg-white p-6 rounded-lg shadow-sm">
      <h3 className="text-lg font-medium text-gray-900 mb-4">Engagement Trends</h3>
      
      <div className="relative h-64">
        <svg className="w-full h-full">
          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map(line => (
            <line
              key={line}
              x1="0"
              y1={`${100 - line}%`}
              x2="100%"
              y2={`${100 - line}%`}
              stroke="#f3f4f6"
              strokeWidth="1"
            />
          ))}
          
          {/* Engagement Score Line */}
          <polyline
            fill="none"
            stroke="#3b82f6"
            strokeWidth="2"
            points={data.map((d, i) => 
              `${(i / (data.length - 1)) * 100},${100 - (d.engagementScore / maxEngagement) * 100}`
            ).join(' ')}
          />
          
          {/* Data Points */}
          {data.map((d, i) => (
            <circle
              key={i}
              cx={`${(i / (data.length - 1)) * 100}%`}
              cy={`${100 - (d.engagementScore / maxEngagement) * 100}%`}
              r="3"
              fill="#3b82f6"
            />
          ))}
        </svg>
        
        {/* Y-axis labels */}
        <div className="absolute left-0 top-0 h-full flex flex-col justify-between text-xs text-gray-500">
          <span>{maxEngagement.toFixed(0)}</span>
          <span>{(maxEngagement * 0.75).toFixed(0)}</span>
          <span>{(maxEngagement * 0.5).toFixed(0)}</span>
          <span>{(maxEngagement * 0.25).toFixed(0)}</span>
          <span>0</span>
        </div>
      </div>
      
      {/* X-axis labels */}
      <div className="flex justify-between text-xs text-gray-500 mt-2">
        {data.map((d, i) => i % Math.ceil(data.length / 4) === 0 && (
          <span key={i}>{new Date(d.date).toLocaleDateString()}</span>
        ))}
      </div>
      
      {/* Legend */}
      <div className="flex items-center justify-center mt-4 gap-6">
        <div className="flex items-center">
          <div className="w-3 h-3 bg-blue-500 rounded-full mr-2"></div>
          <span className="text-sm text-gray-600">Average Engagement Score</span>
        </div>
      </div>
    </div>
  )
}
```

## 🏠 Main Dashboard

```typescript
// app/dashboard/page.tsx
'use client'

import { useState, useEffect } from 'react'
import { UserTable } from '@/components/UserTable'
import { MessageComposer } from '@/components/MessageComposer'
import { EngagementChart } from '@/components/EngagementChart'
import { User } from '@prisma/client'

export default function Dashboard() {
  const [companyId] = useState('biz_example') // Get from auth context
  const [selectedUsers, setSelectedUsers] = useState<User[]>([])
  const [syncing, setSyncing] = useState(false)
  const [segments, setSegments] = useState([])

  useEffect(() => {
    fetchSegments()
  }, [])

  const fetchSegments = async () => {
    try {
      const response = await fetch(`/api/users/segments?companyId=${companyId}`)
      const data = await response.json()
      setSegments(data.segments || [])
    } catch (error) {
      console.error('Failed to fetch segments:', error)
    }
  }

  const handleSync = async () => {
    setSyncing(true)
    try {
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId })
      })
      
      if (response.ok) {
        // Refresh segments after sync
        fetchSegments()
      }
    } catch (error) {
      console.error('Sync failed:', error)
    } finally {
      setSyncing(false)
    }
  }

  const handleSendMessage = async (title: string, content: string) => {
    try {
      // Create campaign
      const campaignResponse = await fetch('/api/campaigns/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          name: `Campaign - ${new Date().toLocaleDateString()}`,
          title,
          content,
          segmentType: 'manual',
          userIds: selectedUsers.map(u => u.whopUserId)
        })
      })
      
      const { campaign } = await campaignResponse.json()
      
      // Send campaign
      await fetch('/api/campaigns/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaignId: campaign.id,
          experienceId: 'exp_main' // Configure based on community setup
        })
      })
      
      alert(`Message sent successfully to ${selectedUsers.length} users!`)
      
    } catch (error) {
      console.error('Failed to send message:', error)
      alert('Failed to send message. Please try again.')
    }
  }

  const handleSegmentSelect = (segment: any) => {
    setSelectedUsers(segment.users)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h1 className="text-2xl font-bold text-gray-900">
              Community Engagement Dashboard
            </h1>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {syncing ? 'Syncing...' : 'Sync Data'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="text-2xl font-bold text-gray-900">{segments.reduce((total, s) => total + s.count, 0)}</div>
            <div className="text-sm text-gray-600">Total Users</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="text-2xl font-bold text-green-600">{segments.find(s => s.name === 'powerUsers')?.count || 0}</div>
            <div className="text-sm text-gray-600">Power Users</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="text-2xl font-bold text-red-600">{segments.find(s => s.name === 'atRisk')?.count || 0}</div>
            <div className="text-sm text-gray-600">At Risk</div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="text-2xl font-bold text-yellow-600">{segments.find(s => s.name === 'newMembers')?.count || 0}</div>
            <div className="text-sm text-gray-600">New Members</div>
          </div>
        </div>

        {/* Quick Segments */}
        <div className="mb-8">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Quick Segments</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {segments.map((segment) => (
              <button
                key={segment.name}
                onClick={() => handleSegmentSelect(segment)}
                className="p-4 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow text-left"
              >
                <div className="font-medium text-gray-900">{segment.name}</div>
                <div className="text-sm text-gray-600 mb-2">{segment.description}</div>
                <div className="text-lg font-bold text-blue-600">{segment.count} users</div>
              </button>
            ))}
          </div>
        </div>

        {/* Engagement Chart */}
        <div className="mb-8">
          <EngagementChart companyId={companyId} />
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* User Table */}
          <div className="lg:col-span-2">
            <UserTable 
              companyId={companyId} 
              onSelectionChange={setSelectedUsers}
            />
          </div>
          
          {/* Message Composer */}
          <div>
            <MessageComposer 
              selectedUsers={selectedUsers}
              onSendMessage={handleSendMessage}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
```

## 🔄 Environment & Configuration

```bash
# .env.example
DATABASE_URL="postgresql://username:password@localhost:5432/whop_engagement"
NEXT_PUBLIC_WHOP_APP_ID="app_your_app_id"
WHOP_API_KEY="your_whop_api_key"
NEXT_PUBLIC_WHOP_COMPANY_ID="biz_your_company_id"
NEXT_PUBLIC_WHOP_AGENT_USER_ID="user_your_agent_id"
WHOP_WEBHOOK_SECRET="your_webhook_secret"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-secret-key"
```

```json
// package.json
{
  "name": "whop-engagement-app",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "db:push": "prisma db push",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "sync": "tsx scripts/sync-users.ts"
  },
  "dependencies": {
    "@whop/api": "^latest",
    "@prisma/client": "^5.0.0",
    "next": "14.0.0",
    "react": "^18",
    "react-dom": "^18",
    "prisma": "^5.0.0",
    "tailwindcss": "^3.3.0",
    "typescript": "^5",
    "@types/node": "^20",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "recharts": "^2.8.0",
    "date-fns": "^2.30.0",
    "clsx": "^2.0.0"
  },
  "devDependencies": {
    "eslint": "^8",
    "eslint-config-next": "14.0.0",
    "autoprefixer": "^10.0.1",
    "postcss": "^8",
    "tsx": "^4.0.0"
  }
}
```

## 🔧 Whop SDK Configuration

```typescript
// lib/whop-sdk.ts
import { WhopServerSdk } from "@whop/api";

export const whopSdk = WhopServerSdk({
  appId: process.env.NEXT_PUBLIC_WHOP_APP_ID!,
  appApiKey: process.env.WHOP_API_KEY!,
  onBehalfOfUserId: process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID,
  companyId: process.env.NEXT_PUBLIC_WHOP_COMPANY_ID,
});

// Utility function to get main experience ID
export async function getMainExperienceId(companyId: string): Promise<string> {
  try {
    const experiences = await whopSdk.experiences.listExperiences({
      companyId,
      first: 1,
      onAccessPass: true
    });
    
    return experiences.experiencesV2.nodes[0]?.id || '';
  } catch (error) {
    console.error('Failed to get main experience ID:', error);
    return '';
  }
}
```

```typescript
// lib/database.ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

## 🤖 Automation System

```typescript
// lib/automation/automation-engine.ts
import { prisma } from '@/lib/database'
import { whopSdk } from '@/lib/whop-sdk'
import { CampaignManager } from '@/lib/data/campaign-manager'

export class AutomationEngine {
  constructor(private companyId: string) {}
  
  async processAutomationRules() {
    const rules = await prisma.automationRule.findMany({
      where: {
        companyId: this.companyId,
        isActive: true
      }
    })
    
    console.log(`Processing ${rules.length} automation rules`)
    
    for (const rule of rules) {
      try {
        await this.processRule(rule)
      } catch (error) {
        console.error(`Failed to process rule ${rule.id}:`, error)
      }
    }
  }
  
  private async processRule(rule: any) {
    const eligibleUsers = await this.findEligibleUsers(rule)
    
    if (eligibleUsers.length === 0) {
      console.log(`No eligible users for rule: ${rule.name}`)
      return
    }
    
    // Check if we've already sent to these users based on frequency
    const filteredUsers = await this.filterByFrequency(eligibleUsers, rule)
    
    if (filteredUsers.length === 0) {
      console.log(`All users already contacted for rule: ${rule.name}`)
      return
    }
    
    // Create and send campaign
    const campaignManager = new CampaignManager(this.companyId)
    const campaign = await campaignManager.createCampaign({
      name: `Auto: ${rule.name} - ${new Date().toISOString()}`,
      title: rule.messageTitle,
      content: rule.messageContent,
      segmentType: 'automation',
      userIds: filteredUsers.map(u => u.whopUserId)
    })
    
    // Add delay if specified
    if (rule.delayMinutes > 0) {
      setTimeout(async () => {
        await campaignManager.sendCampaign(campaign.id, 'exp_main')
      }, rule.delayMinutes * 60 * 1000)
    } else {
      await campaignManager.sendCampaign(campaign.id, 'exp_main')
    }
    
    console.log(`Sent automation message to ${filteredUsers.length} users: ${rule.name}`)
  }
  
  private async findEligibleUsers(rule: any) {
    const now = new Date()
    
    switch (rule.trigger) {
      case 'user_joined':
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            memberSince: {
              gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) // Last 24 hours
            }
          }
        })
        
      case 'no_activity_7_days':
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            lastActivityAt: {
              lte: sevenDaysAgo
            },
            engagementScore: {
              lt: 50 // Low engagement
            }
          }
        })
        
      case 'course_completed':
        // Users who completed a course in the last 24 hours
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            lessonInteractions: {
              some: {
                completed: true,
                createdAt: {
                  gte: new Date(now.getTime() - 24 * 60 * 60 * 1000)
                }
              }
            }
          }
        })
        
      case 'high_value_inactive':
        const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
        return prisma.user.findMany({
          where: {
            companyId: this.companyId,
            memberStatus: 'joined',
            totalSpent: {
              gte: 200 // High value
            },
            lastActivityAt: {
              lte: fourteenDaysAgo
            }
          }
        })
        
      default:
        return []
    }
  }
  
  private async filterByFrequency(users: any[], rule: any) {
    if (rule.frequency === 'once') {
      // Check if users have already received this automation
      const previouslySent = await prisma.campaignRecipient.findMany({
        where: {
          userId: { in: users.map(u => u.id) },
          campaign: {
            segmentType: 'automation',
            name: { contains: rule.name }
          }
        },
        select: { userId: true }
      })
      
      const sentUserIds = new Set(previouslySent.map(r => r.userId))
      return users.filter(u => !sentUserIds.has(u.id))
    }
    
    if (rule.frequency === 'weekly') {
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      const recentlySent = await prisma.campaignRecipient.findMany({
        where: {
          userId: { in: users.map(u => u.id) },
          deliveredAt: { gte: oneWeekAgo },
          campaign: {
            segmentType: 'automation',
            name: { contains: rule.name }
          }
        },
        select: { userId: true }
      })
      
      const sentUserIds = new Set(recentlySent.map(r => r.userId))
      return users.filter(u => !sentUserIds.has(u.id))
    }
    
    return users
  }
}
```

## 📊 Advanced Analytics

```typescript
// lib/analytics/engagement-analytics.ts
import { prisma } from '@/lib/database'
import { subDays, format } from 'date-fns'

export class EngagementAnalytics {
  constructor(private companyId: string) {}
  
  async getEngagementTrends(days: number = 30) {
    const endDate = new Date()
    const startDate = subDays(endDate, days)
    
    // Get daily engagement snapshots
    const trends = []
    
    for (let i = 0; i < days; i++) {
      const date = subDays(endDate, i)
      const dateStr = format(date, 'yyyy-MM-dd')
      
      const users = await prisma.user.findMany({
        where: {
          companyId: this.companyId,
          memberSince: { lte: date }
        }
      })
      
      const totalUsers = users.length
      const activeUsers = users.filter(u => 
        u.lastActivityAt && u.lastActivityAt >= subDays(date, 7)
      ).length
      
      const avgEngagement = totalUsers > 0 
        ? users.reduce((sum, u) => sum + u.engagementScore, 0) / totalUsers 
        : 0
      
      trends.unshift({
        date: dateStr,
        totalUsers,
        activeUsers,
        engagementScore: Math.round(avgEngagement),
        activityRate: totalUsers > 0 ? Math.round((activeUsers / totalUsers) * 100) : 0
      })
    }
    
    return trends
  }
  
  async getCampaignPerformance(campaignId?: string) {
    const where = campaignId 
      ? { id: campaignId }
      : { companyId: this.companyId }
    
    const campaigns = await prisma.campaign.findMany({
      where,
      include: {
        recipients: true
      },
      orderBy: { sentAt: 'desc' }
    })
    
    return campaigns.map(campaign => {
      const recipients = campaign.recipients
      const totalSent = recipients.length
      const delivered = recipients.filter(r => r.delivered).length
      const opened = recipients.filter(r => r.opened).length
      const responded = recipients.filter(r => r.responded).length
      
      return {
        id: campaign.id,
        name: campaign.name,
        title: campaign.title,
        sentAt: campaign.sentAt,
        segmentType: campaign.segmentType,
        metrics: {
          totalSent,
          delivered,
          opened,
          responded,
          deliveryRate: totalSent ? ((delivered / totalSent) * 100).toFixed(1) : '0',
          openRate: delivered ? ((opened / delivered) * 100).toFixed(1) : '0',
          responseRate: delivered ? ((responded / delivered) * 100).toFixed(1) : '0'
        }
      }
    })
  }
  
  async getSegmentHealth() {
    const users = await prisma.user.findMany({
      where: { companyId: this.companyId }
    })
    
    const total = users.length
    const segments = {
      powerUsers: users.filter(u => u.engagementScore >= 80 && u.riskLevel === 'low'),
      atRisk: users.filter(u => u.riskLevel === 'high' && u.memberStatus === 'joined'),
      newMembers: users.filter(u => {
        const daysSince = Math.floor((Date.now() - u.memberSince.getTime()) / (1000 * 60 * 60 * 24))
        return daysSince <= 7
      }),
      highValue: users.filter(u => u.totalSpent >= 200 && u.memberStatus === 'joined'),
      churned: users.filter(u => u.memberStatus === 'left'),
      courseActive: users.filter(u => u.coursesStarted > 0 && u.coursesCompleted < u.coursesStarted),
      socialActive: users.filter(u => u.messagesThisWeek > 0 || u.forumPostsThisWeek > 0)
    }
    
    return {
      total,
      segments: Object.entries(segments).map(([name, users]) => ({
        name,
        count: users.length,
        percentage: total > 0 ? ((users.length / total) * 100).toFixed(1) : '0',
        avgEngagement: users.length > 0 
          ? Math.round(users.reduce((sum, u) => sum + u.engagementScore, 0) / users.length)
          : 0
      }))
    }
  }
  
  async getUserJourney(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        lessonInteractions: {
          orderBy: { createdAt: 'asc' }
        },
        campaignRecipients: {
          include: { campaign: true },
          orderBy: { deliveredAt: 'desc' }
        }
      }
    })
    
    if (!user) return null
    
    const journey = []
    
    // Membership start
    journey.push({
      date: user.memberSince,
      type: 'membership',
      event: 'Joined community',
      details: `Started as ${user.memberStatus} member`
    })
    
    // Course interactions
    user.lessonInteractions.forEach(interaction => {
      journey.push({
        date: interaction.createdAt,
        type: 'learning',
        event: interaction.completed ? 'Completed lesson' : 'Started lesson',
        details: `Course: ${interaction.courseId}, Lesson: ${interaction.lessonId}`
      })
    })
    
    // Campaign interactions
    user.campaignRecipients.forEach(recipient => {
      if (recipient.deliveredAt) {
        journey.push({
          date: recipient.deliveredAt,
          type: 'communication',
          event: 'Received message',
          details: recipient.campaign.title
        })
      }
      
      if (recipient.respondedAt) {
        journey.push({
          date: recipient.respondedAt,
          type: 'engagement',
          event: 'Responded to message',
          details: recipient.campaign.title
        })
      }
    })
    
    // Sort by date
    journey.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    
    return {
      user: {
        name: user.name,
        username: user.username,
        memberSince: user.memberSince,
        engagementScore: user.engagementScore,
        riskLevel: user.riskLevel,
        totalSpent: user.totalSpent
      },
      journey
    }
  }
}
```

## 🔄 Webhook Handler

```typescript
// app/api/webhooks/route.ts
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
```

## 📱 Additional API Routes

```typescript
// app/api/users/route.ts
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/database'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get('companyId')
    const riskLevel = searchParams.get('riskLevel')
    const memberStatus = searchParams.get('memberStatus')
    const minEngagement = parseInt(searchParams.get('minEngagement') || '0')
    
    if (!companyId) {
      return Response.json({ error: 'Company ID required' }, { status: 400 })
    }
    
    const where: any = { companyId }
    
    if (riskLevel) where.riskLevel = riskLevel
    if (memberStatus) where.memberStatus = memberStatus
    if (minEngagement > 0) where.engagementScore = { gte: minEngagement }
    
    const users = await prisma.user.findMany({
      where,
      orderBy: { engagementScore: 'desc' },
      take: 500 // Limit for performance
    })
    
    return Response.json({ users })
    
  } catch (error) {
    console.error('Users fetch error:', error)
    return Response.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
}
```

```typescript
// app/api/analytics/engagement/route.ts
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
```

## 🚀 Deployment Scripts

```typescript
// scripts/sync-users.ts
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
```

```typescript
// scripts/setup-automation.ts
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
```

## 📋 Getting Started Guide

```markdown
# Getting Started with Whop Community Engagement App

## Prerequisites
- Node.js 18+
- PostgreSQL database
- Whop app credentials

## Setup Steps

1. **Clone and install dependencies**
   ```bash
   git clone <repo-url>
   cd whop-engagement-app
   npm install
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Fill in your Whop app credentials and database URL
   ```

3. **Set up database**
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Initial data sync**
   ```bash
   npm run sync biz_your_company_id
   ```

5. **Set up automation rules**
   ```bash
   tsx scripts/setup-automation.ts biz_your_company_id
   ```

6. **Run the app**
   ```bash
   npm run dev
   ```

## Production Deployment

1. **Build the app**
   ```bash
   npm run build
   ```

2. **Set up cron jobs for automation**
   ```bash
   # Add to crontab for hourly automation processing
   0 * * * * cd /path/to/app && npm run automation
   
   # Daily data sync
   0 2 * * * cd /path/to/app && npm run sync biz_your_company_id
   ```

3. **Configure webhooks**
   - Go to your Whop app settings
   - Add webhook URL: `https://yourapp.com/api/webhooks`
   - Subscribe to: membership_went_valid, membership_went_invalid, payment_succeeded

## Usage

1. **Dashboard**: View community overview and engagement metrics
2. **User Management**: Filter and segment users by engagement criteria  
3. **Messaging**: Send targeted messages to specific user segments
4. **Automation**: Set up automated message flows based on user behavior
5. **Analytics**: Track campaign performance and engagement trends
```

This complete technical architecture provides everything needed to build a sophisticated Whop community engagement app. The system handles data synchronization, user segmentation, automated messaging, and performance analytics - essentially creating a powerful CRM specifically designed for Whop creators.