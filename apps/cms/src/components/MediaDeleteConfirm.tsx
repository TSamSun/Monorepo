'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { MediaDialogShell } from './MediaDialogShell'

/**
 * 删除前引用检查确认弹窗（FEAT-005 T-003 / AC-001 删除引用检查）。
 *
 * - 打开时调用只读端点 `POST /api/media-tools/references`（`{ ids }`）检查所选素材在文章/作品中的引用位置；
 * - 默认只删除未被引用的素材（默认勾选）；被引用素材列出引用位置（文章/作品 + 文档链接 + 字段 + 片段），
 *   默认不可删除；需显式勾选「我已知悉删除会造成引用死链…」后才可选择并强制删除（Q-001）；
 * - 确认按钮显示将删除数量（`删除 N 个`），无选中项时禁用；取消/Esc/关闭不删除；
 * - 删除走标准 Payload REST `DELETE /api/media/:id`（单条循环），逐项展示成功/失败原因（401/403/404/400/500/网络），
 *   执行完成后回调 `onDeleted`（父组件刷新列表/计数/清选择/提示），弹窗保留结果摘要直至「完成」关闭；
 * - 引用检查为最佳努力（文本 URL / Lexical JSON 匹配，可能误报/漏报，见 details §5.2 / ADR-002）；
 *   服务端未加 beforeDelete 守卫（避免阻塞标准删除/批量清理），强制删除由本弹窗的显式确认承担。
 */

export interface DeleteTarget {
  id: string
  originalName: string
  filename: string
  url: string
}

export interface DeleteCompletedInfo {
  deletedIds: string[]
  deletedNames: string[]
  failed: number
}

interface MediaDeleteConfirmProps {
  targets: DeleteTarget[]
  /** Payload 配置的 API 根路径（通常为 `/api`） */
  apiBase: string
  /** 后台根路径（通常为 `/admin`），用于拼接引用文档编辑页链接 */
  adminBase: string
  /** 执行删除后立即回调（父组件借此清选择、刷新列表/计数与提示） */
  onDeleted?: (info: DeleteCompletedInfo) => void
  onClose: () => void
}

type RefCollection = 'posts' | 'products'
type RefField = 'coverUrl' | 'screenshots' | 'content' | 'contentMarkdown' | 'seo.ogImage'

interface ReferenceItem {
  collection: RefCollection
  docId: number | string
  title: string
  field: RefField
  snippet: string
}

interface ReferenceResult {
  id: number | string
  filename: string
  referenced: boolean
  refs: ReferenceItem[]
  missing?: boolean
}

type Phase = 'checking' | 'error' | 'ready' | 'done'
type ItemResultStatus = 'idle' | 'deleting' | 'deleted' | 'failed'
interface ItemResult {
  status: ItemResultStatus
  message?: string
}

const FIELD_LABELS: Record<RefField, string> = {
  coverUrl: '封面图 URL',
  contentMarkdown: 'Markdown 正文',
  content: '正文（Lexical）',
  screenshots: '作品截图',
  'seo.ogImage': 'OG 图片',
}

const COLLECTION_LABELS: Record<RefCollection, string> = {
  posts: '文章',
  products: '作品',
}

type ApiResult = { ok: true } | { ok: false; message: string }

async function fetchReferenceCheck(
  apiBase: string,
  ids: string[],
  signal?: AbortSignal,
): Promise<{ ok: true; results: ReferenceResult[] } | { ok: false; message: string }> {
  try {
    const response = await fetch(`${apiBase}/media-tools/references`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({ ids }),
      signal,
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
        message =
          response.status === 401
            ? '登录状态已失效，请重新登录后再试'
            : `引用检查失败（HTTP ${response.status}）`
      }
      return { ok: false, message }
    }
    const results =
      body && typeof body === 'object' && Array.isArray((body as { results?: unknown }).results)
        ? ((body as { results: ReferenceResult[] }).results ?? [])
        : []
    return { ok: true, results }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, message: '引用检查已取消' }
    }
    return { ok: false, message: '网络错误，引用检查失败，请重试' }
  }
}

async function deleteMediaById(apiBase: string, id: string): Promise<ApiResult> {
  try {
    const response = await fetch(`${apiBase}/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    })
    if (response.ok) return { ok: true }
    let body: unknown = null
    const text = await response.text()
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = null
      }
    }
    let serverMessage = ''
    if (body && typeof body === 'object') {
      const record = body as { error?: unknown; message?: unknown }
      if (typeof record.error === 'string' && record.error.trim()) serverMessage = record.error.trim()
      else if (typeof record.message === 'string' && record.message.trim()) {
        serverMessage = record.message.trim()
      }
    }
    let message: string
    if (response.status === 404) message = '素材不存在或已删除'
    else if (response.status === 401) message = '登录状态已失效，请重新登录后再试'
    else if (response.status === 403) message = serverMessage || '没有删除权限'
    else if (response.status === 400) message = serverMessage || '删除请求无效'
    else message = serverMessage || `删除失败（HTTP ${response.status}）`
    return { ok: false, message }
  } catch {
    return { ok: false, message: '网络错误，删除失败，请重试' }
  }
}

export const MediaDeleteConfirm: React.FC<MediaDeleteConfirmProps> = ({
  targets,
  apiBase,
  adminBase,
  onDeleted,
  onClose,
}) => {
  const [phase, setPhase] = useState<Phase>('checking')
  const [checkError, setCheckError] = useState<string | null>(null)
  const [references, setReferences] = useState<Record<string, ReferenceResult>>({})
  const [selection, setSelection] = useState<Record<string, boolean>>({})
  const [forceAck, setForceAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [itemResults, setItemResults] = useState<Record<string, ItemResult>>({})
  const [summary, setSummary] = useState<{ deleted: number; failed: number } | null>(null)
  const busyRef = useRef(false)
  const checkAbortRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)
  const targetIds = useMemo(() => targets.map((target) => target.id), [targets])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      checkAbortRef.current?.abort()
    }
  }, [])

  const runCheck = useCallback(async () => {
    checkAbortRef.current?.abort()
    const controller = new AbortController()
    checkAbortRef.current = controller
    setPhase('checking')
    setCheckError(null)
    setItemResults({})
    setSummary(null)
    const response = await fetchReferenceCheck(apiBase, targetIds, controller.signal)
    if (!mountedRef.current || controller.signal.aborted) return
    if (!response.ok) {
      setCheckError(response.message)
      setPhase('error')
      return
    }
    const map: Record<string, ReferenceResult> = {}
    for (const result of response.results) map[String(result.id)] = result
    const initialSelection: Record<string, boolean> = {}
    for (const id of targetIds) {
      initialSelection[id] = !(map[id]?.referenced ?? false)
    }
    setReferences(map)
    setSelection(initialSelection)
    setForceAck(false)
    setPhase('ready')
  }, [apiBase, targetIds])

  useEffect(() => {
    void runCheck()
  }, [runCheck])

  const isReferenced = useCallback(
    (id: string) => Boolean(references[id]?.referenced),
    [references],
  )

  const referencedTargets = useMemo(
    () => targets.filter((target) => isReferenced(target.id)),
    [isReferenced, targets],
  )
  const cleanTargets = useMemo(
    () => targets.filter((target) => !isReferenced(target.id)),
    [isReferenced, targets],
  )
  const selectedIds = useMemo(
    () => targets.filter((target) => selection[target.id]).map((target) => target.id),
    [selection, targets],
  )
  const selectedReferencedCount = useMemo(
    () => targets.filter((target) => selection[target.id] && isReferenced(target.id)).length,
    [isReferenced, selection, targets],
  )

  const setPick = useCallback(
    (id: string, checked: boolean) => {
      if (busyRef.current || phase === 'done') return
      // 被引用素材必须先勾选强制确认（forceAck）后才允许选择
      if (isReferenced(id) && !forceAck) return
      setSelection((prev) => ({ ...prev, [id]: checked }))
    },
    [forceAck, isReferenced, phase],
  )

  const toggleForceAck = useCallback(
    (checked: boolean) => {
      if (busyRef.current || phase === 'done') return
      setForceAck(checked)
      setSelection((prev) => {
        const next = { ...prev }
        for (const target of referencedTargets) next[target.id] = checked
        return next
      })
    },
    [phase, referencedTargets],
  )

  const execute = useCallback(async () => {
    if (busyRef.current) return
    const toDelete = targets.filter((target) => selection[target.id])
    if (toDelete.length === 0) return
    busyRef.current = true
    setBusy(true)
    setItemResults((prev) => {
      const next = { ...prev }
      for (const target of toDelete) next[target.id] = { status: 'deleting' }
      return next
    })
    const deletedIds: string[] = []
    const deletedNames: string[] = []
    let failed = 0
    for (const target of toDelete) {
      const result = await deleteMediaById(apiBase, target.id)
      if (result.ok) {
        deletedIds.push(target.id)
        deletedNames.push(target.originalName)
        if (mountedRef.current) {
          setItemResults((prev) => ({
            ...prev,
            [target.id]: { status: 'deleted', message: '已删除' },
          }))
        }
      } else {
        failed += 1
        if (mountedRef.current) {
          setItemResults((prev) => ({
            ...prev,
            [target.id]: { status: 'failed', message: result.message },
          }))
        }
      }
    }
    busyRef.current = false
    if (!mountedRef.current) return
    setBusy(false)
    setSummary({ deleted: deletedIds.length, failed })
    setPhase('done')
    onDeleted?.({ deletedIds, deletedNames, failed })
  }, [apiBase, onDeleted, selection, targets])

  const handleClose = useCallback(() => {
    if (busyRef.current) return
    onClose()
  }, [onClose])

  const footer = (() => {
    if (phase === 'checking') {
      return (
        <>
          <span className="media-dialog__footer-spacer" />
          <button
            type="button"
            className="media-workbench__btn media-workbench__btn--secondary"
            onClick={handleClose}
            data-delete-cancel="true"
          >
            取消
          </button>
        </>
      )
    }
    if (phase === 'error') {
      return (
        <>
          <span className="media-dialog__footer-spacer" />
          <button
            type="button"
            className="media-workbench__btn media-workbench__btn--secondary"
            onClick={handleClose}
            data-delete-cancel="true"
          >
            取消
          </button>
          <button
            type="button"
            className="media-workbench__btn media-workbench__btn--primary"
            onClick={() => void runCheck()}
            data-delete-retry="true"
          >
            重试检查
          </button>
        </>
      )
    }
    if (phase === 'done') {
      return (
        <>
          <span className="media-dialog__footer-spacer" />
          <button
            type="button"
            className="media-workbench__btn media-workbench__btn--primary"
            onClick={handleClose}
            data-delete-done="true"
          >
            完成
          </button>
        </>
      )
    }
    return (
      <>
        <span className="media-dialog__footer-spacer" />
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--secondary"
          onClick={handleClose}
          disabled={busy}
          data-delete-cancel="true"
        >
          取消
        </button>
        <button
          type="button"
          className="media-workbench__btn media-workbench__btn--danger"
          onClick={() => void execute()}
          disabled={busy || selectedIds.length === 0}
          data-delete-confirm="true"
        >
          {busy ? '删除中…' : `删除 ${selectedIds.length} 个`}
        </button>
      </>
    )
  })()

  const renderRefs = (id: string) => {
    const refs = references[id]?.refs ?? []
    if (refs.length === 0) return null
    return (
      <ul className="media-delete__refs" aria-label="引用位置">
        {refs.map((ref, index) => (
          <li
            key={`${ref.collection}-${String(ref.docId)}-${ref.field}-${index}`}
            className="media-delete__ref"
            data-ref-collection={ref.collection}
            data-ref-field={ref.field}
          >
            <span className="media-delete__ref-kind">{COLLECTION_LABELS[ref.collection] ?? ref.collection}</span>
            <a
              className="media-delete__ref-link"
              href={`${adminBase}/collections/${ref.collection}/${encodeURIComponent(String(ref.docId))}`}
            >
              {ref.title}
            </a>
            <span className="media-delete__ref-field">{FIELD_LABELS[ref.field] ?? ref.field}</span>
            {ref.snippet ? (
              <span className="media-delete__ref-snippet" title={ref.snippet}>
                {ref.snippet}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    )
  }

  const renderItem = (target: DeleteTarget, referenced: boolean) => {
    const result = itemResults[target.id]
    const locked = busy || phase === 'done'
    const pickDisabled = locked || (referenced && !forceAck)
    const pickChecked = Boolean(selection[target.id])
    const resultStatus =
      result?.status === 'deleted' || result?.status === 'failed' ? result.status : undefined
    return (
      <li
        key={target.id}
        className={`media-delete__item${referenced ? ' is-referenced' : ' is-clean'}${
          resultStatus ? ` is-${resultStatus}` : ''
        }`}
        data-delete-item={target.id}
        data-referenced={referenced ? 'true' : 'false'}
        data-delete-result={resultStatus}
      >
        <div className="media-delete__item-head">
          <input
            type="checkbox"
            className="media-delete__pick"
            data-delete-pick={target.id}
            aria-label={`${referenced ? '强制删除' : '删除'}素材 ${target.originalName}`}
            checked={pickChecked}
            disabled={pickDisabled}
            onChange={(event) => setPick(target.id, event.target.checked)}
          />
          <div className="media-delete__item-main">
            <strong className="media-delete__name" title={target.originalName}>
              {target.originalName}
            </strong>
            {target.filename && target.filename !== target.originalName ? (
              <span className="media-delete__filename" title={target.filename}>
                {target.filename}
              </span>
            ) : null}
          </div>
          {referenced ? (
            <span className="media-delete__tag">被引用</span>
          ) : (
            <span className="media-delete__tag is-clean">未引用</span>
          )}
        </div>
        {referenced ? renderRefs(target.id) : null}
        {result?.message ? (
          <p
            className={`media-delete__result${
              result.status === 'deleted'
                ? ' is-success'
                : result.status === 'failed'
                  ? ' is-error'
                  : ''
            }`}
            role={result.status === 'failed' ? 'alert' : 'status'}
          >
            {result.status === 'failed' ? `删除失败：${result.message}` : result.message}
          </p>
        ) : null}
      </li>
    )
  }

  const referencedCount = referencedTargets.length
  const cleanCount = cleanTargets.length

  return (
    <MediaDialogShell
      ariaLabel="删除前引用检查"
      title="删除前引用检查"
      subtitle={`共 ${targets.length} 个素材；默认只删除未被内容引用的素材，被引用素材需明确确认后才能强制删除。`}
      className="media-dialog--delete"
      onClose={handleClose}
      closeDisabled={busy}
      footer={footer}
    >
      {phase === 'checking' ? (
        <div className="media-delete__loading" role="status" aria-live="polite">
          <span className="media-delete__spinner" aria-hidden="true" />
          <span>正在检查所选素材的引用关系…</span>
        </div>
      ) : null}

      {phase === 'error' ? (
        <div className="media-delete__error" role="alert">
          <span>{checkError || '引用检查失败，请重试'}</span>
        </div>
      ) : null}

      {phase === 'ready' || phase === 'done' ? (
        <>
          <p className="media-delete__summary" data-delete-summary="true">
            共选择 <strong>{targets.length}</strong> 个素材：其中 <strong>{referencedCount}</strong>{' '}
            个被内容引用，<strong>{cleanCount}</strong> 个未被引用。
          </p>

          {referencedCount > 0 ? (
            <div className="media-delete__warning" role="note">
              被引用的素材直接删除会造成前台死链。建议先前往引用位置更换或移除引用，再回来删除；或在下方明确确认后强制删除。
            </div>
          ) : null}

          {cleanCount > 0 ? (
            <section className="media-delete__group" aria-label="未被引用的素材">
              <h3 className="media-delete__group-title">未被引用（{cleanCount}）— 默认删除</h3>
              <ul className="media-delete__list">{cleanTargets.map((target) => renderItem(target, false))}</ul>
            </section>
          ) : null}

          {referencedCount > 0 ? (
            <section className="media-delete__group" aria-label="被内容引用的素材">
              <h3 className="media-delete__group-title">被内容引用（{referencedCount}）— 默认不删除</h3>
              <ul className="media-delete__list">
                {referencedTargets.map((target) => renderItem(target, true))}
              </ul>
              <label className="media-delete__force">
                <input
                  type="checkbox"
                  data-force-toggle="true"
                  checked={forceAck}
                  disabled={busy || phase === 'done'}
                  onChange={(event) => toggleForceAck(event.target.checked)}
                />
                <span>
                  我已知悉删除会造成引用死链，仍要强制删除被引用的 {referencedCount} 个素材
                </span>
              </label>
            </section>
          ) : null}

          {phase === 'done' && summary ? (
            <p
              className={`media-delete__result-summary${summary.failed > 0 ? ' has-failure' : ''}`}
              data-delete-result-summary="true"
              role="status"
              aria-live="polite"
            >
              已删除 {summary.deleted} 个，失败 {summary.failed} 个
              {selectedReferencedCount > 0 ? '（含强制删除的被引用素材）' : ''}
            </p>
          ) : null}
        </>
      ) : null}
    </MediaDialogShell>
  )
}
