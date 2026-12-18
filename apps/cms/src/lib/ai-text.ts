import {
  countVisibleCharacters,
  extractLexicalArticle,
  extractMarkdownArticle,
  normalizeSlug,
  normalizeTagList,
  type ContentImageCandidate,
} from './content-text'

export type AiTextFormat = 'markdown' | 'lexical'

export interface AiMetadataFields {
  title: string
  slug: string
  excerpt: string
  tags: string[]
  metaTitle: string
  metaDescription: string
}

export interface GenerateAiMetadataResult {
  fields: AiMetadataFields
  firstImage: ContentImageCandidate | null
  provider: {
    id: string
    model: string
    mock: boolean
  }
}

export interface AiTextStatus {
  configured: boolean
  provider: 'openai-compatible' | 'mock' | 'none'
  model: string | null
  mock: boolean
  missingEnv: string[]
  timeoutMs: number
}

export class AiTextError extends Error {
  status: number
  code: string

  constructor(message: string, status = 400, code = 'AI_TEXT_ERROR') {
    super(message)
    this.name = 'AiTextError'
    this.status = status
    this.code = code
  }
}

const DEFAULT_TIMEOUT_MS = 30_000
const MAX_PROMPT_TEXT = 16_000
const MAX_CONTENT_JSON = 600_000

function parseTimeoutMs(): number {
  const raw = Number(process.env.AI_TEXT_TIMEOUT_MS)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_TIMEOUT_MS
  return Math.min(120_000, Math.max(5_000, Math.round(raw)))
}

function isMockMode(): boolean {
  const provider = (process.env.AI_TEXT_PROVIDER || '').trim().toLowerCase()
  const mockFlag = (process.env.AI_TEXT_MOCK || '').trim().toLowerCase()
  return provider === 'mock' || mockFlag === 'true' || mockFlag === '1'
}

export function getAiTextStatus(): AiTextStatus {
  const timeoutMs = parseTimeoutMs()
  if (isMockMode()) {
    return {
      configured: true,
      provider: 'mock',
      model: 'mock-text-v1',
      mock: true,
      missingEnv: [],
      timeoutMs,
    }
  }
  const baseUrl = (process.env.AI_TEXT_BASE_URL || '').trim()
  const apiKey = (process.env.AI_TEXT_API_KEY || '').trim()
  const model = (process.env.AI_TEXT_MODEL || '').trim()
  const missingEnv: string[] = []
  if (!baseUrl) missingEnv.push('AI_TEXT_BASE_URL')
  if (!apiKey) missingEnv.push('AI_TEXT_API_KEY')
  if (!model) missingEnv.push('AI_TEXT_MODEL')
  if (missingEnv.length > 0) {
    return {
      configured: false,
      provider: 'none',
      model: model || null,
      mock: false,
      missingEnv,
      timeoutMs,
    }
  }
  return {
    configured: true,
    provider: 'openai-compatible',
    model,
    mock: false,
    missingEnv: [],
    timeoutMs,
  }
}

interface ExtractedArticle {
  text: string
  firstImage: ContentImageCandidate | null
}

export function extractArticleContent(input: {
  format: AiTextFormat
  content: unknown
}): ExtractedArticle {
  if (input.format === 'markdown') {
    if (typeof input.content !== 'string') {
      throw new AiTextError('Markdown 正文必须是字符串', 400, 'INVALID_CONTENT')
    }
    if (input.content.length > 200_000) {
      throw new AiTextError('正文内容过大（最多 200,000 字符）', 413, 'CONTENT_TOO_LARGE')
    }
    return extractMarkdownArticle(input.content)
  }
  if (input.format === 'lexical') {
    let serialized = ''
    try {
      serialized = JSON.stringify(input.content ?? null)
    } catch {
      throw new AiTextError('Lexical 正文无法序列化', 400, 'INVALID_CONTENT')
    }
    if (serialized.length > MAX_CONTENT_JSON) {
      throw new AiTextError('正文内容过大，无法生成元数据', 413, 'CONTENT_TOO_LARGE')
    }
    return extractLexicalArticle(input.content)
  }
  throw new AiTextError('不支持的正文格式', 400, 'INVALID_FORMAT')
}

function hashText(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function buildSlugFromText(title: string | undefined, text: string): string {
  const source = `${title || ''} ${text}`.slice(0, 4000)
  const words = source.match(/[A-Za-z][A-Za-z0-9]*/g) || []
  const slug = normalizeSlug(words.slice(0, 6).join('-'))
  if (slug.length >= 3) return slug
  return `post-${hashText(source).toString(36).slice(0, 6)}`
}

function firstSentence(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return ''
  const match = normalized.match(/^[^。！？.!?\n]{1,120}[。！？.!?]?/)
  return (match?.[0] || normalized.slice(0, 120)).trim()
}

function pickString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string') return value
  }
  return undefined
}

function normalizeAiMetadataPayload(input: unknown): AiMetadataFields {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AiTextError('AI 返回的元数据不是 JSON 对象', 502, 'AI_TEXT_INVALID_RESPONSE')
  }
  const record = input as Record<string, unknown>
  const titleRaw = pickString(record, ['title'])
  const slugRaw = pickString(record, ['slug'])
  const excerptRaw = pickString(record, ['excerpt', 'summary'])
  const metaTitleRaw = pickString(record, ['metaTitle', 'meta_title'])
  const metaDescriptionRaw = pickString(record, ['metaDescription', 'meta_description'])

  if (
    titleRaw === undefined ||
    slugRaw === undefined ||
    excerptRaw === undefined ||
    metaTitleRaw === undefined ||
    metaDescriptionRaw === undefined
  ) {
    throw new AiTextError(
      'AI 返回的元数据缺少必要字段（title / slug / excerpt / tags / metaTitle / metaDescription）',
      502,
      'AI_TEXT_INVALID_RESPONSE',
    )
  }

  const title = titleRaw.trim().slice(0, 200)
  const slug = normalizeSlug(slugRaw)
  const excerpt = excerptRaw.trim().slice(0, 500)
  const metaTitle = metaTitleRaw.trim().slice(0, 200)
  const metaDescription = metaDescriptionRaw.trim().slice(0, 500)

  const rawTags = record.tags ?? record.tag
  let tags: string[]
  if (Array.isArray(rawTags)) {
    tags = normalizeTagList(rawTags).slice(0, 8)
  } else if (typeof rawTags === 'string') {
    tags = normalizeTagList(rawTags.split(/[,，、\n]+/)).slice(0, 8)
  } else {
    tags = []
  }

  if (!title || !slug || !excerpt || !metaTitle || !metaDescription || tags.length === 0) {
    throw new AiTextError('AI 返回的元数据字段不完整或格式不正确', 502, 'AI_TEXT_INVALID_RESPONSE')
  }

  return { title, slug, excerpt, tags, metaTitle, metaDescription }
}

interface AiTextProvider {
  id: 'openai-compatible' | 'mock'
  model: string
  mock: boolean
  generate(input: {
    text: string
    title?: string
    format: AiTextFormat
  }): Promise<AiMetadataFields>
}

const mockProvider: AiTextProvider = {
  id: 'mock',
  model: 'mock-text-v1',
  mock: true,
  async generate({ text, title }) {
    const plain = text.replace(/\s+/g, ' ').trim()
    const sentence = firstSentence(plain)
    const derivedTitle = (title?.trim() || sentence || '未命名文章').slice(0, 40)
    const slug = buildSlugFromText(title, plain)
    const excerpt = (sentence || plain).slice(0, 120)
    return {
      title: derivedTitle,
      slug,
      excerpt,
      tags: ['Mock 生成', '本地测试'],
      metaTitle: derivedTitle.slice(0, 60),
      metaDescription: excerpt.slice(0, 150),
    }
  },
}

function buildChatEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  return `${trimmed}/chat/completions`
}

function extractMessageContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return ''
  const record = payload as Record<string, unknown>
  const choices = Array.isArray(record.choices) ? record.choices : []
  const first = choices[0]
  if (!first || typeof first !== 'object') return ''
  const choice = first as Record<string, unknown>
  const message = choice.message
  if (message && typeof message === 'object') {
    const content = (message as Record<string, unknown>).content
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === 'string') return part
          if (part && typeof part === 'object') {
            const text = (part as Record<string, unknown>).text
            return typeof text === 'string' ? text : ''
          }
          return ''
        })
        .join('')
    }
  }
  if (typeof choice.text === 'string') return choice.text
  return ''
}

function extractJsonObject(content: string): unknown {
  let text = content.trim()
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) text = fenced[1].trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new AiTextError('AI 返回内容不是有效的 JSON', 502, 'AI_TEXT_INVALID_RESPONSE')
  }
  const candidate = text.slice(start, end + 1)
  try {
    return JSON.parse(candidate) as unknown
  } catch {
    throw new AiTextError('AI 返回内容不是有效的 JSON', 502, 'AI_TEXT_INVALID_RESPONSE')
  }
}

function createOpenAiCompatibleProvider(config: {
  baseUrl: string
  apiKey: string
  model: string
  timeoutMs: number
}): AiTextProvider {
  return {
    id: 'openai-compatible',
    model: config.model,
    mock: false,
    async generate({ text, title, format }) {
      const systemPrompt = [
        '你是 AICOGLAB 个人站的文章编辑助手。请根据用户提供的文章正文生成发布元数据。',
        '只输出一个严格合法的 JSON 对象，不要输出 Markdown 代码块、注释或任何解释文字。',
        'JSON 必须包含且仅包含以下字段：',
        '{',
        '  "title": "文章标题，简洁准确，中文优先，不超过 40 字",',
        '  "slug": "英文短 slug，只允许小写字母、数字和连字符，3-6 个英文单词，不超过 60 字符",',
        '  "excerpt": "文章摘要，60-120 字，概括核心内容",',
        '  "tags": ["3-6 个简短标签，每个不超过 20 字"],',
        '  "metaTitle": "SEO 标题，不超过 60 字",',
        '  "metaDescription": "SEO 描述，不超过 150 字"',
        '}',
        '所有字段值都必须是字符串（tags 是字符串数组），不能为空。slug 必须是英文，不得包含中文或空格。',
      ].join('\n')

      const userPrompt = [
        title?.trim() ? `现有标题：${title.trim().slice(0, 200)}` : '现有标题：未填写',
        `正文格式：${format === 'markdown' ? 'Markdown' : 'Lexical 富文本（已转为纯文本）'}`,
        '正文内容：',
        text.slice(0, MAX_PROMPT_TEXT),
      ].join('\n')

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), config.timeoutMs)
      let response: Response
      try {
        response = await fetch(buildChatEndpoint(config.baseUrl), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0.4,
            stream: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: controller.signal,
        })
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          throw new AiTextError('AI 文本服务请求超时，请稍后重试', 504, 'AI_TEXT_TIMEOUT')
        }
        throw new AiTextError(
          '无法连接 AI 文本服务，请检查 AI_TEXT_BASE_URL 或网络配置',
          502,
          'AI_TEXT_UPSTREAM_ERROR',
        )
      } finally {
        clearTimeout(timer)
      }

      if (!response.ok) {
        let detail = ''
        try {
          detail = (await response.text()).slice(0, 500)
        } catch {
          // 忽略响应体读取错误
        }
        console.error('[ai-text] upstream error', response.status, detail)
        throw new AiTextError(
          `AI 文本服务返回错误（HTTP ${response.status}）`,
          502,
          'AI_TEXT_UPSTREAM_ERROR',
        )
      }

      let payload: unknown
      try {
        payload = (await response.json()) as unknown
      } catch {
        throw new AiTextError('AI 文本服务返回了无法解析的响应', 502, 'AI_TEXT_INVALID_RESPONSE')
      }
      const messageContent = extractMessageContent(payload)
      if (!messageContent.trim()) {
        throw new AiTextError('AI 文本服务未返回有效内容', 502, 'AI_TEXT_INVALID_RESPONSE')
      }
      return normalizeAiMetadataPayload(extractJsonObject(messageContent))
    },
  }
}

function getProvider(): { provider: AiTextProvider; status: AiTextStatus } {
  const status = getAiTextStatus()
  if (!status.configured) {
    throw new AiTextError(
      `AI 文本服务未配置，请设置 ${status.missingEnv.join(' / ')}`,
      503,
      'AI_TEXT_NOT_CONFIGURED',
    )
  }
  if (status.provider === 'mock') {
    return { provider: mockProvider, status }
  }
  return {
    provider: createOpenAiCompatibleProvider({
      baseUrl: (process.env.AI_TEXT_BASE_URL || '').trim(),
      apiKey: (process.env.AI_TEXT_API_KEY || '').trim(),
      model: status.model || '',
      timeoutMs: status.timeoutMs,
    }),
    status,
  }
}

export async function generateAiMetadata(input: {
  format: AiTextFormat
  content: unknown
  title?: string
}): Promise<GenerateAiMetadataResult> {
  const extracted = extractArticleContent(input)
  if (countVisibleCharacters(extracted.text) === 0) {
    throw new AiTextError('正文为空，无法生成元数据', 400, 'EMPTY_CONTENT')
  }
  const { provider } = getProvider()
  const fields = await provider.generate({
    text: extracted.text,
    title: typeof input.title === 'string' ? input.title : undefined,
    format: input.format,
  })
  const normalized = normalizeAiMetadataPayload(fields)
  return {
    fields: normalized,
    firstImage: extracted.firstImage,
    provider: {
      id: provider.id,
      model: provider.model,
      mock: provider.mock,
    },
  }
}
