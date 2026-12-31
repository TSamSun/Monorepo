'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Gutter, useConfig, useListQuery, useRouteTransition, useStepNav } from '@payloadcms/ui'
import type { ListQuery, ListViewClientProps, Where } from 'payload'

import { MediaAltBatchDialog, type AltBatchTarget } from './MediaAltBatchDialog'
import { MediaBulkUploadDialog } from './MediaBulkUploadDialog'
import { MediaDeleteConfirm, type DeleteTarget } from './MediaDeleteConfirm'

/**
 * 媒体库工作台自定义列表视图（FEAT-005 T-001 / AC-001 主视图）。
 *
 * - 复用 Payload 3.93 `admin.components.views.list.Component` + `useListQuery()`（与 `ProviderListView` 同模式）：
 *   数据/分页/搜索/where 均由 Payload 服务端列表查询提供（`query.where` / `query.search` 写入 URL）。
 * - 网格为主视图：卡片缩略图使用媒体公开 URL + CSS object-fit 缩放 + `loading="lazy"`（Media 无 sizes，R-6）；
 *   列表视图保留密集信息（文件名/alt/来源/尺寸/更新时间/操作）。视图切换为本地状态，默认网格。
 * - 保留既有列表断言依赖的 DOM 结构：`.list-header`、`.list-create-new-doc__create-new-button`、
 *   `.collection-list__tables table` 与 `.table tbody tr`（网格/列表均由同一张 table 承载：网格经 CSS 将
 *   tbody/tr 排成卡片网格，列表为常规表格）。
 * - 来源筛选：全部 + Media.source 六选项（upload/pexels/unsplash/pixabay/ai/svg），写入 `where.source.equals`；
 *   计数来自 `GET /api/media?limit=0&depth=0&where[...]`（失败隐藏计数，不阻塞筛选）。
 * - 缺 alt 筛选：`where = { or: [{ alt: { equals: '' } }, { alt: { exists: false } }] }`（与 dashboard-stats 同口径）；
 *   命中时显示治理条（当前结果缺 alt 数 / 全站数）；T-002 再接入批量补全与批量操作。
 * - 深链：`/admin/collections/media?miss=alt` 进入即预置缺 alt 筛选（应用后移除 `miss` 参数）；
 *   既有 Dashboard 深链 `where[or][0][alt][equals]=&where[or][1][alt][exists]=false` 同样识别为治理模式。
 * - 保留能力：单条上传（新建媒体 → `/admin/collections/media/create`）、元数据编辑（卡片/行 → 既有编辑页）、
 *   MediaPicker / 图库 / AI 生图 / 既有 `media-tools` 端点均不经过本组件改动。
 */

type MediaDoc = Record<string, unknown> & { id: number | string }

type SourceValue = 'all' | 'upload' | 'pexels' | 'unsplash' | 'pixabay' | 'ai' | 'svg'

const SOURCE_OPTIONS: Array<{ value: SourceValue; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'upload', label: '本地上传' },
  { value: 'pexels', label: 'Pexels 图库' },
  { value: 'unsplash', label: 'Unsplash 图库' },
  { value: 'pixabay', label: 'Pixabay 图库' },
  { value: 'ai', label: 'AI 生图' },
  { value: 'svg', label: 'SVG 图片（历史）' },
]

const SOURCE_LABELS: Record<string, string> = {
  upload: '本地上传',
  pexels: 'Pexels 图库',
  unsplash: 'Unsplash 图库',
  pixabay: 'Pixabay 图库',
  ai: 'AI 生图',
  svg: 'SVG 图片（历史）',
}

const MISSING_ALT_WHERE = {
  or: [{ alt: { equals: '' } }, { alt: { exists: false } }],
} as unknown as Where

type CountKey = SourceValue | 'missingAlt'
type Counts = Record<CountKey, number>

const COUNT_QUERIES: Array<{ key: CountKey; query: string }> = [
  { key: 'all', query: '' },
  { key: 'upload', query: '&where[source][equals]=upload' },
  { key: 'pexels', query: '&where[source][equals]=pexels' },
  { key: 'unsplash', query: '&where[source][equals]=unsplash' },
  { key: 'pixabay', query: '&where[source][equals]=pixabay' },
  { key: 'ai', query: '&where[source][equals]=ai' },
  { key: 'svg', query: '&where[source][equals]=svg' },
  {
    key: 'missingAlt',
    query: '&where[or][0][alt][equals]=&where[or][1][alt][exists]=false',
  },
]

function normalizePath(value: string): string {
  const withSlash = value.startsWith('/') ? value : `/${value}`
  return withSlash.replace(/\/+$/, '') || '/'
}

function textField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function numField(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function labelText(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.zh === 'string') return record.zh
    if (typeof record.en === 'string') return record.en
  }
  return fallback
}

function formatUpdatedAt(value: unknown): string {
  const raw = textField(value)
  if (!raw) return '—'
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (match) return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`
  return raw.slice(0, 16)
}

function formatFilesize(value: unknown): string {
  const size = numField(value)
  if (size <= 0) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function formatDimensions(doc: MediaDoc): string {
  const width = numField(doc.width)
  const height = numField(doc.height)
  if (!width || !height) return ''
  return `${width}×${height}`
}

function mediaFileUrl(doc: MediaDoc, apiBase: string): string {
  const url = textField(doc.url)
  if (url) return url
  const filename = textField(doc.filename)
  return filename ? `${apiBase}/media/file/${encodeURIComponent(filename)}` : ''
}

/**
 * 缺 alt 的单个条件：`{ alt: { exists: false } }` 或 `{ alt: { equals: '' } }`（equals 为空串/null）。
 * 注意 URL 查询串经 qs 解析后 `exists` 为字符串 `'false'`（而非布尔 false），两种形态都要识别。
 */
function isAltMissingCondition(node: unknown): boolean {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return false
  const record = node as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length !== 1 || keys[0] !== 'alt') return false
  const alt = record.alt
  if (!alt || typeof alt !== 'object' || Array.isArray(alt)) return false
  const cond = alt as Record<string, unknown>
  const existsFalse = cond.exists === false || cond.exists === 'false'
  return existsFalse || cond.equals === '' || cond.equals === null
}

/** 当前页素材是否已全部选中（列表视图表头「全选本页」状态）。 */
function hasSelectableDocs(docs: MediaDoc[], selectedIds: Set<string>): boolean {
  return docs.length > 0 && docs.every((doc) => selectedIds.has(String(doc.id)))
}

/** 识别缺 alt 的 where（直接 alt 条件或 `or`/`and` 组合中的 alt 缺省条件）。 */
function isAltMissingWhere(where: unknown): boolean {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return false
  const record = where as Record<string, unknown>
  if (Array.isArray(record.or) && record.or.length > 0 && record.or.every(isAltMissingCondition)) {
    return true
  }
  if (Array.isArray(record.and)) return record.and.some(isAltMissingWhere)
  return isAltMissingCondition(where)
}

function readSourceWhere(where: unknown): string | null {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return null
  const record = where as Record<string, unknown>
  const clause = record.source
  if (clause && typeof clause === 'object' && !Array.isArray(clause)) {
    const value = (clause as Record<string, unknown>).equals
    if (typeof value === 'string' && value && SOURCE_LABELS[value]) return value
  }
  if (Array.isArray(record.and)) {
    for (const child of record.and) {
      const found = readSourceWhere(child)
      if (found) return found
    }
  }
  return null
}

function isManagedClause(clause: unknown): boolean {
  if (!clause || typeof clause !== 'object' || Array.isArray(clause)) return false
  const record = clause as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length === 1 && keys[0] === 'source') return true
  return isAltMissingWhere(clause)
}

/** 移除本视图管理的筛选（source / 缺 alt），保留其他 where 条件。 */
function stripManagedWhere(where: unknown): Record<string, unknown> {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return {}
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(where as Record<string, unknown>)) {
    if (key === 'source') continue
    if (key === 'and' && Array.isArray(value)) {
      const rest = value.filter((clause) => !isManagedClause(clause))
      if (rest.length > 0) result.and = rest
      continue
    }
    if (key === 'or' && isAltMissingWhere({ or: value })) continue
    if (key === 'alt' && isAltMissingCondition({ alt: value })) continue
    result[key] = value
  }
  return result
}

function buildWhere(
  base: Record<string, unknown>,
  source: string | null,
  missAlt: boolean,
): Where {
  const clauses: Where[] = []
  if (source) clauses.push({ source: { equals: source } } as Where)
  if (missAlt) clauses.push(MISSING_ALT_WHERE)
  const hasBase = Object.keys(base).length > 0
  if (!hasBase && clauses.length === 0) return {} as Where
  if (!hasBase && clauses.length === 1) return clauses[0]
  if (hasBase && clauses.length === 0) return base as Where
  return {
    and: [...(hasBase ? [base] : []), ...clauses],
  } as Where
}

async function fetchTotal(
  apiBase: string,
  collectionSlug: string,
  query: string,
  signal: AbortSignal,
): Promise<number> {
  const res = await fetch(
    `${apiBase}/${collectionSlug}?limit=0&depth=0${query}`,
    {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    },
  )
  if (!res.ok) throw new Error(`media count request failed: HTTP ${res.status}`)
  const body = (await res.json()) as { totalDocs?: unknown }
  if (typeof body?.totalDocs !== 'number') {
    throw new Error('media count response missing totalDocs')
  }
  return body.totalDocs
}

const GridIcon: React.FC = () => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
    <rect x="3" y="3" width="6" height="6" rx="1" />
    <rect x="11" y="3" width="6" height="6" rx="1" />
    <rect x="3" y="11" width="6" height="6" rx="1" />
    <rect x="11" y="11" width="6" height="6" rx="1" />
  </svg>
)

const ListIcon: React.FC = () => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
    <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
  </svg>
)

export const MediaWorkbenchView: React.FC<ListViewClientProps> = (props) => {
  const { collectionSlug, hasCreatePermission, newDocumentURL } = props
  const router = useRouter()
  const { setStepNav } = useStepNav()
  const { config, getEntityConfig } = useConfig()
  const { data, query, refineListData, handlePageChange } = useListQuery()
  const { isTransitioning } = useRouteTransition()

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [searchInput, setSearchInput] = useState(() => textField(query?.search))
  const [counts, setCounts] = useState<Counts | null>(null)
  const [countsFailed, setCountsFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paging, setPaging] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false)
  const [altDialogItems, setAltDialogItems] = useState<AltBatchTarget[] | null>(null)
  const [deleteTargets, setDeleteTargets] = useState<DeleteTarget[] | null>(null)
  const [notice, setNotice] = useState<{
    kind: 'success' | 'info' | 'error'
    text: string
  } | null>(null)
  const [countsReloadKey, setCountsReloadKey] = useState(0)
  const missAppliedRef = useRef(false)

  const collectionConfig = getEntityConfig({ collectionSlug })
  const adminBase = normalizePath(config?.routes?.admin || '/admin')
  const apiBase = normalizePath(config?.routes?.api || '/api')
  const pluralLabel = labelText(collectionConfig?.labels?.plural, '媒体库')
  const description =
    typeof collectionConfig?.admin?.description === 'string'
      ? collectionConfig.admin.description
      : ''

  const where = query?.where
  const activeSource = readSourceWhere(where)
  const missAltActive = isAltMissingWhere(where)
  const searchActive = Boolean(textField(query?.search))
  const filtersActive = activeSource !== null || missAltActive || searchActive

  const docs = useMemo(() => ((data?.docs || []) as unknown as MediaDoc[]), [data?.docs])
  const totalDocs = typeof data?.totalDocs === 'number' ? data.totalDocs : docs.length
  const totalPages = Math.max(1, typeof data?.totalPages === 'number' ? data.totalPages : 1)
  const currentPage = Math.max(1, typeof data?.page === 'number' ? data.page : 1)

  // 批量操作（T-002）：仅选择当前页可见素材；筛选/搜索/翻页/数据变化后自动清理失效选择
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev
      const valid = new Set(docs.map((doc) => String(doc.id)))
      const next = new Set<string>()
      for (const id of prev) {
        if (valid.has(id)) next.add(id)
      }
      return next.size === prev.size ? prev : next
    })
  }, [docs])

  const refreshWorkbench = useCallback(() => {
    setCountsReloadKey((key) => key + 1)
    router.refresh()
  }, [router])

  const toggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
  }, [])

  useEffect(() => {
    setStepNav([{ label: pluralLabel }])
  }, [pluralLabel, setStepNav])

  useEffect(() => {
    setSearchInput(textField(query?.search))
  }, [query?.search])

  // 来源/缺 alt 全站计数（REST limit=0；失败隐藏计数，不阻塞筛选）
  useEffect(() => {
    if (!collectionSlug) return
    const controller = new AbortController()
    let cancelled = false
    const load = async () => {
      try {
        const entries = await Promise.all(
          COUNT_QUERIES.map(
            async (item) =>
              [item.key, await fetchTotal(apiBase, collectionSlug, item.query, controller.signal)] as const,
          ),
        )
        if (cancelled) return
        setCounts(Object.fromEntries(entries) as Counts)
        setCountsFailed(false)
      } catch {
        if (cancelled) return
        setCounts(null)
        setCountsFailed(true)
      }
    }
    void load()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [apiBase, collectionSlug, countsReloadKey])

  const applyFilters = useCallback(
    async (next: { source?: string | null; missAlt?: boolean }) => {
      const source = next.source !== undefined ? next.source : activeSource
      const missAlt = next.missAlt !== undefined ? next.missAlt : missAltActive
      const base = stripManagedWhere(query?.where)
      const nextWhere = buildWhere(base, source, missAlt)
      setError(null)
      clearSelection()
      try {
        await refineListData({ where: nextWhere, miss: undefined, page: 1 } as ListQuery)
      } catch {
        setError('筛选条件更新失败，请重试。')
      }
    },
    [activeSource, clearSelection, missAltActive, query?.where, refineListData],
  )

  // `?miss=alt` 深链：进入时即预置缺 alt 筛选（应用后从 URL 移除 miss 参数）
  useEffect(() => {
    const missParam = query?.miss
    const wantsMiss =
      missParam === 'alt' || (Array.isArray(missParam) && missParam.includes('alt'))
    if (!wantsMiss) {
      missAppliedRef.current = false
      return
    }
    if (missAltActive || missAppliedRef.current) return
    missAppliedRef.current = true
    const base = stripManagedWhere(query?.where)
    const nextWhere = buildWhere(base, activeSource, true)
    void refineListData({ where: nextWhere, miss: undefined, page: 1 } as ListQuery).catch(() => {
      setError('筛选条件更新失败，请重试。')
    })
  }, [activeSource, missAltActive, query?.miss, query?.where, refineListData])

  const submitSearch = useCallback(
    async (value: string) => {
      const next = value.trim()
      setError(null)
      clearSelection()
      try {
        await refineListData({
          search: next ? next : undefined,
          miss: undefined,
          page: 1,
        } as ListQuery)
      } catch {
        setError('搜索失败，请重试。')
      }
    },
    [clearSelection, refineListData],
  )

  const clearFilters = useCallback(async () => {
    setSearchInput('')
    setError(null)
    clearSelection()
    const base = stripManagedWhere(query?.where)
    const baseWhere = Object.keys(base).length > 0 ? (base as Where) : ({} as Where)
    try {
      await refineListData({
        search: undefined,
        where: baseWhere,
        miss: undefined,
        page: 1,
      } as ListQuery)
    } catch {
      setError('清除筛选失败，请重试。')
    }
  }, [clearSelection, query?.where, refineListData])

  const changePage = useCallback(
    async (page: number) => {
      if (typeof handlePageChange !== 'function') return
      setPaging(true)
      setError(null)
      clearSelection()
      try {
        await handlePageChange(page)
      } catch {
        setError('翻页失败，请重试。')
      } finally {
        setPaging(false)
      }
    },
    [clearSelection, handlePageChange],
  )

  const editURL = (id: number | string) =>
    `${adminBase}/collections/${collectionSlug}/${encodeURIComponent(String(id))}`

  // ---- T-002 批量选择 / 缺 alt 批量补全 ----
  const selectedCount = selectedIds.size
  const allSelected = hasSelectableDocs(docs, selectedIds)
  const missingAltDocs = docs.filter((doc) => !textField(doc.alt))
  const toAltTarget = (doc: MediaDoc): AltBatchTarget => {
    const source = textField(doc.source) || 'upload'
    return {
      id: String(doc.id),
      originalName: textField(doc.originalName) || textField(doc.filename) || String(doc.id),
      filename: textField(doc.filename),
      url: mediaFileUrl(doc, apiBase),
      source,
      sourceLabel: SOURCE_LABELS[source] || source,
    }
  }

  const toggleSelectAll = (checked: boolean) => {
    if (checked) setSelectedIds(new Set(docs.map((doc) => String(doc.id))))
    else clearSelection()
  }

  const selectAllMissingAlt = () => {
    setNotice(null)
    setSelectedIds(new Set(missingAltDocs.map((doc) => String(doc.id))))
  }

  const openAltDialogForGov = () => {
    setNotice(null)
    const targets = missingAltDocs.map(toAltTarget)
    if (targets.length === 0) {
      setNotice({ kind: 'info', text: '当前筛选结果没有缺 alt 的素材，无需补全。' })
      return
    }
    setAltDialogItems(targets)
  }

  const openAltDialogForSelection = () => {
    setNotice(null)
    const selectedDocs = docs.filter((doc) => selectedIds.has(String(doc.id)))
    if (selectedDocs.length === 0) {
      setNotice({ kind: 'info', text: '请先选择需要补全 alt 的素材。' })
      return
    }
    const targets = selectedDocs.filter((doc) => !textField(doc.alt)).map(toAltTarget)
    if (targets.length === 0) {
      setNotice({ kind: 'info', text: '所选素材没有缺 alt 的素材。' })
      return
    }
    setAltDialogItems(targets)
  }

  // ---- T-003 删除前引用检查（单条 / 批量共用确认弹窗） ----
  const toDeleteTarget = (doc: MediaDoc): DeleteTarget => ({
    id: String(doc.id),
    originalName: textField(doc.originalName) || textField(doc.filename) || String(doc.id),
    filename: textField(doc.filename),
    url: mediaFileUrl(doc, apiBase),
  })

  const openDeleteDialogForDoc = (doc: MediaDoc) => {
    setNotice(null)
    setDeleteTargets([toDeleteTarget(doc)])
  }

  const openDeleteDialogForSelection = () => {
    setNotice(null)
    const selectedDocs = docs.filter((doc) => selectedIds.has(String(doc.id)))
    if (selectedDocs.length === 0) {
      setNotice({ kind: 'info', text: '请先选择需要删除的素材。' })
      return
    }
    setDeleteTargets(selectedDocs.map(toDeleteTarget))
  }

  const showSkeleton = isTransitioning || !data || paging
  const hasDocs = docs.length > 0

  const renderEmpty = () => {
    if (filtersActive) {
      return (
        <div className="media-workbench__empty">
          <h3 className="media-workbench__empty-title">没有找到符合条件的素材</h3>
          <p className="media-workbench__empty-desc">
            {missAltActive
              ? '当前筛选下没有缺 alt 的素材，治理目标已达成。'
              : '调整来源筛选、关键词或「只看缺 alt」条件试试。'}
          </p>
          <div className="media-workbench__empty-actions">
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary media-workbench__empty-clear"
              onClick={() => void clearFilters()}
            >
            清空筛选
            </button>
            {hasCreatePermission ? (
              <button
                type="button"
                className="media-workbench__btn media-workbench__btn--secondary media-workbench__empty-bulk"
                data-action="bulk-upload-open-empty"
                onClick={() => {
                  setNotice(null)
                  setBulkUploadOpen(true)
                }}
              >
                批量上传
              </button>
            ) : null}
            {hasCreatePermission && newDocumentURL ? (
              <Link
                className="media-workbench__btn media-workbench__btn--secondary"
                href={newDocumentURL}
                prefetch={false}
              >
                上传媒体
              </Link>
            ) : null}
          </div>
        </div>
      )
    }
    return (
      <div className="media-workbench__empty">
        <h3 className="media-workbench__empty-title">媒体库还是空的</h3>
        <p className="media-workbench__empty-desc">
          上传本地图片、从图库导入或使用 AI 生图，素材会出现在这里（现有入口均保留）。
        </p>
        <div className="media-workbench__empty-actions">
          {hasCreatePermission && newDocumentURL ? (
            <Link
              className="media-workbench__btn media-workbench__btn--primary media-workbench__empty-cta"
              href={newDocumentURL}
              prefetch={false}
            >
              上传媒体
            </Link>
          ) : null}
          {hasCreatePermission ? (
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary media-workbench__empty-bulk"
              data-action="bulk-upload-open-empty"
              onClick={() => {
                setNotice(null)
                setBulkUploadOpen(true)
              }}
            >
              批量上传
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  const renderGrid = () => (
    <div className="media-workbench__table-wrap media-workbench__table-wrap--grid">
      <table className="table media-workbench__table is-grid" aria-label="媒体素材网格">
        <tbody>
          {docs.map((doc) => {
            const id = String(doc.id)
            const originalName = textField(doc.originalName) || textField(doc.filename) || id
            const filename = textField(doc.filename)
            const alt = textField(doc.alt)
            const source = textField(doc.source) || 'upload'
            const url = mediaFileUrl(doc, apiBase)
            const dims = formatDimensions(doc)
            const size = formatFilesize(doc.filesize)
            const updated = formatUpdatedAt(doc.updatedAt)
            const href = editURL(id)
            const isPicked = selectedIds.has(id)
            return (
              <tr
                key={id}
                className={`media-card${isPicked ? ' is-picked' : ''}`}
                data-media-id={id}
              >
                <td className="media-card__cell">
                  <div className="media-card__thumb">
                    {url ? (
                      <img
                        className="media-card__img"
                        src={url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    ) : null}
                    {hasCreatePermission ? (
                      <input
                        type="checkbox"
                        className="media-card__pick"
                        data-media-pick={id}
                        aria-label={`选择素材 ${originalName}`}
                        checked={isPicked}
                        onChange={(event) => toggleSelect(id, event.target.checked)}
                      />
                    ) : null}
                  </div>
                  <div className="media-card__info">
                    <Link className="media-card__name" href={href} prefetch={false} title={originalName}>
                      {originalName}
                    </Link>
                    {filename && filename !== originalName ? (
                      <span className="media-card__filename" title={filename}>
                        {filename}
                      </span>
                    ) : null}
                    <span className="media-card__meta">
                      <span className={`media-badge is-${source}`} data-source={source}>
                        {SOURCE_LABELS[source] || source}
                      </span>
                      {dims ? <span>{dims}</span> : null}
                      {size ? <span>{size}</span> : null}
                    </span>
                    <span className="media-card__meta">
                      {alt ? (
                        <span className="media-card__alt" title={alt}>
                          {alt}
                        </span>
                      ) : (
                        <span className="media-alt-warn">缺少 alt</span>
                      )}
                      <span className="media-card__date">{updated}</span>
                    </span>
                    {hasCreatePermission ? (
                      <span className="media-card__actions">
                        <button
                          type="button"
                          className="media-workbench__btn media-workbench__btn--danger media-card__delete"
                          data-media-delete={id}
                          aria-label={`删除素材 ${originalName}`}
                          onClick={() => openDeleteDialogForDoc(doc)}
                        >
                          删除
                        </button>
                      </span>
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  const renderList = () => (
    <div className="media-workbench__table-wrap">
      <table className="table media-workbench__table is-list">
        <thead>
          <tr>
            {hasCreatePermission ? (
              <th scope="col" className="media-row__pick-head">
                <input
                  type="checkbox"
                  data-media-pick-all="true"
                  aria-label="全选本页素材"
                  checked={allSelected}
                  onChange={(event) => toggleSelectAll(event.target.checked)}
                />
              </th>
            ) : null}
            <th scope="col">素材</th>
            <th scope="col">alt</th>
            <th scope="col">来源</th>
            <th scope="col">尺寸</th>
            <th scope="col">更新时间</th>
            <th scope="col" className="media-row__actions-head">
              操作
            </th>
          </tr>
        </thead>
        <tbody>
          {docs.map((doc) => {
            const id = String(doc.id)
            const originalName = textField(doc.originalName) || textField(doc.filename) || id
            const filename = textField(doc.filename)
            const alt = textField(doc.alt)
            const source = textField(doc.source) || 'upload'
            const url = mediaFileUrl(doc, apiBase)
            const dims = formatDimensions(doc)
            const size = formatFilesize(doc.filesize)
            const updated = formatUpdatedAt(doc.updatedAt)
            const href = editURL(id)
            const isPicked = selectedIds.has(id)
            return (
              <tr
                key={id}
                className={`media-row${isPicked ? ' is-picked' : ''}`}
                data-media-id={id}
              >
                {hasCreatePermission ? (
                  <td className="media-row__pick">
                    <input
                      type="checkbox"
                      data-media-pick={id}
                      aria-label={`选择素材 ${originalName}`}
                      checked={isPicked}
                      onChange={(event) => toggleSelect(id, event.target.checked)}
                    />
                  </td>
                ) : null}
                <td>
                  <div className="media-row__main">
                    <span className="media-row__thumb">
                      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : null}
                    </span>
                    <span className="media-row__name-wrap">
                      <Link className="media-row__name" href={href} prefetch={false} title={originalName}>
                        {originalName}
                      </Link>
                      {filename && filename !== originalName ? (
                        <span className="media-row__filename" title={filename}>
                          {filename}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </td>
                <td>
                  {alt ? (
                    <span className="media-row__alt">{alt}</span>
                  ) : (
                    <span className="media-alt-warn">缺少 alt</span>
                  )}
                </td>
                <td>
                  <span className={`media-badge is-${source}`} data-source={source}>
                    {SOURCE_LABELS[source] || source}
                  </span>
                </td>
                <td className="media-row__num">
                  {dims || '—'}
                  {size ? ` · ${size}` : ''}
                </td>
                <td className="media-row__num">{updated}</td>
                <td className="media-row__actions">
                  <span className="media-row__action-group">
                    <Link
                      className="media-workbench__btn media-workbench__btn--secondary"
                      href={href}
                      prefetch={false}
                    >
                      元数据
                    </Link>
                    {hasCreatePermission ? (
                      <button
                        type="button"
                        className="media-workbench__btn media-workbench__btn--danger"
                        data-media-delete={id}
                        aria-label={`删除素材 ${originalName}`}
                        onClick={() => openDeleteDialogForDoc(doc)}
                      >
                        删除
                      </button>
                    ) : null}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  return (
    <div
      className={`collection-list media-workbench collection-list--${collectionSlug}`}
      data-view={viewMode}
    >
      <Gutter className="collection-list__wrap media-workbench__wrap">
        <header className="list-header media-workbench__header">
          <div className="media-workbench__heading">
            <h1 className="media-workbench__title">{pluralLabel}</h1>
            {description ? <p className="media-workbench__desc">{description}</p> : null}
          </div>
          <div className="media-workbench__actions">
            {hasCreatePermission ? (
              <button
                type="button"
                className="media-workbench__btn media-workbench__btn--primary media-workbench__upload-open"
                data-action="bulk-upload-open"
                onClick={() => {
                  setNotice(null)
                  setBulkUploadOpen(true)
                }}
              >
                批量上传素材
              </button>
            ) : null}
            {hasCreatePermission && newDocumentURL ? (
              <Link
                className="btn btn--style-primary btn--style-pill list-create-new-doc__create-new-button"
                href={newDocumentURL}
                prefetch={false}
                aria-label="新建媒体"
              >
                新建媒体
              </Link>
            ) : null}
          </div>
        </header>

        <div className="media-workbench__toolbar">
          <form
            className="media-workbench__search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              void submitSearch(searchInput)
            }}
          >
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜索文件名 / alt / 署名…"
              aria-label="搜索素材"
            />
            <button type="submit" className="media-workbench__btn media-workbench__btn--secondary">
              搜索
            </button>
            {searchInput ? (
              <button
                type="button"
                className="media-workbench__btn media-workbench__btn--secondary"
                onClick={() => {
                  setSearchInput('')
                  void submitSearch('')
                }}
              >
                清空
              </button>
            ) : null}
          </form>

          <div className="media-workbench__sources" role="group" aria-label="按来源筛选">
            {SOURCE_OPTIONS.map((option) => {
              const active =
                option.value === 'all' ? activeSource === null : activeSource === option.value
              const count = counts ? counts[option.value] : null
              return (
                <button
                  key={option.value}
                  type="button"
                  className="media-workbench__source"
                  data-source={option.value}
                  aria-pressed={active}
                  onClick={() =>
                    void applyFilters({ source: option.value === 'all' ? null : option.value })
                  }
                >
                  <span>{option.label}</span>
                  {count !== null ? (
                    <span className="media-workbench__source-count">{count}</span>
                  ) : null}
                </button>
              )
            })}
          </div>

          <label className="media-workbench__miss">
            <input
              type="checkbox"
              data-miss-alt="true"
              checked={missAltActive}
              onChange={(event) => void applyFilters({ missAlt: event.target.checked })}
            />
            <span>只看缺 alt</span>
            {counts ? <span className="media-workbench__miss-count">{counts.missingAlt}</span> : null}
          </label>

          <span className="media-workbench__count" aria-live="polite">
            筛选出 {totalDocs} 个素材
          </span>
          <span className="media-workbench__spacer" />

          <div className="media-workbench__viewtoggle" role="group" aria-label="视图切换">
            <button
              type="button"
              data-view-toggle="grid"
              aria-pressed={viewMode === 'grid'}
              aria-label="缩略图网格视图"
              onClick={() => setViewMode('grid')}
            >
              <GridIcon />
            </button>
            <button
              type="button"
              data-view-toggle="list"
              aria-pressed={viewMode === 'list'}
              aria-label="列表视图"
              onClick={() => setViewMode('list')}
            >
              <ListIcon />
            </button>
          </div>
        </div>

        {missAltActive ? (
          <div className="media-workbench__gov" role="status">
            <strong>缺 alt 治理模式</strong>
            <span>
              当前筛选结果中 <strong>{totalDocs}</strong> 个素材缺 alt（全站{' '}
              {counts ? <strong>{counts.missingAlt}</strong> : countsFailed ? '计数暂不可用' : '—'} 个）
            </span>
            <span className="media-workbench__spacer" />
            {hasCreatePermission ? (
              <>
                <button
                  type="button"
                  className="media-workbench__btn media-workbench__btn--secondary"
                  data-gov-action="pick-miss"
                  onClick={selectAllMissingAlt}
                  disabled={missingAltDocs.length === 0}
                >
                  选中全部缺 alt（{missingAltDocs.length}）
                </button>
                <button
                  type="button"
                  className="media-workbench__btn media-workbench__btn--primary"
                  data-gov-action="alt-batch"
                  onClick={openAltDialogForGov}
                  disabled={missingAltDocs.length === 0}
                >
                  批量补全 alt
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary media-workbench__gov-exit"
              onClick={() => void applyFilters({ missAlt: false })}
            >
              退出治理模式
            </button>
          </div>
        ) : null}

        {selectedCount > 0 && hasCreatePermission ? (
          <div className="media-workbench__bulkbar" role="region" aria-label="批量操作">
            <strong className="media-workbench__bulk-count">{`已选 ${selectedCount} 个素材`}</strong>
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary"
              data-bulk-action="alt"
              onClick={openAltDialogForSelection}
            >
              批量补全 alt
            </button>
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--danger"
              data-bulk-action="delete"
              onClick={openDeleteDialogForSelection}
            >
              批量删除
            </button>
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary"
              data-bulk-action="clear"
              onClick={clearSelection}
            >
              取消选择
            </button>
          </div>
        ) : null}

        {notice ? (
          <div
            className={`media-workbench__notice is-${notice.kind}`}
            role={notice.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            data-workbench-notice="true"
          >
            <span>{notice.text}</span>
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary media-workbench__notice-close"
              onClick={() => setNotice(null)}
              aria-label="关闭提示"
            >
              关闭
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="media-workbench__error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="media-workbench__btn media-workbench__btn--secondary"
              onClick={() => {
                setError(null)
                router.refresh()
              }}
            >
              重试
            </button>
          </div>
        ) : null}

        <div className="collection-list__tables media-workbench__tables" aria-busy={showSkeleton}>
          {showSkeleton ? (
            <div
              className="media-workbench__loading"
              role="status"
              aria-live="polite"
              aria-label="正在加载素材列表"
            >
              {Array.from({ length: 8 }).map((_, index) => (
                <div className="media-workbench__skeleton" key={index} />
              ))}
            </div>
          ) : hasDocs ? (
            viewMode === 'grid' ? (
              renderGrid()
            ) : (
              renderList()
            )
          ) : (
            renderEmpty()
          )}
        </div>

        <div className="media-workbench__pagination">
          <span className="media-workbench__pageinfo">
            共 {totalDocs} 个素材{totalPages > 1 ? ` · 第 ${currentPage} / ${totalPages} 页` : ''}
          </span>
          {totalPages > 1 ? (
            <span className="media-workbench__pagination-controls">
              <button
                type="button"
                className="media-workbench__btn media-workbench__btn--secondary"
                disabled={currentPage <= 1}
                onClick={() => void changePage(currentPage - 1)}
              >
                上一页
              </button>
              <button
                type="button"
                className="media-workbench__btn media-workbench__btn--secondary"
                disabled={currentPage >= totalPages}
                onClick={() => void changePage(currentPage + 1)}
              >
                下一页
              </button>
            </span>
          ) : null}
        </div>
      </Gutter>

      {bulkUploadOpen ? (
        <MediaBulkUploadDialog
          apiBase={apiBase}
          onClose={() => setBulkUploadOpen(false)}
          onComplete={(result) => {
            const parts = [`成功 ${result.uploaded} 个`, `失败 ${result.failed} 个`]
            if (result.cancelled > 0) parts.push(`已取消 ${result.cancelled} 个`)
            const kind = result.uploaded > 0 ? 'success' : result.failed > 0 ? 'error' : 'info'
            const suffix =
              result.uploaded > 0 ? '；新素材缺少 alt，可进入「只看缺 alt」治理' : ''
            setNotice({ kind, text: `上传完成：${parts.join('，')}${suffix}` })
          }}
          onRequestRefresh={refreshWorkbench}
          onGoGovernance={() => {
            clearSelection()
            void applyFilters({ missAlt: true })
          }}
        />
      ) : null}

      {deleteTargets ? (
        <MediaDeleteConfirm
          targets={deleteTargets}
          apiBase={apiBase}
          adminBase={adminBase}
          onDeleted={(result) => {
            clearSelection()
            refreshWorkbench()
            if (result.deletedIds.length > 0) {
              const names = result.deletedNames.slice(0, 2).join('、')
              const extra =
                result.deletedNames.length > 2 ? ` 等 ${result.deletedIds.length} 个` : ''
              const failedSuffix = result.failed > 0 ? `，${result.failed} 个删除失败` : ''
              setNotice({
                kind: result.failed > 0 ? 'error' : 'success',
                text: `已删除 ${result.deletedIds.length} 个素材：${names}${extra}${failedSuffix}`,
              })
            } else if (result.failed > 0) {
              setNotice({
                kind: 'error',
                text: `删除失败：${result.failed} 个素材未删除，请查看弹窗中的原因。`,
              })
            }
          }}
          onClose={() => setDeleteTargets(null)}
        />
      ) : null}

      {altDialogItems ? (
        <MediaAltBatchDialog
          items={altDialogItems}
          apiBase={apiBase}
          onSaved={() => refreshWorkbench()}
          onClose={(summary) => {
            setAltDialogItems(null)
            if (summary.saved > 0 || summary.failed > 0) {
              const parts: string[] = []
              if (summary.saved > 0) parts.push(`已保存 ${summary.saved} 个素材的 alt`)
              if (summary.failed > 0) parts.push(`${summary.failed} 个保存失败`)
              setNotice({
                kind: summary.failed > 0 ? 'error' : 'success',
                text: `${parts.join('，')}（建议再人工复核措辞）`,
              })
            }
            if (summary.saved > 0) {
              clearSelection()
              refreshWorkbench()
            }
          }}
        />
      ) : null}
    </div>
  )
}
