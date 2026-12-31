import type { Endpoint, PayloadRequest } from 'payload'

import {
  AiImageError,
  generateAiImage,
  getAiImageProviderStatuses,
} from '../lib/ai-image'
import { ImageValidationError } from '../lib/image-validation'
import { MediaStorageError } from '../lib/media-config'
import {
  buildMarkdownFigure,
  createMediaFromBuffer,
  serializeMedia,
} from '../lib/media-service'
import {
  StockProviderError,
  getStockProviderStatuses,
  importStockImage,
  isStockProvider,
  searchStockImages,
} from '../lib/stock-providers'

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
  return Response.json(data, { ...init, headers })
}

function unauthorized(): Response {
  return json({ error: 'Unauthorized' }, { status: 401 })
}

async function parseJsonBody(req: PayloadRequest): Promise<Record<string, unknown> | null> {
  try {
    const jsonFn = req.json
    if (typeof jsonFn !== 'function') return null
    const body = await jsonFn.call(req)
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function errorResponse(error: unknown, req: PayloadRequest): Response {
  const known =
    error instanceof ImageValidationError ||
    error instanceof StockProviderError ||
    error instanceof AiImageError ||
    error instanceof MediaStorageError
  if (known) {
    const err = error as { message: string; status: number; code?: string }
    return json({ error: err.message, code: err.code }, { status: err.status })
  }
  const maybe = error as { status?: number; message?: string; name?: string }
  if (typeof maybe?.status === 'number' && maybe.status >= 400 && maybe.status < 600 && maybe.message) {
    return json({ error: maybe.message }, { status: maybe.status })
  }
  req.payload.logger.error({ err: error, msg: 'media-tools endpoint failed' })
  return json({ error: '服务器内部错误，请稍后重试' }, { status: 500 })
}

function textField(value: unknown, maxLength = 1000): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

interface NormalizedFile {
  data: Buffer
  mimetype: string
  name: string
  size: number
}

async function normalizeFile(file: unknown): Promise<NormalizedFile> {
  const record = file as {
    data?: unknown
    arrayBuffer?: () => Promise<ArrayBuffer>
    mimetype?: string
    type?: string
    name?: string
  }
  let buffer: Buffer
  if (Buffer.isBuffer(record?.data)) {
    buffer = record.data
  } else if (typeof record?.arrayBuffer === 'function') {
    buffer = Buffer.from(await record.arrayBuffer())
  } else {
    throw new ImageValidationError('无法读取上传文件')
  }
  return {
    data: buffer,
    mimetype: record.mimetype || record.type || 'application/octet-stream',
    name: record.name || 'upload',
    size: buffer.length,
  }
}

async function parseMultipart(req: PayloadRequest): Promise<FormData> {
  const formDataFn = req.formData
  if (typeof formDataFn !== 'function') {
    throw new ImageValidationError('当前请求不支持 multipart/form-data')
  }
  try {
    return await formDataFn.call(req)
  } catch {
    throw new ImageValidationError('无法解析 multipart/form-data 请求')
  }
}

const listMedia: Endpoint = {
  path: '/media-tools/media',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const searchParams = req.searchParams
      const q = (searchParams?.get('q') || '').trim().slice(0, 100)
      const page = Math.max(1, Math.floor(Number(searchParams?.get('page') || 1)) || 1)
      const limit = Math.max(1, Math.min(60, Math.floor(Number(searchParams?.get('limit') || 24)) || 24))
      const result = await req.payload.find({
        collection: 'media',
        where: q
          ? {
              or: [
                { alt: { contains: q } },
                { caption: { contains: q } },
                { credit: { contains: q } },
                { filename: { contains: q } },
              ],
            }
          : undefined,
        sort: '-createdAt',
        page,
        limit,
        depth: 0,
        overrideAccess: true,
      })
      return json({
        docs: result.docs.map((doc) => serializeMedia(doc as unknown as Record<string, unknown>)),
        totalDocs: result.totalDocs,
        totalPages: result.totalPages,
        page: result.page,
        hasNextPage: result.hasNextPage,
      })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const uploadMedia: Endpoint = {
  path: '/media-tools/upload',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const form = await parseMultipart(req)
      const fileField = form.get('file')
      if (!fileField || typeof fileField === 'string') {
        return json({ error: '缺少上传文件' }, { status: 400 })
      }
      const file = await normalizeFile(fileField)
      const doc = await req.payload.create({
        collection: 'media',
        data: {
          alt: textField(form.get('alt'), 500),
          caption: textField(form.get('caption'), 1000),
          credit: textField(form.get('credit'), 500),
          source: 'upload',
          originalName: file.name,
        },
        file,
        overrideAccess: true,
      })
      return json({ media: serializeMedia(doc as unknown as Record<string, unknown>) }, { status: 201 })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const deleteMedia: Endpoint = {
  path: '/media-tools/media',
  method: 'delete',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const id = body.id
      if (typeof id !== 'number' && typeof id !== 'string') {
        return json({ error: '缺少媒体 ID' }, { status: 400 })
      }
      await req.payload.delete({ collection: 'media', id, overrideAccess: true })
      return json({ ok: true, id })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const updateMedia: Endpoint = {
  path: '/media-tools/media',
  method: 'patch',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const id = body.id
      if (typeof id !== 'number' && typeof id !== 'string') {
        return json({ error: '缺少媒体 ID' }, { status: 400 })
      }
      const data: Record<string, unknown> = {}
      const assign = (key: string, maxLength: number) => {
        if (body[key] !== undefined) data[key] = textField(body[key], maxLength)
      }
      assign('alt', 500)
      assign('caption', 1000)
      assign('credit', 500)
      assign('author', 300)
      assign('authorUsername', 200)
      assign('authorUrl', 1000)
      assign('sourceUrl', 1000)
      assign('license', 300)
      if (Object.keys(data).length === 0) {
        return json({ error: '没有可更新的元数据字段' }, { status: 400 })
      }
      const doc = await req.payload.update({
        collection: 'media',
        id,
        data: data as never,
        depth: 0,
        overrideAccess: true,
      })
      return json({ media: serializeMedia(doc as unknown as Record<string, unknown>) })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

// ---- 媒体删除前引用检查（FEAT-005 T-003 · AC-001） ----
//
// 封面/截图/正文均为文本 URL（或 Lexical JSON）而非关系字段，只能做字符串匹配（details §5.2 / ADR-002）：
// - 匹配键：media 的 filename 与公开 URL（serializeMedia 口径）做 contains 双匹配；
// - 匹配范围：posts/products 的 coverUrl、screenshots[].url、contentMarkdown、content（Lexical JSON 序列化）、
//   seo.ogImage；使用 draft:true 覆盖草稿与已发布最新版本（与 dashboard-stats 同口径）；
// - 仅最佳努力提示（可能误报/漏报），返回引用列表供人工判断；只读幂等、不修改数据；
// - 每次请求只做「1 次 media 查询 + 1 次 posts + 1 次 products」共 3 次查询，不做逐 id N+1；
// - 不存在的 id 在结果中标记 missing:true（referenced:false、refs:[]），不使整批 404/失败。

const MAX_REFERENCE_IDS = 100

type ReferenceCollection = 'posts' | 'products'
type ReferenceField = 'coverUrl' | 'screenshots' | 'content' | 'contentMarkdown' | 'seo.ogImage'

interface MediaReferenceRef {
  collection: ReferenceCollection
  docId: number | string
  title: string
  field: ReferenceField
  snippet: string
}

interface MediaReferenceResult {
  id: number | string
  filename: string
  referenced: boolean
  refs: MediaReferenceRef[]
  missing?: boolean
}

function normalizeReferenceIds(raw: unknown): Array<string | number> | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_REFERENCE_IDS) return null
  const seen = new Set<string>()
  const ids: Array<string | number> = []
  for (const item of raw) {
    let value: string | number
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) return null
      value = item
    } else if (typeof item === 'string') {
      const trimmed = item.trim()
      if (!trimmed) return null
      value = trimmed
    } else {
      return null
    }
    const key = String(value)
    if (seen.has(key)) continue
    seen.add(key)
    ids.push(value)
  }
  return ids.length > 0 ? ids : null
}

function buildSnippet(haystack: string, needle: string, maxLength = 120): string {
  const index = haystack.indexOf(needle)
  if (index < 0) return ''
  const start = Math.max(0, index - 30)
  const end = Math.min(haystack.length, index + needle.length + 30)
  const collapsed = haystack.slice(start, end).replace(/\s+/g, ' ').trim()
  const withEllipsis = `${start > 0 ? '…' : ''}${collapsed}${end < haystack.length ? '…' : ''}`
  return withEllipsis.slice(0, maxLength)
}

function collectReferenceTexts(doc: Record<string, unknown>): Array<{ field: ReferenceField; text: string }> {
  const values: Array<{ field: ReferenceField; text: string }> = []
  const push = (field: ReferenceField, value: unknown) => {
    if (typeof value === 'string' && value.trim().length > 0) values.push({ field, text: value })
  }
  push('coverUrl', doc.coverUrl)
  const seo = doc.seo
  if (seo && typeof seo === 'object' && !Array.isArray(seo)) {
    push('seo.ogImage', (seo as Record<string, unknown>).ogImage)
  }
  push('contentMarkdown', doc.contentMarkdown)
  if (doc.content && typeof doc.content === 'object') {
    try {
      values.push({ field: 'content', text: JSON.stringify(doc.content) })
    } catch {
      // Lexical JSON 无法序列化时忽略该字段（最佳努力）
    }
  }
  if (Array.isArray(doc.screenshots)) {
    for (const shot of doc.screenshots) {
      if (shot && typeof shot === 'object' && !Array.isArray(shot)) {
        push('screenshots', (shot as Record<string, unknown>).url)
      }
    }
  }
  return values
}

function findRefsForDoc(
  collection: ReferenceCollection,
  doc: Record<string, unknown>,
  keys: string[],
): MediaReferenceRef[] {
  const docId =
    typeof doc.id === 'number' || typeof doc.id === 'string' ? doc.id : ''
  if (docId === '') return []
  const titleRaw = collection === 'posts' ? doc.title : doc.name
  const slugRaw = doc.slug
  const title =
    (typeof titleRaw === 'string' && titleRaw.trim()) ||
    (typeof slugRaw === 'string' && slugRaw.trim()) ||
    String(docId)
  const refs: MediaReferenceRef[] = []
  for (const { field, text } of collectReferenceTexts(doc)) {
    for (const key of keys) {
      if (!key || !text.includes(key)) continue
      refs.push({
        collection,
        docId,
        title,
        field,
        snippet: buildSnippet(text, key),
      })
      break
    }
  }
  return refs
}

async function findReferenceDocs(
  req: PayloadRequest,
  collection: ReferenceCollection,
): Promise<Record<string, unknown>[]> {
  const result = await req.payload.find({
    collection,
    draft: true,
    depth: 0,
    pagination: false,
    locale: 'zh' as const,
    overrideAccess: true,
    req,
  })
  return (result.docs || []) as unknown as Record<string, unknown>[]
}

const checkReferences: Endpoint = {
  path: '/media-tools/references',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const ids = normalizeReferenceIds(body.ids)
      if (!ids) {
        return json(
          { error: `ids 必须是非空数组（最多 ${MAX_REFERENCE_IDS} 个媒体 ID）` },
          { status: 400 },
        )
      }

      // 媒体 ID 在本项目为数字主键；非数字字符串直接按「不存在」处理，避免数据库类型转换报错
      const numericIds = Array.from(
        new Set(
          ids
            .map((id) => String(id).trim())
            .filter((key) => /^\d+$/.test(key))
            .map((key) => Number(key))
            .filter((value) => Number.isSafeInteger(value)),
        ),
      )
      const [mediaDocs, postDocs, productDocs] = await Promise.all([
        numericIds.length > 0
          ? req.payload
              .find({
                collection: 'media',
                where: { id: { in: numericIds } },
                depth: 0,
                pagination: false,
                overrideAccess: true,
                req,
              })
              .then((res) => res.docs || [])
          : Promise.resolve([]),
        findReferenceDocs(req, 'posts'),
        findReferenceDocs(req, 'products'),
      ])
      const mediaById = new Map<string, Record<string, unknown>>()
      for (const doc of mediaDocs) {
        mediaById.set(String((doc as { id: number | string }).id), doc as unknown as Record<string, unknown>)
      }

      const results: MediaReferenceResult[] = ids.map((requestedId) => {
        const mediaDoc = mediaById.get(String(requestedId).trim())
        if (!mediaDoc) {
          return { id: requestedId, filename: '', referenced: false, refs: [], missing: true }
        }
        const record = serializeMedia(mediaDoc)
        const rawUrl = typeof mediaDoc.url === 'string' ? mediaDoc.url : ''
        const keys = Array.from(
          new Set([record.filename, record.url, rawUrl].filter((key) => key.length > 0)),
        )
        const refs: MediaReferenceRef[] = []
        for (const doc of postDocs) refs.push(...findRefsForDoc('posts', doc, keys))
        for (const doc of productDocs) refs.push(...findRefsForDoc('products', doc, keys))
        return {
          id:
            typeof mediaDoc.id === 'number' || typeof mediaDoc.id === 'string'
              ? mediaDoc.id
              : requestedId,
          filename: record.filename,
          referenced: refs.length > 0,
          refs,
        }
      })

      return json({ results })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const stockStatus: Endpoint = {
  path: '/media-tools/stock/status',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return json({ providers: await getStockProviderStatuses(req.payload) })
  },
}

const stockSearch: Endpoint = {
  path: '/media-tools/stock/search',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const provider = req.searchParams?.get('provider') || ''
      if (!isStockProvider(provider)) {
        return json({ error: 'provider 必须是 pexels、unsplash 或 pixabay' }, { status: 400 })
      }
      const query = req.searchParams?.get('query') || ''
      const result = await searchStockImages(req.payload, {
        provider,
        query,
        page: Number(req.searchParams?.get('page') || 1),
        perPage: Number(req.searchParams?.get('perPage') || 12),
      })
      return json(result)
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const stockImport: Endpoint = {
  path: '/media-tools/stock/import',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const provider = body.provider
      if (!isStockProvider(provider)) {
        return json({ error: 'provider 必须是 pexels、unsplash 或 pixabay' }, { status: 400 })
      }
      const id = textField(body.id, 100)
      const imported = await importStockImage(req.payload, { provider, id })
      const media = await createMediaFromBuffer(req.payload, {
        buffer: imported.buffer,
        mimetype: imported.mimetype,
        filename: imported.filename,
        alt: imported.alt,
        caption: imported.caption,
        credit: imported.credit,
        source: provider,
        sourceUrl: imported.sourceUrl,
        author: imported.author,
        authorUsername: imported.authorUsername,
        authorUrl: imported.authorUrl,
        license: imported.license,
        providerId: imported.providerId,
        originalName: imported.filename,
      })
      return json(
        {
          media,
          markdown: buildMarkdownFigure({
            url: media.url,
            alt: media.alt,
            caption: media.caption,
            credit: media.credit,
          }),
        },
        { status: 201 },
      )
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const aiStatus: Endpoint = {
  path: '/media-tools/ai/status',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    const providers = await getAiImageProviderStatuses(req.payload)
    return json({
      providers,
      configured: providers.length > 0,
      defaultProviderId: providers.find((provider) => provider.isDefault)?.id || providers[0]?.id || null,
    })
  },
}

const aiGenerate: Endpoint = {
  path: '/media-tools/ai/generate',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const generated = await generateAiImage(req.payload, {
        provider: typeof body.provider === 'string' ? body.provider : '',
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
      })
      const media = await createMediaFromBuffer(req.payload, {
        buffer: generated.result.buffer,
        mimetype: generated.result.mimetype,
        filename: generated.result.filename,
        alt: generated.result.alt,
        caption: generated.result.caption,
        credit: generated.result.credit,
        source: 'ai',
        author: generated.mock ? 'AICOGLAB Mock AI' : generated.providerName,
        license: generated.result.license,
        providerId: generated.provider,
        originalName: generated.result.filename,
      })
      return json(
        {
          media,
          markdown: buildMarkdownFigure({
            url: media.url,
            alt: media.alt,
            caption: media.caption,
            credit: media.credit,
          }),
          provider: generated.provider,
          mock: generated.mock,
        },
        { status: 201 },
      )
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

export const mediaToolsEndpoints: Endpoint[] = [
  listMedia,
  uploadMedia,
  updateMedia,
  deleteMedia,
  checkReferences,
  stockStatus,
  stockSearch,
  stockImport,
  aiStatus,
  aiGenerate,
]
