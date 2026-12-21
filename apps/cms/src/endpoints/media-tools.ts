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
  stockStatus,
  stockSearch,
  stockImport,
  aiStatus,
  aiGenerate,
]
