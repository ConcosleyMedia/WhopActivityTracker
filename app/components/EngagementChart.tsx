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