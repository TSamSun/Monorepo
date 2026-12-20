import { randomUUID } from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { ImageValidationError } from '../lib/image-validation'
import { MAX_MEDIA_BYTES, MediaStorageError } from '../lib/media-config'
import {
  MarkdownImportError,
  importMarkdownBundle,
  type ImportImageFileInput,
  type ImportMarkdownFileInput,
  type ImportZipFileInput,
} from '../lib/markdown-import'

const MAX_ZIP_BYTES = 50 * 1024 * 1024

function createRequestId(): string {
  return randomUUID().replace(/-/g, '').slice(0, 12)
}

function summarizeError(error: unknown): { name: string; detail: string } {
  if (error instanceof Error) {
    const detail = error.message
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160)
    return { name: error.name || 'Error', detail }
  }
  return {
    name: 'Error',
    detail: String(error ?? '')
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160),
  }
}

function json(data: unknown, init?: ResponseInit, requestId?: string): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
  if (requestId) headers.set('X-Request-Id', requestId)
  return Response.json(data, { ...init, headers })
}

async function readFileBuffer(file: unknown, maxBytes: number, label: string): Promise<Buffer> {
  const record = file as {
    data?: unknown
    arrayBuffer?: () => Promise<ArrayBuffer>
    size?: number
  }
  if (typeof record?.size === 'number' && record.size > maxBytes) {
    throw new MarkdownImportError(`${label}超过大小限制`, 413, 'FILE_TOO_LARGE')
  }
  if (Buffer.isBuffer(record?.data)) {
    if (record.data.length > maxBytes) {
      throw new MarkdownImportError(`${label}超过大小限制`, 413, 'FILE_TOO_LARGE')
    }
    return record.data
  }
  if (typeof record?.arrayBuffer === 'function') {
    const buffer = Buffer.from(await record.arrayBuffer())
    if (buffer.length > maxBytes) {
      throw new MarkdownImportError(`${label}超过大小限制`, 413, 'FILE_TOO_LARGE')
    }
    return buffer
  }
  throw new MarkdownImportError(`无法读取${label}`, 400, 'INVALID_FILE')
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

interface ImportManifest {
  markdownFiles?: unknown
  images?: unknown
  zips?: unknown
}

async function parseManifest(req: PayloadRequest): Promise<{
  manifest: ImportManifest
  form: FormData | null
}> {
  const contentType = (req.headers?.get('content-type') || '').toLowerCase()
  if (contentType.includes('multipart/form-data')) {
    if (typeof req.formData !== 'function') {
      throw new MarkdownImportError('当前请求不支持 multipart/form-data', 400, 'INVALID_REQUEST')
    }
    let form: FormData
    try {
      form = await req.formData.call(req)
    } catch (error) {
      const summary = summarizeError(error)
      throw new MarkdownImportError(
        `无法解析上传请求${summary.detail ? `：${summary.detail}` : ''}`,
        400,
        'INVALID_REQUEST',
      )
    }
    const raw = form.get('manifest')
    if (typeof raw !== 'string') {
      throw new MarkdownImportError('缺少导入清单 manifest', 400, 'INVALID_MANIFEST')
    }
    try {
      const parsed = JSON.parse(raw) as ImportManifest
      if (!parsed || typeof parsed !== 'object') throw new Error('manifest 不是对象')
      return { manifest: parsed, form }
    } catch (error) {
      const summary = summarizeError(error)
      throw new MarkdownImportError(
        `导入清单格式无效${summary.detail ? `：${summary.detail}` : ''}`,
        400,
        'INVALID_MANIFEST',
      )
    }
  }
  let body: unknown
  try {
    body = typeof req.json === 'function' ? await req.json.call(req) : null
  } catch (error) {
    const summary = summarizeError(error)
    throw new MarkdownImportError(
      `请求体解析失败${summary.detail ? `：${summary.detail}` : ''}`,
      400,
      'INVALID_REQUEST',
    )
  }
  if (!body || typeof body !== 'object') {
    throw new MarkdownImportError('请求体无效：需要 JSON 对象或 multipart/form-data', 400, 'INVALID_REQUEST')
  }
  return { manifest: body as ImportManifest, form: null }
}

export const importMarkdownEndpoint: Endpoint = {
  path: '/media-tools/import-markdown',
  method: 'post',
  handler: async (req) => {
    const requestId = createRequestId()
    if (!req.user) {
      return json({ error: 'Unauthorized', requestId }, { status: 401 }, requestId)
    }
    try {
      const { manifest, form } = await parseManifest(req)

      const markdownFiles: ImportMarkdownFileInput[] = []
      for (const item of asArray(manifest.markdownFiles)) {
        const record = item as { path?: unknown; content?: unknown }
        if (typeof record?.path !== 'string' || typeof record?.content !== 'string') {
          throw new MarkdownImportError('Markdown 文件清单项无效', 400, 'INVALID_MANIFEST')
        }
        markdownFiles.push({ path: record.path, content: record.content })
      }

      const images: ImportImageFileInput[] = []
      for (const item of asArray(manifest.images)) {
        const record = item as { path?: unknown; field?: unknown }
        if (typeof record?.path !== 'string' || typeof record?.field !== 'string') {
          throw new MarkdownImportError('图片清单项无效', 400, 'INVALID_MANIFEST')
        }
        if (!form) continue
        const file = form.get(record.field)
        if (!file || typeof file === 'string') continue
        images.push({
          path: record.path,
          data: await readFileBuffer(file, MAX_MEDIA_BYTES, `图片 ${record.path} `),
        })
      }

      const zips: ImportZipFileInput[] = []
      for (const item of asArray(manifest.zips)) {
        const record = item as { path?: unknown; field?: unknown }
        if (typeof record?.path !== 'string' || typeof record?.field !== 'string') {
          throw new MarkdownImportError('ZIP 清单项无效', 400, 'INVALID_MANIFEST')
        }
        if (!form) continue
        const file = form.get(record.field)
        if (!file || typeof file === 'string') continue
        zips.push({
          path: record.path,
          data: await readFileBuffer(file, MAX_ZIP_BYTES, `ZIP ${record.path} `),
        })
      }

      if (markdownFiles.length === 0 && zips.length === 0) {
        throw new MarkdownImportError(
          '请选择 Markdown 文件、包含 Markdown 的文件夹或 ZIP',
          400,
          'NO_MARKDOWN_FILES',
        )
      }

      const result = await importMarkdownBundle({
        payload: req.payload,
        markdownFiles,
        imageFiles: images,
        zipFiles: zips,
      })
      req.payload.logger.info({
        msg: 'import-markdown completed',
        requestId,
        files: result.files,
        imagesUploaded: result.imagesUploaded,
        imagesSkipped: result.imagesSkipped,
        unmatched: result.unmatchedPaths.length,
        warnings: result.warnings.length,
      })
      return json(result, undefined, requestId)
    } catch (error) {
      if (error instanceof MarkdownImportError) {
        req.payload.logger.warn({
          msg: 'import-markdown rejected',
          requestId,
          code: error.code,
          status: error.status,
          error: error.message,
        })
        return json(
          { error: error.message, code: error.code, requestId },
          { status: error.status },
          requestId,
        )
      }
      if (error instanceof ImageValidationError) {
        req.payload.logger.warn({
          msg: 'import-markdown image rejected',
          requestId,
          status: error.status,
          error: error.message,
        })
        return json(
          { error: error.message, code: 'INVALID_IMAGE', requestId },
          { status: error.status },
          requestId,
        )
      }
      if (error instanceof MediaStorageError) {
        req.payload.logger.error({
          msg: 'import-markdown storage failed',
          requestId,
          code: error.code,
          status: error.status,
          error: error.message,
        })
        return json(
          { error: error.message, code: error.code, requestId },
          { status: error.status },
          requestId,
        )
      }
      const summary = summarizeError(error)
      req.payload.logger.error({
        msg: 'import-markdown endpoint failed',
        requestId,
        errorName: summary.name,
        errorDetail: summary.detail,
      })
      const detailText = summary.detail ? `${summary.name}：${summary.detail}` : summary.name
      return json(
        {
          error: `导入失败：服务端处理异常（${detailText}）。请求 ID：${requestId}`,
          code: 'INTERNAL_ERROR',
          requestId,
        },
        { status: 500 },
        requestId,
      )
    }
  },
}
