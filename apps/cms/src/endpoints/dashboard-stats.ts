import type { Endpoint, PayloadRequest, Where } from 'payload'

/**
 * 后台 Dashboard 统计端点（FEAT-003 T-004 / AC-003）。
 * GET /api/dashboard-stats（Payload 自动加 /api 前缀）
 * - 仅登录管理员（req.user）可用，未登录 401；不做角色区分（现状无角色模型，Q-005）
 * - 无输入参数；只读幂等；响应头 Cache-Control: no-store
 * - 返回 posts/products（total/published/draft）、media（total/missingAlt）、
 *   aiProviders/stockProviders（total/enabled/missingKey）、recentPosts（≤5，按 updatedAt 降序，含草稿）
 * - 不返回任何密钥密文/明文；500 不泄露内部细节
 *
 * 契约见 docs/features/FEAT-003/03-design/details.md §2.1。
 */

type StatusCounts = { total: number; published: number; draft: number }
type ProviderCounts = { total: number; enabled: number; missingKey: number }

const DRAFTED_COLLECTION = 'posts' as const

const MISSING_ALT_WHERE: Where = {
  or: [{ alt: { equals: '' } }, { alt: { exists: false } }],
}

const MISSING_KEY_WHERE: Where = {
  or: [{ apiKeyLast4: { equals: '' } }, { apiKeyLast4: { exists: false } }],
}

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
  return Response.json(data, { ...init, headers })
}

/**
 * drafts 集合的 total/published/draft 计数。
 * 注意：Payload 3.93 的 payload.count 不支持 draft 选项（只统计主表；草稿集合主表在「保存草稿」后
 * 仍保留上次发布状态，无法反映最新版本状态），因此这里的草案集合改用 draft:true 的 find 读取
 * totalDocs（底层 queryDrafts 在版本表上对 latest=true 做 COUNT DISTINCT，与后台列表 draft:true 口径一致）。
 * limit:1 只取 1 条文档元数据，计数本身仍是数据库 COUNT 查询。
 */
async function countDraftedCollection(
  req: PayloadRequest,
  collection: 'posts' | 'products',
): Promise<StatusCounts> {
  const base = {
    collection,
    draft: true,
    depth: 0,
    limit: 1,
    locale: 'zh' as const,
    overrideAccess: false,
    req,
  }
  const [total, published, draft] = await Promise.all([
    req.payload.find(base),
    req.payload.find({ ...base, where: { _status: { equals: 'published' } } }),
    req.payload.find({ ...base, where: { _status: { equals: 'draft' } } }),
  ])
  return {
    total: total.totalDocs,
    published: published.totalDocs,
    draft: draft.totalDocs,
  }
}

async function countCollection(
  req: PayloadRequest,
  collection: 'media' | 'ai-providers' | 'stock-providers',
  where?: Where,
): Promise<number> {
  const result = await req.payload.count({
    collection,
    where,
    overrideAccess: false,
    req,
  })
  return result.totalDocs
}

async function countProviders(
  req: PayloadRequest,
  collection: 'ai-providers' | 'stock-providers',
): Promise<ProviderCounts> {
  const [total, enabled, missingKey] = await Promise.all([
    countCollection(req, collection),
    countCollection(req, collection, { enabled: { equals: true } }),
    countCollection(req, collection, MISSING_KEY_WHERE),
  ])
  return { total, enabled, missingKey }
}

export const dashboardStatsEndpoint: Endpoint = {
  path: '/dashboard-stats',
  method: 'get',
  handler: async (req) => {
    if (!req.user) {
      return json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
      const [
        posts,
        products,
        mediaTotal,
        mediaMissingAlt,
        aiProviders,
        stockProviders,
        recent,
      ] = await Promise.all([
        countDraftedCollection(req, DRAFTED_COLLECTION),
        countDraftedCollection(req, 'products'),
        countCollection(req, 'media'),
        countCollection(req, 'media', MISSING_ALT_WHERE),
        countProviders(req, 'ai-providers'),
        countProviders(req, 'stock-providers'),
        req.payload.find({
          collection: 'posts',
          draft: true,
          depth: 0,
          limit: 5,
          sort: '-updatedAt',
          locale: 'zh' as const,
          overrideAccess: false,
          req,
        }),
      ])

      const recentPosts = (recent.docs || []).map((doc) => ({
        id: doc.id,
        title: typeof doc.title === 'string' ? doc.title : '',
        slug: typeof doc.slug === 'string' ? doc.slug : '',
        _status: typeof doc._status === 'string' ? doc._status : 'draft',
        updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : '',
      }))

      return json({
        posts,
        products,
        media: { total: mediaTotal, missingAlt: mediaMissingAlt },
        aiProviders,
        stockProviders,
        recentPosts,
      })
    } catch (error) {
      req.payload.logger.error({ err: error, msg: 'dashboard-stats endpoint failed' })
      return json({ error: 'Internal server error' }, { status: 500 })
    }
  },
}
