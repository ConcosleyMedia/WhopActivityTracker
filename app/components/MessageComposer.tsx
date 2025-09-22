'use client'

import { useState } from 'react'
import { User } from '@prisma/client'

interface MessageComposerProps {
  selectedUsers: User[]
  onSendMessage: (title: string, content: string, senderUserId: string) => Promise<void>
}

export function MessageComposer({ selectedUsers, onSendMessage }: MessageComposerProps) {
  const rawOptions = [
    process.env.NEXT_PUBLIC_WHOP_SENDER_KEVIN && {
      key: 'kevin',
      label: 'Kevin (personal)',
      id: process.env.NEXT_PUBLIC_WHOP_SENDER_KEVIN
    },
    process.env.NEXT_PUBLIC_WHOP_DEFAULT_SENDER_USER_ID && {
      key: 'default',
      label: 'Default sender',
      id: process.env.NEXT_PUBLIC_WHOP_DEFAULT_SENDER_USER_ID
    },
    process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID && {
      key: 'agent',
      label: 'Agent user',
      id: process.env.NEXT_PUBLIC_WHOP_AGENT_USER_ID
    }
  ].filter((option): option is { key: string; label: string; id: string } => Boolean(option?.id))

  const uniqueOptions: { key: string; label: string; id: string }[] = []
  const seenIds = new Set<string>()
  for (const option of rawOptions) {
    if (!seenIds.has(option.id)) {
      uniqueOptions.push(option)
      seenIds.add(option.id)
    }
  }

  uniqueOptions.push({ key: 'custom', label: 'Custom…', id: '' })

  const initialKey = uniqueOptions[0]?.key || 'custom'

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [sending, setSending] = useState(false)
  const [senderKey, setSenderKey] = useState(initialKey)
  const [customSenderId, setCustomSenderId] = useState('')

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
    if (!content.trim() || selectedUsers.length === 0) {
      return
    }

    const selectedOption = uniqueOptions.find((option) => option.key === senderKey)
    const resolvedSenderId = senderKey === 'custom'
      ? customSenderId.trim()
      : selectedOption?.id?.trim() || ''

    if (!resolvedSenderId) {
      return
    }

    setSending(true)
    try {
      await onSendMessage(title, content, resolvedSenderId)
      setTitle('')
      setContent('')
    } catch (error) {
      console.error('Failed to send message:', error)
      alert(error instanceof Error ? error.message : 'Failed to send message.')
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
          Message Title <span className="text-xs text-gray-500">(optional)</span>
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
          Available variables: {`{{name}}`}, {`{{username}}`}
        </p>
      </div>

      {/* Preview */}
      {selectedUsers.length > 0 && content && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h4 className="text-sm font-medium text-gray-700 mb-2">
            Preview (for {selectedUsers[0]?.name || selectedUsers[0]?.username}):
          </h4>
          <div className="text-sm">
            {title.trim() && <div className="font-medium text-gray-900">{title}</div>}
            <div className="text-gray-600 mt-1 whitespace-pre-wrap">{getPreviewContent()}</div>
          </div>
        </div>
      )}

      {/* Sender User ID */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Send as
        </label>
        <select
          value={senderKey}
          onChange={(e) => setSenderKey(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
        >
          {uniqueOptions.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}{option.id ? ` (${option.id})` : ''}
            </option>
          ))}
        </select>

        {senderKey === 'custom' ? (
          <input
            type="text"
            value={customSenderId}
            onChange={(e) => setCustomSenderId(e.target.value)}
            placeholder="user_xxxxx"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        ) : (
          <p className="text-xs text-gray-500">
            Messages will be sent from {(uniqueOptions.find((option) => option.key === senderKey)?.id) || 'the selected user'}.
          </p>
        )}

        {senderKey === 'custom' && !customSenderId.trim() && (
          <p className="text-xs text-red-500 mt-1">Sender user ID is required.</p>
        )}
      </div>

      {/* Send Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSend}
          disabled={!content.trim() || selectedUsers.length === 0 || (senderKey === 'custom' && !customSenderId.trim()) || sending}
          className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {sending ? 'Sending...' : `Send to ${selectedUsers.length} users`}
        </button>
      </div>
    </div>
  )
}
