'use client'

import { useState, useEffect } from 'react'
import { User } from '@prisma/client'

interface UserTableProps {
  companyId: string
  offerings: string[]
  onSelectionChange: (selectedUsers: User[]) => void
}

export function UserTable({ companyId, offerings, onSelectionChange }: UserTableProps) {
  const [users, setUsers] = useState<User[]>([])
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
  const [filters, setFilters] = useState({
    riskLevel: '',
    offering: '',
    engagementScore: { min: 0, max: 100 },
    memberStatus: '',
    joinedAfter: '',
    joinedBefore: '',
    sort: 'activity_desc'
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
      const params = new URLSearchParams({ companyId })

      if (filters.riskLevel) params.set('riskLevel', filters.riskLevel)
      if (filters.memberStatus) params.set('memberStatus', filters.memberStatus)
      if (filters.offering) params.set('offering', filters.offering)
      params.set('minEngagement', String(filters.engagementScore.min))
      if (filters.joinedAfter) params.set('joinedAfter', filters.joinedAfter)
      if (filters.joinedBefore) params.set('joinedBefore', filters.joinedBefore)
      if (filters.sort) params.set('sort', filters.sort)

      const response = await fetch(`/api/users?${params.toString()}`)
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

          <select
            value={filters.offering}
            onChange={(e) => setFilters({...filters, offering: e.target.value})}
            className="px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">All Offerings</option>
            {offerings.map((offering) => (
              <option key={offering} value={offering}>{offering}</option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Joined After:</label>
            <input
              type="date"
              value={filters.joinedAfter}
              onChange={(e) => setFilters({ ...filters, joinedAfter: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Joined Before:</label>
            <input
              type="date"
              value={filters.joinedBefore}
              onChange={(e) => setFilters({ ...filters, joinedBefore: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>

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

          <select
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="activity_desc">Activity (High → Low)</option>
            <option value="activity_asc">Activity (Low → High)</option>
            <option value="joined_desc">Newest Members</option>
            <option value="joined_asc">Oldest Members</option>
            <option value="engagement_desc">Engagement (High → Low)</option>
            <option value="engagement_asc">Engagement (Low → High)</option>
          </select>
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
                Offering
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
                  {user.offering || 'Unknown'}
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
