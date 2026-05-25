import { useState, useRef, useEffect } from 'react'

interface SearchBarProps {
  onSubmit: (query: string) => void
  loading: boolean
  onStop?: () => void
  placeholder?: string
  autoFocus?: boolean
}

export default function SearchBar({ onSubmit, loading, onStop, placeholder = "Ask anything...", autoFocus = false }: SearchBarProps) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = Math.min(el.scrollHeight, 140) + 'px'
    }
  }, [value])

  function handleSubmit() {
    const trimmed = value.trim()
    if (!trimmed || loading) return
    onSubmit(trimmed)
    setValue('')
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className="bg-[#202222] rounded-2xl border border-[#333] focus-within:border-[#20B8CD]/60 transition-all w-full shadow-lg focus-within:shadow-[#20B8CD]/5">
      <div className="flex items-end gap-3 px-4 sm:px-5 py-3 sm:py-4">
        <svg className="w-5 h-5 text-[#555] flex-shrink-0 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoFocus={autoFocus}
          rows={1}
          disabled={loading}
          className="search-textarea flex-1 text-[15px] leading-relaxed placeholder:text-[#555] disabled:opacity-50"
        />

        {loading ? (
          /* Stop button */
          <button
            onClick={onStop}
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all bg-[#333] hover:bg-red-500/20 text-[#888] hover:text-red-400 border border-[#444] hover:border-red-500/40"
            title="Stop generating"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          </button>
        ) : (
          /* Submit button */
          <button
            onClick={handleSubmit}
            disabled={!value.trim()}
            className={`flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
              value.trim()
                ? 'bg-[#20B8CD] hover:bg-[#1aa3b5] text-white shadow-md shadow-[#20B8CD]/20'
                : 'bg-[#333] text-[#666]'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
