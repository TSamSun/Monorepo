'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useEffect, useMemo, useState } from 'react'
import { Gutter, useConfig, useListQuery, useStepNav } from '@payloadcms/ui'
import type { ListViewClientProps } from 'payload'

type ProviderDoc = Record<string, unknown> & { id: number | string }

const TYPE_LABELS: Record<string, string> = {
  'openai-compatible': 'OpenAI 兼容',
  'openai-images': 'OpenAI 兼容生图',
  anthropic: 'Anthropic',
  napkin: 'Napkin AI',
}

const CAPABILITY_LABELS: Record<string, string> = {
  text: '文本',
  figure: '配图',
  image: '生图',
}

function normalizePath(path: string): string {
  const withSlash = path.startsWith('/') ? path : `/${path}`
  return withSlash.replace(/\/+$/, '') || '/'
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

function maskKey(last4: unknown): string {
  const value = typeof last4 === 'string' ? last4.trim() : ''
  return value ? `••••••••${value}` : '未配置'
}

function BoolBadge({ value, trueText, falseText }: { value: boolean; trueText: string; falseText: string }) {
  return (
    <span className={`provider-list__badge ${value ? 'is-on' : 'is-off'}`}>
      {value ? trueText : falseText}
    </span>
  )
}

function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={className ? `provider-list__tag ${className}` : 'provider-list__tag'}>
      {children}
    </span>
  )
}

export const ProviderListView: React.FC<ListViewClientProps> = (props) => {
  const { collectionSlug, hasCreatePermission, hasDeletePermission, newDocumentURL } = props
  const router = useRouter()
  const { setStepNav } = useStepNav()
  const { config, getEntityConfig } = useConfig()
  const { data, query, handlePageChange, handleSearchChange } = useListQuery()
  const [searchInput, setSearchInput] = useState(() => String(query?.search || ''))
  const [deletingId, setDeletingId] = useState<number | string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const collectionConfig = getEntityConfig({ collectionSlug })
  const adminBase = normalizePath(config.routes.admin || '/admin')
  const apiBase = normalizePath(config.routes.api || '/api')
  const docs = useMemo(() => (data?.docs || []) as unknown as ProviderDoc[], [data?.docs])
  const pluralLabel = labelText(collectionConfig?.labels?.plural, '列表')
  const singularLabel = labelText(collectionConfig?.labels?.singular, '记录')
  const description =
    typeof collectionConfig?.admin?.description === 'string'
      ? collectionConfig.admin.description
      : ''

  useEffect(() => {
    setStepNav([{ label: pluralLabel }])
  }, [pluralLabel, setStepNav])

  useEffect(() => {
    setSearchInput(String(query?.search || ''))
  }, [query?.search])

  const columns = useMemo(() => {
    if (collectionSlug === 'stock-providers') {
      return [
        { key: 'provider', label: '供应商' },
        { key: 'name', label: '名称' },
        { key: 'enabled', label: '启用' },
        { key: 'isDefault', label: '默认' },
        { key: 'apiKeyLast4', label: 'API Key（掩码）' },
        { key: 'sortOrder', label: '排序' },
      ]
    }
    return [
      { key: 'name', label: '名称' },
      { key: 'type', label: '类型' },
      { key: 'capabilities', label: '能力' },
      { key: 'enabled', label: '启用' },
      { key: 'defaults', label: '默认' },
      { key: 'apiKeyLast4', label: 'API Key（掩码）' },
      { key: 'sortOrder', label: '排序' },
    ]
  }, [collectionSlug])

  const editURL = (id: number | string) =>
    `${adminBase}/collections/${collectionSlug}/${encodeURIComponent(String(id))}`

  const handleDelete = async (doc: ProviderDoc) => {
    const title = String(doc.name || doc.provider || doc.id)
    if (!window.confirm(`确定删除「${title}」吗？删除后不可恢复。`)) return
    setDeletingId(doc.id)
    setError(null)
    try {
      const response = await fetch(`${apiBase}/${collectionSlug}/${encodeURIComponent(String(doc.id))}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!response.ok) {
        let message = `删除失败（HTTP ${response.status}）`
        try {
          const body = (await response.json()) as { errors?: Array<{ message?: string }>; message?: string }
          if (body?.message) message = body.message
          else if (body?.errors?.[0]?.message) message = body.errors[0].message
        } catch {
          // ignore
        }
        throw new Error(message)
      }
      router.refresh()
      if (query?.page && query.page > 1 && docs.length === 1) {
        await handlePageChange?.(query.page - 1)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setDeletingId(null)
    }
  }

  const renderCell = (doc: ProviderDoc, key: string) => {
    if (key === 'provider') {
      return <span className={`provider-list__provider is-${String(doc.provider || '')}`}>{String(doc.provider || '')}</span>
    }
    if (key === 'name') {
      const sub =
        collectionSlug === 'ai-providers'
          ? [doc.model, doc.baseUrl].filter((item) => typeof item === 'string' && item).join(' · ')
          : ''
      return (
        <div className="provider-list__name">
          <strong>{String(doc.name || '—')}</strong>
          {sub ? <small>{sub}</small> : null}
        </div>
      )
    }
    if (key === 'type') {
      const type = String(doc.type || '')
      return TYPE_LABELS[type] || type || '—'
    }
    if (key === 'capabilities') {
      const caps = Array.isArray(doc.capabilities) ? doc.capabilities.map(String) : []
      return (
        <span className="provider-list__tags">
          {caps.length > 0
            ? caps.map((cap) => <Tag key={cap}>{CAPABILITY_LABELS[cap] || cap}</Tag>)
            : '—'}
        </span>
      )
    }
    if (key === 'enabled') {
      return <BoolBadge value={doc.enabled !== false} trueText="已启用" falseText="已停用" />
    }
    if (key === 'isDefault') {
      return (
        <span className={`provider-list__badge ${doc.isDefault ? 'is-default' : 'is-off'}`}>
          {doc.isDefault ? '默认' : '否'}
        </span>
      )
    }
    if (key === 'defaults') {
      const defaults: string[] = []
      if (doc.defaultText) defaults.push('文本')
      if (doc.defaultFigure) defaults.push('配图')
      if (doc.defaultImage) defaults.push('生图')
      return defaults.length > 0 ? (
        <span className="provider-list__tags">
          {defaults.map((item) => (
            <Tag key={item} className="is-default">
              {item}
            </Tag>
          ))}
        </span>
      ) : (
        '—'
      )
    }
    if (key === 'apiKeyLast4') {
      const last4 = typeof doc.apiKeyLast4 === 'string' ? doc.apiKeyLast4.trim() : ''
      const className = last4 ? 'provider-list__mask' : 'provider-list__mask is-missing'
      return <code className={className}>{maskKey(doc.apiKeyLast4)}</code>
    }
    if (key === 'sortOrder') {
      return String(doc.sortOrder ?? 0)
    }
    return String(doc[key] ?? '—')
  }

  const totalPages = data?.totalPages || 1
  const currentPage = data?.page || query?.page || 1

  return (
    <div className={`collection-list provider-list provider-list--${collectionSlug}`}>
      <Gutter className="collection-list__wrap">
        <div className="provider-list__header">
          <div>
            <h1 className="provider-list__title">{pluralLabel}</h1>
            {description ? <p className="provider-list__desc">{description}</p> : null}
          </div>
          {hasCreatePermission && newDocumentURL ? (
            <Link className="btn btn--style-primary btn--size-medium" href={newDocumentURL}>
              新建{singularLabel}
            </Link>
          ) : null}
        </div>

        <div className="provider-list__toolbar">
          <form
            className="provider-list__search"
            onSubmit={(event) => {
              event.preventDefault()
              void handleSearchChange?.(searchInput.trim())
            }}
          >
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={`搜索${pluralLabel}`}
              aria-label={`搜索${pluralLabel}`}
            />
            <button type="submit" className="btn btn--style-secondary btn--size-medium">
              搜索
            </button>
            {searchInput ? (
              <button
                type="button"
                className="btn btn--style-secondary btn--size-medium"
                onClick={() => {
                  setSearchInput('')
                  void handleSearchChange?.('')
                }}
              >
                清空
              </button>
            ) : null}
          </form>
          <span className="provider-list__count">共 {data?.totalDocs ?? docs.length} 条</span>
        </div>

        {error ? (
          <div className="provider-list__alert" role="alert">
            {error}
          </div>
        ) : null}

        {docs.length === 0 ? (
          <div className="provider-list__empty">
            <p>暂无{singularLabel}记录</p>
            {hasCreatePermission && newDocumentURL ? (
              <Link className="btn btn--style-primary btn--size-medium" href={newDocumentURL}>
                新建{singularLabel}
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="table-wrap provider-list__table-wrap">
            <table className="table provider-list__table" cellPadding={0} cellSpacing={0}>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key}>{column.label}</th>
                  ))}
                  <th className="provider-list__actions-head">操作</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc, index) => {
                  const href = editURL(doc.id)
                  return (
                    <tr
                      key={String(doc.id)}
                      className={`row-${index + 1} provider-list__row`}
                      data-id={doc.id}
                      tabIndex={0}
                      role="link"
                      aria-label={`编辑 ${String(doc.name || doc.provider || doc.id)}`}
                      onClick={(event) => {
                        const target = event.target as HTMLElement | null
                        if (target?.closest('a, button, input, select, textarea')) return
                        router.push(href)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          router.push(href)
                        }
                      }}
                    >
                      {columns.map((column) => (
                        <td key={column.key} className={`cell-${column.key}`}>
                          {renderCell(doc, column.key)}
                        </td>
                      ))}
                      <td className="provider-list__actions">
                        <Link
                          className="btn btn--style-secondary btn--size-small"
                          href={href}
                          onClick={(event) => event.stopPropagation()}
                        >
                          编辑
                        </Link>
                        {hasDeletePermission !== false ? (
                          <button
                            type="button"
                            className="btn btn--style-secondary btn--size-small provider-list__delete"
                            disabled={deletingId === doc.id}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              void handleDelete(doc)
                            }}
                          >
                            {deletingId === doc.id ? '删除中…' : '删除'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 ? (
          <div className="provider-list__pagination">
            <button
              type="button"
              className="btn btn--style-secondary btn--size-small"
              disabled={currentPage <= 1}
              onClick={() => void handlePageChange?.(currentPage - 1)}
            >
              上一页
            </button>
            <span>
              第 {currentPage} / {totalPages} 页
            </span>
            <button
              type="button"
              className="btn btn--style-secondary btn--size-small"
              disabled={currentPage >= totalPages}
              onClick={() => void handlePageChange?.(currentPage + 1)}
            >
              下一页
            </button>
          </div>
        ) : null}
      </Gutter>
    </div>
  )
}
