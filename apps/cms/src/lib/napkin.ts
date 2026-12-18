import { cleanFigureText } from '@site/shared'
import sharp from 'sharp'

export interface NapkinProviderConfig {
  id?: string
  name?: string
  baseUrl?: string
  apiKey?: string
  model?: string
  timeoutMs?: number
}

export interface NapkinStatus {
  configured: boolean
  missingEnv: string[]
  timeoutMs: number
}

export interface GenerateNapkinVisualResult {
  buffer: Buffer
  width: number
  height: number
  alt: string
  caption: string
  credit: string
  requestId: string
  provider: {
    id: string
    name: string
    type: string
    model: string
    mock: boolean
  }
}

export class NapkinError extends Error {
  status: number
  code: string

  constructor(message: string, status = 502, code = 'NAPKIN_ERROR') {
    super(message)
    this.name = 'NapkinError'
    this.status = status
    this.code = code
  }
}

const DEFAULT_BASE_URL = 'https://api.napkin.ai'
const DEFAULT_TIMEOUT_MS = 90_000
const MAX_PNG_BYTES = 30 * 1024 * 1024
const MAX_SELECTION_TEXT = 8_000
const MAX_CONTEXT_TEXT = 2_000
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function getBaseUrl(config?: NapkinProviderConfig): string {
  return (config?.baseUrl || process.env.NAPKIN_BASE_URL || DEFAULT_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
}

function getApiKey(config?: NapkinProviderConfig): string {
  return (config?.apiKey ?? process.env.NAPKIN_API_KEY ?? '').trim()
}

function getTimeoutMs(config?: NapkinProviderConfig): number {
  if (typeof config?.timeoutMs === 'number' && Number.isFinite(config.timeoutMs) && config.timeoutMs > 0) {
    return Math.min(180_000, Math.max(10_000, Math.round(config.timeoutMs)))
  }
  const raw = Number(process.env.NAPKIN_TIMEOUT_MS)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_TIMEOUT_MS
  return Math.min(180_000, Math.max(10_000, Math.round(raw)))
}

export function getNapkinStatus(config?: NapkinProviderConfig): NapkinStatus {
  const missingEnv: string[] = []
  if (!getApiKey(config)) missingEnv.push('NAPKIN_API_KEY')
  return {
    configured: missingEnv.length === 0,
    missingEnv,
    timeoutMs: getTimeoutMs(config),
  }
}

export function isNapkinConfigured(config?: NapkinProviderConfig): boolean {
  return getNapkinStatus(config).configured
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function timeoutMessage(timeoutMs: number): string {
  return `Napkin AI 生成超时（${Math.round(timeoutMs / 1000)} 秒），请稍后重试`
}

async function readErrorPayload(response: Response): Promise<{ code: string; message: string }> {
  try {
    const data = (await response.json()) as { error?: unknown; message?: unknown }
    const code = typeof data?.error === 'string' ? data.error : ''
    const message = typeof data?.message === 'string' ? data.message : ''
    return { code, message }
  } catch {
    return { code: '', message: '' }
  }
}

function mapHttpError(
  status: number,
  code: string,
  message: string,
  retryAfter: string | null,
): NapkinError {
  if (status === 401) {
    return new NapkinError(
      `Napkin AI 鉴权失败（401${code ? `：${code}` : ''}），请检查 NAPKIN_API_KEY 是否有效或已过期`,
      401,
      'NAPKIN_AUTH_FAILED',
    )
  }
  if (status === 403) {
    return new NapkinError(
      `Napkin AI 拒绝访问（403${code ? `：${code}` : ''}），请检查 NAPKIN_API_KEY 权限与服务器出口`,
      403,
      'NAPKIN_FORBIDDEN',
    )
  }
  if (status === 402) {
    return new NapkinError(
      `Napkin AI 额度不足或已达生成上限（402${code ? `：${code}` : ''}），请检查 Napkin 套餐与 credits`,
      402,
      'NAPKIN_NO_CREDITS',
    )
  }
  if (status === 429) {
    const wait = retryAfter && /^\d+$/.test(retryAfter.trim()) ? `，请在 ${retryAfter.trim()} 秒后重试` : ''
    return new NapkinError(
      `Napkin AI 请求过于频繁（429${code ? `：${code}` : ''}）${wait}`,
      429,
      'NAPKIN_RATE_LIMITED',
    )
  }
  if (status === 400 || status === 413) {
    return new NapkinError(
      `Napkin AI 请求参数无效（${status}${code ? `：${code}` : ''}）${message ? `：${message}` : ''}`,
      status,
      'NAPKIN_INVALID_REQUEST',
    )
  }
  return new NapkinError(
    `Napkin AI 服务暂时不可用（${status}${code ? `：${code}` : ''}），请稍后重试`,
    502,
    'NAPKIN_UPSTREAM_ERROR',
  )
}

function mapFailedRequest(errorPayload: unknown): NapkinError {
  const record =
    errorPayload && typeof errorPayload === 'object'
      ? (errorPayload as Record<string, unknown>)
      : {}
  const code = typeof record.code === 'string' ? record.code : 'generation_failed'
  const message = typeof record.message === 'string' ? record.message : ''
  if (code === 'no_credits' || code === 'credit_access_denied') {
    return new NapkinError(
      `Napkin AI 额度不足或无法扣减 credits（${code}）${message ? `：${message}` : ''}`,
      402,
      'NAPKIN_NO_CREDITS',
    )
  }
  if (code === 'upstream_unavailable') {
    return new NapkinError(
      `Napkin AI 服务暂时不可用（${code}），请稍后重试`,
      502,
      'NAPKIN_UPSTREAM_ERROR',
    )
  }
  if (code === 'no_visuals' || code === 'no_content') {
    return new NapkinError(
      `Napkin AI 未能从选中文字生成配图（${code}），请调整选中文字后重试`,
      422,
      'NAPKIN_NO_VISUALS',
    )
  }
  return new NapkinError(
    `Napkin AI 生成失败（${code}）${message ? `：${message}` : ''}`,
    502,
    'NAPKIN_GENERATION_FAILED',
  )
}

function assertAllowedDownloadUrl(rawUrl: string, configuredBaseUrl?: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new NapkinError('Napkin AI 返回了无效的文件下载地址', 502, 'NAPKIN_INVALID_RESPONSE')
  }
  const baseUrl = (() => {
    try {
      return new URL(configuredBaseUrl || getBaseUrl())
    } catch {
      return new URL(DEFAULT_BASE_URL)
    }
  })()
  const sameOrigin = parsed.origin === baseUrl.origin
  const napkinHttps =
    parsed.protocol === 'https:' &&
    (parsed.hostname === baseUrl.hostname || parsed.hostname.endsWith('.napkin.ai'))
  if (!sameOrigin && !napkinHttps) {
    throw new NapkinError('Napkin AI 返回了不受信任的文件下载地址', 502, 'NAPKIN_INVALID_RESPONSE')
  }
  return parsed
}

export async function generateNapkinVisual(
  input: {
    text: string
    title?: string
    context?: string
  },
  config?: NapkinProviderConfig,
): Promise<GenerateNapkinVisualResult> {
  const apiKey = getApiKey(config)
  if (!apiKey) {
    throw new NapkinError(
      'Napkin AI 未配置，请设置服务端环境变量 NAPKIN_API_KEY 或后台 AI 供应商 API Key',
      503,
      'NAPKIN_NOT_CONFIGURED',
    )
  }
  const rawText = typeof input.text === 'string' ? input.text.replace(/\r\n/g, '\n').trim() : ''
  if (!rawText) {
    throw new NapkinError('请先选中要生成配图的文字', 400, 'EMPTY_SELECTION')
  }
  const content = rawText.slice(0, MAX_SELECTION_TEXT)
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 200) : ''
  const context = typeof input.context === 'string' ? input.context.trim().slice(0, MAX_CONTEXT_TEXT) : ''
  const timeoutMs = getTimeoutMs(config)
  const deadline = Date.now() + timeoutMs
  const baseUrl = getBaseUrl(config)
  const providerName = (config?.name || 'Napkin AI').trim() || 'Napkin AI'
  const providerId = config?.id || 'napkin'
  const providerModel = config?.model || 'napkin-v1'
  const authHeaders = { Authorization: `Bearer ${apiKey}` }

  async function request(pathOrUrl: string, init: RequestInit): Promise<Response> {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      throw new NapkinError(timeoutMessage(timeoutMs), 504, 'NAPKIN_TIMEOUT')
    }
    const url = /^https?:\/\//i.test(pathOrUrl)
      ? pathOrUrl
      : `${baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), remaining)
    try {
      return await fetch(url, { ...init, signal: controller.signal })
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw new NapkinError(timeoutMessage(timeoutMs), 504, 'NAPKIN_TIMEOUT')
      }
      throw new NapkinError(
        '无法连接 Napkin AI 服务，请检查服务器网络或代理配置',
        502,
        'NAPKIN_NETWORK_ERROR',
      )
    } finally {
      clearTimeout(timer)
    }
  }

  const createBody: Record<string, unknown> = {
    format: 'png',
    content,
    language: 'zh-CN',
    number_of_visuals: 1,
    width: 1600,
  }
  if (context && context !== content) createBody.context = context

  const createResponse = await request('/v1/visual', {
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createBody),
  })

  if (!createResponse.ok) {
    const payload = await readErrorPayload(createResponse)
    throw mapHttpError(
      createResponse.status,
      payload.code,
      payload.message,
      createResponse.headers.get('retry-after'),
    )
  }

  let statusPayload: Record<string, unknown>
  try {
    statusPayload = (await createResponse.json()) as Record<string, unknown>
  } catch {
    throw new NapkinError('Napkin AI 返回了无法解析的响应', 502, 'NAPKIN_INVALID_RESPONSE')
  }
  const requestId = typeof statusPayload.id === 'string' ? statusPayload.id : ''
  if (!requestId) {
    throw new NapkinError('Napkin AI 响应缺少请求 ID', 502, 'NAPKIN_INVALID_RESPONSE')
  }

  let interval = 1200
  while (statusPayload.status !== 'completed') {
    if (statusPayload.status === 'failed') {
      throw mapFailedRequest(statusPayload.error)
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      throw new NapkinError(timeoutMessage(timeoutMs), 504, 'NAPKIN_TIMEOUT')
    }
    await sleep(Math.min(interval, remaining))
    interval = Math.min(3000, Math.round(interval * 1.35))

    const statusResponse = await request(
      `/v1/visual/${encodeURIComponent(requestId)}/status`,
      { method: 'GET', headers: authHeaders },
    )
    if (!statusResponse.ok) {
      const payload = await readErrorPayload(statusResponse)
      throw mapHttpError(
        statusResponse.status,
        payload.code,
        payload.message,
        statusResponse.headers.get('retry-after'),
      )
    }
    try {
      statusPayload = (await statusResponse.json()) as Record<string, unknown>
    } catch {
      throw new NapkinError('Napkin AI 状态响应无法解析', 502, 'NAPKIN_INVALID_RESPONSE')
    }
  }

  const generatedFiles = Array.isArray(statusPayload.generated_files)
    ? (statusPayload.generated_files as Array<Record<string, unknown>>)
    : []
  const firstFile = generatedFiles.find(
    (file) => file && typeof file === 'object' && typeof file.url === 'string' && file.url,
  )
  if (!firstFile) {
    throw new NapkinError('Napkin AI 已完成但未返回生成文件', 502, 'NAPKIN_INVALID_RESPONSE')
  }
  const fileUrl = assertAllowedDownloadUrl(String(firstFile.url), baseUrl)
  const fileResponse = await request(fileUrl.toString(), {
    method: 'GET',
    headers: authHeaders,
  })
  if (!fileResponse.ok) {
    const payload = await readErrorPayload(fileResponse)
    throw mapHttpError(
      fileResponse.status,
      payload.code,
      payload.message,
      fileResponse.headers.get('retry-after'),
    )
  }
  const buffer = Buffer.from(await fileResponse.arrayBuffer())
  if (buffer.length === 0) {
    throw new NapkinError('Napkin AI 返回了空文件', 502, 'NAPKIN_INVALID_IMAGE')
  }
  if (buffer.length > MAX_PNG_BYTES) {
    throw new NapkinError('Napkin AI 生成的 PNG 文件过大', 413, 'NAPKIN_IMAGE_TOO_LARGE')
  }
  if (
    buffer.length < PNG_SIGNATURE.length ||
    !buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  ) {
    throw new NapkinError('Napkin AI 下载的文件不是有效 PNG', 502, 'NAPKIN_INVALID_IMAGE')
  }
  let meta: Awaited<ReturnType<typeof sharp.prototype.metadata>>
  try {
    meta = await sharp(buffer).metadata()
  } catch {
    throw new NapkinError('Napkin AI 生成的 PNG 无法解析', 502, 'NAPKIN_INVALID_IMAGE')
  }
  if (meta.format !== 'png' || !meta.width || !meta.height) {
    throw new NapkinError('Napkin AI 生成的 PNG 校验失败', 502, 'NAPKIN_INVALID_IMAGE')
  }

  const caption = cleanFigureText(content, { fallback: 'AI 配图' })
  const titleClean = cleanFigureText(title, { fallback: '', preferFirstSentence: false })
  const alt = cleanFigureText(titleClean || caption, {
    fallback: 'AI 配图',
    preferFirstSentence: false,
  })
  return {
    buffer,
    width: meta.width,
    height: meta.height,
    alt,
    caption,
    credit: `AI 配图（${providerName}）`,
    requestId,
    provider: {
      id: providerId,
      name: providerName,
      type: 'napkin',
      model: providerModel,
      mock: false,
    },
  }
}
