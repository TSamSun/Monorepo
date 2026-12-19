import { MAX_STOCK_DOWNLOAD_BYTES } from './media-config'
import { validateRasterImage } from './image-validation'

export type StockProviderId = 'pexels' | 'unsplash' | 'pixabay'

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
  authorUsername: string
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
  pixabay: {
    name: 'Pixabay',
    envKey: 'PIXABAY_API_KEY',
    license: 'Pixabay Content License',
    licenseUrl: 'https://pixabay.com/service/license-summary/',
    // 搜索接口返回的 largeImageURL 位于 pixabay.com/get/...，缩略图位于 cdn.pixabay.com
    allowedHosts: new Set(['cdn.pixabay.com', 'pixabay.com']),
  },
}

export function isStockProvider(value: unknown): value is StockProviderId {
  return value === 'pexels' || value === 'unsplash' || value === 'pixabay'
}

function readProviderKey(provider: StockProviderId): string {
  if (provider === 'pexels') return process.env.PEXELS_API_KEY?.trim() || ''
  if (provider === 'unsplash') {
    return (process.env.UNSPLASH_ACCESS_KEY || process.env.UNSPLASH_API_KEY || '').trim()
  }
  return process.env.PIXABAY_API_KEY?.trim() || ''
}

function getApiKey(provider: StockProviderId): string {
  const meta = PROVIDER_META[provider]
  const value = readProviderKey(provider)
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
    return {
      id,
      name: meta.name,
      configured: Boolean(readProviderKey(id)),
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
    const host = url.hostname.toLowerCase()
    if (!PROVIDER_META[provider].allowedHosts.has(host)) return false
    // Pixabay 原图下载端点位于 pixabay.com/get/，仅放行该前缀，避免把整个主域当作可下载来源
    if (provider === 'pixabay' && host === 'pixabay.com') {
      return url.pathname.startsWith('/get/')
    }
    return true
  } catch {
    return false
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  options: { providerName: string; timeoutMs?: number },
): Promise<unknown> {
  const { providerName, timeoutMs = 15_000 } = options
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new StockProviderError(`${providerName} 图库请求失败或超时，请稍后重试`, 502, 'PROVIDER_UNAVAILABLE')
  }
  if (!response.ok) {
    const status = response.status
    if (status === 401 || status === 403) {
      throw new StockProviderError(
        `${providerName} 图库鉴权失败（HTTP ${status}），请检查服务端 API Key 配置`,
        502,
        'PROVIDER_AUTH_FAILED',
      )
    }
    if (status === 429) {
      throw new StockProviderError(
        `${providerName} 图库请求过于频繁（HTTP 429），请稍后重试`,
        429,
        'PROVIDER_RATE_LIMITED',
      )
    }
    if (status === 400) {
      const bodyText = await response.text().catch(() => '')
      if (/invalid\s*(api\s*)?key|api key/i.test(bodyText)) {
        throw new StockProviderError(
          `${providerName} 图库鉴权失败（HTTP 400），请检查服务端 API Key 配置`,
          502,
          'PROVIDER_AUTH_FAILED',
        )
      }
      throw new StockProviderError(`${providerName} 图库请求无效（HTTP 400），请检查搜索参数`, 400, 'PROVIDER_BAD_REQUEST')
    }
    throw new StockProviderError(`${providerName} 图库服务返回错误（HTTP ${status}）`, 502, 'PROVIDER_ERROR')
  }
  try {
    return (await response.json()) as unknown
  } catch {
    throw new StockProviderError(`${providerName} 图库返回了无法解析的数据`, 502, 'PROVIDER_INVALID_RESPONSE')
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
    authorUsername: '',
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
    authorUsername: asString(user.username),
    authorUrl: asString(userLinks.html),
    sourceUrl: asString(links.html),
    license: PROVIDER_META.unsplash.license,
    licenseUrl: PROVIDER_META.unsplash.licenseUrl,
  }
}

function normalizePixabayPhoto(raw: unknown): StockSearchItem | null {
  const photo = asRecord(raw)
  const id = photo.id
  if (typeof id !== 'number' && typeof id !== 'string') return null
  const large = asString(photo.largeImageURL)
  const fullHd = asString(photo.fullHDURL)
  const webformat = asString(photo.webformatURL)
  const preview = asString(photo.previewURL)
  const primary =
    [large, fullHd, webformat].find((url) => url && isAllowedStockImageUrl('pixabay', url)) || ''
  if (!primary) return null
  const thumb =
    preview && isAllowedStockImageUrl('pixabay', preview)
      ? preview
      : webformat && isAllowedStockImageUrl('pixabay', webformat)
        ? webformat
        : primary
  const previewUrl =
    webformat && isAllowedStockImageUrl('pixabay', webformat) ? webformat : primary
  const user = asString(photo.user)
  const userId = photo.user_id
  const authorUrl =
    user && (typeof userId === 'number' || typeof userId === 'string')
      ? `https://pixabay.com/users/${encodeURIComponent(user)}-${encodeURIComponent(String(userId))}/`
      : ''
  const tags = asString(photo.tags)
  return {
    provider: 'pixabay',
    id: String(id),
    title: tags || 'Pixabay 图片',
    description: tags,
    thumbnailUrl: thumb,
    previewUrl,
    width: asNumber(photo.imageWidth),
    height: asNumber(photo.imageHeight),
    author: user,
    authorUsername: '',
    authorUrl,
    sourceUrl: asString(photo.pageURL),
    license: PROVIDER_META.pixabay.license,
    licenseUrl: PROVIDER_META.pixabay.licenseUrl,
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
      await fetchJsonWithTimeout(
        url.toString(),
        { headers: { Authorization: apiKey, Accept: 'application/json' } },
        { providerName: 'Pexels' },
      ),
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

  if (provider === 'pixabay') {
    const url = new URL('https://pixabay.com/api/')
    url.searchParams.set('key', apiKey)
    url.searchParams.set('q', query)
    url.searchParams.set('image_type', 'photo')
    url.searchParams.set('per_page', '12')
    url.searchParams.set('safesearch', 'true')
    url.searchParams.set('lang', 'zh')
    if (page > 1) url.searchParams.set('page', String(page))
    const data = asRecord(
      await fetchJsonWithTimeout(
        url.toString(),
        { headers: { Accept: 'application/json' } },
        { providerName: 'Pixabay' },
      ),
    )
    const hits = Array.isArray(data.hits) ? data.hits : []
    return {
      items: hits
        .map(normalizePixabayPhoto)
        .filter((item): item is StockSearchItem => Boolean(item)),
      total: asNumber(data.totalHits) || asNumber(data.total),
      page,
      perPage: 12,
    }
  }

  const url = new URL('https://api.unsplash.com/search/photos')
  url.searchParams.set('query', query)
  url.searchParams.set('page', String(page))
  url.searchParams.set('per_page', String(perPage))
  const data = asRecord(
    await fetchJsonWithTimeout(
      url.toString(),
      {
        headers: {
          Authorization: `Client-ID ${apiKey}`,
          Accept: 'application/json',
          'Accept-Version': 'v1',
        },
      },
      { providerName: 'Unsplash' },
    ),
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
        signal: AbortSignal.timeout(90_000),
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

/**
 * Unsplash API 规范要求：当图片被下载/导入时调用 links.download_location 触发下载统计。
 * 该调用失败不阻断导入，且绝不输出包含 key/ixid 的 URL。
 */
async function trackUnsplashDownload(downloadLocation: string, apiKey: string): Promise<void> {
  if (!downloadLocation) return
  try {
    const url = new URL(downloadLocation)
    if (url.protocol !== 'https:') return
    if (url.username || url.password) return
    if (url.hostname.toLowerCase() !== 'api.unsplash.com') return
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Client-ID ${apiKey}`,
        Accept: 'application/json',
        'Accept-Version': 'v1',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    await response.arrayBuffer().catch(() => undefined)
  } catch {
    console.warn('[stock] Unsplash download tracking request failed')
  }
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
  authorUsername: string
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
  let unsplashDownloadLocation = ''
  if (provider === 'pexels') {
    const data = await fetchJsonWithTimeout(
      `https://api.pexels.com/v1/photos/${encodeURIComponent(id)}`,
      { headers: { Authorization: apiKey, Accept: 'application/json' } },
      { providerName: 'Pexels' },
    )
    meta = normalizePexelsPhoto(data)
    const record = asRecord(data)
    originalUrl = asString(asRecord(record.src).original)
  } else if (provider === 'pixabay') {
    const url = new URL('https://pixabay.com/api/')
    url.searchParams.set('key', apiKey)
    url.searchParams.set('id', id)
    url.searchParams.set('image_type', 'photo')
    const data = asRecord(
      await fetchJsonWithTimeout(
        url.toString(),
        { headers: { Accept: 'application/json' } },
        { providerName: 'Pixabay' },
      ),
    )
    const hits = Array.isArray(data.hits) ? data.hits : []
    const record = asRecord(hits[0])
    meta = normalizePixabayPhoto(record)
    const large = asString(record.largeImageURL)
    const fullHd = asString(record.fullHDURL)
    originalUrl =
      [large, fullHd].find((candidate) => candidate && isAllowedStockImageUrl('pixabay', candidate)) || ''
  } else {
    const data = await fetchJsonWithTimeout(
      `https://api.unsplash.com/photos/${encodeURIComponent(id)}`,
      {
        headers: {
          Authorization: `Client-ID ${apiKey}`,
          Accept: 'application/json',
          'Accept-Version': 'v1',
        },
      },
      { providerName: 'Unsplash' },
    )
    meta = normalizeUnsplashPhoto(data)
    const record = asRecord(data)
    const rawUrl = asString(asRecord(record.urls).raw) || asString(asRecord(record.urls).full)
    // Unsplash 原图 raw 可达数 MB，按博客展示需求请求 1280px JPEG，避免跨境下载超时
    try {
      const sized = new URL(rawUrl)
      if (!sized.searchParams.has('w')) sized.searchParams.set('w', '1280')
      if (!sized.searchParams.has('q')) sized.searchParams.set('q', '80')
      if (!sized.searchParams.has('fm')) sized.searchParams.set('fm', 'jpg')
      if (!sized.searchParams.has('fit')) sized.searchParams.set('fit', 'max')
      originalUrl = sized.toString()
    } catch {
      originalUrl = rawUrl
    }
    unsplashDownloadLocation = asString(asRecord(record.links).download_location)
  }

  if (!meta || !originalUrl || !isAllowedStockImageUrl(provider, originalUrl)) {
    throw new StockProviderError('图库图片信息无效或原图地址不在白名单内', 400, 'INVALID_IMAGE')
  }

  const downloaded = await fetchAllowedImage(originalUrl, provider)
  const validated = await validateRasterImage({
    buffer: downloaded.buffer,
    declaredMime: downloaded.mimetype,
  })

  if (provider === 'unsplash') {
    await trackUnsplashDownload(unsplashDownloadLocation, apiKey)
  }

  const author =
    meta.author ||
    (provider === 'pexels' ? 'Pexels 摄影师' : provider === 'unsplash' ? 'Unsplash 摄影师' : 'Pixabay 创作者')
  const authorUsername = meta.authorUsername || ''
  const creditName =
    provider === 'unsplash' && authorUsername ? `${author} (@${authorUsername})` : author
  const alt = meta.title || meta.description || '图库图片'
  return {
    buffer: validated.buffer,
    mimetype: validated.mimeType,
    filename: `${provider}-${id}.${validated.extension}`,
    alt,
    caption: meta.description && meta.description !== alt ? meta.description : '',
    credit: `${creditName} / ${PROVIDER_META[provider].name}`,
    sourceUrl: meta.sourceUrl,
    author,
    authorUsername,
    authorUrl: meta.authorUrl,
    license: meta.license,
    providerId: id,
  }
}
