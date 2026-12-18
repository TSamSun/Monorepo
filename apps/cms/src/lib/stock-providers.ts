import { MAX_STOCK_DOWNLOAD_BYTES } from './media-config'
import { validateRasterImage } from './image-validation'

export type StockProviderId = 'pexels' | 'unsplash'

export interface StockSearchItem {
  provider: StockProviderId
  id: string
  title: string
  description: string
  thumbnailUrl: string
  previewUrl: string
  width: number
  height: number
  author: string
  authorUrl: string
  sourceUrl: string
  license: string
  licenseUrl: string
}

export interface StockProviderStatus {
  id: StockProviderId
  name: string
  configured: boolean
  requiredEnv: string
  license: string
  licenseUrl: string
}

export class StockProviderError extends Error {
  status: number
  code: string

  constructor(message: string, status = 400, code = 'STOCK_ERROR') {
    super(message)
    this.name = 'StockProviderError'
    this.status = status
    this.code = code
  }
}

const PROVIDER_META: Record<
  StockProviderId,
  {
    name: string
    envKey: string
    license: string
    licenseUrl: string
    allowedHosts: Set<string>
  }
> = {
  pexels: {
    name: 'Pexels',
    envKey: 'PEXELS_API_KEY',
    license: 'Pexels License',
    licenseUrl: 'https://www.pexels.com/license/',
    allowedHosts: new Set(['images.pexels.com']),
  },
  unsplash: {
    name: 'Unsplash',
    envKey: 'UNSPLASH_ACCESS_KEY',
    license: 'Unsplash License',
    licenseUrl: 'https://unsplash.com/license',
    allowedHosts: new Set(['images.unsplash.com', 'plus.unsplash.com']),
  },
}

export function isStockProvider(value: unknown): value is StockProviderId {
  return value === 'pexels' || value === 'unsplash'
}

function getApiKey(provider: StockProviderId): string {
  const meta = PROVIDER_META[provider]
  const value =
    provider === 'pexels'
      ? process.env.PEXELS_API_KEY?.trim()
      : (process.env.UNSPLASH_ACCESS_KEY || process.env.UNSPLASH_API_KEY || '').trim()
  if (!value) {
    throw new StockProviderError(
      `${meta.name} 图库尚未配置：请在服务器环境变量中设置 ${meta.envKey}`,
      503,
      'PROVIDER_NOT_CONFIGURED',
    )
  }
  return value
}

export function getStockProviderStatuses(): StockProviderStatus[] {
  return (Object.keys(PROVIDER_META) as StockProviderId[]).map((id) => {
    const meta = PROVIDER_META[id]
    const configured =
      id === 'pexels'
        ? Boolean(process.env.PEXELS_API_KEY?.trim())
        : Boolean((process.env.UNSPLASH_ACCESS_KEY || process.env.UNSPLASH_API_KEY || '').trim())
    return {
      id,
      name: meta.name,
      configured,
      requiredEnv: meta.envKey,
      license: meta.license,
      licenseUrl: meta.licenseUrl,
    }
  })
}

export function isAllowedStockImageUrl(provider: StockProviderId, rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:') return false
    if (url.username || url.password) return false
    return PROVIDER_META[provider].allowedHosts.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15_000,
): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new StockProviderError('图库服务请求失败，请稍后重试', 502, 'PROVIDER_UNAVAILABLE')
  }
  if (!response.ok) {
    throw new StockProviderError(
      `图库服务返回错误（HTTP ${response.status}）`,
      response.status === 429 ? 429 : 502,
      'PROVIDER_ERROR',
    )
  }
  try {
    return (await response.json()) as unknown
  } catch {
    throw new StockProviderError('图库服务返回了无法解析的数据', 502, 'PROVIDER_ERROR')
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function normalizePexelsPhoto(raw: unknown): StockSearchItem | null {
  const photo = asRecord(raw)
  const id = photo.id
  const src = asRecord(photo.src)
  const original = asString(src.original)
  if (typeof id !== 'number' && typeof id !== 'string') return null
  if (!original || !isAllowedStockImageUrl('pexels', original)) return null
  const medium = asString(src.large) || asString(src.medium) || original
  const preview = asString(src.large2x) || asString(src.large) || original
  const photographer = asString(photo.photographer)
  return {
    provider: 'pexels',
    id: String(id),
    title: asString(photo.alt) || asString(photo.url) || 'Pexels 图片',
    description: asString(photo.alt),
    thumbnailUrl: isAllowedStockImageUrl('pexels', medium) ? medium : original,
    previewUrl: isAllowedStockImageUrl('pexels', preview) ? preview : original,
    width: asNumber(photo.width),
    height: asNumber(photo.height),
    author: photographer,
    authorUrl: asString(photo.photographer_url),
    sourceUrl: asString(photo.url),
    license: PROVIDER_META.pexels.license,
    licenseUrl: PROVIDER_META.pexels.licenseUrl,
  }
}

function normalizeUnsplashPhoto(raw: unknown): StockSearchItem | null {
  const photo = asRecord(raw)
  const id = asString(photo.id)
  const urls = asRecord(photo.urls)
  const rawUrl = asString(urls.raw) || asString(urls.full)
  if (!id || !rawUrl || !isAllowedStockImageUrl('unsplash', rawUrl)) return null
  const user = asRecord(photo.user)
  const links = asRecord(photo.links)
  const userLinks = asRecord(user.links)
  const small = asString(urls.small) || asString(urls.thumb)
  const regular = asString(urls.regular) || asString(urls.full) || rawUrl
  return {
    provider: 'unsplash',
    id,
    title: asString(photo.alt_description) || asString(photo.description) || 'Unsplash 图片',
    description: asString(photo.description) || asString(photo.alt_description),
    thumbnailUrl: isAllowedStockImageUrl('unsplash', small) ? small : rawUrl,
    previewUrl: isAllowedStockImageUrl('unsplash', regular) ? regular : rawUrl,
    width: asNumber(photo.width),
    height: asNumber(photo.height),
    author: asString(user.name),
    authorUrl: asString(userLinks.html),
    sourceUrl: asString(links.html),
    license: PROVIDER_META.unsplash.license,
    licenseUrl: PROVIDER_META.unsplash.licenseUrl,
  }
}

export async function searchStockImages(args: {
  provider: StockProviderId
  query: string
  page?: number
  perPage?: number
}): Promise<{ items: StockSearchItem[]; total: number; page: number; perPage: number }> {
  const { provider } = args
  if (!isStockProvider(provider)) {
    throw new StockProviderError('不支持的图库来源', 400, 'INVALID_PROVIDER')
  }
  const query = args.query.trim()
  if (!query) throw new StockProviderError('请输入搜索关键词', 400, 'INVALID_QUERY')
  if (query.length > 100) throw new StockProviderError('搜索关键词过长', 400, 'INVALID_QUERY')
  const page = Math.max(1, Math.min(50, Math.floor(Number(args.page) || 1)))
  const perPage = Math.max(1, Math.min(24, Math.floor(Number(args.perPage) || 12)))
  const apiKey = getApiKey(provider)

  if (provider === 'pexels') {
    const url = new URL('https://api.pexels.com/v1/search')
    url.searchParams.set('query', query)
    url.searchParams.set('page', String(page))
    url.searchParams.set('per_page', String(perPage))
    const data = asRecord(
      await fetchJsonWithTimeout(url.toString(), {
        headers: { Authorization: apiKey, Accept: 'application/json' },
      }),
    )
    const photos = Array.isArray(data.photos) ? data.photos : []
    return {
      items: photos
        .map(normalizePexelsPhoto)
        .filter((item): item is StockSearchItem => Boolean(item)),
      total: asNumber(data.total_results),
      page,
      perPage,
    }
  }

  const url = new URL('https://api.unsplash.com/search/photos')
  url.searchParams.set('query', query)
  url.searchParams.set('page', String(page))
  url.searchParams.set('per_page', String(perPage))
  const data = asRecord(
    await fetchJsonWithTimeout(url.toString(), {
      headers: { Authorization: `Client-ID ${apiKey}`, Accept: 'application/json' },
    }),
  )
  const results = Array.isArray(data.results) ? data.results : []
  return {
    items: results
      .map(normalizeUnsplashPhoto)
      .filter((item): item is StockSearchItem => Boolean(item)),
    total: asNumber(data.total),
    page,
    perPage,
  }
}

async function fetchAllowedImage(urlString: string, provider: StockProviderId): Promise<{
  buffer: Buffer
  mimetype: string
}> {
  let currentUrl = urlString
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    if (!isAllowedStockImageUrl(provider, currentUrl)) {
      throw new StockProviderError('图片地址不在允许的 CDN 白名单内', 400, 'UNSAFE_URL')
    }
    let response: Response
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: { Accept: 'image/*' },
        signal: AbortSignal.timeout(25_000),
      })
    } catch {
      throw new StockProviderError('下载原图失败，请稍后重试', 502, 'DOWNLOAD_FAILED')
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) {
        throw new StockProviderError('图片下载重定向无效', 502, 'DOWNLOAD_FAILED')
      }
      try {
        currentUrl = new URL(location, currentUrl).toString()
      } catch {
        throw new StockProviderError('图片下载重定向无效', 502, 'DOWNLOAD_FAILED')
      }
      continue
    }
    if (!response.ok) {
      throw new StockProviderError(`下载原图失败（HTTP ${response.status}）`, 502, 'DOWNLOAD_FAILED')
    }

    const contentType = (response.headers.get('content-type') || '').split(';')[0]?.trim().toLowerCase()
    if (!contentType || !contentType.startsWith('image/')) {
      throw new StockProviderError('图库返回的文件不是图片', 502, 'INVALID_IMAGE')
    }
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (Number.isFinite(contentLength) && contentLength > MAX_STOCK_DOWNLOAD_BYTES) {
      throw new StockProviderError('原图超过大小限制', 413, 'IMAGE_TOO_LARGE')
    }
    if (!response.body) {
      throw new StockProviderError('图库返回了空文件', 502, 'DOWNLOAD_FAILED')
    }

    const reader = response.body.getReader()
    const chunks: Buffer[] = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          total += value.byteLength
          if (total > MAX_STOCK_DOWNLOAD_BYTES) {
            await reader.cancel()
            throw new StockProviderError('原图超过大小限制', 413, 'IMAGE_TOO_LARGE')
          }
          chunks.push(Buffer.from(value))
        }
      }
    } catch (error) {
      if (error instanceof StockProviderError) throw error
      throw new StockProviderError('下载原图失败，请稍后重试', 502, 'DOWNLOAD_FAILED')
    }
    return { buffer: Buffer.concat(chunks, total), mimetype: contentType }
  }
  throw new StockProviderError('图片下载重定向次数过多', 502, 'DOWNLOAD_FAILED')
}

export async function importStockImage(args: {
  provider: StockProviderId
  id: string
}): Promise<{
  buffer: Buffer
  mimetype: string
  filename: string
  alt: string
  caption: string
  credit: string
  sourceUrl: string
  author: string
  authorUrl: string
  license: string
  providerId: string
}> {
  const { provider } = args
  if (!isStockProvider(provider)) {
    throw new StockProviderError('不支持的图库来源', 400, 'INVALID_PROVIDER')
  }
  const id = args.id.trim()
  if (!id || id.length > 100 || !/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new StockProviderError('图库图片 ID 无效', 400, 'INVALID_ID')
  }
  const apiKey = getApiKey(provider)

  let originalUrl: string
  let meta: StockSearchItem | null
  if (provider === 'pexels') {
    const data = await fetchJsonWithTimeout(
      `https://api.pexels.com/v1/photos/${encodeURIComponent(id)}`,
      { headers: { Authorization: apiKey, Accept: 'application/json' } },
    )
    meta = normalizePexelsPhoto(data)
    const record = asRecord(data)
    originalUrl = asString(asRecord(record.src).original)
  } else {
    const data = await fetchJsonWithTimeout(
      `https://api.unsplash.com/photos/${encodeURIComponent(id)}`,
      { headers: { Authorization: `Client-ID ${apiKey}`, Accept: 'application/json' } },
    )
    meta = normalizeUnsplashPhoto(data)
    const record = asRecord(data)
    originalUrl = asString(asRecord(record.urls).raw) || asString(asRecord(record.urls).full)
  }

  if (!meta || !originalUrl || !isAllowedStockImageUrl(provider, originalUrl)) {
    throw new StockProviderError('图库图片信息无效或原图地址不在白名单内', 400, 'INVALID_IMAGE')
  }

  const downloaded = await fetchAllowedImage(originalUrl, provider)
  const validated = await validateRasterImage({
    buffer: downloaded.buffer,
    declaredMime: downloaded.mimetype,
  })

  const author = meta.author || (provider === 'pexels' ? 'Pexels 摄影师' : 'Unsplash 摄影师')
  const alt = meta.title || meta.description || '图库图片'
  return {
    buffer: validated.buffer,
    mimetype: validated.mimeType,
    filename: `${provider}-${id}.${validated.extension}`,
    alt,
    caption: meta.description && meta.description !== alt ? meta.description : '',
    credit: `${author} / ${PROVIDER_META[provider].name}`,
    sourceUrl: meta.sourceUrl,
    author,
    authorUrl: meta.authorUrl,
    license: meta.license,
    providerId: id,
  }
}
