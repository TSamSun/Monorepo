'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'

/**
 * 文章/作品列表状态筛选 tab（FEAT-003 T-005 / AC-004；FEAT-006 T-001 改作品文案；CR-001 T-012 / AC-014 起注册在 beforeListTable，
 * 位于列表卡片工具栏内，与搜索框同行）。
 * - 全部 / 草稿 / 已发布：点击经 useListQuery().handleWhereChange 写入/清除 `_status` 条件，
 *   保留其他 where 条件与 search（mergeQuery 仅替换 where，search 原样保留）。
 * - tab 计数：REST `GET /api/{slug}?limit=0&depth=0&draft=true` 的 totalDocs（必须 draft=true，
 *   与列表默认 draft 口径及行数一致）；请求失败时隐藏计数，不阻塞筛选。
 * - 结果数（T-012）：`.status-tabs__result` 显示「筛选出 N 条」（useListQuery().data.totalDocs，
 *   随状态 tab / 搜索 / 筛选变化，aria-live=polite）。
 * - 无障碍：role=tablist/tab + aria-selected + 方向键/Home/End 切换（roving tabindex）。
 * 契约见 docs/features/FEAT-003/03-design/details.md §2.3 / ADR-005。
 */

type StatusKey = 'all' | 'draft' | 'published'

const TABS: Array<{ key: StatusKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'draft', label: '草稿' },
  { key: 'published', label: '已发布' },
]

type Counts = Record<StatusKey, number>

function readStatusFromWhere(where: unknown): 'draft' | 'published' | null {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return null
  const clause = (where as Record<string, unknown>)._status
  if (!clause || typeof clause !== 'object' || Array.isArray(clause)) return null
  const equals = (clause as Record<string, unknown>).equals
  return equals === 'draft' || equals === 'published' ? equals : null
}

/** 复制当前 where 并仅移除 `_status` 条件，保留其他筛选条件 */
function withoutStatus(where: unknown): Record<string, unknown> {
  if (!where || typeof where !== 'object' || Array.isArray(where)) return {}
  const next: Record<string, unknown> = { ...(where as Record<string, unknown>) }
  delete next._status
  return next
}

async function fetchTotal(
  collectionSlug: string,
  statusQuery: string,
  signal: AbortSignal,
): Promise<number> {
  const res = await fetch(`/api/${collectionSlug}?limit=0&depth=0&draft=true${statusQuery}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  })
  if (!res.ok) throw new Error(`status count request failed: HTTP ${res.status}`)
  const body = (await res.json()) as { totalDocs?: unknown }
  if (typeof body?.totalDocs !== 'number') {
    throw new Error('status count response missing totalDocs')
  }
  return body.totalDocs
}

export type StatusTabsProps = {
  /** beforeList clientProps 传入的集合 slug（useListQuery 上下文同样提供，作为回退） */
  collectionSlug?: string
}

export const StatusTabs: React.FC<StatusTabsProps> = ({ collectionSlug: slugFromProps }) => {
  const { query, handleWhereChange, collectionSlug: slugFromContext, data } = useListQuery()
  const collectionSlug = slugFromProps || slugFromContext
  const totalDocs =
    typeof (data as { totalDocs?: unknown } | undefined)?.totalDocs === 'number'
      ? (data as { totalDocs: number }).totalDocs
      : null
  const active: StatusKey = readStatusFromWhere(query?.where) ?? 'all'
  const [counts, setCounts] = useState<Counts | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (!collectionSlug) return
    const controller = new AbortController()
    let cancelled = false
    const load = async () => {
      try {
        const [all, draft, published] = await Promise.all([
          fetchTotal(collectionSlug, '', controller.signal),
          fetchTotal(collectionSlug, '&where[_status][equals]=draft', controller.signal),
          fetchTotal(collectionSlug, '&where[_status][equals]=published', controller.signal),
        ])
        if (!cancelled) setCounts({ all, draft, published })
      } catch {
        // 计数失败：隐藏计数，不阻塞筛选（AC-004 负面）
        if (!cancelled) setCounts(null)
      }
    }
    void load()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [collectionSlug])

  const applyStatus = useCallback(
    async (status: StatusKey) => {
      if (typeof handleWhereChange !== 'function') return
      const next = withoutStatus(query?.where)
      if (status !== 'all') next._status = { equals: status }
      await handleWhereChange(next as Where)
    },
    [handleWhereChange, query?.where],
  )

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        event.key !== 'ArrowRight' &&
        event.key !== 'ArrowLeft' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
        return
      }
      event.preventDefault()
      const currentIndex = TABS.findIndex((tab) => tab.key === active)
      let nextIndex = currentIndex < 0 ? 0 : currentIndex
      if (event.key === 'ArrowRight') nextIndex = (nextIndex + 1) % TABS.length
      else if (event.key === 'ArrowLeft') nextIndex = (nextIndex - 1 + TABS.length) % TABS.length
      else if (event.key === 'Home') nextIndex = 0
      else nextIndex = TABS.length - 1
      const nextTab = TABS[nextIndex]
      tabRefs.current[nextIndex]?.focus()
      void applyStatus(nextTab.key)
    },
    [active, applyStatus],
  )

  return (
    <div className="status-tabs-wrap">
      <div
        className="status-tabs"
        role="tablist"
        aria-label="按发布状态筛选"
        onKeyDown={handleKeyDown}
      >
        {TABS.map((tab, index) => {
          const selected = active === tab.key
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              type="button"
              role="tab"
              className="status-tabs__tab"
              data-status={tab.key}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => void applyStatus(tab.key)}
            >
              <span className="status-tabs__label">{tab.label}</span>
              {counts ? (
                <span className="status-tabs__count" data-count={tab.key}>
                  {counts[tab.key]}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      {totalDocs !== null ? (
        <span className="status-tabs__result" aria-live="polite">
          筛选出 {totalDocs} 条
        </span>
      ) : null}
    </div>
  )
}
