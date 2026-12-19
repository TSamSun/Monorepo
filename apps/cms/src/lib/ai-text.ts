import { cleanFigureText } from '@site/shared'
import type { Payload } from 'payload'

import {
  countVisibleCharacters,
  extractLexicalArticle,
  extractMarkdownArticle,
  normalizeSlug,
  normalizeTagList,
  type ContentImageCandidate,
} from './content-text'
import {
  getProviderTimeoutMs,
  resolveProviderForCapability,
  type ResolvedAiProvider,
} from './ai-providers'

export type AiTextFormat = 'markdown' | 'lexical'

export interface AiMetadataFields {
  title: string
  slug: string
  excerpt: string
  tags: string[]
  metaTitle: string
  metaDescription: string
}

export interface AiProviderSummary {
  id: string
  name: string
  type: string
  model: string
  mock: boolean
}

export interface AiMetadataProgress {
  stage: 'done'
  completed: number
  total: number
  segments: number
  chunked: boolean
}

export interface GenerateAiMetadataResult {
  fields: AiMetadataFields
  firstImage: ContentImageCandidate | null
  provider: AiProviderSummary
  segments: number
  progress: AiMetadataProgress
  meta: {
    extractedChars: number
    units: number
    budgetUnits: number
    chunked: boolean
    segments: number
    summaryRounds: number
    summaryCalls: number
  }
}

export interface GenerateAiFigureSvgResult {
  svg: string
  alt: string
  caption: string
  provider: AiProviderSummary
}

export interface AiTextStatus {
  configured: boolean
  provider: 'openai-compatible' | 'mock' | 'none'
  model: string | null
  mock: boolean
  missingEnv: string[]
  timeoutMs: number
  providerId: string | null
  providerName: string | null
  providerType: string | null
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
const DEFAULT_MODEL_BUDGET_UNITS = 16_000
const DEFAULT_CHUNK_UNITS = 6_000
const MAX_SUMMARY_CHARS = 1_200
const MAX_REDUCE_ROUNDS = 4
const MAX_SELECTION_TEXT = 4_000
const MAX_FIGURE_CONTEXT = 6_000

function charUnits(char: string): number {
  const code = char.codePointAt(0) ?? 0
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
  ) {
    return 1
  }
  if (/\s/.test(char)) return 0
  return 0.35
}

/** 按中文字符当量估算文本长度，用于判断模型输入预算。 */
export function estimateChineseUnits(text: string): number {
  let units = 0
  for (const char of text) {
    units += charUnits(char)
  }
  return Math.ceil(units)
}

export function getModelBudgetUnits(provider: Pick<ResolvedAiProvider, 'model'>): number {
  const raw = Number(
    process.env.AI_TEXT_MODEL_BUDGET_UNITS || process.env.AI_TEXT_INPUT_BUDGET_UNITS,
  )
  if (Number.isFinite(raw) && raw > 0) {
    return Math.min(200_000, Math.max(1_000, Math.round(raw)))
  }
  const model = (provider.model || '').toLowerCase()
  if (
    model.includes('deepseek') ||
    model.includes('gpt-4') ||
    model.includes('gpt-5') ||
    model.includes('claude') ||
    model.includes('qwen') ||
    model.includes('glm') ||
    model.includes('kimi') ||
    model.includes('moonshot')
  ) {
    return DEFAULT_MODEL_BUDGET_UNITS
  }
  return Math.min(DEFAULT_MODEL_BUDGET_UNITS, 12_000)
}

function hardSliceByUnits(text: string, maxUnits: number): string[] {
  const parts: string[] = []
  let current = ''
  let units = 0
  for (const char of text) {
    const weight = charUnits(char)
    if (current && units + weight > maxUnits) {
      parts.push(current)
      current = ''
      units = 0
    }
    current += char
    units += weight
  }
  if (current) parts.push(current)
  return parts
}

function splitOversizedBlock(block: string, maxUnits: number): string[] {
  if (estimateChineseUnits(block) <= maxUnits) return [block]
  const sentences = block.split(/(?<=[。！？!?；;.\n])\s*/).filter((item) => item.trim())
  const parts: string[] = []
  let buffer = ''
  for (const sentence of sentences) {
    if (estimateChineseUnits(sentence) > maxUnits) {
      if (buffer.trim()) {
        parts.push(buffer.trim())
        buffer = ''
      }
      parts.push(...hardSliceByUnits(sentence, maxUnits))
      continue
    }
    const candidate = buffer ? `${buffer} ${sentence}` : sentence
    if (estimateChineseUnits(candidate) > maxUnits) {
      if (buffer.trim()) parts.push(buffer.trim())
      buffer = sentence
    } else {
      buffer = candidate
    }
  }
  if (buffer.trim()) parts.push(buffer.trim())
  return parts
}

export function splitTextIntoChunks(text: string, maxUnits: number): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return []
  if (estimateChineseUnits(normalized) <= maxUnits) return [normalized]

  const pieces: string[] = []
  for (const paragraph of normalized.split(/\n{2,}/)) {
    const trimmed = paragraph.trim()
    if (!trimmed) continue
    if (estimateChineseUnits(trimmed) <= maxUnits) {
      pieces.push(trimmed)
      continue
    }
    for (const line of trimmed.split(/\n+/)) {
      const lineTrimmed = line.trim()
      if (!lineTrimmed) continue
      pieces.push(...splitOversizedBlock(lineTrimmed, maxUnits))
    }
  }

  const chunks: string[] = []
  let current = ''
  let currentUnits = 0
  for (const piece of pieces) {
    const pieceUnits = estimateChineseUnits(piece)
    if (current && currentUnits + pieceUnits > maxUnits) {
      chunks.push(current)
      current = piece
      currentUnits = pieceUnits
    } else {
      current = current ? `${current}\n\n${piece}` : piece
      currentUnits = currentUnits ? currentUnits + pieceUnits : pieceUnits
    }
  }
  if (current) chunks.push(current)
  return chunks
}

function truncateToUnits(text: string, maxUnits: number): string {
  if (estimateChineseUnits(text) <= maxUnits) return text
  let result = ''
  let units = 0
  for (const char of text) {
    const weight = charUnits(char)
    if (units + weight > maxUnits) break
    result += char
    units += weight
  }
  return result.trim()
}

function parseTimeoutMs(): number {
  const raw = Number(process.env.AI_TEXT_TIMEOUT_MS)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_TIMEOUT_MS
  return Math.min(120_000, Math.max(5_000, Math.round(raw)))
}

export async function getAiTextStatus(payload: Payload): Promise<AiTextStatus> {
  const timeoutMs = parseTimeoutMs()
  try {
    const active = await resolveProviderForCapability(payload, 'text')
    const provider =
      active.mock
        ? 'mock'
        : active.type === 'openai-compatible'
          ? 'openai-compatible'
          : 'none'
    return {
      configured: provider !== 'none',
      provider,
      model: active.model || null,
      mock: active.mock,
      missingEnv: provider === 'none' ? ['AI 供应商适配器'] : [],
      timeoutMs: getProviderTimeoutMs(active),
      providerId: active.id,
      providerName: active.name,
      providerType: active.type,
    }
  } catch {
    return {
      configured: false,
      provider: 'none',
      model: null,
      mock: false,
      missingEnv: ['AI 供应商'],
      timeoutMs,
      providerId: null,
      providerName: null,
      providerType: null,
    }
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
    return extractMarkdownArticle(input.content)
  }
  if (input.format === 'lexical') {
    try {
      JSON.stringify(input.content ?? null)
    } catch {
      throw new AiTextError('Lexical 正文无法序列化', 400, 'INVALID_CONTENT')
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
  id: string
  name: string
  type: string
  model: string
  mock: boolean
  summarize(input: {
    text: string
    index: number
    total: number
    title?: string
  }): Promise<string>
  generate(input: {
    text: string
    title?: string
    format: AiTextFormat
  }): Promise<AiMetadataFields>
}

function createMockProvider(provider: ResolvedAiProvider): AiTextProvider {
  return {
    id: provider.id,
    name: provider.name,
    type: provider.type,
    model: provider.model || 'mock-text-v1',
    mock: true,
    async summarize({ text }) {
      const plain = text.replace(/\s+/g, ' ').trim()
      const sentence = firstSentence(plain)
      return (sentence || plain).slice(0, 300)
    },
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

interface OpenAiCompatibleConfig {
  baseUrl: string
  apiKey: string
  model: string
  timeoutMs: number
  name: string
}

function getOpenAiCompatibleConfig(provider: ResolvedAiProvider): OpenAiCompatibleConfig {
  return {
    baseUrl: provider.baseUrl,
    apiKey: provider.apiKey,
    model: provider.model,
    timeoutMs: getProviderTimeoutMs(provider),
    name: provider.name,
  }
}

async function requestChatCompletion(
  config: OpenAiCompatibleConfig,
  input: {
    systemPrompt: string
    userPrompt: string
    temperature: number
    maxTokens?: number
  },
): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.timeoutMs)
  let response: Response
  try {
    const body: Record<string, unknown> = {
      model: config.model,
      temperature: input.temperature,
      stream: false,
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userPrompt },
      ],
    }
    if (typeof input.maxTokens === 'number' && input.maxTokens > 0) {
      body.max_tokens = input.maxTokens
    }
    response = await fetch(buildChatEndpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    if (
      controller.signal.aborted ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw new AiTextError(
        `AI 服务「${config.name}」请求超时，请稍后重试`,
        504,
        'AI_TEXT_TIMEOUT',
      )
    }
    throw new AiTextError(
      `无法连接 AI 服务「${config.name}」，请检查 Base URL 或网络配置`,
      502,
      'AI_TEXT_UPSTREAM_ERROR',
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    let detail = ''
    try {
      detail = await response.text()
    } catch {
      // 忽略响应体读取错误
    }
    const safeDetail = config.apiKey ? detail.split(config.apiKey).join('***') : detail
    console.error(
      '[ai-text] upstream error',
      config.name,
      response.status,
      safeDetail.slice(0, 500),
    )
    if (response.status === 401 || response.status === 403) {
      throw new AiTextError(
        `AI 服务「${config.name}」鉴权失败（HTTP ${response.status}），请检查 API Key`,
        502,
        'AI_TEXT_AUTH_FAILED',
      )
    }
    if (response.status === 429) {
      throw new AiTextError(
        `AI 服务「${config.name}」请求限流（HTTP 429），请稍后重试`,
        429,
        'AI_TEXT_RATE_LIMITED',
      )
    }
    if (
      response.status === 413 ||
      /context[_\s-]*(length|limit|window)|maximum context|max(imum)?[_\s-]*tokens|too many tokens|token limit|input length|prompt is too long|content too large/i.test(
        detail,
      )
    ) {
      throw new AiTextError(
        `AI 服务「${config.name}」上下文超限，请缩短正文或更换更大上下文的模型`,
        413,
        'AI_TEXT_CONTEXT_LIMIT',
      )
    }
    throw new AiTextError(
      `AI 服务「${config.name}」返回错误（HTTP ${response.status}）`,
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
  return messageContent
}

const SUMMARY_SYSTEM_PROMPT = [
  '你是 AICOGLAB 个人站的文章编辑助手。请把用户给出的文章片段压缩为简洁的中文摘要。',
  '要求：保留关键事实、观点、步骤、数据和术语；不要编造；不要输出 Markdown 标题、列表标记或任何解释文字。',
  '只输出摘要正文，不超过 300 字。',
].join('\n')

function createOpenAiCompatibleProvider(
  config: OpenAiCompatibleConfig,
  provider: ResolvedAiProvider,
): AiTextProvider {
  return {
    id: provider.id,
    name: provider.name,
    type: provider.type,
    model: config.model,
    mock: false,
    async summarize({ text, index, total, title }) {
      const userPrompt = [
        title?.trim() ? `文章标题：${title.trim().slice(0, 200)}` : '',
        `片段：${index}/${total}`,
        '片段内容：',
        text,
      ]
        .filter(Boolean)
        .join('\n')
      const content = await requestChatCompletion(config, {
        systemPrompt: SUMMARY_SYSTEM_PROMPT,
        userPrompt,
        temperature: 0.2,
        maxTokens: 800,
      })
      const summary = content.trim().slice(0, MAX_SUMMARY_CHARS)
      if (!summary) {
        throw new AiTextError('AI 文本服务未返回有效摘要', 502, 'AI_TEXT_INVALID_RESPONSE')
      }
      return summary
    },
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
        text,
      ].join('\n')

      const messageContent = await requestChatCompletion(config, {
        systemPrompt,
        userPrompt,
        temperature: 0.4,
      })
      return normalizeAiMetadataPayload(extractJsonObject(messageContent))
    },
  }
}

function assertSupportedTextProvider(provider: ResolvedAiProvider): void {
  if (provider.type === 'anthropic') {
    throw new AiTextError('Anthropic 适配器接口已预留，尚未实现', 501, 'AI_PROVIDER_UNSUPPORTED')
  }
  if (provider.type === 'napkin') {
    throw new AiTextError('Napkin AI 仅支持配图能力，不支持文本生成', 400, 'AI_PROVIDER_CAPABILITY_MISMATCH')
  }
  if (!provider.mock && (!provider.baseUrl || !provider.model)) {
    throw new AiTextError(
      `AI 供应商「${provider.name}」配置不完整，请检查 Base URL 与模型`,
      503,
      'AI_TEXT_NOT_CONFIGURED',
    )
  }
}

async function getTextProvider(
  payload: Payload,
  providerId?: string | null,
): Promise<AiTextProvider> {
  const resolved = await resolveProviderForCapability(payload, 'text', providerId)
  assertSupportedTextProvider(resolved)
  if (resolved.mock) return createMockProvider(resolved)
  return createOpenAiCompatibleProvider(getOpenAiCompatibleConfig(resolved), resolved)
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function extractSvgDocument(content: string): string {
  let text = content.trim()
  const fenced = text.match(/```(?:svg|xml)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) text = fenced[1].trim()
  const startMatch = /<svg\b/i.exec(text)
  const end = text.toLowerCase().lastIndexOf('</svg>')
  if (!startMatch || end === -1 || end < startMatch.index) {
    throw new AiTextError('AI 返回内容不是有效的 SVG 文档', 502, 'AI_TEXT_INVALID_SVG')
  }
  const svg = text.slice(startMatch.index, end + '</svg>'.length).trim()
  const openTag = /^<svg\b[^>]*>/i.exec(svg)
  if (!openTag) {
    throw new AiTextError('AI 返回的 SVG 根标签格式不正确', 502, 'AI_TEXT_INVALID_SVG')
  }
  if (!/\bviewBox\s*=/i.test(openTag[0])) {
    throw new AiTextError('AI 返回的 SVG 缺少 viewBox', 502, 'AI_TEXT_INVALID_SVG')
  }
  return svg
}

function buildFigureTextDefaults(
  text: string,
  title?: string,
): { alt: string; caption: string } {
  const caption = cleanFigureText(text, { fallback: 'AI 配图' })
  const titleClean = cleanFigureText(title || '', { fallback: '', preferFirstSentence: false })
  const altSource = titleClean || caption
  const alt = cleanFigureText(altSource, { fallback: 'AI 配图', preferFirstSentence: false })
  return { alt, caption }
}

function buildMockFigureSvg(text: string, title?: string): string {
  const cleaned = cleanFigureText(text, { fallback: 'Mock 演示配图' })
  const label = (title?.trim() || cleaned || 'AI 配图').slice(0, 18)
  const subtitle = (cleaned || 'Mock 演示配图').slice(0, 36)
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675">',
    '  <defs>',
    '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '      <stop offset="0%" stop-color="#0f2e2a" />',
    '      <stop offset="100%" stop-color="#1f5b50" />',
    '    </linearGradient>',
    '  </defs>',
    '  <rect width="1200" height="675" fill="url(#bg)" />',
    '  <circle cx="1010" cy="140" r="190" fill="#2f7d6d" opacity="0.35" />',
    '  <circle cx="160" cy="600" r="220" fill="#d98b4f" opacity="0.16" />',
    '  <rect x="80" y="80" width="1040" height="515" rx="28" fill="#f5f2ea" opacity="0.08" stroke="#8fd3c2" stroke-width="2" />',
    `  <text x="130" y="250" fill="#f5f2ea" font-family="sans-serif" font-size="48" font-weight="700">${escapeXml(label)}</text>`,
    `  <text x="130" y="330" fill="#bfe5da" font-family="sans-serif" font-size="28">${escapeXml(subtitle)}</text>`,
    '  <rect x="130" y="430" width="220" height="14" rx="7" fill="#8fd3c2" />',
    '  <rect x="130" y="468" width="150" height="14" rx="7" fill="#8fd3c2" opacity="0.6" />',
    '  <text x="130" y="545" fill="#f5f2ea" opacity="0.7" font-family="sans-serif" font-size="20">AICOGLAB · Mock 演示</text>',
    '</svg>',
  ].join('\n')
}

const FIGURE_SYSTEM_PROMPT = [
  '你是 AICOGLAB 个人站的文章配图设计师。请根据用户选中的文章文字，设计一张适合直接嵌入文章正文的 SVG 概念图/信息图。',
  '只输出一个完整、严格合法的 SVG 文档，从 <svg ...> 开始到 </svg> 结束；不要输出 Markdown 代码块、XML 声明、注释或任何解释文字。',
  '',
  '必须遵守：',
  '1. 画布优先使用 16:9，根元素必须带 viewBox，推荐 viewBox="0 0 1200 675"；也可以使用 4:3 的 viewBox="0 0 1200 900"。',
  '2. 中文标签简洁清晰，每个标签尽量不超过 8 个汉字；文字不要重叠或被裁切，字号不小于 22。',
  '3. 视觉风格现代、克制、有编辑感，配色与 AICOGLAB 一致（深墨绿 #0f2e2a、青绿 #2f7d6d、米白 #f5f2ea、暖橙点缀 #d98b4f 等），保证文字与背景对比度。',
  '4. 只使用以下安全元素：svg、g、defs、title、desc、path、rect、circle、ellipse、line、polyline、polygon、text、tspan、linearGradient、radialGradient、stop、clipPath、mask、pattern。',
  '5. 严禁：script、style 标签、foreignObject、image、a、iframe、事件属性（on*）、DOCTYPE/ENTITY、外部链接、外部字体、@import、data: URL、http(s):// 或 // 引用；不要使用 style 属性，改用 fill/stroke/font-size/font-weight 等表现属性。',
  '6. 文字使用 font-family="sans-serif"，只使用中文与必要数字/英文；所有图形和文字必须位于 viewBox 内并留出边距。',
  '7. SVG 代码尽量精简（建议 15-50 个元素），确保 XML 合法、标签闭合、属性使用双引号。',
].join('\n')

export async function generateAiFigureSvg(input: {
  payload: Payload
  text: string
  title?: string
  context?: string
  providerId?: string | null
  provider?: ResolvedAiProvider
}): Promise<GenerateAiFigureSvgResult> {
  const rawText = typeof input.text === 'string' ? input.text.replace(/\r\n/g, '\n').trim() : ''
  if (countVisibleCharacters(rawText) === 0) {
    throw new AiTextError('请先选中要生成配图的文字', 400, 'EMPTY_SELECTION')
  }
  const text = rawText.slice(0, MAX_SELECTION_TEXT)
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 200) : ''
  const context =
    typeof input.context === 'string' ? input.context.trim().slice(0, MAX_FIGURE_CONTEXT) : ''
  const defaults = buildFigureTextDefaults(text, title || undefined)

  const resolved =
    input.provider ?? (await resolveProviderForCapability(input.payload, 'figure', input.providerId))
  assertSupportedTextProvider(resolved)

  const summary: AiProviderSummary = {
    id: resolved.id,
    name: resolved.name,
    type: resolved.type,
    model: resolved.model || (resolved.mock ? 'mock-text-v1' : ''),
    mock: resolved.mock,
  }

  if (resolved.mock) {
    return {
      svg: buildMockFigureSvg(text, title || undefined),
      ...defaults,
      provider: summary,
    }
  }

  const userPrompt = [
    title ? `文章标题：${title}` : '文章标题：未填写',
    '选中文字：',
    text,
    context && context !== text ? `\n上下文（仅用于理解，不要逐字照搬）：\n${context}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const messageContent = await requestChatCompletion(getOpenAiCompatibleConfig(resolved), {
    systemPrompt: FIGURE_SYSTEM_PROMPT,
    userPrompt,
    temperature: 0.3,
    maxTokens: 4096,
  })
  const svg = extractSvgDocument(messageContent)
  return {
    svg,
    ...defaults,
    provider: summary,
  }
}

export async function generateAiMetadata(input: {
  payload: Payload
  format: AiTextFormat
  content: unknown
  title?: string
  providerId?: string | null
}): Promise<GenerateAiMetadataResult> {
  const extracted = extractArticleContent(input)
  if (countVisibleCharacters(extracted.text) === 0) {
    throw new AiTextError(
      '正文为空，未提取到可用于生成元数据的文字（图片、代码块、HTML 等不会计入）',
      400,
      'EMPTY_CONTENT',
    )
  }
  const title = typeof input.title === 'string' ? input.title : undefined
  const provider = await getTextProvider(input.payload, input.providerId)
  const budgetUnits = getModelBudgetUnits(provider)
  const extractedUnits = estimateChineseUnits(extracted.text)
  const chunked = extractedUnits > budgetUnits
  let promptText = extracted.text
  let segments = 1
  let summaryRounds = 0
  let summaryCalls = 0

  if (chunked) {
    const chunkUnits = Math.max(
      200,
      Math.min(DEFAULT_CHUNK_UNITS, Math.floor(budgetUnits * 0.45)),
    )
    const chunks = splitTextIntoChunks(extracted.text, chunkUnits)
    segments = chunks.length
    const summaries: string[] = []
    for (let index = 0; index < chunks.length; index += 1) {
      const summary = await provider.summarize({
        text: chunks[index],
        index: index + 1,
        total: chunks.length,
        title,
      })
      summaryCalls += 1
      summaries.push(summary)
      input.payload.logger?.info?.(
        `[ai-metadata] 分段摘要 ${index + 1}/${chunks.length}（共 ${segments} 段）`,
      )
    }
    summaryRounds = 1
    let combined = summaries.join('\n\n').trim()
    while (estimateChineseUnits(combined) > budgetUnits && summaryRounds < MAX_REDUCE_ROUNDS) {
      const nextChunks = splitTextIntoChunks(combined, chunkUnits)
      if (nextChunks.length <= 1) {
        combined = await provider.summarize({
          text: nextChunks[0] || combined,
          index: 1,
          total: 1,
          title,
        })
        summaryCalls += 1
        summaryRounds += 1
        break
      }
      const nextSummaries: string[] = []
      for (let index = 0; index < nextChunks.length; index += 1) {
        const summary = await provider.summarize({
          text: nextChunks[index],
          index: index + 1,
          total: nextChunks.length,
          title,
        })
        summaryCalls += 1
        nextSummaries.push(summary)
      }
      combined = nextSummaries.join('\n\n').trim()
      summaryRounds += 1
    }
    promptText = truncateToUnits(combined, budgetUnits)
  }

  const fields = await provider.generate({
    text: promptText,
    title,
    format: input.format,
  })
  const normalized = normalizeAiMetadataPayload(fields)
  const totalSteps = summaryCalls + 1
  return {
    fields: normalized,
    firstImage: extracted.firstImage,
    provider: {
      id: provider.id,
      name: provider.name,
      type: provider.type,
      model: provider.model,
      mock: provider.mock,
    },
    segments,
    progress: {
      stage: 'done',
      completed: totalSteps,
      total: totalSteps,
      segments,
      chunked,
    },
    meta: {
      extractedChars: countVisibleCharacters(extracted.text),
      units: extractedUnits,
      budgetUnits,
      chunked,
      segments,
      summaryRounds,
      summaryCalls,
    },
  }
}
