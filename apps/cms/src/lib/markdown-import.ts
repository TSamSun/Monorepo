import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import net from 'node:net'
import path from 'node:path'
import { unzipSync } from 'fflate'
import type { Payload } from 'payload'

import { validateRasterImage } from './image-validation'
import { MAX_MEDIA_BYTES, mediaPublicBaseUrl } from './media-config'
import { createMediaFromBuffer } from './media-service'

const MAX_IMPORT_MARKDOWN_FILES = 50
const MAX_IMPORT_IMAGES = 200
const MAX_IMPORT_ZIP_BYTES = 50 * 1024 * 1024
const MAX_ZIP_ENTRIES = 500
const MAX_ZIP_UNCOMPRESSED_BYTES = 80 * 1024 * 1024
const MAX_MARKDOWN_FILE_BYTES = 5 * 1024 * 1024
const REMOTE_TIMEOUT_MS = 20_000
const REMOTE_MAX_REDIRECTS = 3

const IMAGE_EXTENSIONS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

export class MarkdownImportError extends Error {
  status: number
  code: string

  constructor(message: string, status = 400, code = 'MARKDOWN_IMPORT_ERROR') {
    super(message)
    this.name = 'MarkdownImportError'
    this.status = status
    this.code = code
  }
}

export interface ImportMarkdownFileInput {
  path: string
  content: string
}

export interface ImportImageFileInput {
  path: string
  data: Buffer
  mimetype?: string
}

export interface ImportZipFileInput {
  path: string
  data: Buffer
}

export interface ImportedImageResult {
  source: string
  status: 'uploaded' | 'skipped' | 'unchanged'
  url: string
  reason?: string
}

export interface ImportMarkdownResult {
  markdown: string
  files: number
  imagesUploaded: number
  imagesSkipped: number
  imagesUnchanged: number
  unmatchedPaths: string[]
  warnings: string[]
  images: ImportedImageResult[]
}

interface LocalImageFile {
  path: string
  data: Buffer
  mimetype?: string
}

interface ImageResolution {
  url: string
  status: 'uploaded' | 'skipped' | 'unchanged'
  reason?: string
}

function normalizeSafePath(raw: string): string | null {
  if (typeof raw !== 'string') return null
  let value = raw.replace(/\\/g, '/').trim()
  if (!value || value.includes('\0')) return null
  value = value.replace(/^\/+/, '')
  const parts: string[] = []
  for (const part of value.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
      continue
    }
    if (/^[a-zA-Z]:$/.test(part)) return null
    parts.push(part)
  }
  return parts.length ? parts.join('/') : null
}

function isMarkdownPath(filePath: string): boolean {
  const lower = filePath.toLowerCase()
  return lower.endsWith('.md') || lower.endsWith('.markdown')
}

function isImagePath(filePath: string): boolean {
  const lower = filePath.toLowerCase()
  return Object.keys(IMAGE_EXTENSIONS).some((ext) => lower.endsWith(ext))
}

function isZipPath(filePath: string): boolean {
  return filePath.toLowerCase().endsWith('.zip')
}

function mimeFromPath(filePath: string): string | undefined {
  const ext = path.posix.extname(filePath).toLowerCase()
  return IMAGE_EXTENSIONS[ext]
}

function normalizeDeclaredMime(value: string | undefined): string | undefined {
  if (!value) return undefined
  const normalized = value.toLowerCase().split(';')[0]?.trim() || ''
  if (normalized === 'image/jpg' || normalized === 'image/pjpeg') return 'image/jpeg'
  if (normalized === 'image/x-png') return 'image/png'
  return normalized || undefined
}

function describeError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback
  const text = error.message
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
  return text || fallback
}

function decodeText(buffer: Buffer): { text: string; hadReplacement: boolean } {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
  return {
    text: text.replace(/^\uFEFF/, ''),
    hadReplacement: text.includes('\uFFFD'),
  }
}

function sanitizeUrlToken(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('<') && trimmed.endsWith('>')) return trimmed.slice(1, -1).trim()
  return trimmed
}

function formatMarkdownUrl(url: string): string {
  return /[\s()]/.test(url) ? `<${url.replace(/>/g, '%3E')}>` : url
}

function resolveRelativeReference(markdownPath: string, rawUrl: string): string | null {
  let clean = sanitizeUrlToken(rawUrl).split('#')[0]?.split('?')[0] || ''
  if (!clean) return null
  try {
    clean = decodeURIComponent(clean)
  } catch {
    // 保留原始编码
  }
  clean = clean.replace(/\\/g, '/')
  if (clean.startsWith('/')) {
    return normalizeSafePath(clean)
  }
  const dir = markdownPath.includes('/')
    ? markdownPath.slice(0, markdownPath.lastIndexOf('/'))
    : ''
  return normalizeSafePath(dir ? `${dir}/${clean}` : clean)
}

function getSiteHosts(): Set<string> {
  const hosts = new Set<string>(['aicoglab.com', 'www.aicoglab.com'])
  for (const key of ['SITE_URL', 'CMS_PUBLIC_URL', 'PUBLIC_CMS_URL', 'PUBLIC_SITE_URL']) {
    const value = process.env[key]
    if (!value) continue
    try {
      const host = new URL(value).hostname.toLowerCase()
      if (host) hosts.add(host)
    } catch {
      // 忽略无效环境变量
    }
  }
  const cosBase = mediaPublicBaseUrl()
  if (cosBase) {
    try {
      const host = new URL(cosBase).hostname.toLowerCase()
      if (host) hosts.add(host)
    } catch {
      // 忽略无效 COS 地址
    }
  }
  return hosts
}

function isSiteOrCosUrl(rawUrl: string): boolean {
  const trimmed = sanitizeUrlToken(rawUrl)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true
  }
  if (!/^https?:\/\//i.test(trimmed)) return false
  try {
    const host = new URL(trimmed).hostname.toLowerCase()
    if (getSiteHosts().has(host)) return true
    const cosBase = mediaPublicBaseUrl()
    if (cosBase) {
      const cosHost = new URL(cosBase).hostname.toLowerCase()
      if (host === cosHost) return true
    }
    return false
  } catch {
    return false
  }
}

function isPublicIpv4(address: string): boolean {
  const parts = address.split('.').map((part) => Number(part))
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false
  }
  const [a, b, c] = parts
  if (a === 0 || a === 10 || a === 127) return false
  if (a >= 224) return false
  if (a === 100 && b >= 64 && b <= 127) return false
  if (a === 169 && b === 254) return false
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 168) return false
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false
  if (a === 198 && (b === 18 || b === 19)) return false
  if (a === 198 && b === 51 && c === 100) return false
  if (a === 203 && b === 0 && c === 113) return false
  return true
}

function isPublicIpv6(address: string): boolean {
  const normalized = address.toLowerCase().split('%')[0] || ''
  if (normalized === '::' || normalized === '::1') return false
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length)
    if (net.isIPv4(mapped)) return isPublicIpv4(mapped)
  }
  const firstGroup = normalized.split(':')[0] || ''
  if (!firstGroup) return false
  const first = Number.parseInt(firstGroup, 16)
  if (!Number.isFinite(first)) return false
  if ((first & 0xfe00) === 0xfc00) return false // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return false // fe80::/10 link local
  if ((first & 0xff00) === 0xff00) return false // ff00::/8 multicast
  if (normalized.startsWith('2001:db8:')) return false
  if (normalized.startsWith('64:ff9b:')) return false
  return true
}

function isPublicIp(address: string): boolean {
  const family = net.isIP(address)
  if (family === 4) return isPublicIpv4(address)
  if (family === 6) return isPublicIpv6(address)
  return false
}

async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new Error('图片 URL 格式无效')
  }
  if (url.protocol !== 'https:') {
    throw new Error('远程图片仅支持 HTTPS 地址')
  }
  if (url.username || url.password) {
    throw new Error('图片 URL 不允许包含认证信息')
  }
  if (url.port && url.port !== '443') {
    throw new Error('远程图片仅支持 HTTPS 默认端口')
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    throw new Error('图片地址指向本地或内网域名')
  }
  if (net.isIP(host)) {
    if (!isPublicIp(host)) throw new Error('图片地址指向内网或保留 IP')
    return url
  }
  let addresses: Array<{ address: string }>
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true })
  } catch {
    throw new Error('图片域名解析失败')
  }
  if (!addresses.length) throw new Error('图片域名解析失败')
  if (addresses.some((item) => !isPublicIp(item.address))) {
    throw new Error('图片地址解析到内网或保留 IP')
  }
  return url
}

async function downloadRemoteImage(rawUrl: string): Promise<{ buffer: Buffer; mimetype: string }> {
  let currentUrl = rawUrl
  if (currentUrl.startsWith('//')) currentUrl = `https:${currentUrl}`
  for (let redirect = 0; redirect <= REMOTE_MAX_REDIRECTS; redirect += 1) {
    const safeUrl = await assertSafeRemoteUrl(currentUrl)
    let response: Response
    try {
      response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: { Accept: 'image/*' },
        signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
      })
    } catch (error) {
      const name = (error as { name?: string })?.name
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new Error('远程图片下载超时')
      }
      throw new Error('远程图片下载失败')
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new Error('远程图片重定向无效')
      try {
        currentUrl = new URL(location, safeUrl).toString()
      } catch {
        throw new Error('远程图片重定向无效')
      }
      continue
    }
    if (!response.ok) {
      throw new Error(`远程图片下载失败（HTTP ${response.status}）`)
    }
    const contentType = (response.headers.get('content-type') || '').split(';')[0]?.trim().toLowerCase()
    if (!contentType || !contentType.startsWith('image/')) {
      throw new Error('远程地址返回的不是图片')
    }
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_BYTES) {
      throw new Error('远程图片超过 15MB 限制')
    }
    if (!response.body) throw new Error('远程图片内容为空')
    const reader = response.body.getReader()
    const chunks: Buffer[] = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          total += value.byteLength
          if (total > MAX_MEDIA_BYTES) {
            await reader.cancel()
            throw new Error('远程图片超过 15MB 限制')
          }
          chunks.push(Buffer.from(value))
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('15MB')) throw error
      throw new Error('远程图片下载中断')
    }
    return { buffer: Buffer.concat(chunks, total), mimetype: contentType }
  }
  throw new Error('远程图片重定向次数过多')
}

function extractZipFiles(
  zip: ImportZipFileInput,
  markdownFiles: Map<string, string>,
  imageFiles: Map<string, LocalImageFile>,
  warnings: Set<string>,
): void {
  if (zip.data.length === 0) {
    warnings.add(`ZIP 文件为空：${zip.path}`)
    return
  }
  if (zip.data.length > MAX_IMPORT_ZIP_BYTES) {
    throw new MarkdownImportError('ZIP 文件超过大小限制（最大 50MB）', 413, 'ZIP_TOO_LARGE')
  }
  let entryCount = 0
  let totalUncompressed = 0
  let abortMessage: string | null = null
  let extracted: Record<string, Uint8Array>
  try {
    extracted = unzipSync(new Uint8Array(zip.data), {
      filter: (file) => {
        if (abortMessage) return false
        entryCount += 1
        if (entryCount > MAX_ZIP_ENTRIES) {
          abortMessage = 'ZIP 条目数量超过限制（最多 500 个）'
          return false
        }
        if (file.name.endsWith('/')) return false
        const safe = normalizeSafePath(file.name)
        if (!safe) {
          warnings.add(`ZIP 包含不安全路径，已跳过：${file.name}`)
          return false
        }
        if (file.compression !== 0 && file.compression !== 8) {
          warnings.add(`ZIP 条目压缩格式不受支持，已跳过：${safe}`)
          return false
        }
        if (file.originalSize > MAX_MEDIA_BYTES) {
          warnings.add(`ZIP 条目过大（超过 15MB），已跳过：${safe}`)
          return false
        }
        totalUncompressed += file.originalSize
        if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
          abortMessage = 'ZIP 解压后总体积超过限制（最大 80MB）'
          return false
        }
        if (
          file.size > 0 &&
          file.originalSize > 5 * 1024 * 1024 &&
          file.originalSize / file.size > 500
        ) {
          abortMessage = 'ZIP 压缩比异常，疑似 zip bomb'
          return false
        }
        return true
      },
    })
  } catch (error) {
    if (error instanceof MarkdownImportError) throw error
    throw new MarkdownImportError('ZIP 解析失败，文件可能损坏或包含异常压缩数据', 400, 'INVALID_ZIP')
  }
  if (abortMessage) {
    throw new MarkdownImportError(abortMessage, 413, 'ZIP_TOO_LARGE')
  }
  const names = Object.keys(extracted).sort((a, b) => a.localeCompare(b))
  for (const name of names) {
    const safe = normalizeSafePath(name)
    if (!safe) continue
    const buffer = Buffer.from(extracted[name])
    if (isMarkdownPath(safe)) {
      if (buffer.length > MAX_MARKDOWN_FILE_BYTES) {
        warnings.add(`Markdown 文件过大（超过 5MB），已跳过：${safe}`)
        continue
      }
      const decoded = decodeText(buffer)
      if (decoded.hadReplacement) {
        warnings.add(`文件 ${safe} 可能不是 UTF-8 编码，已按 UTF-8 尽力解析`)
      }
      markdownFiles.set(safe, decoded.text)
      continue
    }
    if (isImagePath(safe)) {
      imageFiles.set(safe, { path: safe, data: buffer, mimetype: mimeFromPath(safe) })
      continue
    }
    if (isZipPath(safe)) {
      warnings.add(`ZIP 内嵌套的压缩包未展开：${safe}`)
    }
  }
}

interface MarkdownImageRef {
  url: string
  alt: string
  line: number
}

function buildLineStarts(text: string): number[] {
  const starts = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
}

function lineNumberAt(starts: number[], index: number): number {
  let low = 0
  let high = starts.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (starts[mid] <= index) low = mid + 1
    else high = mid - 1
  }
  return Math.max(1, high + 1)
}

/**
 * 收集 Markdown 中的图片引用（inline / reference / <img>），并记录 alt 与行号。
 * 注意：不要用图片 URL 拼接 RegExp，data URI 可达数十万字符，V8 会直接抛 Invalid regular expression。
 */
function collectMarkdownImageRefs(markdown: string): MarkdownImageRef[] {
  const starts = buildLineStarts(markdown)
  const map = new Map<string, MarkdownImageRef>()
  const add = (raw: string, alt: string, index: number) => {
    const cleaned = sanitizeUrlToken(raw)
    if (!cleaned) return
    const normalizedAlt = alt.replace(/\s+/g, ' ').trim().slice(0, 200)
    const existing = map.get(cleaned)
    if (existing) {
      if (!existing.alt && normalizedAlt) existing.alt = normalizedAlt
      return
    }
    map.set(cleaned, {
      url: cleaned,
      alt: normalizedAlt,
      line: lineNumberAt(starts, index),
    })
  }

  const refAlt = new Map<string, string>()
  for (const match of markdown.matchAll(/!\[([^\]]*)\]\[([^\]]+)\]/g)) {
    const label = (match[2] || '').trim().toLowerCase()
    if (label && match[1]) refAlt.set(label, match[1])
  }
  for (const match of markdown.matchAll(
    /!\[([^\]]*)\]\(\s*(<[^>]+>|[^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
  )) {
    if (match[2]) add(match[2], match[1] || '', match.index ?? 0)
  }
  for (const match of markdown.matchAll(/^[ \t]{0,3}\[([^\]]+)\]:[ \t]*(<[^>]+>|\S+)/gm)) {
    if (match[2]) {
      const label = (match[1] || '').trim().toLowerCase()
      add(match[2], refAlt.get(label) || '', match.index ?? 0)
    }
  }
  for (const match of markdown.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0]
    const srcMatch = tag.match(/(?<![\w-])src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const altMatch = tag.match(/(?<![\w-])alt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const raw = srcMatch ? srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '' : ''
    const alt = altMatch ? altMatch[1] ?? altMatch[2] ?? altMatch[3] ?? '' : ''
    if (raw) add(raw, alt, match.index ?? 0)
  }
  return Array.from(map.values())
}

function rewriteMarkdownImages(
  markdown: string,
  resolved: Map<string, string>,
): string {
  const replaceUrl = (raw: string): string => {
    const cleaned = sanitizeUrlToken(raw)
    const next = resolved.get(cleaned)
    return next ? formatMarkdownUrl(next) : raw
  }
  let output = markdown.replace(
    /!\[([^\]]*)\]\(\s*(<[^>]+>|[^\s)]+)(\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
    (full, alt: string, rawUrl: string, title = '') => {
      const cleaned = sanitizeUrlToken(rawUrl)
      const next = resolved.get(cleaned)
      if (!next) return full
      return `![${alt}](${formatMarkdownUrl(next)}${title || ''})`
    },
  )
  output = output.replace(
    /^([ \t]{0,3}\[[^\]]+\]:[ \t]*)(<[^>]+>|\S+)(.*)$/gm,
    (full, prefix: string, rawUrl: string, suffix: string) => {
      const cleaned = sanitizeUrlToken(rawUrl)
      const next = resolved.get(cleaned)
      if (!next) return full
      return `${prefix}${formatMarkdownUrl(next)}${suffix}`
    },
  )
  output = output.replace(/<img\b[^>]*>/gi, (tag) =>
    tag.replace(
      /((?<![\w-])src\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
      (full, prefix: string, dq?: string, sq?: string, bare?: string) => {
        const raw = dq ?? sq ?? bare ?? ''
        const cleaned = sanitizeUrlToken(raw)
        const next = resolved.get(cleaned)
        if (!next) return full
        const value = formatMarkdownUrl(next)
        if (dq !== undefined) return `${prefix}"${value.replace(/"/g, '&quot;')}"`
        if (sq !== undefined) return `${prefix}'${value.replace(/'/g, '&#39;')}'`
        return `${prefix}${value}`
      },
    ),
  )
  return output
}

function detectParseWarnings(markdown: string, markdownPath: string, warnings: Set<string>): void {
  const starts = buildLineStarts(markdown)
  let fenceCount = 0
  let lastFenceLine = 0
  for (const match of markdown.matchAll(/^[ \t]{0,3}(`{3,}|~{3,})/gm)) {
    fenceCount += 1
    lastFenceLine = lineNumberAt(starts, match.index ?? 0)
  }
  if (fenceCount % 2 !== 0) {
    warnings.add(`文件 ${markdownPath} 的代码块围栏可能未闭合（第 ${lastFenceLine} 行）`)
  }
  if (!markdown.trim()) {
    warnings.add(`文件 ${markdownPath} 内容为空`)
  }
}

export async function importMarkdownBundle(args: {
  payload: Payload
  markdownFiles: ImportMarkdownFileInput[]
  imageFiles: ImportImageFileInput[]
  zipFiles: ImportZipFileInput[]
}): Promise<ImportMarkdownResult> {
  const warnings = new Set<string>()
  const unmatched = new Set<string>()
  const markdownMap = new Map<string, string>()
  const imageMap = new Map<string, LocalImageFile>()

  if (args.markdownFiles.length > MAX_IMPORT_MARKDOWN_FILES) {
    throw new MarkdownImportError(
      `Markdown 文件数量超过限制（最多 ${MAX_IMPORT_MARKDOWN_FILES} 个）`,
      413,
      'TOO_MANY_FILES',
    )
  }
  if (args.imageFiles.length > MAX_IMPORT_IMAGES) {
    throw new MarkdownImportError(
      `图片数量超过限制（最多 ${MAX_IMPORT_IMAGES} 张）`,
      413,
      'TOO_MANY_IMAGES',
    )
  }

  for (const item of args.markdownFiles) {
    const safe = normalizeSafePath(item.path)
    if (!safe) {
      throw new MarkdownImportError(`Markdown 文件路径无效：${item.path}`, 400, 'INVALID_PATH')
    }
    if (!isMarkdownPath(safe)) continue
    if (Buffer.byteLength(item.content, 'utf8') > MAX_MARKDOWN_FILE_BYTES) {
      throw new MarkdownImportError(`Markdown 文件过大（超过 5MB）：${safe}`, 413, 'FILE_TOO_LARGE')
    }
    if (item.content.includes('\uFFFD')) {
      warnings.add(`文件 ${safe} 可能不是 UTF-8 编码，已按 UTF-8 尽力解析`)
    }
    markdownMap.set(safe, item.content.replace(/^\uFEFF/, ''))
  }

  for (const item of args.imageFiles) {
    const safe = normalizeSafePath(item.path)
    if (!safe) {
      throw new MarkdownImportError(`图片路径无效：${item.path}`, 400, 'INVALID_PATH')
    }
    if (!isImagePath(safe)) continue
    if (item.data.length > MAX_MEDIA_BYTES) {
      warnings.add(`图片超过 15MB 限制，已跳过：${safe}`)
      continue
    }
    imageMap.set(safe, {
      path: safe,
      data: item.data,
      mimetype: normalizeDeclaredMime(item.mimetype) || mimeFromPath(safe),
    })
  }

  for (const zip of args.zipFiles) {
    const safeZipPath = normalizeSafePath(zip.path) || zip.path || 'upload.zip'
    extractZipFiles({ path: safeZipPath, data: zip.data }, markdownMap, imageMap, warnings)
  }

  if (markdownMap.size === 0) {
    throw new MarkdownImportError(
      '未找到 .md / .markdown 文件，请选择 Markdown 文件、包含 Markdown 的文件夹或 ZIP',
      400,
      'NO_MARKDOWN_FILES',
    )
  }

  const imageLookupLower = new Map<string, LocalImageFile>()
  for (const [key, value] of imageMap) {
    const lower = key.toLowerCase()
    if (!imageLookupLower.has(lower)) imageLookupLower.set(lower, value)
  }
  const resolutionCache = new Map<string, ImageResolution>()
  const images: ImportedImageResult[] = []
  let imagesUploaded = 0
  let imagesSkipped = 0
  let imagesUnchanged = 0

  const recordResolution = (source: string, resolution: ImageResolution) => {
    if (resolution.status === 'uploaded') {
      imagesUploaded += 1
    } else {
      imagesSkipped += 1
      if (resolution.status === 'unchanged') imagesUnchanged += 1
    }
    images.push({ source, ...resolution })
  }

  const uploadLocalImage = async (
    sourceKey: string,
    file: LocalImageFile,
    alt: string,
    line: number,
  ): Promise<ImageResolution> => {
    const cached = resolutionCache.get(sourceKey)
    if (cached) return cached
    let resolution: ImageResolution
    try {
      const validated = await validateRasterImage({
        buffer: file.data,
        declaredMime: file.mimetype,
        declaredName: path.posix.basename(file.path),
      })
      const media = await createMediaFromBuffer(args.payload, {
        buffer: validated.buffer,
        mimetype: validated.mimeType,
        filename: path.posix.basename(file.path) || 'imported-image',
        alt,
        source: 'upload',
        originalName: file.path,
      })
      resolution = { url: media.url, status: 'uploaded' }
    } catch (error) {
      const message = describeError(error, '图片校验失败')
      warnings.add(`本地图片处理失败（${file.path}，第 ${line} 行）：${message}`)
      resolution = { url: '', status: 'skipped', reason: message }
    }
    resolutionCache.set(sourceKey, resolution)
    return resolution
  }

  const resolveImageUrl = async (
    rawUrl: string,
    markdownPath: string,
    alt: string,
    line: number,
  ): Promise<string> => {
    const cleaned = sanitizeUrlToken(rawUrl)
    if (!cleaned) return rawUrl

    // 1. data URI
    const dataMatch = cleaned.match(/^data:image\/([a-z0-9.+-]+)(?:;[a-z0-9=+.-]+)*;base64,(.*)$/is)
    if (dataMatch) {
      const subtype = dataMatch[1].toLowerCase()
      const base64 = dataMatch[2].replace(/\s+/g, '')
      const cacheKey = `data:${crypto.createHash('sha256').update(cleaned).digest('hex')}`
      const cached = resolutionCache.get(cacheKey)
      if (cached) {
        if (cached.status === 'uploaded') return cached.url
        return rawUrl
      }
      let resolution: ImageResolution
      try {
        if (subtype === 'svg+xml') {
          throw new Error('不支持直接导入 data:image/svg+xml，请先转换为 PNG / JPEG 后上传')
        }
        const buffer = Buffer.from(base64, 'base64')
        if (!buffer.length) throw new Error('base64 图片内容为空')
        if (buffer.length > MAX_MEDIA_BYTES) throw new Error('data 图片超过 15MB 限制')
        const validated = await validateRasterImage({
          buffer,
          declaredMime: normalizeDeclaredMime(`image/${subtype}`),
          declaredName: `inline.${subtype === 'jpeg' ? 'jpg' : subtype}`,
        })
        const media = await createMediaFromBuffer(args.payload, {
          buffer: validated.buffer,
          mimetype: validated.mimeType,
          filename: `inline-image.${validated.extension}`,
          alt,
          source: 'upload',
          originalName: `inline-image.${validated.extension}`,
        })
        resolution = { url: media.url, status: 'uploaded' }
      } catch (error) {
        const message = describeError(error, 'data 图片处理失败')
        warnings.add(
          `内嵌 base64 图片处理失败（第 ${line} 行${alt ? `，alt「${alt}」` : ''}）：${message}`,
        )
        resolution = { url: '', status: 'skipped', reason: message }
      }
      resolutionCache.set(cacheKey, resolution)
      recordResolution('data:image', resolution)
      return resolution.status === 'uploaded' ? resolution.url : rawUrl
    }

    // 2. 本站 / COS 图片保持不变
    if (isSiteOrCosUrl(cleaned)) {
      const cacheKey = `site:${cleaned}`
      const cached = resolutionCache.get(cacheKey)
      if (cached) return cleaned
      const resolution: ImageResolution = { url: cleaned, status: 'unchanged' }
      resolutionCache.set(cacheKey, resolution)
      recordResolution(cleaned, resolution)
      return cleaned
    }

    // 3. 远程 http(s)
    if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('//')) {
      const remoteUrl = cleaned.startsWith('//') ? `https:${cleaned}` : cleaned
      const cacheKey = `remote:${remoteUrl}`
      const cached = resolutionCache.get(cacheKey)
      if (cached) return cached.status === 'uploaded' ? cached.url : rawUrl
      let resolution: ImageResolution
      try {
        if (/^http:\/\//i.test(remoteUrl)) {
          throw new Error('远程图片仅支持 HTTPS 地址')
        }
        const downloaded = await downloadRemoteImage(remoteUrl)
        const validated = await validateRasterImage({
          buffer: downloaded.buffer,
          declaredMime: normalizeDeclaredMime(downloaded.mimetype),
        })
        let fileName = 'remote-image'
        try {
          const urlPath = new URL(remoteUrl).pathname
          const base = path.posix.basename(urlPath)
          if (base) fileName = base
        } catch {
          // 使用默认文件名
        }
        const media = await createMediaFromBuffer(args.payload, {
          buffer: validated.buffer,
          mimetype: validated.mimeType,
          filename: fileName,
          alt,
          source: 'upload',
          sourceUrl: remoteUrl,
          originalName: fileName,
        })
        resolution = { url: media.url, status: 'uploaded' }
      } catch (error) {
        const message = describeError(error, '远程图片处理失败')
        warnings.add(`远程图片未导入（第 ${line} 行，${remoteUrl}）：${message}，已保留原地址`)
        resolution = { url: '', status: 'skipped', reason: message }
      }
      resolutionCache.set(cacheKey, resolution)
      recordResolution(remoteUrl, resolution)
      return resolution.status === 'uploaded' ? resolution.url : rawUrl
    }

    // 4. 其他协议不处理
    if (/^[a-z][a-z0-9+.-]*:/i.test(cleaned)) {
      const cacheKey = `unsupported:${cleaned}`
      const cached = resolutionCache.get(cacheKey)
      if (cached) return rawUrl
      warnings.add(`不支持的图片地址协议（第 ${line} 行），已保留原引用：${cleaned.slice(0, 120)}`)
      const resolution: ImageResolution = { url: '', status: 'skipped', reason: 'unsupported-protocol' }
      resolutionCache.set(cacheKey, resolution)
      recordResolution(cleaned.slice(0, 200), resolution)
      return rawUrl
    }

    // 5. 相对路径：从文件夹 / ZIP 中匹配
    const resolvedPath = resolveRelativeReference(markdownPath, cleaned)
    const localKey = resolvedPath ? `local:${resolvedPath}` : `local-missing:${cleaned}`
    const cached = resolutionCache.get(localKey)
    if (cached) return cached.status === 'uploaded' ? cached.url : rawUrl

    const file =
      (resolvedPath ? imageMap.get(resolvedPath) : undefined) ||
      (resolvedPath ? imageLookupLower.get(resolvedPath.toLowerCase()) : undefined)
    if (!resolvedPath || !file) {
      const missingPath = resolvedPath || cleaned
      unmatched.add(missingPath)
      warnings.add(`未找到本地图片：${missingPath}（第 ${line} 行，引用位置：${markdownPath}）`)
      const resolution: ImageResolution = { url: '', status: 'skipped', reason: 'unmatched' }
      resolutionCache.set(localKey, resolution)
      recordResolution(missingPath, resolution)
      return rawUrl
    }
    const uploaded = await uploadLocalImage(localKey, file, alt, line)
    if (uploaded.status === 'uploaded') {
      recordResolution(file.path, uploaded)
      return uploaded.url
    }
    recordResolution(file.path, uploaded)
    return rawUrl
  }

  const processedFiles: string[] = []
  for (const [mdPath, content] of markdownMap) {
    detectParseWarnings(content, mdPath, warnings)
    const refs = collectMarkdownImageRefs(content)
    const resolved = new Map<string, string>()
    for (const ref of refs) {
      const next = await resolveImageUrl(ref.url, mdPath, ref.alt, ref.line)
      resolved.set(ref.url, next)
    }
    const rewritten = rewriteMarkdownImages(content, resolved)
    processedFiles.push(rewritten.trim())
  }

  const markdown = processedFiles.filter((item) => item.length > 0).join('\n\n')
  if (!markdown.trim()) {
    throw new MarkdownImportError('Markdown 文件内容为空，未导入任何内容', 400, 'EMPTY_MARKDOWN')
  }

  return {
    markdown,
    files: markdownMap.size,
    imagesUploaded,
    imagesSkipped,
    imagesUnchanged,
    unmatchedPaths: Array.from(unmatched),
    warnings: Array.from(warnings),
    images,
  }
}
