import sharp from 'sharp'
import type { Payload } from 'payload'

import {
  AiProviderError,
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_IMAGE_SIZE,
  listProvidersForCapability,
  resolveProviderForCapability,
  type ResolvedAiProvider,
} from './ai-providers'
import { validateRasterImage } from './image-validation'
import { MAX_STOCK_DOWNLOAD_BYTES } from './media-config'

export interface AiImageInput {
  prompt: string
  width?: number
  height?: number
}

export interface AiImageResult {
  buffer: Buffer
  mimetype: string
  extension: string
  filename: string
  alt: string
  caption: string
  credit: string
  license: string
}

export interface AiImageProviderStatus {
  id: string
  name: string
  description: string
  configured: boolean
  type: string
  model: string
  mock: boolean
  isDefault: boolean
  imageSize: string
  imageQuality: string
  requiredEnv?: string
}

export class AiImageError extends Error {
  status: number
  code: string

  constructor(message: string, status = 400, code = 'AI_IMAGE_ERROR') {
    super(message)
    this.name = 'AiImageError'
    this.status = status
    this.code = code
  }
}

function hashPrompt(prompt: string): number {
  let hash = 2166136261
  for (let i = 0; i < prompt.length; i += 1) {
    hash ^= prompt.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function buildMockSvg(prompt: string, width: number, height: number): string {
  const hash = hashPrompt(prompt)
  const hueA = hash % 360
  const hueB = (hueA + 55) % 360
  const hueC = (hueA + 170) % 360
  const circleX = width * (0.25 + ((hash >>> 8) % 50) / 100)
  const circleY = height * (0.25 + ((hash >>> 16) % 50) / 100)
  const circleR = Math.min(width, height) * 0.22
  const rectX = width * 0.12
  const rectY = height * 0.56
  const rectW = width * 0.76
  const rectH = height * 0.24
  const label = escapeXml(prompt.slice(0, 48).replace(/\s+/g, ' '))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hueA}, 62%, 88%)" />
      <stop offset="0.55" stop-color="hsl(${hueB}, 52%, 72%)" />
      <stop offset="1" stop-color="hsl(${hueC}, 45%, 34%)" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.75" />
      <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)" />
  <circle cx="${circleX.toFixed(1)}" cy="${circleY.toFixed(1)}" r="${(circleR * 1.5).toFixed(1)}" fill="url(#glow)" />
  <circle cx="${circleX.toFixed(1)}" cy="${circleY.toFixed(1)}" r="${circleR.toFixed(1)}" fill="hsl(${hueC}, 48%, 26%)" opacity="0.82" />
  <rect x="${rectX.toFixed(1)}" y="${rectY.toFixed(1)}" width="${rectW.toFixed(1)}" height="${rectH.toFixed(1)}" rx="${(rectH * 0.18).toFixed(1)}" fill="#f7f7f5" opacity="0.9" />
  <text x="${(rectX + rectW * 0.06).toFixed(1)}" y="${(rectY + rectH * 0.38).toFixed(1)}" font-family="sans-serif" font-size="${Math.round(width * 0.032)}" font-weight="700" fill="#17211f">AICOGLAB MOCK AI</text>
  <text x="${(rectX + rectW * 0.06).toFixed(1)}" y="${(rectY + rectH * 0.68).toFixed(1)}" font-family="sans-serif" font-size="${Math.round(width * 0.022)}" fill="#3d4a46">${label}</text>
</svg>`
}

/** Mock 仅在开发/测试环境（或显式 AI_IMAGE_MOCK=true）可用，生产默认不展示。 */
export function isAiImageMockAllowed(): boolean {
  const flag = (process.env.AI_IMAGE_MOCK || '').trim().toLowerCase()
  if (flag === 'true' || flag === '1') return true
  return process.env.NODE_ENV !== 'production'
}

async function generateMockImage(prompt: string): Promise<AiImageResult> {
  const width = 1024
  const height = 1024
  const svg = buildMockSvg(prompt, width, height)
  const buffer = await sharp(Buffer.from(svg, 'utf8'), { density: 96 })
    .resize(width, height, { fit: 'fill' })
    .png({ compressionLevel: 9 })
    .toBuffer()
  const hash = hashPrompt(prompt).toString(16).padStart(8, '0')
  return {
    buffer,
    mimetype: 'image/png',
    extension: 'png',
    filename: `ai-mock-${hash}.png`,
    alt: prompt.slice(0, 120),
    caption: prompt.slice(0, 200),
    credit: 'AICOGLAB Mock AI（仅开发/测试）',
    license: 'Mock / 开发测试用途（非真实 AI 生成）',
  }
}

async function downloadGeneratedImage(url: string): Promise<{ buffer: Buffer; mimetype: string }> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new AiImageError('生图服务返回的图片地址无效', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AiImageError('生图服务返回的图片地址协议不受支持', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  if (parsed.username || parsed.password) {
    throw new AiImageError('生图服务返回的图片地址无效', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  let response: Response
  try {
    response = await fetch(parsed.toString(), {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'image/*' },
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    throw new AiImageError('下载生成图片失败或超时，请稍后重试', 502, 'AI_IMAGE_DOWNLOAD_FAILED')
  }
  if (!response.ok) {
    throw new AiImageError(`下载生成图片失败（HTTP ${response.status}）`, 502, 'AI_IMAGE_DOWNLOAD_FAILED')
  }
  const contentType = (response.headers.get('content-type') || '').split(';')[0]?.trim().toLowerCase()
  if (!contentType || !contentType.startsWith('image/')) {
    throw new AiImageError('生图服务返回的文件不是图片', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  const contentLength = Number(response.headers.get('content-length') || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_STOCK_DOWNLOAD_BYTES) {
    throw new AiImageError('生成的图片超过大小限制', 413, 'AI_IMAGE_TOO_LARGE')
  }
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length > MAX_STOCK_DOWNLOAD_BYTES) {
    throw new AiImageError('生成的图片超过大小限制', 413, 'AI_IMAGE_TOO_LARGE')
  }
  return { buffer, mimetype: contentType }
}

function extractVendorError(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } | string; message?: string }
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.error === 'string') return parsed.error
      if (parsed.error && typeof parsed.error.message === 'string') return parsed.error.message
      if (typeof parsed.message === 'string') return parsed.message
    }
  } catch {
    // 忽略非 JSON 错误响应
  }
  return bodyText.replace(/\s+/g, ' ').trim().slice(0, 200)
}

async function generateOpenAiCompatibleImage(
  provider: ResolvedAiProvider,
  prompt: string,
): Promise<AiImageResult> {
  const rawBase = (provider.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '')
  const endpoint = /\/images\/generations$/i.test(rawBase)
    ? rawBase
    : `${rawBase}/images/generations`
  const payload: Record<string, unknown> = {
    model: provider.model,
    prompt,
    n: 1,
  }
  if (provider.imageSize && provider.imageSize !== 'auto') payload.size = provider.imageSize
  if (provider.imageQuality && provider.imageQuality !== 'auto') payload.quality = provider.imageQuality

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`

  const controller = new AbortController()
  const timeoutMs = Math.min(
    300_000,
    Math.max(30_000, Number(process.env.AI_IMAGE_TIMEOUT_MS || 120_000) || 120_000),
  )
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal,
    })
  } catch (error) {
    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new AiImageError(
        `生图请求超时（${Math.round(timeoutMs / 1000)} 秒），请稍后重试`,
        504,
        'AI_IMAGE_TIMEOUT',
      )
    }
    throw new AiImageError('无法连接生图服务，请检查 Base URL 与服务器网络', 502, 'AI_IMAGE_UNAVAILABLE')
  } finally {
    clearTimeout(timer)
  }

  const bodyText = await response.text().catch(() => '')
  if (!response.ok) {
    const detail = extractVendorError(bodyText)
    if (response.status === 401 || response.status === 403) {
      throw new AiImageError(
        `生图服务鉴权失败（HTTP ${response.status}）${detail ? `：${detail}` : '，请检查 API Key'}`,
        502,
        'AI_IMAGE_AUTH_FAILED',
      )
    }
    if (response.status === 429) {
      throw new AiImageError(
        `生图服务请求过于频繁或额度不足（HTTP 429）${detail ? `：${detail}` : ''}`,
        429,
        'AI_IMAGE_RATE_LIMITED',
      )
    }
    throw new AiImageError(
      `生图服务返回错误（HTTP ${response.status}）${detail ? `：${detail}` : ''}`,
      502,
      'AI_IMAGE_PROVIDER_ERROR',
    )
  }

  let data: Record<string, unknown>
  try {
    data = JSON.parse(bodyText) as Record<string, unknown>
  } catch {
    throw new AiImageError('生图服务返回了无法解析的数据', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  const items = Array.isArray(data.data) ? data.data : []
  const first = items[0] && typeof items[0] === 'object' ? (items[0] as Record<string, unknown>) : null
  if (!first) {
    throw new AiImageError('生图服务响应缺少图片数据', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  let imageBuffer: Buffer
  let declaredMime = ''
  if (typeof first.b64_json === 'string' && first.b64_json.trim()) {
    const raw = first.b64_json.trim().replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
    imageBuffer = Buffer.from(raw, 'base64')
  } else if (typeof first.url === 'string' && first.url.trim()) {
    const downloaded = await downloadGeneratedImage(first.url.trim())
    imageBuffer = downloaded.buffer
    declaredMime = downloaded.mimetype
  } else {
    throw new AiImageError('生图服务响应缺少 b64_json 或 url', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  if (!imageBuffer || imageBuffer.length === 0) {
    throw new AiImageError('生图服务返回了空图片', 502, 'AI_IMAGE_INVALID_RESPONSE')
  }
  const validated = await validateRasterImage({ buffer: imageBuffer, declaredMime })
  const safeId = String(provider.recordId ?? provider.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)
  return {
    buffer: validated.buffer,
    mimetype: validated.mimeType,
    extension: validated.extension,
    filename: `ai-image-${safeId || 'provider'}-${Date.now().toString(36)}.${validated.extension}`,
    alt: prompt.slice(0, 120),
    caption: prompt.slice(0, 200),
    credit: provider.name,
    license: 'AI 生成内容，请人工复核',
  }
}

export async function getAiImageProviderStatuses(payload: Payload): Promise<AiImageProviderStatus[]> {
  const providers = await listProvidersForCapability(payload, 'image')
  const statuses: AiImageProviderStatus[] = providers.map((provider) => ({
    id: provider.id,
    name: provider.name,
    description: `${provider.model || provider.type} · ${provider.imageSize || DEFAULT_IMAGE_SIZE} · ${provider.imageQuality || DEFAULT_IMAGE_QUALITY}`,
    configured: true,
    type: provider.type,
    model: provider.model,
    mock: provider.mock,
    isDefault: provider.defaultImage,
    imageSize: provider.imageSize || DEFAULT_IMAGE_SIZE,
    imageQuality: provider.imageQuality || DEFAULT_IMAGE_QUALITY,
  }))
  if (isAiImageMockAllowed()) {
    statuses.push({
      id: 'mock',
      name: 'Mock 演示（仅开发/测试）',
      description: '本地生成占位图，不调用外部厂商；仅用于开发/测试流程验证。',
      configured: true,
      type: 'mock',
      model: 'mock-image-v1',
      mock: true,
      isDefault: false,
      imageSize: DEFAULT_IMAGE_SIZE,
      imageQuality: DEFAULT_IMAGE_QUALITY,
    })
  }
  return statuses
}

export async function generateAiImage(
  payload: Payload,
  input: {
    provider?: string
    prompt: string
  },
): Promise<{ provider: string; providerName: string; result: AiImageResult; mock: boolean }> {
  const prompt = input.prompt.trim()
  if (!prompt) throw new AiImageError('请输入生图提示词', 400, 'INVALID_PROMPT')
  if (prompt.length > 1000) throw new AiImageError('提示词过长（最多 1000 字）', 400, 'INVALID_PROMPT')
  const providerId = (input.provider || '').trim()

  if (providerId === 'mock') {
    if (!isAiImageMockAllowed()) {
      throw new AiImageError(
        'Mock 生图仅用于开发/测试环境，生产环境请在「设置 → AI 供应商」配置真实生图供应商',
        400,
        'AI_IMAGE_MOCK_DISABLED',
      )
    }
    const result = await generateMockImage(prompt)
    return { provider: 'mock', providerName: 'Mock 演示（仅开发/测试）', result, mock: true }
  }

  let provider: ResolvedAiProvider | null = null
  try {
    if (providerId) {
      provider = await resolveProviderForCapability(payload, 'image', providerId)
    } else {
      const candidates = await listProvidersForCapability(payload, 'image')
      if (candidates.length > 0) {
        provider = candidates[0]
      } else if (isAiImageMockAllowed()) {
        const result = await generateMockImage(prompt)
        return { provider: 'mock', providerName: 'Mock 演示（仅开发/测试）', result, mock: true }
      } else {
        throw new AiImageError(
          '未配置可用的 AI 生图供应商，请前往「设置 → AI 供应商」添加类型为 openai-images 且启用 image 能力的供应商',
          503,
          'AI_PROVIDER_NOT_CONFIGURED',
        )
      }
    }
  } catch (error) {
    if (error instanceof AiProviderError) {
      if (error.code === 'AI_PROVIDER_NOT_CONFIGURED' && isAiImageMockAllowed()) {
        const result = await generateMockImage(prompt)
        return { provider: 'mock', providerName: 'Mock 演示（仅开发/测试）', result, mock: true }
      }
      throw new AiImageError(error.message, error.status, error.code)
    }
    throw error
  }

  if (provider.type !== 'openai-images') {
    throw new AiImageError(
      `供应商「${provider.name}」类型（${provider.type}）暂未接入生图适配器，当前仅支持 openai-images（/v1/images/generations）`,
      501,
      'AI_PROVIDER_UNSUPPORTED',
    )
  }
  const result = await generateOpenAiCompatibleImage(provider, prompt)
  return {
    provider: provider.id,
    providerName: provider.name,
    result,
    mock: false,
  }
}
