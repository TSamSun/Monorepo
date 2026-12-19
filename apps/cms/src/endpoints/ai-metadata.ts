import type { Endpoint, PayloadRequest } from 'payload'

import {
  AiTextError,
  generateAiMetadata,
  getAiTextStatus,
  type AiTextFormat,
} from '../lib/ai-text'
import { AiProviderError, listPublicProviders } from '../lib/ai-providers'
import { isSafeImageUrl } from '../lib/content-text'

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
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function errorResponse(error: unknown, req: PayloadRequest): Response {
  if (error instanceof AiTextError) {
    return json({ error: error.message, code: error.code }, { status: error.status })
  }
  if (error instanceof AiProviderError) {
    return json({ error: error.message, code: error.code }, { status: error.status })
  }
  const maybe = error as { status?: number; message?: string }
  if (
    typeof maybe?.status === 'number' &&
    maybe.status >= 400 &&
    maybe.status < 600 &&
    maybe.message
  ) {
    return json({ error: maybe.message }, { status: maybe.status })
  }
  req.payload.logger.error({ err: error, msg: 'ai-metadata endpoint failed' })
  return json({ error: '服务器内部错误，请稍后重试' }, { status: 500 })
}

async function ensureUniqueSlug(
  req: PayloadRequest,
  slug: string,
  postId?: string | number,
): Promise<string> {
  const currentId = postId === undefined || postId === null ? '' : String(postId)
  let candidate = slug
  for (let attempt = 2; attempt <= 30; attempt += 1) {
    const result = await req.payload.find({
      collection: 'posts',
      where: { slug: { equals: candidate } },
      draft: true,
      limit: 10,
      depth: 0,
      overrideAccess: true,
    })
    const conflict = result.docs.some((doc) => String(doc.id) !== currentId)
    if (!conflict) return candidate
    const base = slug.slice(0, 48).replace(/-+$/g, '')
    candidate = `${base}-${attempt}`
  }
  return `${slug.slice(0, 40)}-${Date.now().toString(36).slice(-5)}`
}

async function resolveCoverImage(
  req: PayloadRequest,
  firstImage: { url?: string; alt?: string; mediaId?: string | number } | null,
): Promise<{ coverUrl: string; coverAlt: string }> {
  if (!firstImage) return { coverUrl: '', coverAlt: '' }
  let coverUrl = isSafeImageUrl(firstImage.url) ? firstImage.url.trim() : ''
  let coverAlt = typeof firstImage.alt === 'string' ? firstImage.alt.trim().slice(0, 300) : ''
  if (!coverUrl && firstImage.mediaId !== undefined && firstImage.mediaId !== '') {
    try {
      const media = await req.payload.findByID({
        collection: 'media',
        id: firstImage.mediaId,
        depth: 0,
        overrideAccess: true,
      })
      const record = media as unknown as Record<string, unknown>
      if (typeof record?.url === 'string' && isSafeImageUrl(record.url)) {
        coverUrl = record.url.trim()
      }
      if (!coverAlt && typeof record?.alt === 'string') {
        coverAlt = record.alt.trim().slice(0, 300)
      }
    } catch {
      // 媒体不存在或无权读取时忽略，封面保持为空
    }
  }
  return { coverUrl, coverAlt }
}

const aiMetadataStatus: Endpoint = {
  path: '/ai-metadata/status',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    const status = await getAiTextStatus(req.payload)
    const providers = await listPublicProviders(req.payload, 'text')
    return json({
      configured: status.configured,
      provider: status.provider,
      model: status.model,
      mock: status.mock,
      missingEnv: status.missingEnv,
      providerId: status.providerId,
      providerName: status.providerName,
      providerType: status.providerType,
      defaultProviderId: providers.find((item) => item.isDefault)?.id || providers[0]?.id || null,
      providers,
    })
  },
}

const aiMetadataGenerate: Endpoint = {
  path: '/ai-metadata/generate',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })

      const format = body.format
      if (format !== 'markdown' && format !== 'lexical') {
        return json({ error: 'format 必须是 markdown 或 lexical' }, { status: 400 })
      }
      const content = body.content
      if (format === 'markdown' && typeof content !== 'string') {
        return json({ error: 'Markdown 正文必须是字符串' }, { status: 400 })
      }
      if (format === 'lexical' && (content === null || typeof content !== 'object')) {
        return json({ error: 'Lexical 正文必须是 JSON 对象' }, { status: 400 })
      }

      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined
      const postId =
        typeof body.postId === 'number' || typeof body.postId === 'string'
          ? body.postId
          : undefined
      const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : undefined

      const result = await generateAiMetadata({
        payload: req.payload,
        format: format as AiTextFormat,
        content,
        title,
        providerId,
      })
      const cover = await resolveCoverImage(req, result.firstImage)
      const slug = await ensureUniqueSlug(req, result.fields.slug, postId)

      return json({
        suggestion: {
          ...result.fields,
          slug,
          coverUrl: cover.coverUrl,
          coverAlt: cover.coverAlt,
        },
        provider: result.provider,
        segments: result.segments,
        progress: result.progress,
        meta: result.meta,
      })
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

export const aiMetadataEndpoints: Endpoint[] = [aiMetadataStatus, aiMetadataGenerate]
