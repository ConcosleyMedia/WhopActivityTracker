'use client'

import { useState, useEffect } from 'react'
import { UserTable } from '../components/UserTable'
import { MessageComposer } from '../components/MessageComposer'
import { User } from '@prisma/client'

export default function Dashboard() {
  const [companyId] = useState('biz_TL66Q5P2766ocX') // Get from auth context
  const [selectedUsers, setSelectedUsers] = useState<User[]>([])
  const [syncing, setSyncing] = useState(false)
  const [segments, setSegments] = useState([])
  const [totalUsers, setTotalUsers] = useState(0)
  const [offerings, setOfferings] = useState<string[]>([])

  useEffect(() => {
    fetchSegments()
  }, [])

  const fetchSegments = async () => {
    try {
      const response = await fetch(`/api/users/segments?companyId=${companyId}`)
      const data = await response.json()
      setSegments(data.segments || [])
      setTotalUsers(data.totalUsers || 0)
      setOfferings(data.offerings || [])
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

  const handleSendMessage = async (title: string, content: string, senderUserId: string) => {
    try {
      const response = await fetch('/api/messages/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromUserId: senderUserId,
          userIds: selectedUsers.map(u => u.whopUserId),
          title,
          content
        })
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        const firstError = result.results?.find((r: any) => !r.success)?.error
        throw new Error(firstError || result.error || 'Failed to send direct messages')
      }

      alert(`Message sent successfully to ${result.summary?.successful ?? selectedUsers.length} users!`)

    } catch (error) {
      console.error('Failed to send message:', error)
      const message = error instanceof Error ? error.message : 'Failed to send message. Please try again.'
      alert(message)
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
            <div className="text-2xl font-bold text-gray-900">{totalUsers}</div>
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

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* User Table */}
          <div className="lg:col-span-2">
            <UserTable
              companyId={companyId}
              offerings={offerings}
              onSelectionChange={setSelectedUsers}
            />
          </div>

          {/* Message Composer */}
          <div className="lg:col-span-1">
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
