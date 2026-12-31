'use client'

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useConfig, useListQuery } from '@payloadcms/ui'
import type { ListQuery, Where } from 'payload'

import { useModalFocusTrap } from './modal-focus'

/**
 * 列表保存视图 chips 条（FEAT-005 T-005 / AC-003 · 方案 A：enableQueryPresets + 自定义 chips UI）。
 *
 * 设计（见 docs/features/FEAT-005/03-design/details.md §1.3 / §3.2 / §5.8）：
 * - 存储复用原生隐藏集合 `payload-query-presets`（仅创建者可见/改/删，onlyMe 默认；GET/POST/PATCH/DELETE 走标准 REST）；
 * - 条件范围（Q-002）：状态 `_status`（全部/草稿/已发布）+ 搜索关键词（按集合 `useAsTitle`/`listSearchableFields` 的 `like` 条件写入 where，
 *   与 Payload 列表 search 语义一致；应用时还原为 `search` 参数，清空搜索即可恢复）；其他高级筛选不保存；
 * - 应用视图：`useListQuery().refineListData({ preset, where, search })`（不保存列/排序）。
 *   状态为「全部 + 有关键词」时附加 `{ id: { exists: true } }` 作为中性条件，避免 URL 未携带 where 时服务端用
 *   preset.where 覆盖生成归一化 where（清空搜索后旧关键词条件残留）；该条件对结果无过滤影响；
 * - 当前视图：URL 的 preset 与当前条件（状态+搜索）同时匹配已保存视图时高亮该视图，否则回到默认视图
 *   （手动切 tab/搜索 → 默认视图，保留视图本身）；
 * - 原生 `QueryPresetBar`（.query-preset-bar）由 custom.scss 在文章/作品列表作用域隐藏，仅保留自定义 chips 条；
 * - 弹窗（保存/重命名/删除确认）经 portal 挂 body，复用 `useModalFocusTrap`（焦点陷阱/Esc/归还焦点）；
 *   名称校验：必填、trim、≤20 字、同集合内不可同名（中文错误提示）；删除仅删除视图条件本身，不影响内容文档。
 */

type CollectionSlug = 'posts' | 'products' | (string & {})
type StatusKey = 'all' | 'draft' | 'published'

interface SavedView {
  id: string
  title: string
  status: StatusKey
  search: string
}

interface ParsedConditions {
  status: StatusKey
  search: string
}

interface Notice {
  tone: 'status' | 'alert'
  text: string
}

type ModalState =
  | { type: 'save' }
  | { type: 'rename'; view: SavedView }
  | { type: 'delete'; view: SavedView }

const STATUS_LABELS: Record<StatusKey, string> = {
  all: '全部',
  draft: '草稿',
  published: '已发布',
}

const MAX_NAME_LENGTH = 20

function readJsonSafe(response: Response): Promise<unknown> {
  return response
    .text()
    .then((text) => {
      if (!text) return null
      try {
        return JSON.parse(text) as unknown
      } catch {
        return null
      }
    })
    .catch(() => null)
}

function extractServerMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const record = body as { message?: unknown; error?: unknown; errors?: unknown }
    if (Array.isArray(record.errors) && record.errors.length > 0) {
      const first = record.errors[0] as { message?: unknown } | undefined
      if (first && typeof first.message === 'string' && first.message.trim()) {
        return first.message.trim()
      }
    }
    if (typeof record.error === 'string' && record.error.trim()) return record.error.trim()
    if (typeof record.message === 'string' && record.message.trim()) return record.message.trim()
  }
  return fallback
}

function httpErrorMessage(status: number, body: unknown, fallback: string): string {
  if (status === 401 || status === 403) return '登录状态已失效或无权操作保存视图，请重新登录后重试'
  if (status === 404) return '保存视图不存在或已被删除（HTTP 404）'
  const message = extractServerMessage(body, '')
  if (message) return `${fallback}：${message}`
  return `${fallback}（HTTP ${status}）`
}

/** 收集 where（简单或归一化 or/and 结构）中的 `_status` 与搜索 `like` 条件 */
export function parseSavedConditions(
  where: unknown,
  searchFields: string[],
  fallbackSearch = '',
): ParsedConditions {
  let status: StatusKey = 'all'
  let search = fallbackSearch
  const visit = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || Array.isArray(node) || depth > 12) return
    const record = node as Record<string, unknown>
    for (const key of ['and', 'or'] as const) {
      const children = record[key]
      if (Array.isArray(children)) {
        for (const child of children) visit(child, depth + 1)
      }
    }
    const statusClause = record._status
    if (statusClause && typeof statusClause === 'object' && !Array.isArray(statusClause)) {
      const equals = (statusClause as Record<string, unknown>).equals
      if (equals === 'draft' || equals === 'published') status = equals
    }
    for (const field of searchFields) {
      const clause = record[field]
      if (clause && typeof clause === 'object' && !Array.isArray(clause)) {
        const like = (clause as Record<string, unknown>).like
        if (typeof like === 'string' && like) search = like
      }
    }
  }
  visit(where, 0)
  return { status, search }
}

/** 构造要写入 preset.where 的条件（状态 + 搜索 like），空条件返回 undefined */
export function buildSavedWhere(
  status: StatusKey,
  search: string,
  searchFields: string[],
): Where | undefined {
  const clauses: Record<string, unknown>[] = []
  if (status !== 'all') clauses.push({ _status: { equals: status } })
  if (search) {
    clauses.push({ or: searchFields.map((field) => ({ [field]: { like: search } })) })
  }
  if (clauses.length === 0) return undefined
  if (clauses.length === 1) return clauses[0] as Where
  return { and: clauses } as Where
}

function isNormalizedWhere(where: unknown): boolean {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return false
  const record = where as Record<string, unknown>
  return Array.isArray(record.or) || Array.isArray(record.and)
}

function viewMeta(view: SavedView): string {
  const statusLabel = STATUS_LABELS[view.status]
  return view.search ? `${statusLabel} · 关键词「${view.search}」` : statusLabel
}

function collectionLabel(collectionSlug: CollectionSlug | undefined): string {
  if (collectionSlug === 'posts') return '文章'
  if (collectionSlug === 'products') return '作品'
  return collectionSlug || ''
}

export type SavedViewsBarProps = {
  /** beforeListTable clientProps 传入的集合 slug（useListQuery 上下文同样提供，作为回退） */
  collectionSlug?: CollectionSlug
}

export const SavedViewsBar: React.FC<SavedViewsBarProps> = ({ collectionSlug: slugFromProps }) => {
  const { query, refineListData, collectionSlug: slugFromContext } = useListQuery()
  const { config, getEntityConfig } = useConfig()
  const collectionSlug = slugFromProps || slugFromContext
  const apiBase = (config?.routes?.api || '/api').replace(/\/+$/, '')

  const searchFields = useMemo(() => {
    const collectionConfig = collectionSlug
      ? (getEntityConfig({ collectionSlug }) as
          | { admin?: { listSearchableFields?: unknown; useAsTitle?: unknown } }
          | null
          | undefined)
      : null
    const listSearchable = collectionConfig?.admin?.listSearchableFields
    if (Array.isArray(listSearchable) && listSearchable.length > 0) {
      const fields = listSearchable.filter((item): item is string => typeof item === 'string' && item.length > 0)
      if (fields.length > 0) return fields
    }
    const useAsTitle = collectionConfig?.admin?.useAsTitle
    if (typeof useAsTitle === 'string' && useAsTitle) return [useAsTitle]
    if (collectionSlug === 'products') return ['name']
    return ['title']
  }, [collectionSlug, getEntityConfig])

  const [views, setViews] = useState<SavedView[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const syncedPresetsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const loadViews = useCallback(
    async (signal?: AbortSignal): Promise<SavedView[] | null> => {
      if (!collectionSlug) return null
      try {
        const params = new URLSearchParams({
          limit: '100',
          depth: '0',
          sort: 'createdAt',
          'where[relatedCollection][equals]': collectionSlug,
        })
        const response = await fetch(`${apiBase}/payload-query-presets?${params.toString()}`, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal,
        })
        const body = await readJsonSafe(response)
        if (!response.ok) {
          throw new Error(httpErrorMessage(response.status, body, '加载保存视图失败'))
        }
        const docs =
          body && typeof body === 'object' && Array.isArray((body as { docs?: unknown }).docs)
            ? ((body as { docs: Array<Record<string, unknown>> }).docs ?? [])
            : []
        const next: SavedView[] = []
        for (const doc of docs) {
          if (!doc || typeof doc !== 'object') continue
          if (doc.isTemp === true) continue
          if (typeof doc.title !== 'string' || !doc.title.trim()) continue
          if (doc.id === undefined || doc.id === null) continue
          const parsed = parseSavedConditions(doc.where, searchFields, '')
          next.push({
            id: String(doc.id),
            title: doc.title,
            status: parsed.status,
            search: parsed.search,
          })
        }
        setViews(next)
        setLoadError(null)
        return next
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return null
        setLoadError(error instanceof Error ? error.message : '加载保存视图失败')
        return null
      }
    },
    [apiBase, collectionSlug, searchFields],
  )

  useEffect(() => {
    if (!collectionSlug) return
    const controller = new AbortController()
    setLoaded(false)
    void loadViews(controller.signal).finally(() => {
      if (!controller.signal.aborted) setLoaded(true)
    })
    return () => controller.abort()
  }, [collectionSlug, loadViews])

  const parsedWhere = useMemo(
    () =>
      parseSavedConditions(
        query?.where,
        searchFields,
        typeof query?.search === 'string' ? query.search : '',
      ),
    [query?.where, query?.search, searchFields],
  )
  const currentStatus = parsedWhere.status
  const currentSearch =
    typeof query?.search === 'string' ? query.search : parsedWhere.search
  const presetId = typeof query?.preset === 'string' ? query.preset : ''

  const activeView = useMemo(() => {
    if (!presetId) return null
    return (
      views.find(
        (view) =>
          view.id === presetId &&
          view.status === currentStatus &&
          view.search === currentSearch,
      ) ?? null
    )
  }, [views, presetId, currentStatus, currentSearch])

  const activeKey = activeView ? activeView.id : 'default'

  const applyView = useCallback(
    async (view: SavedView | null) => {
      // 状态「全部 + 有关键词」时附加中性条件，避免服务端用 preset.where 注入归一化关键词条件导致清空搜索无效
      let where: Where = {}
      if (view) {
        if (view.status !== 'all') {
          where = { _status: { equals: view.status } } as Where
        } else if (view.search) {
          where = { id: { exists: true } } as Where
        }
      }
      // 注意：Payload 3.93 `SearchFilter` 的 effect 在 cleanup 中会把 previousSearch 置为 undefined，
      // 当 `query.search` 从字符串变为 undefined 时不会触发 setSearch（输入框残留旧值）。
      // 传空字符串 `''` 可可靠触发其同步（随后 URL/query 经 sanitizeQuery 清理空值）。
      // preset 传 ''（而非 undefined）以清除服务端 collection preference 里保存的上一次 preset
      // （原生 QueryPresetBar.resetQueryPreset 同做法；否则刷新/导航后服务端仍按旧 preset 注入归一化 where）。
      await refineListData(
        {
          preset: view ? view.id : '',
          where,
          search: view && view.search ? view.search : '',
        } as ListQuery,
        false,
      )
    },
    [refineListData],
  )

  // 直接打开 `?preset=<id>` 深链时（服务端应用 preset.where 为归一化结构 / 未携带 search），
  // 首次按已保存视图条件同步为简单 where + search，保证状态 tab 与搜索框一致；每个视图每会话只同步一次。
  useEffect(() => {
    if (!loaded || !presetId) return
    const preset = views.find((view) => view.id === presetId)
    if (!preset) return
    if (syncedPresetsRef.current.has(presetId)) return
    const rawSearch = typeof query?.search === 'string' ? query.search : ''
    const needsSync = isNormalizedWhere(query?.where) || rawSearch !== preset.search
    if (!needsSync) return
    syncedPresetsRef.current.add(presetId)
    void applyView(preset)
  }, [loaded, presetId, views, query?.where, query?.search, applyView])

  const openModal = (next: ModalState) => {
    setModalError(null)
    setModal(next)
  }

  const closeModal = () => {
    if (busy) return
    setModalError(null)
    setModal(null)
  }

  // ----- 保存视图 -----
  const submitSave = async (rawName: string) => {
    const name = rawName.trim()
    if (!name) {
      setModalError('请输入视图名称')
      return
    }
    if (name.length > MAX_NAME_LENGTH) {
      setModalError(`视图名称不能超过 ${MAX_NAME_LENGTH} 个字符`)
      return
    }
    if (views.some((view) => view.title === name)) {
      setModalError(`已存在同名视图「${name}」，请换一个名称`)
      return
    }
    if (!collectionSlug) return
    setBusy(true)
    setModalError(null)
    try {
      const where = buildSavedWhere(currentStatus, currentSearch, searchFields)
      const response = await fetch(`${apiBase}/payload-query-presets`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          title: name,
          relatedCollection: collectionSlug,
          ...(where ? { where } : {}),
        }),
      })
      const body = await readJsonSafe(response)
      if (!response.ok) {
        setModalError(httpErrorMessage(response.status, body, '保存视图失败'))
        return
      }
      const doc =
        body && typeof body === 'object' && (body as { doc?: unknown }).doc
          ? ((body as { doc: Record<string, unknown> }).doc ?? null)
          : null
      if (!doc || doc.id === undefined || doc.id === null) {
        setModalError('保存视图失败：服务端未返回视图记录')
        return
      }
      // 以当前已保存条件为准（服务端会归一化 where，不依赖返回的归一化结构）
      const saved: SavedView = {
        id: String(doc.id),
        title: typeof doc.title === 'string' && doc.title ? doc.title : name,
        status: currentStatus,
        search: currentSearch,
      }
      setViews((prev) => [...prev, saved])
      setModal(null)
      setNotice({
        tone: 'status',
        text: `已保存视图「${saved.title}」（${collectionLabel(collectionSlug)}），下次点标签即可复用`,
      })
      await applyView(saved)
    } catch {
      setModalError('网络错误，保存视图失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  // ----- 重命名 -----
  const submitRename = async (view: SavedView, rawName: string) => {
    const name = rawName.trim()
    if (!name) {
      setModalError('请输入名称')
      return
    }
    if (name.length > MAX_NAME_LENGTH) {
      setModalError(`视图名称不能超过 ${MAX_NAME_LENGTH} 个字符`)
      return
    }
    if (views.some((item) => item.title === name && item.id !== view.id)) {
      setModalError(`已存在同名视图「${name}」`)
      return
    }
    setBusy(true)
    setModalError(null)
    try {
      const response = await fetch(
        `${apiBase}/payload-query-presets/${encodeURIComponent(view.id)}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ title: name }),
        },
      )
      const body = await readJsonSafe(response)
      if (!response.ok) {
        setModalError(httpErrorMessage(response.status, body, '重命名视图失败'))
        return
      }
      setViews((prev) =>
        prev.map((item) => (item.id === view.id ? { ...item, title: name } : item)),
      )
      setModal(null)
      setNotice({ tone: 'status', text: `视图已重命名为「${name}」` })
    } catch {
      setModalError('网络错误，重命名视图失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  // ----- 删除 -----
  const submitDelete = async (view: SavedView) => {
    setBusy(true)
    setModalError(null)
    try {
      const response = await fetch(
        `${apiBase}/payload-query-presets/${encodeURIComponent(view.id)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        },
      )
      const body = response.ok ? null : await readJsonSafe(response)
      if (!response.ok && response.status !== 404) {
        setModalError(httpErrorMessage(response.status, body, '删除视图失败'))
        return
      }
      const wasActive = activeView?.id === view.id
      setViews((prev) => prev.filter((item) => item.id !== view.id))
      setModal(null)
      setNotice({ tone: 'status', text: `视图「${view.title}」已删除` })
      if (wasActive) await applyView(null)
    } catch {
      setModalError('网络错误，删除视图失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="saved-views"
      role="region"
      aria-label="保存的视图"
      data-collection={collectionSlug || ''}
    >
      <span className="saved-views__label">
        <svg
          className="saved-views__label-icon"
          viewBox="0 0 20 20"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M5.5 3.5h9a1 1 0 0 1 1 1v12l-5.5-3.4L4.5 16.5v-12a1 1 0 0 1 1-1Z" />
        </svg>
        保存的视图
      </span>
      <div className="saved-views__chips" role="group" aria-label="视图切换">
        <button
          type="button"
          className="saved-views__chip"
          data-view-chip="default"
          aria-selected={activeKey === 'default'}
          aria-pressed={activeKey === 'default'}
          onClick={() => void applyView(null)}
        >
          <span className="saved-views__chip-name">默认视图</span>
          <span className="saved-views__chip-meta">全部</span>
        </button>
        {views.map((view) => {
          const selected = activeView?.id === view.id
          return (
            <button
              key={view.id}
              type="button"
              className="saved-views__chip"
              data-view-chip={view.id}
              data-view-id={view.id}
              aria-selected={selected}
              aria-pressed={selected}
              onClick={() => void applyView(view)}
            >
              <span className="saved-views__chip-name">{view.title}</span>
              <span className="saved-views__chip-meta">{viewMeta(view)}</span>
            </button>
          )
        })}
      </div>
      {activeView ? (
        <span
          className="saved-views__ops"
          role="group"
          aria-label={`视图 ${activeView.title} 的管理操作`}
        >
          <button
            type="button"
            className="saved-views__icon-btn"
            data-view-action="rename"
            aria-label={`重命名视图 ${activeView.title}`}
            title="重命名"
            onClick={() => openModal({ type: 'rename', view: activeView })}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M13.2 3.8a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3L7.4 15.6l-3.6.8.8-3.6L13.2 3.8Z" />
            </svg>
          </button>
          <button
            type="button"
            className="saved-views__icon-btn saved-views__icon-btn--danger"
            data-view-action="delete"
            aria-label={`删除视图 ${activeView.title}`}
            title="删除"
            onClick={() => openModal({ type: 'delete', view: activeView })}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="M4.5 6h11M8 6V4.5h4V6m-5.5 0 .6 9.5h5.8L13.5 6M8.6 8.5v4.5M11.4 8.5v4.5" />
            </svg>
          </button>
        </span>
      ) : null}
      <span className="saved-views__spacer" />
      <button
        type="button"
        className="saved-views__save"
        data-view-action="save"
        onClick={() => openModal({ type: 'save' })}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path d="M10 4v12M4 10h12" />
        </svg>
        <span>保存当前筛选为视图</span>
      </button>
      {notice ? (
        <span
          className={`saved-views__notice is-${notice.tone}`}
          role={notice.tone}
          data-view-notice
        >
          {notice.text}
        </span>
      ) : null}
      {loadError ? (
        <span className="saved-views__notice is-alert" role="alert" data-view-load-error>
          {loadError}
        </span>
      ) : null}

      {modal ? (
        <SavedViewDialogHost
          modal={modal}
          busy={busy}
          error={modalError}
          currentStatus={currentStatus}
          currentSearch={currentSearch}
          onClose={closeModal}
          onSave={submitSave}
          onRename={submitRename}
          onDelete={submitDelete}
        />
      ) : null}
    </div>
  )
}

interface DialogHostProps {
  modal: ModalState
  busy: boolean
  error: string | null
  currentStatus: StatusKey
  currentSearch: string
  onClose: () => void
  onSave: (name: string) => Promise<void>
  onRename: (view: SavedView, name: string) => Promise<void>
  onDelete: (view: SavedView) => Promise<void>
}

const SavedViewDialogHost: React.FC<DialogHostProps> = ({
  modal,
  busy,
  error,
  currentStatus,
  currentSearch,
  onClose,
  onSave,
  onRename,
  onDelete,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const titleId = useId()
  const errorId = useId()

  const [name, setName] = useState('')
  const [initializedKey, setInitializedKey] = useState<string | null>(null)

  const modalKey =
    modal.type === 'save' ? 'save' : modal.type === 'rename' ? `rename:${modal.view.id}` : `delete:${modal.view.id}`

  useEffect(() => {
    if (initializedKey === modalKey) return
    setInitializedKey(modalKey)
    if (modal.type === 'rename') setName(modal.view.title)
    else setName('')
  }, [initializedKey, modalKey, modal])

  useModalFocusTrap({
    active: true,
    containerRef: dialogRef,
    initialFocusRef: modal.type === 'delete' ? undefined : inputRef,
    onEscape: busy ? undefined : onClose,
  })

  if (typeof document === 'undefined') return null

  const title =
    modal.type === 'save'
      ? '保存当前筛选为视图'
      : modal.type === 'rename'
        ? '重命名视图'
        : '删除视图'

  const submit = () => {
    if (busy) return
    if (modal.type === 'save') void onSave(name)
    else if (modal.type === 'rename') void onRename(modal.view, name)
    else void onDelete(modal.view)
  }

  return createPortal(
    <div
      className="saved-views-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-labelledby={titleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div className="saved-views-dialog" ref={dialogRef} tabIndex={-1}>
        <div className="saved-views-dialog__header">
          <h2 className="saved-views-dialog__title" id={titleId}>
            {title}
          </h2>
          <button
            type="button"
            className="saved-views-dialog__close"
            onClick={onClose}
            disabled={busy}
            aria-label="关闭弹窗"
          >
            ✕
          </button>
        </div>
        <form
          className="saved-views-dialog__body"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          {modal.type === 'save' ? (
            <>
              <div className="saved-views-field">
                <label className="saved-views-field__label" htmlFor={`${titleId}-name`}>
                  视图名称 <span className="saved-views-field__req" aria-hidden="true">*</span>
                </label>
                <input
                  id={`${titleId}-name`}
                  ref={inputRef}
                  className="saved-views-field__input"
                  data-view-name-input
                  type="text"
                  value={name}
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="例如：待发布草稿、AI 相关选题"
                  autoComplete="off"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  onChange={(event) => setName(event.target.value)}
                  disabled={busy}
                />
              </div>
              <p className="saved-views-dialog__summary" data-view-summary>
                将保存的条件：
                <span className="saved-views-tag">状态：{STATUS_LABELS[currentStatus]}</span>
                <span className="saved-views-tag">
                  关键词：{currentSearch ? `「${currentSearch}」` : '无'}
                </span>
              </p>
            </>
          ) : null}

          {modal.type === 'rename' ? (
            <div className="saved-views-field">
              <label className="saved-views-field__label" htmlFor={`${titleId}-rename`}>
                新名称
              </label>
              <input
                id={`${titleId}-rename`}
                ref={inputRef}
                className="saved-views-field__input"
                data-view-rename-input
                type="text"
                value={name}
                maxLength={MAX_NAME_LENGTH}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => setName(event.target.value)}
                disabled={busy}
              />
            </div>
          ) : null}

          {modal.type === 'delete' ? (
            <div className="saved-views-dialog__confirm">
              <p>
                确定删除保存的视图「<strong>{modal.view.title}</strong>」？
              </p>
              <p className="saved-views-dialog__hint">
                仅删除视图条件本身，不影响任何文章/作品。删除后当前列表将回到默认视图。
              </p>
            </div>
          ) : null}

          {error ? (
            <p className="saved-views__error" id={errorId} role="alert" data-view-error>
              {error}
            </p>
          ) : null}

          <div className="saved-views-dialog__footer">
            {modal.type === 'delete' ? (
              <button
                type="button"
                className="saved-views-btn saved-views-btn--secondary"
                data-view-delete-cancel
                onClick={onClose}
                disabled={busy}
              >
                取消
              </button>
            ) : (
              <button
                type="button"
                className="saved-views-btn saved-views-btn--secondary"
                data-view-cancel
                onClick={onClose}
                disabled={busy}
              >
                取消
              </button>
            )}
            {modal.type === 'delete' ? (
              <button
                type="button"
                className="saved-views-btn saved-views-btn--danger"
                data-view-delete-confirm
                onClick={submit}
                disabled={busy}
              >
                {busy ? '删除中…' : '删除视图'}
              </button>
            ) : modal.type === 'rename' ? (
              <button
                type="button"
                className="saved-views-btn saved-views-btn--primary"
                data-view-rename-confirm
                onClick={submit}
                disabled={busy}
              >
                {busy ? '保存中…' : '保存名称'}
              </button>
            ) : (
              <button
                type="button"
                className="saved-views-btn saved-views-btn--primary"
                data-view-confirm
                onClick={submit}
                disabled={busy}
              >
                {busy ? '保存中…' : '保存视图'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
