import SourceCard from './SourceCard'

interface AnswerViewProps {
  content: string
  sources: { title: string; url: string; snippet?: string }[]
  followUps: string[]
  onFollowUpClick: (q: string) => void
  isStreaming: boolean
}

function renderMarkdown(text: string): string {
  let html = text

  // Escape HTML first
  html = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  // Code blocks (triple backtick)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_match, _lang, code) => {
    return `<pre style="background:#2A2D2E;border-radius:8px;padding:12px 16px;overflow-x:auto;margin:12px 0;font-size:13px;"><code>${code.trim()}</code></pre>`
  })

  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>')

  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')

  // Italic
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>')

  // Citation badges [1], [2] etc
  html = html.replace(/\[(\d+)\]/g, '<span class="citation-badge">$1</span>')

  // Process line by line for lists
  const lines = html.split('\n')
  let inList = false
  let listType = ''
  const processed: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const bulletMatch = line.match(/^[\s]*[-*]\s+(.*)/)
    const numberMatch = line.match(/^[\s]*(\d+)\.\s+(.*)/)

    if (bulletMatch) {
      if (!inList || listType !== 'ul') {
        if (inList) processed.push(`</${listType}>`)
        processed.push('<ul>')
        inList = true
        listType = 'ul'
      }
      processed.push(`<li>${bulletMatch[1]}</li>`)
    } else if (numberMatch) {
      if (!inList || listType !== 'ol') {
        if (inList) processed.push(`</${listType}>`)
        processed.push('<ol>')
        inList = true
        listType = 'ol'
      }
      processed.push(`<li>${numberMatch[2]}</li>`)
    } else {
      if (inList) {
        processed.push(`</${listType}>`)
        inList = false
        listType = ''
      }
      // Headers
      if (line.match(/^###\s/)) {
        processed.push(`<h3 style="font-size:16px;font-weight:600;color:#fff;margin:16px 0 8px;">${line.replace(/^###\s/, '')}</h3>`)
      } else if (line.match(/^##\s/)) {
        processed.push(`<h2 style="font-size:18px;font-weight:600;color:#fff;margin:16px 0 8px;">${line.replace(/^##\s/, '')}</h2>`)
      } else if (line.match(/^#\s/)) {
        processed.push(`<h1 style="font-size:20px;font-weight:700;color:#fff;margin:16px 0 8px;">${line.replace(/^#\s/, '')}</h1>`)
      } else if (line.trim() === '') {
        processed.push('<br/>')
      } else {
        processed.push(`<p style="margin:4px 0;">${line}</p>`)
      }
    }
  }
  if (inList) processed.push(`</${listType}>`)

  return processed.join('')
}

export default function AnswerView({ content, sources, followUps, onFollowUpClick, isStreaming }: AnswerViewProps) {
  return (
    <div className="animate-fadeIn">
      {/* Sources */}
      {sources.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <svg className="w-4 h-4 text-[#20B8CD]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
            <h3 className="text-sm font-semibold text-[#999] uppercase tracking-wider">Sources</h3>
            <span className="text-xs text-[#666] bg-[#2A2D2E] rounded-full px-2 py-0.5">{sources.length}</span>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 sources-scroll">
            {sources.map((source, i) => (
              <SourceCard
                key={i}
                title={source.title}
                url={source.url}
                index={i + 1}
                snippet={source.snippet}
              />
            ))}
          </div>
        </div>
      )}

      {/* Answer */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <svg className="w-4 h-4 text-[#20B8CD]" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z" /></svg>
          <h3 className="text-sm font-semibold text-[#999] uppercase tracking-wider">Answer</h3>
        </div>
        <div
          className="markdown-content text-[#ddd]"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
        />
        {isStreaming && (
          <span className="inline-block w-2 h-5 bg-[#20B8CD] ml-1 animate-blink rounded-sm" />
        )}
      </div>

      {/* Follow-ups */}
      {followUps.length > 0 && !isStreaming && (
        <div className="mt-6 pt-6 border-t border-[#2A2D2E]">
          <div className="flex items-center gap-2 mb-3">
            <svg className="w-4 h-4 text-[#20B8CD]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
            <h3 className="text-sm font-semibold text-[#999] uppercase tracking-wider">Related</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {followUps.map((q, i) => (
              <button
                key={i}
                onClick={() => onFollowUpClick(q)}
                className="bg-[#202222] border border-[#333] hover:border-[#20B8CD] text-[#bbb] hover:text-white rounded-full px-4 py-2 text-sm transition-all animate-fadeIn"
                style={{ animationDelay: `${i * 0.1}s` }}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
