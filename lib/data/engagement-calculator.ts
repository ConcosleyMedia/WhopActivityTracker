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