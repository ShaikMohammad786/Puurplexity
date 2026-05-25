import { useState } from 'react'

interface Conversation {
  id: string
  title: string | null
  slug: string
}

interface SidebarProps {
  conversations: Conversation[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  user: { email?: string; user_metadata?: { full_name?: string } } | null
  onSignOut: () => void
  isOpen: boolean
  onToggle: () => void
}

export default function Sidebar({ conversations, activeId, onSelect, onNew, onDelete, user, onSignOut, isOpen, onToggle }: SidebarProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const userName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User'
  const userInitial = userName.charAt(0).toUpperCase()

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onToggle}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed lg:relative z-50 h-screen bg-[#1E1F20] flex flex-col border-r border-[#2A2D2E] flex-shrink-0
        w-72 lg:w-64 transition-transform duration-200 ease-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Header */}
        <div className="p-3 flex items-center gap-2">
          <button
            onClick={onNew}
            className="flex-1 bg-[#202222] hover:bg-[#2A2D2E] rounded-lg py-3 px-4 text-left flex items-center gap-2.5 border border-[#333] hover:border-[#444] transition-all text-sm text-[#ccc] hover:text-white group"
          >
            <span className="w-6 h-6 rounded-md bg-[#2A2D2E] group-hover:bg-[#20B8CD]/20 flex items-center justify-center transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </span>
            New Thread
          </button>

          {/* Close button — mobile only */}
          <button
            onClick={onToggle}
            className="lg:hidden w-9 h-9 rounded-lg bg-[#202222] hover:bg-[#2A2D2E] flex items-center justify-center text-[#888] hover:text-white transition-colors border border-[#333]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto px-2 py-1">
          {conversations.length === 0 ? (
            <div className="text-center py-12 px-4">
              <svg className="w-8 h-8 text-[#444] mx-auto mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
              <p className="text-[#555] text-sm">No conversations yet</p>
              <p className="text-[#444] text-xs mt-1">Ask something to get started</p>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => {
                    onSelect(conv.id)
                    // Close sidebar on mobile after selection
                    if (window.innerWidth < 1024) onToggle()
                  }}
                  onMouseEnter={() => setHoveredId(conv.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`relative px-3 py-2.5 rounded-lg cursor-pointer text-sm transition-all truncate animate-slideIn ${
                    activeId === conv.id
                      ? 'bg-[#2A2D2E] text-white'
                      : 'text-[#999] hover:bg-[#2A2D2E]/50 hover:text-[#ccc]'
                  }`}
                >
                  <span className="block truncate pr-6">
                    {conv.title || 'Untitled conversation'}
                  </span>

                  {/* Delete button */}
                  {hoveredId === conv.id && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(conv.id)
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded hover:bg-red-500/20 text-[#666] hover:text-red-400 transition-colors"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* User Section */}
        <div className="border-t border-[#2A2D2E] p-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#20B8CD] to-[#1a6fff] flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
              {userInitial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-[#ccc] truncate">{userName}</p>
            </div>
            <button
              onClick={onSignOut}
              className="text-[#666] hover:text-red-400 transition-colors flex-shrink-0 p-1.5 rounded-lg hover:bg-red-500/10"
              title="Sign out"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
