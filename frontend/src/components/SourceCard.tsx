interface SourceCardProps {
  title: string
  url: string
  index: number
  snippet?: string
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace('www.', '')
  } catch {
    return url
  }
}

export default function SourceCard({ title, url, index, snippet }: SourceCardProps) {
  return (
    <div
      onClick={() => window.open(url, '_blank', 'noopener')}
      className="flex-shrink-0 w-52 bg-[#202222] rounded-xl p-3.5 hover:bg-[#2A2D2E] transition-all cursor-pointer border border-[#333] hover:border-[#444] group animate-fadeIn"
    >
      {/* Top row: favicon + domain + badge */}
      <div className="flex items-center gap-2 mb-2">
        <img
          src={`https://www.google.com/s2/favicons?domain=${getDomain(url)}&sz=16`}
          alt=""
          width={14}
          height={14}
          className="rounded-sm flex-shrink-0"
        />
        <span className="text-xs text-[#888] truncate flex-1">{getDomain(url)}</span>
        <span className="text-xs font-semibold text-[#20B8CD] bg-[#20B8CD]/10 rounded px-1.5 py-0.5 flex-shrink-0">
          {index}
        </span>
      </div>

      {/* Title */}
      <p className="text-sm text-[#ccc] font-medium leading-snug line-clamp-2 group-hover:text-white transition-colors">
        {title || 'Untitled'}
      </p>
    </div>
  )
}
