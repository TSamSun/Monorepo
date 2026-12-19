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

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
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
    } catch {
      throw new MarkdownImportError('无法解析上传请求', 400, 'INVALID_REQUEST')
    }
    const raw = form.get('manifest')
    if (typeof raw !== 'string') {
      throw new MarkdownImportError('缺少导入清单 manifest', 400, 'INVALID_MANIFEST')
    }
    try {
      const parsed = JSON.parse(raw) as ImportManifest
      if (!parsed || typeof parsed !== 'object') throw new Error('invalid')
      return { manifest: parsed, form }
    } catch {
      throw new MarkdownImportError('导入清单格式无效', 400, 'INVALID_MANIFEST')
    }
  }
  let body: unknown
  try {
    body = typeof req.json === 'function' ? await req.json.call(req) : null
  } catch {
    body = null
  }
  if (!body || typeof body !== 'object') {
    throw new MarkdownImportError('请求体无效', 400, 'INVALID_REQUEST')
  }
  return { manifest: body as ImportManifest, form: null }
}

export const importMarkdownEndpoint: Endpoint = {
  path: '/media-tools/import-markdown',
  method: 'post',
  handler: async (req) => {
    if (!req.user) {
      return json({ error: 'Unauthorized' }, { status: 401 })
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
      return json(result)
    } catch (error) {
      if (error instanceof MarkdownImportError) {
        return json({ error: error.message, code: error.code }, { status: error.status })
      }
      if (error instanceof ImageValidationError) {
        return json({ error: error.message }, { status: error.status })
      }
      if (error instanceof MediaStorageError) {
        return json({ error: error.message, code: error.code }, { status: error.status })
      }
      req.payload.logger.error({ err: error, msg: 'import-markdown endpoint failed' })
      return json({ error: '导入失败，请稍后重试' }, { status: 500 })
    }
  },
}
