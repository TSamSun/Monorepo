'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'

import { MediaDialogShell } from './MediaDialogShell'

/**
 * 媒体批量上传弹窗（FEAT-005 T-002 / AC-001 批量上传）。
 *
 * - 循环复用既有 `POST /api/media-tools/upload`（multipart 字段 `file`），**不开启** Payload 原生 `bulkUpload`；
 *   服务端校验（栅格 MIME、15MB 上限、文件名随机化）与单条上传完全一致，失败项不写入媒体库。
 * - 逐文件串行上传：排队 → 上传中（真实上传进度，XHR upload.onprogress）→ 已上传 / 失败（展示服务端 400/413 文案）；
 *   单文件失败不阻断其余文件；可取消上传或关闭弹窗（关闭会中止当前请求并取消剩余项）。
 * - 完成后给出总结果摘要，父组件据此刷新媒体列表/筛选计数并提供「去补全缺失的 alt」入口（进入治理视图）。
 */

export interface BulkUploadCompletedItem {
  id: string
  originalName: string
  filename: string
}

export interface BulkUploadResult {
  uploaded: number
  failed: number
  cancelled: number
  items: BulkUploadCompletedItem[]
}

interface MediaBulkUploadDialogProps {
  /** Payload 配置的 API 根路径（通常为 `/api`） */
  apiBase: string
  onClose: () => void
  /** 全部文件处理结束后回调（含成功/失败/取消数量） */
  onComplete?: (result: BulkUploadResult) => void
  /** 请求父组件刷新列表与计数（有成功上传时调用） */
  onRequestRefresh?: () => void
  /** 「去补全缺失的 alt」：父组件负责关闭弹窗并进入缺 alt 治理视图 */
  onGoGovernance?: () => void
}

type UploadStatus = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled'

interface UploadEntry {
  key: string
  name: string
  size: number
  file: File
  status: UploadStatus
  progress: number
  message?: string
  filename?: string
}

interface UploadHttpResult {
  ok: boolean
  status: number
  body: unknown
}

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '0 B'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function uploadErrorMessage(body: unknown, status: number): string {
  let message = ''
  if (body && typeof body === 'object') {
    const record = body as { error?: unknown; message?: unknown }
    if (typeof record.error === 'string' && record.error.trim()) message = record.error.trim()
    else if (typeof record.message === 'string' && record.message.trim()) {
      message = record.message.trim()
    }
  }
  if (!message) {
    if (status === 413) message = '文件超过大小限制'
    else if (status === 401) message = '登录状态已失效，请重新登录后再试'
    else message = `上传失败（HTTP ${status}）`
    return message
  }
  return `${message}（HTTP ${status}）`
}

/**
 * 以 XHR 上传单个文件（multipart `file` 字段），支持真实上传进度与中止。
 * 与既有 MediaPicker 的 `fetch('/api/media-tools/upload')` 使用同一端点与同源 Cookie 认证。
 */
function uploadFileWithProgress(
  file: File,
  apiBase: string,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<UploadHttpResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const form = new FormData()
    form.append('file', file)

    const cleanup = () => signal.removeEventListener('abort', handleAbort)
    const handleAbort = () => {
      try {
        xhr.abort()
      } catch {
        // 忽略中止异常
      }
    }
    signal.addEventListener('abort', handleAbort, { once: true })

    xhr.open('POST', `${apiBase}/media-tools/upload`)
    xhr.withCredentials = true
    xhr.responseType = 'text'
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    }
    xhr.onload = () => {
      cleanup()
      const text = typeof xhr.responseText === 'string' ? xhr.responseText : ''
      let body: unknown = null
      if (text) {
        try {
          body = JSON.parse(text)
        } catch {
          body = null
        }
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, body })
    }
    xhr.onerror = () => {
      cleanup()
      reject(new Error('网络错误，无法连接服务器'))
    }
    xhr.ontimeout = () => {
      cleanup()
      reject(new Error('上传超时，请重试'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    xhr.send(form)
  })
}

function extractMedia(body: unknown): BulkUploadCompletedItem | null {
  if (!body || typeof body !== 'object') return null
  const media = (body as { media?: unknown }).media
  if (!media || typeof media !== 'object') return null
  const record = media as Record<string, unknown>
  const id = record.id
  if (typeof id !== 'number' && typeof id !== 'string') return null
  return {
    id: String(id),
    originalName: typeof record.originalName === 'string' ? record.originalName : '',
    filename: typeof record.filename === 'string' ? record.filename : '',
  }
}

export const MediaBulkUploadDialog: React.FC<MediaBulkUploadDialogProps> = ({
  apiBase,
  onClose,
  onComplete,
  onRequestRefresh,
  onGoGovernance,
}) => {
  const [entries, setEntries] = useState<UploadEntry[]>([])
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [result, setResult] = useState<BulkUploadResult | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pickButtonRef = useRef<HTMLButtonElement | null>(null)
  const keyCounterRef = useRef(0)
  const mountedRef = useRef(true)
  const cancelRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      // 弹窗关闭/卸载时取消剩余项并中止在途请求
      cancelRef.current = true
      abortRef.current?.abort()
    }
  }, [])

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files)
    if (list.length === 0) return
    setFinished(false)
    setEntries((prev) => {
      // 仅对仍在排队/上传中的同名同大小文件去重，已结束的允许重新加入
      const active = new Set(
        prev.filter((e) => e.status === 'queued' || e.status === 'uploading').map((e) => `${e.name}:${e.size}`),
      )
      const next = [...prev]
      for (const file of list) {
        const signature = `${file.name}:${file.size}`
        if (active.has(signature)) continue
        active.add(signature)
        keyCounterRef.current += 1
        next.push({
          key: `upload-${keyCounterRef.current}`,
          name: file.name || '未命名文件',
          size: file.size,
          file,
          status: 'queued',
          progress: 0,
        })
      }
      return next
    })
  }, [])

  const removeEntry = useCallback((key: string) => {
    setEntries((prev) => prev.filter((entry) => entry.key !== key || entry.status === 'done'))
  }, [])

  const retryFailed = useCallback(() => {
    setFinished(false)
    setEntries((prev) =>
      prev.map((entry) =>
        entry.status === 'error' || entry.status === 'cancelled'
          ? { ...entry, status: 'queued', progress: 0, message: undefined }
          : entry,
      ),
    )
  }, [])

  const updateEntry = useCallback((key: string, patch: Partial<UploadEntry>) => {
    if (!mountedRef.current) return
    setEntries((prev) => prev.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)))
  }, [])

  const cancelUpload = useCallback(() => {
    cancelRef.current = true
    abortRef.current?.abort()
  }, [])

  const handleClose = useCallback(() => {
    if (running) {
      // 关闭弹窗等同取消：中止在途请求，剩余项不再上传
      cancelRef.current = true
      abortRef.current?.abort()
    }
    onClose()
  }, [onClose, running])

  const startUpload = useCallback(async () => {
    if (running) return
    const queue = entries.filter((entry) => entry.status === 'queued')
    if (queue.length === 0) return

    cancelRef.current = false
    setFinished(false)
    setResult(null)
    setRunning(true)

    let uploaded = 0
    let failed = 0
    let cancelled = 0
    const completedItems: BulkUploadCompletedItem[] = []

    for (const queued of queue) {
      const key = queued.key
      if (cancelRef.current) {
        cancelled += 1
        updateEntry(key, { status: 'cancelled', progress: 0, message: '已取消上传' })
        continue
      }
      updateEntry(key, { status: 'uploading', progress: 0, message: undefined })
      const controller = new AbortController()
      abortRef.current = controller
      try {
        const response = await uploadFileWithProgress(
          queued.file,
          apiBase,
          (percent) => {
            updateEntry(key, { progress: percent })
          },
          controller.signal,
        )
        if (!response.ok) {
          failed += 1
          updateEntry(key, {
            status: 'error',
            progress: 0,
            message: uploadErrorMessage(response.body, response.status),
          })
          continue
        }
        const media = extractMedia(response.body)
        uploaded += 1
        if (media) {
          completedItems.push({
            id: media.id,
            originalName: media.originalName || queued.name,
            filename: media.filename,
          })
        }
        updateEntry(key, {
          status: 'done',
          progress: 100,
          filename: media?.filename,
          message: media?.filename ? `存储文件名：${media.filename}` : '已上传',
        })
      } catch (error) {
        const aborted = error instanceof DOMException && error.name === 'AbortError'
        if (aborted && cancelRef.current) {
          cancelled += 1
          updateEntry(key, { status: 'cancelled', progress: 0, message: '已取消上传' })
        } else {
          failed += 1
          updateEntry(key, {
            status: 'error',
            progress: 0,
            message: error instanceof Error ? error.message : '上传失败',
          })
        }
      } finally {
        abortRef.current = null
      }
    }

    const finalResult: BulkUploadResult = {
      uploaded,
      failed,
      cancelled,
      items: completedItems,
    }
    if (mountedRef.current) {
      setRunning(false)
      setFinished(true)
      setResult(finalResult)
    }
    onComplete?.(finalResult)
    if (uploaded > 0) onRequestRefresh?.()
  }, [apiBase, entries, onComplete, onRequestRefresh, running, updateEntry])

  const queuedCount = entries.filter((entry) => entry.status === 'queued').length
  const failedRetryable = entries.some(
    (entry) => entry.status === 'error' || entry.status === 'cancelled',
  )
  const summaryText = result
    ? `上传完成：成功 ${result.uploaded} 个，失败 ${result.failed} 个${
        result.cancelled > 0 ? `，已取消 ${result.cancelled} 个` : ''
      }`
    : ''

  const footer = (
    <>
      <span className="media-dialog__footer-spacer" />
      <button
        type="button"
        className="media-workbench__btn media-workbench__btn--secondary"
        onClick={handleClose}
        data-upload-close="true"
      >
        关闭
      </button>
      {running ? (
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--secondary"
          onClick={cancelUpload}
          data-upload-cancel="true"
        >
          取消上传
        </button>
      ) : null}
      {!running && failedRetryable ? (
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--secondary"
          onClick={retryFailed}
          data-upload-retry="true"
        >
          重试未完成项
        </button>
      ) : null}
      {!running && queuedCount > 0 ? (
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--primary"
          onClick={() => void startUpload()}
          data-upload-start="true"
        >
          开始上传（{queuedCount} 个）
        </button>
      ) : null}
      {!running && finished && (result?.uploaded ?? 0) > 0 ? (
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--primary"
          onClick={() => {
            onClose()
            onGoGovernance?.()
          }}
          data-upload-govern="true"
        >
          去补全缺失的 alt
        </button>
      ) : null}
    </>
  )

  return (
    <MediaDialogShell
      ariaLabel="批量上传素材"
      title="批量上传素材"
      subtitle="逐个调用既有上传端点（POST /api/media-tools/upload）；单个文件失败不会影响其他文件。"
      onClose={handleClose}
      closeDisabled={false}
      initialFocusRef={pickButtonRef}
      footer={footer}
    >
      <div
        className="media-upload__dropzone"
        data-upload-dropzone="true"
        onDragOver={(event) => {
          event.preventDefault()
        }}
        onDrop={(event) => {
          event.preventDefault()
          if (running) return
          if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files)
        }}
      >
        <p>
          <strong>将图片拖到此处</strong>，或点击下方按钮选择文件（可同时选择多个）
        </p>
        <p className="media-dialog__hint">
          仅接受栅格图片（JPEG / PNG / WebP / GIF / AVIF），单文件 ≤ 15MB，文件名随机化存储；服务端校验结果会逐条展示。
        </p>
        <button
          type="button"
          ref={pickButtonRef}
          className="media-workbench__btn media-workbench__btn--primary"
          onClick={() => fileInputRef.current?.click()}
          disabled={running}
          data-upload-pick="true"
        >
          选择图片文件
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          style={{ display: 'none' }}
          onChange={(event) => {
            if (event.target.files?.length) addFiles(event.target.files)
            event.target.value = ''
          }}
          data-upload-input="true"
        />
      </div>

      {result ? (
        <div className="media-upload__summary" role="status" aria-live="polite" data-upload-summary="true">
          {summaryText}
        </div>
      ) : null}

      {entries.length > 0 ? (
        <ul className="media-upload__list" aria-live="polite" aria-label="待上传文件列表">
          {entries.map((entry) => {
            const showProgress = entry.status === 'uploading' || entry.status === 'done'
            const percent = entry.status === 'done' ? 100 : entry.progress
            const canRemove = !running && entry.status !== 'done'
            return (
              <li
                key={entry.key}
                className={`media-upload__item is-${entry.status}`}
                data-upload-item={entry.name}
                data-upload-status={entry.status}
              >
                <div className="media-upload__row">
                  <strong className="media-upload__name">{entry.name}</strong>
                  <span className="media-upload__size">{formatBytes(entry.size)}</span>
                  <span className="media-upload__state">
                    {entry.status === 'queued' ? (
                      <span className="media-upload__status">排队中</span>
                    ) : null}
                    {entry.status === 'uploading' ? (
                      <span className="media-upload__status">上传中 {percent}%</span>
                    ) : null}
                    {entry.status === 'done' ? (
                      <span className="media-upload__status is-success">已上传</span>
                    ) : null}
                    {entry.status === 'error' ? (
                      <span className="media-upload__status is-error">失败</span>
                    ) : null}
                    {entry.status === 'cancelled' ? (
                      <span className="media-upload__status">已取消</span>
                    ) : null}
                    {canRemove ? (
                      <button
                        type="button"
                        className="media-workbench__btn media-workbench__btn--secondary media-upload__remove"
                        onClick={() => removeEntry(entry.key)}
                        aria-label={`移除 ${entry.name}`}
                      >
                        移除
                      </button>
                    ) : null}
                  </span>
                </div>
                {showProgress ? (
                  <div
                    className="media-upload__progress"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-label={`${entry.name} 上传进度`}
                  >
                    <span className="media-upload__progress-bar" style={{ width: `${percent}%` }} />
                  </div>
                ) : null}
                {entry.message ? (
                  <p
                    className={`media-upload__msg${entry.status === 'error' ? ' is-error' : ''}`}
                    role={entry.status === 'error' ? 'alert' : undefined}
                  >
                    {entry.message}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="media-dialog__hint">尚未选择文件。可多选图片，上传完成前可取消或关闭弹窗。</p>
      )}
    </MediaDialogShell>
  )
}
