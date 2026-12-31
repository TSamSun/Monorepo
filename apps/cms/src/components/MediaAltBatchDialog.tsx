'use client'

import React, { useCallback, useMemo, useRef, useState } from 'react'

import { MediaDialogShell } from './MediaDialogShell'

/**
 * 缺 alt 批量补全弹窗（FEAT-005 T-002 / AC-001 缺 alt 批量补全治理）。
 *
 * - 基本路径为人工逐条填写：列出待补全素材（缩略图 + 文件名 + alt 输入框），支持逐条「保存」与
 *   「应用全部有效项（N）」；**空值/空白不保存**，alt 仍为非必填（不强制、不阻断关闭）。
 * - 保存复用既有 `PATCH /api/media-tools/media`（`{ id, alt }`，需登录，返回 `{ media }`，与 MediaPicker 元数据编辑同一路径）；
 *   成功后通过 `onSaved` 通知父组件刷新列表/计数/治理条，失败逐条提示服务端错误或网络错误。
 * - AI 建议：现有 `lib/ai-text` 仅支持文章元数据/配图文本生成，不含图片视觉理解；方案未列新端点，
 *   故本期不提供 AI 自动建议（也不做假数据），弹窗内给出明确说明并保持人工填写可用。
 */

export interface AltBatchTarget {
  id: string
  originalName: string
  filename: string
  url: string
  source: string
  sourceLabel: string
}

export interface AltBatchSummary {
  saved: number
  failed: number
}

interface MediaAltBatchDialogProps {
  items: AltBatchTarget[]
  /** Payload 配置的 API 根路径（通常为 `/api`） */
  apiBase: string
  /** 单条保存成功后回调（父组件借此刷新工作台列表与计数） */
  onSaved?: (info: { id: string; alt: string }) => void
  onClose: (summary: AltBatchSummary) => void
}

type EntryStatus = 'idle' | 'saving' | 'saved' | 'error'

interface AltEntry extends AltBatchTarget {
  value: string
  status: EntryStatus
  message?: string
  savedValue?: string
}

const ALT_MAX_LENGTH = 500

type PatchResult = { ok: true } | { ok: false; message: string }

async function patchMediaAlt(apiBase: string, id: string, alt: string): Promise<PatchResult> {
  try {
    const response = await fetch(`${apiBase}/media-tools/media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id, alt }),
    })
    const text = await response.text()
    let body: unknown = null
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = null
      }
    }
    if (!response.ok) {
      let message = ''
      if (body && typeof body === 'object') {
        const record = body as { error?: unknown; message?: unknown }
        if (typeof record.error === 'string' && record.error.trim()) message = record.error.trim()
        else if (typeof record.message === 'string' && record.message.trim()) {
          message = record.message.trim()
        }
      }
      if (!message) {
        if (response.status === 401) message = '登录状态已失效，请重新登录后再试'
        else message = `保存失败（HTTP ${response.status}）`
      }
      return { ok: false, message }
    }
    return { ok: true }
  } catch {
    return { ok: false, message: '网络错误，保存失败，请重试' }
  }
}

export const MediaAltBatchDialog: React.FC<MediaAltBatchDialogProps> = ({
  items,
  apiBase,
  onSaved,
  onClose,
}) => {
  const [entries, setEntries] = useState<AltEntry[]>(() =>
    items.map((item) => ({ ...item, value: '', status: 'idle' })),
  )
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const firstInputRef = useRef<HTMLInputElement | null>(null)

  const savedCount = useMemo(
    () => entries.filter((entry) => entry.status === 'saved').length,
    [entries],
  )
  const failedCount = useMemo(
    () => entries.filter((entry) => entry.status === 'error').length,
    [entries],
  )
  const effectiveEntries = useMemo(
    () =>
      entries.filter((entry) => {
        const value = entry.value.trim()
        if (!value) return false
        return !(entry.status === 'saved' && entry.savedValue === value)
      }),
    [entries],
  )
  const effectiveCount = effectiveEntries.length

  const setEntryPatch = useCallback((id: string, patch: Partial<AltEntry>) => {
    setEntries((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)))
  }, [])

  const saveOne = useCallback(
    async (id: string, value: string): Promise<boolean> => {
      const trimmed = value.trim()
      if (!trimmed) return false
      setEntryPatch(id, { status: 'saving', message: undefined })
      const result = await patchMediaAlt(apiBase, id, trimmed)
      if (result.ok) {
        setEntryPatch(id, {
          status: 'saved',
          savedValue: trimmed,
          value: trimmed,
          message: '已保存',
        })
        onSaved?.({ id, alt: trimmed })
        return true
      }
      setEntryPatch(id, { status: 'error', message: result.message })
      return false
    },
    [apiBase, onSaved, setEntryPatch],
  )

  const saveEntry = useCallback(
    async (entry: AltEntry) => {
      if (busyRef.current) return
      const value = entry.value.trim()
      if (!value) return
      if (entry.status === 'saved' && entry.savedValue === value) return
      busyRef.current = true
      setBusy(true)
      try {
        await saveOne(entry.id, value)
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [saveOne],
  )

  const applyAll = useCallback(async () => {
    if (busyRef.current) return
    const queue = effectiveEntries
      .map((entry) => ({ id: entry.id, value: entry.value.trim() }))
      .filter((item) => item.value.length > 0)
    if (queue.length === 0) return
    busyRef.current = true
    setBusy(true)
    try {
      for (const item of queue) {
        await saveOne(item.id, item.value)
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [effectiveEntries, saveOne])

  const handleClose = useCallback(() => {
    if (busyRef.current) return
    onClose({ saved: savedCount, failed: failedCount })
  }, [failedCount, onClose, savedCount])

  const footer = (
    <>
      <span className="media-dialog__footer-spacer" />
      <button
        type="button"
        className="media-workbench__btn media-workbench__btn--secondary"
        onClick={handleClose}
        disabled={busy}
        data-alt-close="true"
      >
        关闭
      </button>
      <button
        type="button"
        className="media-workbench__btn media-workbench__btn--primary"
        onClick={() => void applyAll()}
        disabled={busy || effectiveCount === 0}
        data-alt-apply-all="true"
      >
        应用全部有效项（{effectiveCount}）
      </button>
    </>
  )

  return (
    <MediaDialogShell
      ariaLabel="批量补全 alt"
      title="批量补全 alt"
      subtitle={`本次处理 ${items.length} 个缺 alt 素材；填写结果需人工确认后保存，留空的条目不会保存。`}
      className="media-dialog--alt"
      onClose={handleClose}
      closeDisabled={busy}
      initialFocusRef={firstInputRef}
      footer={footer}
    >
      <p className="media-dialog__hint" data-alt-ai-note="true">
        暂未接入 AI 图片描述能力（现有 AI 文本能力不提供图片视觉理解，本期不新增端点），无法自动生成建议；请人工填写。alt
        仍为非必填项（留空不会保存，也不会阻断其他操作）。
      </p>

      <ul className="media-alt__list" aria-label="待补全 alt 的素材列表">
        {entries.map((entry, index) => {
          const trimmed = entry.value.trim()
          const alreadySaved = entry.status === 'saved' && entry.savedValue === trimmed
          const canSave = !busy && trimmed.length > 0 && !alreadySaved
          const inputId = `media-alt-input-${entry.id}`
          return (
            <li
              key={entry.id}
              className={`media-alt__item is-${entry.status}`}
              data-alt-id={entry.id}
            >
              <span className="media-alt__thumb">
                {entry.url ? (
                  <img src={entry.url} alt="" loading="lazy" decoding="async" />
                ) : null}
              </span>
              <div className="media-alt__main">
                <div className="media-alt__meta">
                  <strong className="media-alt__name" title={entry.originalName}>
                    {entry.originalName}
                  </strong>
                  <span className={`media-badge is-${entry.source}`} data-source={entry.source}>
                    {entry.sourceLabel}
                  </span>
                  {entry.filename && entry.filename !== entry.originalName ? (
                    <span className="media-alt__filename" title={entry.filename}>
                      {entry.filename}
                    </span>
                  ) : null}
                </div>
                <div className="media-alt__field">
                  <label className="media-alt__label" htmlFor={inputId}>
                    替代文本（alt）
                  </label>
                  <input
                    ref={index === 0 ? firstInputRef : undefined}
                    id={inputId}
                    type="text"
                    className="media-alt__input"
                    value={entry.value}
                    maxLength={ALT_MAX_LENGTH}
                    placeholder="用一句话描述图片内容（留空不保存）"
                    aria-label={`为 ${entry.originalName} 填写 alt`}
                    disabled={busy}
                    onChange={(event) => {
                      const nextValue = event.target.value
                      setEntries((prev) =>
                        prev.map((item) =>
                          item.id === entry.id
                            ? {
                                ...item,
                                value: nextValue,
                                status: item.status === 'error' ? 'idle' : item.status,
                                message: item.status === 'error' ? undefined : item.message,
                              }
                            : item,
                        ),
                      )
                    }}
                    data-alt-input={entry.id}
                  />
                  <button
                    type="button"
                    className="media-workbench__btn media-workbench__btn--secondary media-alt__save"
                    onClick={() => void saveEntry(entry)}
                    disabled={!canSave}
                    data-alt-save={entry.id}
                  >
                    {entry.status === 'saving' ? '保存中…' : '保存'}
                  </button>
                </div>
                {entry.message ? (
                  <p
                    className={`media-alt__status${
                      entry.status === 'saved'
                        ? ' is-success'
                        : entry.status === 'error'
                          ? ' is-error'
                          : ''
                    }`}
                    role={entry.status === 'error' ? 'alert' : 'status'}
                  >
                    {entry.message}
                  </p>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </MediaDialogShell>
  )
}
