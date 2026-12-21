import sharp, { type Metadata } from 'sharp'

import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
  MAX_MEDIA_BYTES,
} from './media-config'

export interface ValidatedImage {
  buffer: Buffer
  mimeType: string
  extension: string
  width: number
  height: number
  size: number
}

const FORMAT_MAP: Record<string, { mimeType: string; extension: string }> = {
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  png: { mimeType: 'image/png', extension: 'png' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
  gif: { mimeType: 'image/gif', extension: 'gif' },
  avif: { mimeType: 'image/avif', extension: 'avif' },
}

export class ImageValidationError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'ImageValidationError'
    this.status = status
  }
}

function isAllowedDeclaredMime(value: string | undefined): boolean {
  if (!value) return true
  const normalized = value.toLowerCase().split(';')[0]?.trim() || ''
  if (!normalized || normalized === 'application/octet-stream') return true
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalized)
}

/**
 * 校验位图素材：限制大小、真实格式、尺寸与像素数；SVG 不允许直接作为位图素材上传。
 */
export async function validateRasterImage(input: {
  buffer: Buffer
  declaredMime?: string
  declaredName?: string
}): Promise<ValidatedImage> {
  const { buffer } = input
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ImageValidationError('文件内容为空')
  }
  if (buffer.length > MAX_MEDIA_BYTES) {
    throw new ImageValidationError(
      `图片超过大小限制（最大 ${Math.round(MAX_MEDIA_BYTES / 1024 / 1024)}MB）`,
      413,
    )
  }
  if (!isAllowedDeclaredMime(input.declaredMime)) {
    throw new ImageValidationError('仅支持 JPEG / PNG / WebP / GIF / AVIF 图片')
  }

  const head = buffer.subarray(0, 4096).toString('utf8').toLowerCase()
  if (head.includes('<svg') || head.includes('<!doctype svg')) {
    throw new ImageValidationError('不支持直接上传 SVG 图片，请先转换为 PNG / JPEG / WebP 后上传')
  }

  let metadata: Metadata
  try {
    metadata = await sharp(buffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      animated: false,
      failOn: 'error',
    }).metadata()
  } catch {
    throw new ImageValidationError('无法解析图片文件，文件可能已损坏或不是受支持的图片格式')
  }

  const format = metadata.format ? FORMAT_MAP[metadata.format] : undefined
  if (!format) {
    throw new ImageValidationError('仅支持 JPEG / PNG / WebP / GIF / AVIF 图片')
  }

  const width = metadata.width ?? 0
  const height = metadata.height ?? 0
  if (!width || !height) {
    throw new ImageValidationError('无法读取图片尺寸')
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new ImageValidationError(`图片尺寸超过限制（单边最大 ${MAX_IMAGE_DIMENSION}px）`, 413)
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new ImageValidationError(`图片像素总数超过限制（最大 ${MAX_IMAGE_PIXELS} 像素）`, 413)
  }

  return {
    buffer,
    mimeType: format.mimeType,
    extension: format.extension,
    width,
    height,
    size: buffer.length,
  }
}
