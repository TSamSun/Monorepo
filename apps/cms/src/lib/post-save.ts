import { countVisibleCharacters, extractLexicalArticle } from './content-text'

const POST_FIELD_LABELS: Record<string, string> = {
  title: '标题',
  slug: 'Slug',
  excerpt: '摘要',
  contentFormat: '正文格式',
  content: 'Lexical 正文（content）',
  contentMarkdown: 'Markdown 正文（contentMarkdown）',
  coverUrl: '封面图 URL',
  coverAlt: '封面替代文本',
  tags: '标签',
  publishedAt: '发布时间',
  'seo.metaTitle': 'SEO 标题',
  'seo.metaDescription': 'SEO 描述',
  'seo.ogImage': 'OG 图片 URL',
  'seo.noindex': '禁止搜索引擎索引',
}

export interface PostFieldError {
  path: string
  label: string
  message: string
}

export interface PostContentInput {
  contentFormat?: unknown
  content?: unknown
  contentMarkdown?: unknown
}

export function labelForPostField(path: string): string {
  if (!path) return '表单'
  if (POST_FIELD_LABELS[path]) return POST_FIELD_LABELS[path]
  const first = path.split('.')[0] || ''
  if (POST_FIELD_LABELS[first]) return POST_FIELD_LABELS[first]
  return path
}

export function hasLexicalContent(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0
  if (!value || typeof value !== 'object') return false
  const extracted = extractLexicalArticle(value)
  if (countVisibleCharacters(extracted.text) > 0) return true
  if (extracted.firstImage) return true
  return false
}

export function normalizePostFormat(value: unknown): 'markdown' | 'lexical' {
  return value === 'markdown' ? 'markdown' : 'lexical'
}

/**
 * 条件必填：markdown 只要求 contentMarkdown，lexical 只要求 content，两者互不阻塞。
 */
export function validatePostContent(input: PostContentInput): string[] {
  const issues: string[] = []
  if (normalizePostFormat(input.contentFormat) === 'markdown') {
    if (typeof input.contentMarkdown !== 'string' || input.contentMarkdown.trim().length === 0) {
      issues.push('Markdown 正文（contentMarkdown）不能为空，请填写正文或切换正文格式')
    }
  } else if (!hasLexicalContent(input.content)) {
    issues.push('Lexical 正文（content）不能为空，请填写正文或将正文格式切换为 Markdown')
  }
  return issues
}

function translateMessage(message: string): string {
  const trimmed = message.trim()
  if (!trimmed) return '未知错误'
  if (/value must be unique/i.test(trimmed)) return '值已存在，请更换（Value must be unique）'
  if (/multipart limit has been reached/i.test(trimmed)) {
    return '请求体超过服务端解析限制（Multipart limit has been reached）'
  }
  if (/multipart request size limit/i.test(trimmed)) {
    return '请求体超过服务端大小限制（Multipart request size limit has been reached）'
  }
  if (/request entity too large/i.test(trimmed)) return '请求体过大（Request Entity Too Large）'
  if (/unauthorized/i.test(trimmed)) return '登录状态已失效，请重新登录后重试'
  if (/invalid json/i.test(trimmed)) return '请求数据格式无效（Invalid JSON）'
  return trimmed
}

export function collectPostFieldErrors(data: unknown): PostFieldError[] {
  if (!data || typeof data !== 'object') return []
  const errors = (data as { errors?: unknown }).errors
  if (!Array.isArray(errors)) return []
  const result: PostFieldError[] = []
  const seen = new Set<string>()
  for (const entry of errors) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as { message?: unknown; data?: unknown }
    const nested =
      record.data && typeof record.data === 'object'
        ? (record.data as { errors?: unknown }).errors
        : undefined
    if (!Array.isArray(nested)) continue
    for (const item of nested) {
      if (!item || typeof item !== 'object') continue
      const rawPath = (item as { path?: unknown }).path
      const rawMessage = (item as { message?: unknown }).message
      const path = typeof rawPath === 'string' ? rawPath : ''
      const message = typeof rawMessage === 'string' ? rawMessage : ''
      if (!path && !message) continue
      const key = `${path}|${message}`
      if (seen.has(key)) continue
      seen.add(key)
      result.push({
        path,
        label: labelForPostField(path),
        message: translateMessage(message),
      })
    }
  }
  return result
}

export function collectPostNonFieldMessages(data: unknown): string[] {
  if (!data || typeof data !== 'object') return []
  const messages: string[] = []
  const errors = (data as { errors?: unknown }).errors
  if (Array.isArray(errors)) {
    for (const entry of errors) {
      if (!entry || typeof entry !== 'object') continue
      const record = entry as { message?: unknown; data?: { errors?: unknown } }
      const nested = record.data && typeof record.data === 'object' ? record.data.errors : undefined
      if (Array.isArray(nested) && nested.length > 0) continue
      if (typeof record.message === 'string' && record.message.trim()) {
        messages.push(translateMessage(record.message))
      }
    }
  }
  const direct = data as { error?: unknown; message?: unknown }
  if (messages.length === 0) {
    if (typeof direct.error === 'string' && direct.error.trim()) {
      messages.push(translateMessage(direct.error))
    } else if (typeof direct.message === 'string' && direct.message.trim()) {
      messages.push(translateMessage(direct.message))
    }
  }
  return Array.from(new Set(messages))
}

export function formatPostSaveError(status: number, data: unknown, fallback?: string): string {
  const fieldErrors = collectPostFieldErrors(data)
  if (fieldErrors.length > 0) {
    const parts = fieldErrors.map((item) => {
      const name = item.label && item.label !== item.path ? `${item.label}` : labelForPostField(item.path)
      return `${name}：${item.message}`
    })
    return `保存失败：${parts.join('；')}`
  }
  const messages = collectPostNonFieldMessages(data)
  if (messages.length > 0) {
    return `保存失败（HTTP ${status}）：${messages.join('；')}`
  }
  if (fallback) return fallback
  return `保存失败（HTTP ${status}）`
}

export function formatUnknownSaveError(error: unknown): string {
  if (error instanceof Error) {
    const name = error.name
    if (name === 'TimeoutError' || name === 'AbortError') {
      return '保存超时，请检查网络连接后重试'
    }
    const message = error.message.trim()
    if (message) return `保存失败：${message}`
  }
  return '保存失败：未知错误，请稍后重试'
}
