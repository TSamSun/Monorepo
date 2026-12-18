import sharp from 'sharp'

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

export interface AiImageProvider {
  id: string
  name: string
  description: string
  configured: boolean
  requiredEnv?: string
  generate(input: AiImageInput): Promise<AiImageResult>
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

const mockProvider: AiImageProvider = {
  id: 'mock',
  name: 'Mock 演示',
  description: '本地生成占位图，不调用任何外部厂商，用于验证编辑器与媒体库流程。',
  configured: true,
  async generate(input: AiImageInput): Promise<AiImageResult> {
    const prompt = input.prompt.trim()
    const width = Math.max(256, Math.min(1600, Math.round(input.width || 1024)))
    const height = Math.max(256, Math.min(1600, Math.round(input.height || 1024)))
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
      credit: 'AICOGLAB Mock AI',
      license: 'Mock / 演示用途（非真实 AI 生成）',
    }
  },
}

/**
 * 真实厂商接入位：保留 provider 抽象，当前不调用外部 API，也不读取/暴露任何密钥。
 * 选定厂商后在此实现 generate()，并从服务端环境变量读取密钥。
 */
const pendingVendorProvider: AiImageProvider = {
  id: 'vendor',
  name: '真实厂商（待接入）',
  description: '真实 AI 生图厂商尚未选定；接入后在此 provider 中实现服务端调用。',
  configured: false,
  requiredEnv: 'AI_IMAGE_API_KEY',
  async generate(): Promise<AiImageResult> {
    throw new AiImageError(
      '真实 AI 生图厂商尚未接入，请先使用 Mock 演示或等待厂商配置完成。',
      503,
      'AI_PROVIDER_NOT_CONFIGURED',
    )
  },
}

const PROVIDERS: AiImageProvider[] = [mockProvider, pendingVendorProvider]

export function getAiProviderStatuses(): Array<{
  id: string
  name: string
  description: string
  configured: boolean
  requiredEnv?: string
}> {
  return PROVIDERS.map((provider) => ({
    id: provider.id,
    name: provider.name,
    description: provider.description,
    configured: provider.configured,
    requiredEnv: provider.requiredEnv,
  }))
}

export async function generateAiImage(input: {
  provider?: string
  prompt: string
}): Promise<{ provider: string; result: AiImageResult; mock: boolean }> {
  const prompt = input.prompt.trim()
  if (!prompt) throw new AiImageError('请输入生图提示词', 400, 'INVALID_PROMPT')
  if (prompt.length > 500) throw new AiImageError('提示词过长（最多 500 字）', 400, 'INVALID_PROMPT')
  const providerId = input.provider || 'mock'
  const provider = PROVIDERS.find((item) => item.id === providerId)
  if (!provider) throw new AiImageError('未知的 AI 生图 provider', 400, 'INVALID_PROVIDER')
  if (!provider.configured) {
    throw new AiImageError(
      `${provider.name} 尚未配置，请选择 Mock 演示或等待厂商接入。`,
      503,
      'AI_PROVIDER_NOT_CONFIGURED',
    )
  }
  const result = await provider.generate({ prompt })
  return { provider: provider.id, result, mock: provider.id === 'mock' }
}
