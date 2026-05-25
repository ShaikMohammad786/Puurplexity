import { BACKEND_URL } from '../../config'
import { supabase } from './supabase'

async function getAuthHeader(): Promise<{ Authorization: string }> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token ?? ''
  return { Authorization: token }
}

export async function fetchConversations() {
  const headers = await getAuthHeader()
  const res = await fetch(`${BACKEND_URL}/conversations`, { headers })
  if (!res.ok) throw new Error('Failed to fetch conversations')
  return res.json()
}

export async function fetchConversation(id: string) {
  const headers = await getAuthHeader()
  const res = await fetch(`${BACKEND_URL}/conversation/${id}`, { headers })
  if (!res.ok) throw new Error('Failed to fetch conversation')
  return res.json()
}

export async function deleteConversation(id: string) {
  const headers = await getAuthHeader()
  const res = await fetch(`${BACKEND_URL}/conversation/${id}`, {
    method: 'DELETE',
    headers,
  })
  if (!res.ok) throw new Error('Failed to delete conversation')
  return res.json()
}

async function handleStream(
  url: string,
  body: Record<string, unknown>,
  onChunk: (text: string) => void,
  onSources: (sources: any[]) => void,
  onConversationId: (id: string) => void,
  signal?: AbortSignal
) {
  const headers = await getAuthHeader()

  const res = await fetch(`${BACKEND_URL}${url}`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  })

  if (!res.ok) throw new Error('Stream request failed')

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let sourcesParsed = false

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value, { stream: true })
      buffer += chunk

      // Check if we've hit the <SOURCES> tag
      const sourcesStart = buffer.indexOf('<SOURCES>')
      if (sourcesStart === -1) {
        // No sources tag yet — send all text as chunks
        onChunk(buffer)
      } else if (!sourcesParsed) {
        // Send text before <SOURCES>
        onChunk(buffer.substring(0, sourcesStart))

        // Try to parse sources
        const sourcesEnd = buffer.indexOf('</SOURCES>')
        if (sourcesEnd !== -1) {
          const sourcesJson = buffer.substring(sourcesStart + 9, sourcesEnd)
          try {
            const sources = JSON.parse(sourcesJson)
            onSources(sources)
          } catch {
            onSources([])
          }
          sourcesParsed = true
        }

        // Try to parse conversation ID
        const convStart = buffer.indexOf('<CONVERSATION_ID>')
        const convEnd = buffer.indexOf('</CONVERSATION_ID>')
        if (convStart !== -1 && convEnd !== -1) {
          const convId = buffer.substring(convStart + 17, convEnd).trim()
          onConversationId(convId)
        }
      } else {
        // Sources already parsed, check for conversation ID
        const convStart = buffer.indexOf('<CONVERSATION_ID>')
        const convEnd = buffer.indexOf('</CONVERSATION_ID>')
        if (convStart !== -1 && convEnd !== -1) {
          const convId = buffer.substring(convStart + 17, convEnd).trim()
          onConversationId(convId)
        }
      }
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      reader.cancel()
      return
    }
    throw err
  }
}

export async function streamAsk(
  query: string,
  conversationId: string | null,
  onChunk: (text: string) => void,
  onSources: (sources: any[]) => void,
  onConversationId: (id: string) => void,
  signal?: AbortSignal
) {
  const body: Record<string, unknown> = { query }
  if (conversationId) body.conversationId = conversationId
  await handleStream('/perplexity_ask', body, onChunk, onSources, onConversationId, signal)
}

export async function streamFollowUp(
  query: string,
  conversationId: string,
  onChunk: (text: string) => void,
  onSources: (sources: any[]) => void,
  onConversationId: (id: string) => void,
  signal?: AbortSignal
) {
  await handleStream(
    '/perplexity_ask/followups',
    { query, conversationId },
    onChunk,
    onSources,
    onConversationId,
    signal
  )
}
