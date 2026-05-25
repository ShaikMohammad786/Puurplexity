import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../App'
import Sidebar from '../components/Sidebar'
import SearchBar from '../components/SearchBar'
import AnswerView from '../components/AnswerView'
import { fetchConversations, fetchConversation, deleteConversation, streamAsk, streamFollowUp } from '../lib/api'

interface Message {
  id?: number
  content: string
  role: 'User' | 'Assistant'
  sources?: { title: string; url: string; snippet?: string }[]
  followUps?: string[]
}

interface ConversationItem {
  id: string
  title: string | null
  slug: string
}

const SUGGESTIONS = [
  "How does quantum computing work?",
  "Latest breakthroughs in AI",
  "Compare React vs Vue vs Svelte",
  "Best practices for system design",
  "Explain blockchain simply",
]

export default function Dashboard() {
  const { user, signOut } = useAuth()

  // State
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [isAsking, setIsAsking] = useState(false)
  const [streamedAnswer, setStreamedAnswer] = useState('')
  const [streamedSources, setStreamedSources] = useState<{ title: string; url: string; snippet?: string }[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const sourcesRef = useRef<{ title: string; url: string; snippet?: string }[]>([])

  // Use a ref to track the active conversation ID to avoid stale closures in handleAsk
  const activeConvRef = useRef<string | null>(null)

  // AbortController ref for stopping streams
  const abortRef = useRef<AbortController | null>(null)

  // Keep the ref in sync with state
  useEffect(() => {
    activeConvRef.current = activeConversationId
  }, [activeConversationId])

  // Load conversations on mount
  useEffect(() => {
    loadConversations()
  }, [])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamedAnswer])

  async function loadConversations() {
    try {
      const data = await fetchConversations()
      setConversations(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Failed to load conversations:', err)
      setConversations([])
    }
  }

  async function loadConversation(id: string) {
    try {
      const data = await fetchConversation(id)
      setActiveConversationId(id)
      activeConvRef.current = id

      const parsed: Message[] = (data.messages || []).map((msg: any) => {
        if (msg.role === 'Assistant') {
          const { answer, followUps } = parseResponse(msg.content)
          return { ...msg, content: answer, followUps }
        }
        return msg
      })
      setMessages(parsed)
    } catch (err) {
      console.error('Failed to load conversation:', err)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteConversation(id)
      setConversations(prev => prev.filter(c => c.id !== id))
      if (activeConversationId === id) {
        setActiveConversationId(null)
        activeConvRef.current = null
        setMessages([])
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err)
    }
  }

  function handleNewThread() {
    // Abort any in-progress stream
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }

    // Clear all state
    setActiveConversationId(null)
    activeConvRef.current = null
    setMessages([])
    setStreamedAnswer('')
    setStreamedSources([])
    setIsAsking(false)
  }

  function handleStop() {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setIsAsking(false)

    // Keep whatever was streamed so far as the final answer
    if (streamedAnswer) {
      const { answer } = parseResponse(streamedAnswer)
      setMessages(prev => [...prev, {
        content: answer,
        role: 'Assistant',
        sources: sourcesRef.current.length > 0 ? sourcesRef.current : undefined,
      }])
      setStreamedAnswer('')
      setStreamedSources([])
    }
  }

  // Parse LLM response (may be JSON with answer + followups)
  function parseResponse(text: string): { answer: string; followUps: string[] } {
    try {
      const parsed = JSON.parse(text)
      if (parsed.answer) {
        return {
          answer: parsed.answer,
          followUps: parsed.followups || parsed['follow ups'] || [],
        }
      }
    } catch {
      // Not JSON, use raw text
    }
    return { answer: text, followUps: [] }
  }

  async function handleAsk(query: string) {
    if (isAsking) return

    setIsAsking(true)
    setStreamedAnswer('')
    setStreamedSources([])
    sourcesRef.current = []

    // Add user message immediately
    const userMessage: Message = { content: query, role: 'User' }
    setMessages(prev => [...prev, userMessage])

    let fullText = ''

    // Read from ref (not state) to get the latest value and avoid stale closures
    let convId = activeConvRef.current

    // Create a new AbortController for this request
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const streamFn = convId ? streamFollowUp : streamAsk

      await streamFn(
        query,
        convId!,
        // onChunk
        (text: string) => {
          fullText = text
          setStreamedAnswer(text)
        },
        // onSources
        (sources: any[]) => {
          sourcesRef.current = sources
          setStreamedSources(sources)
        },
        // onConversationId
        (id: string) => {
          convId = id
          setActiveConversationId(id)
          activeConvRef.current = id
        },
        // abort signal
        controller.signal
      )

      // Streaming complete — parse the final response
      const { answer, followUps } = parseResponse(fullText)

      const assistantMessage: Message = {
        content: answer,
        role: 'Assistant',
        sources: sourcesRef.current.length > 0 ? sourcesRef.current : undefined,
        followUps,
      }

      setMessages(prev => [...prev, assistantMessage])
      setStreamedAnswer('')
      setStreamedSources([])

      // Refresh conversation list
      await loadConversations()

    } catch (err: any) {
      if (err.name === 'AbortError') {
        // User stopped the stream — already handled in handleStop
        return
      }
      console.error('Failed to ask:', err)
      setMessages(prev => [...prev, {
        content: 'Sorry, something went wrong. Please try again.',
        role: 'Assistant',
      }])
    } finally {
      abortRef.current = null
      setIsAsking(false)
    }
  }

  const isHome = !activeConversationId && messages.length === 0

  return (
    <div className="flex h-screen bg-[#191A1A] overflow-hidden">
      {/* Sidebar */}
      <Sidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={loadConversation}
        onNew={handleNewThread}
        onDelete={handleDelete}
        user={user}
        onSignOut={signOut}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {isHome ? (
          /* ===== HOME STATE ===== */
          <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 animate-fadeInUp">
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarOpen(true)}
              className="absolute top-4 left-4 lg:hidden w-10 h-10 rounded-lg bg-[#202222] hover:bg-[#2A2D2E] flex items-center justify-center text-[#888] hover:text-white transition-colors border border-[#333] z-30"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <div className="w-full max-w-2xl">
              {/* Welcome */}
              <div className="text-center mb-8">
                <h1 className="text-3xl sm:text-4xl font-semibold text-white mb-2 tracking-tight">
                  What do you want to know?
                </h1>
                <p className="text-[#666] text-sm sm:text-base">
                  Search with AI-powered answers and real sources
                </p>
              </div>

              {/* Search Bar */}
              <SearchBar
                onSubmit={handleAsk}
                loading={isAsking}
                onStop={handleStop}
                autoFocus
              />

              {/* Suggestion Chips */}
              <div className="flex flex-wrap gap-2 mt-6 justify-center">
                {SUGGESTIONS.map((suggestion, i) => (
                  <button
                    key={i}
                    onClick={() => handleAsk(suggestion)}
                    disabled={isAsking}
                    className="bg-[#202222] border border-[#333] hover:border-[#20B8CD]/50 text-[#888] hover:text-[#ccc] rounded-full px-4 py-2 text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              {/* Keyboard hint */}
              <p className="text-[#444] text-xs text-center mt-8 hidden sm:block">
                Press <kbd className="px-1.5 py-0.5 bg-[#2A2D2E] rounded text-[#666] text-xs font-mono">Enter</kbd> to send · <kbd className="px-1.5 py-0.5 bg-[#2A2D2E] rounded text-[#666] text-xs font-mono">Shift+Enter</kbd> for new line
              </p>
            </div>
          </div>
        ) : (
          /* ===== CONVERSATION STATE ===== */
          <>
            {/* Conversation Title Bar */}
            <div className="px-4 sm:px-6 py-4 border-b border-[#2A2D2E] flex-shrink-0 flex items-center gap-3">
              {/* Mobile hamburger */}
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden w-9 h-9 rounded-lg bg-[#202222] hover:bg-[#2A2D2E] flex items-center justify-center text-[#888] hover:text-white transition-colors border border-[#333] flex-shrink-0"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>

              <h2 className="text-lg font-medium text-white truncate">
                {conversations.find(c => c.id === activeConversationId)?.title || 'New Conversation'}
              </h2>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
              <div className="max-w-3xl mx-auto space-y-8">
                {messages.map((msg, i) => (
                  <div key={i} className="animate-fadeIn">
                    {msg.role === 'User' ? (
                      /* User Message */
                      <div className="flex items-start gap-3 mb-6">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#20B8CD] to-[#1a6fff] flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 mt-0.5">
                          {(user?.user_metadata?.full_name || user?.email || 'U').charAt(0).toUpperCase()}
                        </div>
                        <p className="text-white text-base font-medium pt-0.5">{msg.content}</p>
                      </div>
                    ) : (
                      /* Assistant Message */
                      <div className="sm:pl-10">
                        <AnswerView
                          content={msg.content}
                          sources={msg.sources || []}
                          followUps={msg.followUps || []}
                          onFollowUpClick={handleAsk}
                          isStreaming={false}
                        />
                      </div>
                    )}
                  </div>
                ))}

                {/* Streaming answer */}
                {isAsking && streamedAnswer && (
                  <div className="sm:pl-10 animate-fadeIn">
                    <AnswerView
                      content={parseResponse(streamedAnswer).answer}
                      sources={streamedSources}
                      followUps={[]}
                      onFollowUpClick={handleAsk}
                      isStreaming={true}
                    />
                  </div>
                )}

                {/* Loading state */}
                {isAsking && !streamedAnswer && (
                  <div className="sm:pl-10 flex items-center gap-3 py-4">
                    <div className="flex gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-[#20B8CD] animate-pulse-dot" style={{ animationDelay: '0s' }} />
                      <div className="w-2 h-2 rounded-full bg-[#20B8CD] animate-pulse-dot" style={{ animationDelay: '0.2s' }} />
                      <div className="w-2 h-2 rounded-full bg-[#20B8CD] animate-pulse-dot" style={{ animationDelay: '0.4s' }} />
                    </div>
                    <span className="text-sm text-[#666]">Searching the web and generating answer...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Bottom Search Bar */}
            <div className="px-4 sm:px-6 py-4 border-t border-[#2A2D2E] flex-shrink-0">
              <div className="max-w-3xl mx-auto">
                <SearchBar
                  onSubmit={handleAsk}
                  loading={isAsking}
                  onStop={handleStop}
                  placeholder="Ask a follow-up..."
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}