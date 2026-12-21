'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useModalFocusTrap } from './modal-focus'
import type {
  AiProviderStatus,
  MediaInsertFields,
  MediaItem,
  MediaTab,
  StockItem,
  StockProviderStatus,
} from './media-types'

interface MediaPickerProps {
  initialTab?: MediaTab
  mode?: 'insert' | 'replace'
  onClose: () => void
  onInsert: (media: MediaItem, fields: MediaInsertFields) => void
}

interface MediaEditDraft {
  id: number | string
  alt: string
  caption: string
  credit: string
  author: string
  authorUsername: string
  authorUrl: string
  sourceUrl: string
  license: string
}

const TABS: Array<{ id: MediaTab; label: string }> = [
  { id: 'library', label: '媒体库' },
  { id: 'stock', label: '图库' },
  { id: 'ai', label: 'AI 生图' },
]

const STOCK_SETTINGS_URL = '/admin/collections/stock-providers'
const AI_SETTINGS_URL = '/admin/collections/ai-providers'

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string; code?: string }
    if (body?.error) return body.error
  } catch {
    // ignore
  }
  return `请求失败（HTTP ${response.status}）`
}

export const MediaPicker: React.FC<MediaPickerProps> = ({
  initialTab = 'library',
  mode = 'insert',
  onClose,
  onInsert,
}) => {
  const [activeTab, setActiveTab] = useState<MediaTab>(initialTab)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  // 媒体库
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [mediaQuery, setMediaQuery] = useState('')
  const [mediaLoading, setMediaLoading] = useState(false)
  const [mediaTotal, setMediaTotal] = useState(0)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // 媒体库元数据编辑
  const [editing, setEditing] = useState<MediaEditDraft | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const pickerRef = useRef<HTMLDivElement | null>(null)
  const editRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const editAltRef = useRef<HTMLInputElement | null>(null)

  useModalFocusTrap({
    active: true,
    containerRef: editing ? editRef : pickerRef,
    initialFocusRef: editing ? editAltRef : searchInputRef,
    onEscape: () => {
      if (editing) {
        setEditing(null)
        setError(null)
        return
      }
      onClose()
    },
  })

  // 图库
  const [stockProvider, setStockProvider] = useState<'pexels' | 'unsplash' | 'pixabay' | ''>('')
  const [stockStatuses, setStockStatuses] = useState<StockProviderStatus[]>([])
  const [stockQuery, setStockQuery] = useState('')
  const [stockItems, setStockItems] = useState<StockItem[]>([])
  const [stockLoading, setStockLoading] = useState(false)
  const [stockTotal, setStockTotal] = useState(0)

  // AI
  const [aiStatuses, setAiStatuses] = useState<AiProviderStatus[]>([])
  const [aiProvider, setAiProvider] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)

  // 选中项（媒体库 / 图库导入 / AI 结果共用插入表单）
  const [selected, setSelected] = useState<{
    media: MediaItem
    alt: string
    caption: string
    credit: string
    markdown: string
  } | null>(null)

  const fetchMedia = useCallback(async (query: string) => {
    setMediaLoading(true)
    try {
      const params = new URLSearchParams({ limit: '48' })
      if (query.trim()) params.set('q', query.trim())
      const response = await fetch(`/api/media-tools/media?${params.toString()}`, {
        credentials: 'same-origin',
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { docs?: MediaItem[]; totalDocs?: number }
      setMediaItems(Array.isArray(data.docs) ? data.docs : [])
      setMediaTotal(data.totalDocs ?? 0)
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取媒体库失败')
    } finally {
      setMediaLoading(false)
    }
  }, [])

  const pickStockProvider = useCallback(
    (providers: StockProviderStatus[], current: string): 'pexels' | 'unsplash' | 'pixabay' | '' => {
      const available = providers.filter((provider) => provider.enabled !== false)
      const currentStatus = current ? available.find((provider) => provider.id === current) : undefined
      if (currentStatus) return currentStatus.id
      const preferred =
        available.find((provider) => provider.isDefault && provider.configured) ||
        available.find((provider) => provider.configured) ||
        available.find((provider) => provider.isDefault) ||
        available[0]
      return preferred ? preferred.id : ''
    },
    [],
  )

  const fetchStatuses = useCallback(async () => {
    try {
      const [stockRes, aiRes] = await Promise.all([
        fetch('/api/media-tools/stock/status', { credentials: 'same-origin' }),
        fetch('/api/media-tools/ai/status', { credentials: 'same-origin' }),
      ])
      if (stockRes.ok) {
        const data = (await stockRes.json()) as { providers?: StockProviderStatus[] }
        const providers = data.providers ?? []
        setStockStatuses(providers)
        setStockProvider((current) => pickStockProvider(providers, current))
      }
      if (aiRes.ok) {
        const data = (await aiRes.json()) as {
          providers?: AiProviderStatus[]
          defaultProviderId?: string | null
        }
        const providers = data.providers ?? []
        setAiStatuses(providers)
        setAiProvider((current) => {
          if (current && providers.some((provider) => provider.id === current)) return current
          if (
            data.defaultProviderId &&
            providers.some((provider) => provider.id === data.defaultProviderId)
          ) {
            return data.defaultProviderId
          }
          return (
            providers.find((provider) => provider.isDefault)?.id ||
            providers[0]?.id ||
            ''
          )
        })
      }
    } catch {
      // 状态读取失败不阻塞界面，具体操作时会提示
    }
  }, [pickStockProvider])

  useEffect(() => {
    void fetchMedia('')
    void fetchStatuses()
  }, [fetchMedia, fetchStatuses])

  const availableStockStatuses = useMemo(
    () => stockStatuses.filter((status) => status.enabled !== false),
    [stockStatuses],
  )

  const currentStockStatus = useMemo(
    () => availableStockStatuses.find((status) => status.id === stockProvider) || null,
    [availableStockStatuses, stockProvider],
  )

  const stockReady = Boolean(currentStockStatus?.configured)

  const selectMedia = (media: MediaItem) => {
    setSelected({
      media,
      alt: media.alt || '',
      caption: media.caption || '',
      credit: media.credit || media.author || '',
      markdown: '',
    })
    setError(null)
    setNotice(null)
  }

  const openEdit = (media: MediaItem) => {
    setEditing({
      id: media.id,
      alt: media.alt || '',
      caption: media.caption || '',
      credit: media.credit || '',
      author: media.author || '',
      authorUsername: media.authorUsername || '',
      authorUrl: media.authorUrl || '',
      sourceUrl: media.sourceUrl || '',
      license: media.license || '',
    })
    setError(null)
    setNotice(null)
  }

  const handleSaveEdit = async () => {
    if (!editing) return
    setSavingEdit(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/media-tools/media', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(editing),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { media?: MediaItem }
      if (!data.media) throw new Error('更新响应缺少媒体信息')
      const updated = data.media
      setMediaItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      setSelected((prev) => {
        if (!prev || prev.media.id !== updated.id) return prev
        return {
          ...prev,
          media: updated,
          alt: updated.alt || '',
          caption: updated.caption || '',
          credit: updated.credit || updated.author || '',
        }
      })
      setEditing(null)
      setNotice('媒体元数据已保存')
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存元数据失败')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    setError(null)
    setNotice(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/media-tools/upload', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { media?: MediaItem }
      if (!data.media) throw new Error('上传响应缺少媒体信息')
      setMediaItems((prev) => [data.media as MediaItem, ...prev])
      setMediaTotal((prev) => prev + 1)
      selectMedia(data.media)
      setNotice('已上传到媒体库')
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDelete = async (media: MediaItem) => {
    if (!window.confirm('确定从媒体库删除这张图片吗？删除后不可恢复。')) return
    setBusy(`delete-${media.id}`)
    setError(null)
    try {
      const response = await fetch('/api/media-tools/media', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ id: media.id }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setMediaItems((prev) => prev.filter((item) => item.id !== media.id))
      setMediaTotal((prev) => Math.max(0, prev - 1))
      if (selected?.media.id === media.id) setSelected(null)
      if (editing?.id === media.id) setEditing(null)
      setNotice('已删除')
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setBusy(null)
    }
  }

  const handleStockSearch = async () => {
    if (!stockProvider) {
      setError('未启用图库供应商，请前往「设置 → 图库供应商」配置')
      return
    }
    if (!stockReady) {
      setError('当前图库供应商未配置 API Key，请前往「设置 → 图库供应商」配置')
      return
    }
    if (!stockQuery.trim()) {
      setError('请输入图库搜索关键词')
      return
    }
    setStockLoading(true)
    setError(null)
    setNotice(null)
    setStockItems([])
    setStockTotal(0)
    try {
      const params = new URLSearchParams({
        provider: stockProvider,
        query: stockQuery.trim(),
        perPage: '12',
      })
      const response = await fetch(`/api/media-tools/stock/search?${params.toString()}`, {
        credentials: 'same-origin',
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { items?: StockItem[]; total?: number }
      setStockItems(data.items ?? [])
      setStockTotal(data.total ?? 0)
      if (!data.items?.length) setNotice('没有找到匹配的图片，换个关键词试试')
    } catch (err) {
      setStockItems([])
      setStockTotal(0)
      setError(err instanceof Error ? err.message : '图库搜索失败')
    } finally {
      setStockLoading(false)
    }
  }

  const handleStockImport = async (item: StockItem) => {
    setBusy(`stock-${item.id}`)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/media-tools/stock/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ provider: item.provider, id: item.id }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { media?: MediaItem; markdown?: string }
      if (!data.media) throw new Error('导入响应缺少媒体信息')
      selectMedia(data.media)
      setNotice(`已下载原图到媒体库：${data.media.filename}`)
      setMediaItems((prev) => [data.media as MediaItem, ...prev])
    } catch (err) {
      setError(err instanceof Error ? err.message : '下载原图失败')
    } finally {
      setBusy(null)
    }
  }

  const handleAiGenerate = async (insertAfter = false) => {
    if (!aiProvider) {
      setError('请先在「设置 → AI 供应商」配置并启用生图供应商（openai-images / image）')
      return
    }
    if (!aiPrompt.trim()) {
      setError('请输入生图提示词')
      return
    }
    setAiLoading(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/media-tools/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ provider: aiProvider, prompt: aiPrompt.trim() }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as {
        media?: MediaItem
        markdown?: string
        mock?: boolean
      }
      if (!data.media) throw new Error('生成响应缺少媒体信息')
      setSelected({
        media: data.media,
        alt: data.media.alt || '',
        caption: data.media.caption || '',
        credit: data.media.credit || '',
        markdown: data.markdown || '',
      })
      setMediaItems((prev) => [data.media as MediaItem, ...prev])
      setNotice(
        data.mock
          ? '已生成 Mock 演示图（仅开发/测试）并保存到媒体库'
          : '已生成图片并保存到媒体库',
      )
      if (insertAfter) {
        onInsert(data.media, {
          alt: data.media.alt || '',
          caption: data.media.caption || '',
          credit: data.media.credit || '',
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 生图失败')
    } finally {
      setAiLoading(false)
    }
  }

  const handleInsertSelected = () => {
    if (!selected) return
    onInsert(selected.media, {
      alt: selected.alt.trim(),
      caption: selected.caption.trim(),
      credit: selected.credit.trim(),
    })
  }

  const currentAiProvider = aiStatuses.find((provider) => provider.id === aiProvider) || null

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="media-picker-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="插入图片与素材"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="media-picker" ref={pickerRef} tabIndex={-1}>
        <div className="media-picker-header">
          <div>
            <strong>{mode === 'replace' ? '更换图片 / 素材' : '插入图片 / 素材'}</strong>
            <span className="media-picker-subtitle">
              {mode === 'replace'
                ? '从媒体库、图库或 AI 生图选择替换图片，返回后点击保存生效。'
                : '所有素材仅管理员可见；上传、图库导入与 AI 生图均通过服务端完成并保存到媒体库。'}
            </span>
          </div>
          <button type="button" className="media-picker-close" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="media-picker-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? 'is-active' : ''}
              onClick={() => {
                setActiveTab(tab.id)
                setError(null)
                setNotice(null)
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="media-picker-alert is-error" role="alert">
            {error}
          </div>
        )}
        {notice && <div className="media-picker-alert is-notice">{notice}</div>}

        <div className="media-picker-body">
          {activeTab === 'library' && (
            <div className="media-picker-pane">
              <div className="media-picker-toolbar">
                <input
                  ref={searchInputRef}
                  type="search"
                  value={mediaQuery}
                  onChange={(event) => setMediaQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void fetchMedia(mediaQuery)
                    }
                  }}
                  placeholder="搜索 alt / caption / 文件名"
                />
                <button type="button" onClick={() => void fetchMedia(mediaQuery)} disabled={mediaLoading}>
                  {mediaLoading ? '搜索中…' : '搜索'}
                </button>
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? '上传中…' : '上传图片'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  style={{ display: 'none' }}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void handleUpload(file)
                  }}
                />
              </div>
              <div className="media-picker-meta">
                共 {mediaTotal} 个媒体；支持 JPEG / PNG / WebP / GIF / AVIF，单张最大 15MB。
              </div>
              {mediaItems.length === 0 && !mediaLoading ? (
                <div className="media-picker-empty">媒体库为空，上传第一张图片或从图库导入。</div>
              ) : (
                <div className="media-picker-grid">
                  {mediaItems.map((item) => (
                    <div
                      key={item.id}
                      className={`media-picker-card${selected?.media.id === item.id ? ' is-selected' : ''}`}
                    >
                      <button type="button" className="media-picker-thumb" onClick={() => selectMedia(item)}>
                        <img src={item.url} alt={item.alt || item.filename} loading="lazy" />
                      </button>
                      <div className="media-picker-card-info">
                        <span title={item.alt || item.filename}>{item.alt || item.filename}</span>
                        <small>
                          {item.source} · {item.width}×{item.height}
                        </small>
                      </div>
                      <div className="media-picker-card-actions">
                        <button type="button" onClick={() => selectMedia(item)}>
                          选择
                        </button>
                        <button type="button" onClick={() => openEdit(item)}>
                          编辑
                        </button>
                        <button
                          type="button"
                          className="is-danger"
                          onClick={() => void handleDelete(item)}
                          disabled={busy === `delete-${item.id}`}
                        >
                          {busy === `delete-${item.id}` ? '删除中…' : '删除'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'stock' && (
            <div className="media-picker-pane">
              <div className="media-picker-toolbar">
                <select
                  value={stockProvider}
                  onChange={(event) => {
                    setStockProvider(event.target.value as 'pexels' | 'unsplash' | 'pixabay' | '')
                    setStockItems([])
                    setStockTotal(0)
                    setNotice(null)
                    setError(null)
                  }}
                  disabled={availableStockStatuses.length === 0}
                >
                  {availableStockStatuses.length === 0 && <option value="">未启用图库供应商</option>}
                  {availableStockStatuses.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.name}
                      {status.configured ? '' : '（未配置）'}
                      {status.isDefault ? '（默认）' : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  value={stockQuery}
                  onChange={(event) => setStockQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void handleStockSearch()
                    }
                  }}
                  placeholder="搜索免费图库（如：minimal desk）"
                  disabled={!stockReady}
                />
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => void handleStockSearch()}
                  disabled={stockLoading || !stockReady}
                >
                  {stockLoading ? '搜索中…' : '搜索图库'}
                </button>
              </div>
              <div className="media-picker-meta">
                {availableStockStatuses.length === 0 && (
                  <span className="is-pending">
                    未启用任何图库供应商，
                    <a className="media-picker-link" href={STOCK_SETTINGS_URL} target="_blank" rel="noreferrer">
                      去设置配置
                    </a>
                  </span>
                )}
                {availableStockStatuses.map((status) => (
                  <span
                    key={status.id}
                    className={status.configured ? 'is-ok' : 'is-pending'}
                  >
                    {status.name}：
                    {status.configured
                      ? status.source === 'env'
                        ? '已配置（环境变量兜底）'
                        : '已配置'
                      : '未配置'}
                    {status.isDefault ? ' · 默认' : ''}
                  </span>
                ))}
                {availableStockStatuses.length > 0 && (
                  <a className="media-picker-link" href={STOCK_SETTINGS_URL} target="_blank" rel="noreferrer">
                    去设置配置
                  </a>
                )}
                {stockItems.length > 0 && <span> · 找到 {stockTotal} 张</span>}
              </div>
              {!stockReady && availableStockStatuses.length > 0 && (
                <div className="media-picker-empty">
                  当前图库供应商「{currentStockStatus?.name || stockProvider}」未配置 API Key，
                  请前往
                  <a className="media-picker-link" href={STOCK_SETTINGS_URL} target="_blank" rel="noreferrer">
                    设置 → 图库供应商
                  </a>
                  配置后再搜索；文章编辑器内不填写密钥。
                </div>
              )}
              {stockReady && stockItems.length === 0 ? (
                <div className="media-picker-empty">
                  搜索后选择图片，点击「下载原图」保存到媒体库，并记录作者、来源链接与许可信息。
                </div>
              ) : null}
              {stockItems.length > 0 && (
                <div className="media-picker-grid">
                  {stockItems.map((item) => (
                    <div
                      key={`${item.provider}-${item.id}`}
                      className={`media-picker-card${selected?.media.providerId === item.id ? ' is-selected' : ''}`}
                    >
                      <div className="media-picker-thumb">
                        <img src={item.thumbnailUrl} alt={item.title} loading="lazy" />
                      </div>
                      <div className="media-picker-card-info">
                        <span title={item.title}>{item.title}</span>
                        <small>
                          {item.author || '未知作者'} · {item.provider} · {item.license}
                        </small>
                      </div>
                      <div className="media-picker-card-actions">
                        <button
                          type="button"
                          className="is-primary"
                          onClick={() => void handleStockImport(item)}
                          disabled={busy === `stock-${item.id}`}
                        >
                          {busy === `stock-${item.id}` ? '下载中…' : '下载原图'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="media-picker-pane">
              <div className="media-picker-meta">
                {aiStatuses.length === 0 && (
                  <span className="is-pending">
                    尚未配置可用的 AI 生图供应商，
                    <a className="media-picker-link" href={AI_SETTINGS_URL} target="_blank" rel="noreferrer">
                      去设置配置
                    </a>
                  </span>
                )}
                {aiStatuses.map((provider) => (
                  <span key={provider.id} className={provider.configured ? 'is-ok' : 'is-pending'}>
                    {provider.name}：{provider.configured ? '可用' : '不可用'}
                    {provider.mock ? ' · Mock（仅开发/测试）' : ''}
                    {provider.isDefault ? ' · 默认' : ''}
                  </span>
                ))}
                {aiStatuses.length > 0 && (
                  <a className="media-picker-link" href={AI_SETTINGS_URL} target="_blank" rel="noreferrer">
                    去设置配置
                  </a>
                )}
              </div>
              {aiStatuses.length === 0 ? (
                <div className="media-picker-empty">
                  请在
                  <a className="media-picker-link" href={AI_SETTINGS_URL} target="_blank" rel="noreferrer">
                    设置 → AI 供应商
                  </a>
                  新增类型为「OpenAI 兼容生图（openai-images）」、勾选生图（image）能力并启用的供应商。
                </div>
              ) : (
                <div className="media-picker-form">
                  <label>
                    生图供应商
                    <select value={aiProvider} onChange={(event) => setAiProvider(event.target.value)}>
                      {aiStatuses.map((provider) => (
                        <option key={provider.id} value={provider.id} disabled={!provider.configured}>
                          {provider.name}
                          {provider.model ? ` · ${provider.model}` : ''}
                          {provider.isDefault ? '（默认）' : ''}
                          {provider.mock ? '（仅开发/测试）' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    提示词
                    <textarea
                      rows={3}
                      value={aiPrompt}
                      onChange={(event) => setAiPrompt(event.target.value)}
                      placeholder="描述想要的画面，例如：极简书桌、青瓷色调、柔和侧光"
                    />
                  </label>
                  <div className="media-picker-form-actions">
                    <button
                      type="button"
                      className="is-primary"
                      onClick={() => void handleAiGenerate(false)}
                      disabled={aiLoading || !aiProvider}
                    >
                      {aiLoading ? '生成中…' : '生成并保存到媒体库'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAiGenerate(true)}
                      disabled={aiLoading || !aiProvider}
                    >
                      生成并直接插入
                    </button>
                  </div>
                  <p className="media-picker-hint">
                    {currentAiProvider?.mock
                      ? '当前为 Mock 演示（仅开发/测试），生成占位图，不代表真实 AI 输出。'
                      : '生图供应商、模型与 API Key 在「设置 → AI 供应商」中管理；密钥仅服务端解密使用，不会发送到浏览器。'}
                    {currentAiProvider && !currentAiProvider.mock
                      ? ` 当前：${currentAiProvider.name}${currentAiProvider.imageSize ? ` · ${currentAiProvider.imageSize}` : ''}${currentAiProvider.imageQuality ? ` · ${currentAiProvider.imageQuality}` : ''}`
                      : ''}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {editing && (
          <div
            className="media-picker-edit-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="编辑媒体元数据"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setEditing(null)
            }}
          >
            <div className="media-picker-edit" ref={editRef} tabIndex={-1}>
              <div className="media-picker-edit-head">
                <strong>编辑媒体元数据</strong>
                <button type="button" onClick={() => setEditing(null)} aria-label="关闭编辑">
                  ✕
                </button>
              </div>
              <div className="media-picker-edit-body">
                <label>
                  alt（替代文本）
                  <input
                    ref={editAltRef}
                    value={editing.alt}
                    onChange={(event) =>
                      setEditing((prev) => (prev ? { ...prev, alt: event.target.value } : prev))
                    }
                  />
                </label>
                <label>
                  caption（图片说明）
                  <textarea
                    rows={2}
                    value={editing.caption}
                    onChange={(event) =>
                      setEditing((prev) => (prev ? { ...prev, caption: event.target.value } : prev))
                    }
                  />
                </label>
                <label>
                  credit（来源署名）
                  <input
                    value={editing.credit}
                    onChange={(event) =>
                      setEditing((prev) => (prev ? { ...prev, credit: event.target.value } : prev))
                    }
                  />
                </label>
                <div className="media-picker-form-row">
                  <label>
                    作者
                    <input
                      value={editing.author}
                      onChange={(event) =>
                        setEditing((prev) => (prev ? { ...prev, author: event.target.value } : prev))
                      }
                    />
                  </label>
                  <label>
                    作者用户名
                    <input
                      value={editing.authorUsername}
                      onChange={(event) =>
                        setEditing((prev) =>
                          prev ? { ...prev, authorUsername: event.target.value } : prev,
                        )
                      }
                    />
                  </label>
                </div>
                <div className="media-picker-form-row">
                  <label>
                    作者主页链接
                    <input
                      value={editing.authorUrl}
                      onChange={(event) =>
                        setEditing((prev) => (prev ? { ...prev, authorUrl: event.target.value } : prev))
                      }
                    />
                  </label>
                  <label>
                    来源页面链接
                    <input
                      value={editing.sourceUrl}
                      onChange={(event) =>
                        setEditing((prev) => (prev ? { ...prev, sourceUrl: event.target.value } : prev))
                      }
                    />
                  </label>
                </div>
                <label>
                  许可信息
                  <input
                    value={editing.license}
                    onChange={(event) =>
                      setEditing((prev) => (prev ? { ...prev, license: event.target.value } : prev))
                    }
                  />
                </label>
              </div>
              <div className="media-picker-form-actions">
                <button
                  type="button"
                  className="is-primary"
                  onClick={() => void handleSaveEdit()}
                  disabled={savingEdit}
                >
                  {savingEdit ? '保存中…' : '保存元数据'}
                </button>
                <button type="button" onClick={() => setEditing(null)} disabled={savingEdit}>
                  取消
                </button>
              </div>
            </div>
          </div>
        )}

        {selected && (
          <div className="media-picker-selected">
            <img src={selected.media.url} alt={selected.alt || selected.media.filename} />
            <div className="media-picker-selected-form">
              <div className="media-picker-selected-title">
                <strong>{selected.media.filename}</strong>
                <span>
                  {selected.media.width}×{selected.media.height} · {selected.media.source}
                  {selected.media.author ? ` · ${selected.media.author}` : ''}
                  {selected.media.authorUsername ? ` (@${selected.media.authorUsername})` : ''}
                  {selected.media.license ? ` · ${selected.media.license}` : ''}
                </span>
              </div>
              <div className="media-picker-form-row">
                <label>
                  alt
                  <input
                    value={selected.alt}
                    onChange={(event) =>
                      setSelected((prev) => (prev ? { ...prev, alt: event.target.value } : prev))
                    }
                    placeholder="替代文本"
                  />
                </label>
                <label>
                  caption
                  <input
                    value={selected.caption}
                    onChange={(event) =>
                      setSelected((prev) => (prev ? { ...prev, caption: event.target.value } : prev))
                    }
                    placeholder="图片说明"
                  />
                </label>
                <label>
                  credit
                  <input
                    value={selected.credit}
                    onChange={(event) =>
                      setSelected((prev) => (prev ? { ...prev, credit: event.target.value } : prev))
                    }
                    placeholder="来源署名"
                  />
                </label>
              </div>
              <div className="media-picker-form-actions">
                <button type="button" className="is-primary" onClick={handleInsertSelected}>
                  {mode === 'replace' ? '使用这张图片' : '插入当前编辑器'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null)
                    setNotice(null)
                  }}
                >
                  取消选择
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
