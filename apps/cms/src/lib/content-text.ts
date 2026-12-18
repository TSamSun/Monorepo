/**
 * 正文纯文本 / 首图提取等纯函数，客户端与服务端共用。
 * 不依赖任何 Node 或浏览器专有 API，避免在客户端组件中引入服务端依赖。
 */

export interface ContentImageCandidate {
  url?: string
  alt?: string
  mediaId?: string | number
}

export interface ExtractedArticleContent {
  text: string
  firstImage: ContentImageCandidate | null
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isValidSlugValue(value: string): boolean {
  return SLUG_PATTERN.test(value)
}

export function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
    .replace(/-+$/g, '')
}

export function normalizeTagList(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const tag = item.trim().slice(0, 40)
    if (!tag || seen.has(tag)) continue
    seen.add(tag)
    result.push(tag)
    if (result.length >= 20) break
  }
  return result
}

export function parseTagsInput(value: string): string[] {
  return normalizeTagList(value.split(/[,，、\n]+/))
}

export function isSafeImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 2000) return false
  if (/^(data|javascript|vbscript):/i.test(trimmed)) return false
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')
}

function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
}

function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/```[\w-]*\n?/g, '\n')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s{0,3}[-*+]\s+/gm, '')
    .replace(/^\s{0,3}\d+\.\s+/gm, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/^\s*([-*_]\s*){3,}$/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function extractMarkdownArticle(markdown: string): ExtractedArticleContent {
  const source = typeof markdown === 'string' ? markdown : ''
  const candidates: Array<{ index: number; image: ContentImageCandidate }> = []

  const imgTagRe = /<img\b[^>]*>/gi
  let tagMatch: RegExpExecArray | null
  while ((tagMatch = imgTagRe.exec(source)) !== null) {
    const tag = tagMatch[0]
    const srcMatch = tag.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i)
    const rawSrc = srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || ''
    const altMatch = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    const src = decodeHtmlEntities(rawSrc.trim())
    if (!isSafeImageUrl(src)) continue
    const alt = decodeHtmlEntities((altMatch?.[1] || altMatch?.[2] || '').trim())
    candidates.push({ index: tagMatch.index, image: { url: src, alt } })
  }

  const mdImageRe = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g
  let mdMatch: RegExpExecArray | null
  while ((mdMatch = mdImageRe.exec(source)) !== null) {
    const src = mdMatch[2]?.trim() || ''
    if (!isSafeImageUrl(src)) continue
    candidates.push({ index: mdMatch.index, image: { url: src, alt: mdMatch[1]?.trim() || '' } })
  }

  candidates.sort((a, b) => a.index - b.index)
  return {
    text: markdownToPlainText(source),
    firstImage: candidates[0]?.image ?? null,
  }
}

function resolveLexicalImage(node: Record<string, unknown>): ContentImageCandidate | null {
  const fields =
    node.fields && typeof node.fields === 'object'
      ? (node.fields as Record<string, unknown>)
      : null
  const value = node.value
  const valueObj =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  const rawUrl =
    (typeof fields?.url === 'string' && fields.url) ||
    (typeof valueObj?.url === 'string' && valueObj.url) ||
    (typeof node.url === 'string' && node.url) ||
    ''
  const url = rawUrl.trim()
  const alt =
    (typeof fields?.alt === 'string' && fields.alt.trim()) ||
    (typeof valueObj?.alt === 'string' && valueObj.alt.trim()) ||
    ''
  let mediaId: string | number | undefined
  if (typeof value === 'string' || typeof value === 'number') {
    mediaId = value
  } else if (valueObj && (typeof valueObj.id === 'string' || typeof valueObj.id === 'number')) {
    mediaId = valueObj.id
  }
  if (isSafeImageUrl(url)) {
    return { url, alt }
  }
  if (mediaId !== undefined && mediaId !== '') {
    return { alt, mediaId }
  }
  return null
}

function walkLexicalNode(
  node: unknown,
  state: { parts: string[]; images: ContentImageCandidate[] },
): void {
  if (!node || typeof node !== 'object') return
  const record = node as Record<string, unknown>
  const type = typeof record.type === 'string' ? record.type : ''

  if (type === 'upload') {
    const image = resolveLexicalImage(record)
    if (image) state.images.push(image)
    return
  }

  if (typeof record.text === 'string') {
    state.parts.push(record.text)
  }
  if (type === 'linebreak') {
    state.parts.push('\n')
  }

  const children = Array.isArray(record.children) ? record.children : []
  for (const child of children) {
    walkLexicalNode(child, state)
  }

  if (
    type === 'paragraph' ||
    type === 'heading' ||
    type === 'listitem' ||
    type === 'quote' ||
    type === 'code'
  ) {
    state.parts.push('\n')
  }
}

export function extractLexicalArticle(value: unknown): ExtractedArticleContent {
  let source: unknown = value
  if (typeof source === 'string') {
    const trimmed = source.trim()
    if (trimmed.startsWith('{')) {
      try {
        source = JSON.parse(trimmed) as unknown
      } catch {
        return { text: trimmed, firstImage: null }
      }
    } else {
      return { text: trimmed, firstImage: null }
    }
  }
  if (!source || typeof source !== 'object') {
    return { text: '', firstImage: null }
  }
  const record = source as Record<string, unknown>
  const root =
    record.root && typeof record.root === 'object'
      ? (record.root as Record<string, unknown>)
      : record
  const state = { parts: [] as string[], images: [] as ContentImageCandidate[] }
  walkLexicalNode(root, state)
  const text = state.parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return {
    text,
    firstImage: state.images.find((item) => Boolean(item.url)) ?? state.images[0] ?? null,
  }
}

export function countVisibleCharacters(text: string): number {
  if (!text) return 0
  return text.replace(/\s+/g, '').length
}

export function toDateTimeLocalValue(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (input: number) => String(input).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDateTimeLocalValue(value: string): string | null {
  if (!value.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function formatClockTime(date: Date): string {
  const pad = (input: number) => String(input).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}
