export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const

export const MAX_MEDIA_BYTES = 15 * 1024 * 1024
export const MAX_IMAGE_DIMENSION = 8000
export const MAX_IMAGE_PIXELS = 40_000_000

export const MAX_SVG_BYTES = 200 * 1024
export const MAX_SVG_NODES = 2000
export const MAX_SVG_DEPTH = 64
export const MAX_SVG_TEXT_LENGTH = 50_000
export const MAX_SVG_BASE_DIMENSION = 2000
export const MAX_SVG_BASE_PIXELS = 4_000_000

export const MAX_STOCK_DOWNLOAD_BYTES = 20 * 1024 * 1024

export interface CosStorageConfig {
  bucket: string
  region: string
  endpoint: string
  publicBaseUrl: string
  credentials: {
    accessKeyId: string
    secretAccessKey: string
  }
  forcePathStyle: boolean
}

export class MediaStorageError extends Error {
  status: number
  code: string

  constructor(message: string, status = 503, code = 'MEDIA_STORAGE_NOT_CONFIGURED') {
    super(message)
    this.name = 'MediaStorageError'
    this.status = status
    this.code = code
  }
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production'
}

/**
 * 读取腾讯云 COS（S3 兼容）配置。
 * 密钥只从环境变量读取，不写入仓库；缺少核心凭据时返回 null，由本地开发回退本地存储。
 */
export function getCosStorageConfig(): CosStorageConfig | null {
  const secretId = process.env.COS_SECRET_ID?.trim()
  const secretKey = process.env.COS_SECRET_KEY?.trim()
  const bucket = process.env.COS_BUCKET?.trim()
  const region = process.env.COS_REGION?.trim()
  if (!secretId || !secretKey || !bucket || !region) return null

  const endpoint = (process.env.COS_ENDPOINT?.trim() || `https://cos.${region}.myqcloud.com`).replace(
    /\/+$/,
    '',
  )
  const publicBaseUrl = (
    process.env.COS_PUBLIC_BASE_URL?.trim() || `https://${bucket}.cos.${region}.myqcloud.com`
  ).replace(/\/+$/, '')

  return {
    bucket,
    region,
    endpoint,
    publicBaseUrl,
    credentials: {
      accessKeyId: secretId,
      secretAccessKey: secretKey,
    },
    forcePathStyle: process.env.COS_FORCE_PATH_STYLE === 'true',
  }
}

export function isCosConfigured(): boolean {
  return getCosStorageConfig() !== null
}

/** 生产环境禁止回退服务器本地磁盘；未配置 COS 时在写入前明确报错。 */
export function assertMediaStorageReady(): void {
  if (isProductionRuntime() && !isCosConfigured()) {
    throw new MediaStorageError(
      '媒体存储未配置：生产环境必须设置 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION（可选 COS_ENDPOINT、COS_PUBLIC_BASE_URL）。',
    )
  }
}

export function mediaPublicBaseUrl(): string | null {
  return getCosStorageConfig()?.publicBaseUrl ?? null
}
