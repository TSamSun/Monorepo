import type { Payload } from 'payload'

import { buildMarkdownFigure, escapeHtml } from './media-markdown'

export { buildMarkdownFigure, escapeHtml }

export type MediaSource = 'upload' | 'pexels' | 'unsplash' | 'pixabay' | 'ai' | 'svg'

export interface MediaRecord {
  id: number | string
  url: string
  alt: string
  caption: string
  credit: string
  source: MediaSource
  sourceUrl: string
  author: string
  authorUsername: string
  authorUrl: string
  license: string
  providerId: string
  originalName: string
  filename: string
  width: number
  height: number
  mimeType: string
  filesize: number
  createdAt: string
}

export interface MediaCreateInput {
  buffer: Buffer
  mimetype: string
  filename: string
  alt?: string
  caption?: string
  credit?: string
  source: MediaSource
  sourceUrl?: string
  author?: string
  authorUsername?: string
  authorUrl?: string
  license?: string
  providerId?: string
  originalName?: string
}

function resolveMediaUrl(raw: string): string {
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  const base = (
    process.env.CMS_PUBLIC_URL ||
    process.env.PUBLIC_CMS_URL ||
    (process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : '')
  ).replace(/\/+$/, '')
  if (!base) return raw
  return raw.startsWith('/') ? `${base}${raw}` : `${base}/${raw}`
}

export function serializeMedia(doc: Record<string, unknown>): MediaRecord {
  const text = (key: string): string => (typeof doc[key] === 'string' ? (doc[key] as string) : '')
  const num = (key: string): number => (typeof doc[key] === 'number' ? (doc[key] as number) : 0)
  const source = text('source')
  const validSources: MediaSource[] = ['upload', 'pexels', 'unsplash', 'pixabay', 'ai', 'svg']
  return {
    id: typeof doc.id === 'number' || typeof doc.id === 'string' ? doc.id : '',
    url: resolveMediaUrl(text('url')),
    alt: text('alt'),
    caption: text('caption'),
    credit: text('credit'),
    source: (validSources.includes(source as MediaSource) ? source : 'upload') as MediaSource,
    sourceUrl: text('sourceUrl'),
    author: text('author'),
    authorUsername: text('authorUsername'),
    authorUrl: text('authorUrl'),
    license: text('license'),
    providerId: text('providerId'),
    originalName: text('originalName'),
    filename: text('filename'),
    width: num('width'),
    height: num('height'),
    mimeType: text('mimeType'),
    filesize: num('filesize'),
    createdAt: text('createdAt'),
  }
}

export async function createMediaFromBuffer(
  payload: Payload,
  input: MediaCreateInput,
): Promise<MediaRecord> {
  const doc = await payload.create({
    collection: 'media',
    data: {
      alt: input.alt ?? '',
      caption: input.caption ?? '',
      credit: input.credit ?? '',
      source: input.source,
      sourceUrl: input.sourceUrl ?? '',
      author: input.author ?? '',
      authorUsername: input.authorUsername ?? '',
      authorUrl: input.authorUrl ?? '',
      license: input.license ?? '',
      providerId: input.providerId ?? '',
      originalName: input.originalName ?? input.filename,
    },
    file: {
      data: input.buffer,
      mimetype: input.mimetype,
      name: input.filename,
      size: input.buffer.length,
    },
    overrideAccess: true,
  })
  return serializeMedia(doc as unknown as Record<string, unknown>)
}

export function mediaToMarkdown(media: MediaRecord): string {
  return buildMarkdownFigure({
    url: media.url,
    alt: media.alt,
    caption: media.caption,
    credit: media.credit || media.author,
  })
}
