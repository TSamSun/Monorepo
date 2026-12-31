import fs from 'node:fs'
import path from 'node:path'
import type {
  PostDetail,
  PostSummary,
  ProductDetail,
  ProductSummary,
  SiteSettings,
} from '@site/shared'
import { DEFAULT_SITE_SETTINGS } from './social'

const DEFAULT_CMS_URL = 'http://localhost:3000'
const FETCH_TIMEOUT_MS = 4000

interface ListResponse<T> {
  docs?: T[]
  totalDocs?: number
}

interface ContentSnapshot {
  generatedAt?: string
  products?: ProductDetail[]
  posts?: PostSummary[]
  siteSettings?: SiteSettings
}

let snapshotCache: ContentSnapshot | null | undefined

/**
 * 读取部署构建前由 CMS 生成的快照。
 * 产品页保持 SSG：Docker 构建阶段无法访问 CMS 时，使用该快照生成真实产品页面。
 */
function readSnapshot(): ContentSnapshot | null {
  if (snapshotCache !== undefined) return snapshotCache
  const candidates = [
    path.resolve(process.cwd(), 'src/data/content.snapshot.json'),
    path.resolve(process.cwd(), 'apps/web/src/data/content.snapshot.json'),
  ]
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as ContentSnapshot
      snapshotCache = parsed && typeof parsed === 'object' ? parsed : null
      return snapshotCache
    } catch {
      // 尝试下一个候选路径
    }
  }
  snapshotCache = null
  return null
}

export function getCmsBaseUrl(): string {
  const runtimeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env
  const configured =
    runtimeEnv?.CMS_INTERNAL_URL ||
    runtimeEnv?.PUBLIC_CMS_URL ||
    (import.meta.env.PUBLIC_CMS_URL as string | undefined) ||
    ''
  return (configured || DEFAULT_CMS_URL).replace(/\/$/, '')
}

async function fetchJson<T>(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    const error = new Error(`CMS request failed: ${response.status}`) as Error & { status?: number }
    error.status = response.status
    throw error
  }
  return (await response.json()) as T
}

export async function fetchPublishedPosts(limit = 50): Promise<PostSummary[]> {
  const base = getCmsBaseUrl()
  const params = new URLSearchParams({
    'where[_status][equals]': 'published',
    sort: '-publishedAt',
    limit: String(limit),
    depth: '1',
    locale: 'zh',
  })
  const data = await fetchJson<ListResponse<PostSummary>>(`${base}/api/posts?${params.toString()}`)
  return (data.docs ?? []).filter((post) => post._status === 'published' || post._status === undefined)
}

/**
 * SSR 页面获取文章列表：CMS 可达时实时读取，失败时回退到部署快照（兜底页面可用）。
 * 首页与 /blog 使用同一数据源、排序与数量上限，避免发布/取消发布后两处不一致。
 */
export async function fetchPublishedPostsWithFallback(limit = 50): Promise<PostSummary[]> {
  try {
    return await fetchPublishedPosts(limit)
  } catch {
    const snapshot = readSnapshot()
    return (snapshot?.posts ?? []).slice(0, limit)
  }
}

export async function fetchPublishedPostBySlug(slug: string): Promise<PostDetail | null> {
  const base = getCmsBaseUrl()
  const params = new URLSearchParams({
    'where[slug][equals]': slug,
    'where[_status][equals]': 'published',
    limit: '1',
    depth: '1',
    locale: 'zh',
  })
  const data = await fetchJson<ListResponse<PostDetail>>(`${base}/api/posts?${params.toString()}`)
  const post = data.docs?.[0]
  if (!post || (post._status && post._status !== 'published')) return null
  return post
}

export type PreviewFetchResult =
  | { ok: true; post: PostDetail }
  | { ok: false; status: number }

export async function fetchPreviewPost(token: string): Promise<PreviewFetchResult> {
  const base = getCmsBaseUrl()
  const url = `${base}/api/preview?token=${encodeURIComponent(token)}`
  let response: Response
  try {
    response = await fetch(url, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
  } catch {
    return { ok: false, status: 503 }
  }
  if (!response.ok) {
    return { ok: false, status: response.status >= 400 && response.status < 500 ? response.status : 503 }
  }
  try {
    const data = (await response.json()) as { post?: PostDetail }
    if (!data.post) return { ok: false, status: 404 }
    return { ok: true, post: data.post }
  } catch {
    return { ok: false, status: 502 }
  }
}

function normalizeWorkSortOrder(value?: number | null): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return Number.POSITIVE_INFINITY
  return value
}

/**
 * 作品排序比较器（FEAT-006 AC-002，details ADR-3）：
 * 1) `sortOrder` 数值升序；`null/undefined/NaN` 视为 +∞（排在有值者之后）；
 * 2) 同值（含同为空）按 `publishedAt` ISO 字符串倒序；`publishedAt` 缺失视为最旧；
 * 3) 仍相同按 `slug` 字典序（保证确定性）。
 * CMS 结果与 snapshot 回退结果共用同一比较器，避免数据库 NULL 排序行为差异。
 */
export function compareWorks(a: ProductSummary, b: ProductSummary): number {
  const orderA = normalizeWorkSortOrder(a.sortOrder)
  const orderB = normalizeWorkSortOrder(b.sortOrder)
  if (orderA !== orderB) return orderA < orderB ? -1 : 1

  const publishedA = a.publishedAt ?? ''
  const publishedB = b.publishedAt ?? ''
  if (publishedA !== publishedB) return publishedA < publishedB ? 1 : -1

  const slugA = a.slug ?? ''
  const slugB = b.slug ?? ''
  if (slugA !== slugB) return slugA < slugB ? -1 : 1
  return 0
}

/**
 * 作品展示页（/works）按 AC-002 在构建时静态生成（SSG）；
 * CMS 不可达时回退到部署快照（`content.snapshot.json` 的 `products` 键不改名），再回退为空列表。
 * 查询参数沿用原 fetchPublishedProducts；返回前统一过滤未发布项并按作品排序比较器排序。
 */
export async function fetchPublishedWorks(limit = 100): Promise<ProductSummary[]> {
  const base = getCmsBaseUrl()
  const params = new URLSearchParams({
    'where[_status][equals]': 'published',
    sort: '-publishedAt',
    limit: String(limit),
    depth: '1',
    locale: 'zh',
  })
  const isPublished = (work: ProductSummary): boolean =>
    work._status === 'published' || work._status === undefined
  try {
    const data = await fetchJson<ListResponse<ProductSummary>>(
      `${base}/api/products?${params.toString()}`,
      2000,
    )
    return (data.docs ?? []).filter(isPublished).sort(compareWorks).slice(0, limit)
  } catch {
    const snapshot = readSnapshot()
    if (snapshot?.products?.length) {
      return snapshot.products.filter(isPublished).sort(compareWorks).slice(0, limit)
    }
    return []
  }
}

/**
 * FEAT-006 T-002：`fetchPublishedProducts` 已改名 `fetchPublishedWorks`（作品口径）。
 * 这里保留向后兼容别名，避免 T-002 范围内破坏既有调用点（pages/index.astro、pages/products/*，
 * 由 T-003/T-005 迁移）；新代码请使用 `fetchPublishedWorks`。
 */
export const fetchPublishedProducts = fetchPublishedWorks

export async function fetchProductForBuild(slug: string): Promise<ProductDetail | null> {
  const base = getCmsBaseUrl()
  const params = new URLSearchParams({
    'where[slug][equals]': slug,
    'where[_status][equals]': 'published',
    limit: '1',
    depth: '1',
    locale: 'zh',
  })
  try {
    const data = await fetchJson<ListResponse<ProductDetail>>(
      `${base}/api/products?${params.toString()}`,
      2000,
    )
    return data.docs?.[0] ?? null
  } catch {
    const snapshot = readSnapshot()
    return snapshot?.products?.find((product) => product.slug === slug) ?? null
  }
}

/**
 * 读取站点设置（社交渠道等）。
 * SSR 页面实时读取 CMS；构建阶段 CMS 不可达时回退部署快照；首次本地构建再回退默认公众号配置。
 */
export async function fetchSiteSettings(): Promise<SiteSettings> {
  const base = getCmsBaseUrl()
  const params = new URLSearchParams({ depth: '0', locale: 'zh' })
  try {
    const data = await fetchJson<SiteSettings>(
      `${base}/api/globals/site-settings?${params.toString()}`,
      2000,
    )
    return { socialChannels: data?.socialChannels ?? [] }
  } catch {
    const snapshot = readSnapshot()
    if (snapshot?.siteSettings) return snapshot.siteSettings
    return DEFAULT_SITE_SETTINGS
  }
}
