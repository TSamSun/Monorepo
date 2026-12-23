'use client'

import { useSyncExternalStore } from 'react'

import type { MediaItem } from '../components/media-types'

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
])

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|avif|bmp|svg)$/i

export interface EditorUploadState {
  active: number
  message: string | null
  error: string | null
}

const INITIAL_STATE: EditorUploadState = {
  active: 0,
  message: null,
  error: null,
}

let snapshot: EditorUploadState = INITIAL_STATE
const listeners = new Set<() => void>()

function emit(): void {
  snapshot = { ...snapshot }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): EditorUploadState {
  return snapshot
}

function getServerSnapshot(): EditorUploadState {
  return INITIAL_STATE
}

export function useEditorUploadState(): EditorUploadState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function beginEditorUpload(message = '正在上传图片…'): void {
  snapshot = {
    ...snapshot,
    active: snapshot.active + 1,
    message,
    error: null,
  }
  emit()
}

export function endEditorUpload(): void {
  const active = Math.max(0, snapshot.active - 1)
  snapshot = {
    ...snapshot,
    active,
    message: active > 0 ? snapshot.message : null,
  }
  emit()
}

export function reportEditorUploadError(error: string): void {
  snapshot = { ...snapshot, error }
  emit()
}

export function clearEditorUploadError(): void {
  if (!snapshot.error) return
  snapshot = { ...snapshot, error: null }
  emit()
}

function isImageFile(file: File): boolean {
  if (file.type) return file.type.startsWith('image/')
  return IMAGE_EXT_RE.test(file.name)
}

/**
 * 从剪贴板或拖放数据中提取图片文件。
 * 优先使用 files（真实文件列表），没有时再回退到 items。
 */
export function extractImageFiles(data: DataTransfer | null | undefined): File[] {
  if (!data) return []
  const files: File[] = []
  const seen = new Set<File>()
  const push = (file: File | null) => {
    if (!file || seen.has(file) || !isImageFile(file)) return
    seen.add(file)
    files.push(file)
  }
  if (data.files && data.files.length > 0) {
    for (const file of Array.from(data.files)) push(file)
  }
  if (files.length === 0 && data.items && data.items.length > 0) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file') continue
      push(item.getAsFile())
    }
  }
  return files
}

function readUploadError(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const record = body as { error?: unknown; code?: unknown }
    if (typeof record.error === 'string' && record.error.trim()) return record.error.trim()
  }
  return `图片上传失败（HTTP ${status}）`
}

/**
 * 将图片文件上传到现有媒体接口（生产走腾讯云 COS），返回已入库的媒体记录。
 * 只有拿到 media.id 与可用 URL 才视为成功，避免把 base64/blob 写进正文。
 */
export async function uploadEditorImage(file: File, alt: string): Promise<MediaItem> {
  const type = (file.type || '').toLowerCase()
  if (!ALLOWED_IMAGE_TYPES.has(type)) {
    throw new Error('仅支持 PNG、JPEG、WebP、GIF、AVIF 图片；请重新截图后再粘贴')
  }
  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1] || 'png'
  const fallbackName = `pasted-image-${Date.now()}.${ext}`
  const filename = file.name && file.name !== 'blob' ? file.name : fallbackName
  const form = new FormData()
  form.append('file', file, filename)
  if (alt.trim()) form.append('alt', alt.trim())

  let response: Response
  try {
    response = await fetch('/api/media-tools/upload', {
      method: 'POST',
      body: form,
      credentials: 'same-origin',
    })
  } catch {
    throw new Error('网络异常，图片上传失败，请稍后重试')
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // 非 JSON 响应在下方统一处理
  }
  if (!response.ok) {
    throw new Error(readUploadError(body, response.status))
  }
  const media = (body as { media?: MediaItem } | null)?.media
  if (!media || !media.url || media.id === '' || media.id === null || media.id === undefined) {
    throw new Error('上传响应缺少媒体信息，请重试')
  }
  return media
}
