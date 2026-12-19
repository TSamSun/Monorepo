'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'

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
  onClose: () => void
  onInsert: (media: MediaItem, fields: MediaInsertFields) => void
}

const TABS: Array<{ id: MediaTab; label: string }> = [
  { id: 'library', label: '媒体库' },
  { id: 'stock', label: '图库' },
  { id: 'ai', label: 'AI 生图' },
  { id: 'svg', label: 'SVG 转 PNG' },
]

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string; code?: string }
    if (body?.error) return body.error
  } catch {
    // ignore
  }
  return `请求失败（HTTP ${response.status}）`
}

export const MediaPicker: React.FC<MediaPickerProps> = ({ initialTab = 'library', onClose, onInsert }) => {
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

  // 图库
  const [stockProvider, setStockProvider] = useState<'pexels' | 'unsplash' | 'pixabay'>('pexels')
  const [stockStatuses, setStockStatuses] = useState<StockProviderStatus[]>([])
  const [stockQuery, setStockQuery] = useState('')
  const [stockItems, setStockItems] = useState<StockItem[]>([])
  const [stockLoading, setStockLoading] = useState(false)
  const [stockTotal, setStockTotal] = useState(0)

  // AI
  const [aiStatuses, setAiStatuses] = useState<AiProviderStatus[]>([])
  const [aiProvider, setAiProvider] = useState('mock')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)

  // SVG
  const [svgCode, setSvgCode] = useState('')
  const [svgAlt, setSvgAlt] = useState('')
  const [svgCaption, setSvgCaption] = useState('')
  const [svgCredit, setSvgCredit] = useState('')
  const [svgLoading, setSvgLoading] = useState(false)
  const [svgResult, setSvgResult] = useState<{ media: MediaItem; markdown: string } | null>(null)
  const svgFileRef = useRef<HTMLInputElement | null>(null)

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
        setStockProvider((current) => {
          const currentStatus = providers.find((provider) => provider.id === current)
          if (currentStatus?.configured) return current
          const firstConfigured = providers.find((provider) => provider.configured)
          return firstConfigured
            ? (firstConfigured.id as 'pexels' | 'unsplash' | 'pixabay')
            : current
        })
      }
      if (aiRes.ok) {
        const data = (await aiRes.json()) as { providers?: AiProviderStatus[] }
        setAiStatuses(data.providers ?? [])
      }
    } catch {
      // 状态读取失败不阻塞界面，具体操作时会提示
    }
  }, [])

  useEffect(() => {
    void fetchMedia('')
    void fetchStatuses()
  }, [fetchMedia, fetchStatuses])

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
      setNotice('已删除')
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
    } finally {
      setBusy(null)
    }
  }

  const handleStockSearch = async () => {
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
      setNotice(data.mock ? '已生成 Mock 演示图并保存到媒体库' : '已生成图片并保存到媒体库')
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

  const handleSvgConvert = async (insertAfter = false) => {
    if (!svgCode.trim()) {
      setError('请粘贴 SVG 代码或上传 .svg 文件')
      return
    }
    setSvgLoading(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/media-tools/svg-to-png', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          svg: svgCode,
          alt: svgAlt,
          caption: svgCaption,
          credit: svgCredit,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as {
        media?: MediaItem
        markdown?: string
        width?: number
        height?: number
      }
      if (!data.media) throw new Error('转换响应缺少媒体信息')
      const result = { media: data.media, markdown: data.markdown || '' }
      setSvgResult(result)
      setMediaItems((prev) => [data.media as MediaItem, ...prev])
      setNotice(`已转换为 2x PNG（${data.width}×${data.height}）并保存到媒体库`)
      if (insertAfter) {
        onInsert(data.media, {
          alt: data.media.alt || '',
          caption: data.media.caption || '',
          credit: data.media.credit || '',
        })
      }
    } catch (err) {
      setSvgResult(null)
      setError(err instanceof Error ? err.message : 'SVG 转换失败')
    } finally {
      setSvgLoading(false)
    }
  }

  const handleSvgFile = async (file: File) => {
    setError(null)
    if (file.size > 200 * 1024) {
      setError('SVG 文件超过大小限制（最大 200KB）')
      return
    }
    try {
      const text = await file.text()
      setSvgCode(text)
      if (!svgAlt) setSvgAlt(file.name.replace(/\.svg$/i, ''))
    } catch {
      setError('读取 SVG 文件失败')
    } finally {
      if (svgFileRef.current) svgFileRef.current.value = ''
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

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice('已复制 Markdown')
    } catch {
      setError('复制失败，请手动选择文本复制')
    }
  }

  return (
    <div className="media-picker-overlay" role="dialog" aria-modal="true" aria-label="插入图片与素材">
      <div className="media-picker">
        <div className="media-picker-header">
          <div>
            <strong>插入图片 / 素材</strong>
            <span className="media-picker-subtitle">
              所有素材仅管理员可见；上传与转换均通过服务端完成并保存到媒体库。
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
                    setStockProvider(event.target.value as 'pexels' | 'unsplash' | 'pixabay')
                    setStockItems([])
                    setStockTotal(0)
                    setNotice(null)
                    setError(null)
                  }}
                >
                  <option value="pexels">Pexels</option>
                  <option value="unsplash">Unsplash</option>
                  <option value="pixabay">Pixabay</option>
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
                />
                <button type="button" className="is-primary" onClick={() => void handleStockSearch()} disabled={stockLoading}>
                  {stockLoading ? '搜索中…' : '搜索图库'}
                </button>
              </div>
              <div className="media-picker-meta">
                {stockStatuses.map((status) => (
                  <span key={status.id} className={status.configured ? 'is-ok' : 'is-pending'}>
                    {status.name}：{status.configured ? '已配置' : `待配置 ${status.requiredEnv}`}
                  </span>
                ))}
                {stockItems.length > 0 && <span> · 找到 {stockTotal} 张</span>}
              </div>
              {stockItems.length === 0 ? (
                <div className="media-picker-empty">
                  搜索后选择图片，点击「下载原图」保存到媒体库，并记录作者、来源链接与许可信息。
                </div>
              ) : (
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
                {aiStatuses.map((provider) => (
                  <span key={provider.id} className={provider.configured ? 'is-ok' : 'is-pending'}>
                    {provider.name}：{provider.configured ? '可用' : `待接入${provider.requiredEnv ? `（${provider.requiredEnv}）` : ''}`}
                  </span>
                ))}
              </div>
              <div className="media-picker-form">
                <label>
                  生图 Provider
                  <select value={aiProvider} onChange={(event) => setAiProvider(event.target.value)}>
                    {aiStatuses.length === 0 && <option value="mock">Mock 演示</option>}
                    {aiStatuses.map((provider) => (
                      <option key={provider.id} value={provider.id} disabled={!provider.configured}>
                        {provider.name}
                        {provider.configured ? '' : '（待接入）'}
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
                    disabled={aiLoading}
                  >
                    {aiLoading ? '生成中…' : '生成并保存到媒体库'}
                  </button>
                  <button type="button" onClick={() => void handleAiGenerate(true)} disabled={aiLoading}>
                    生成并直接插入
                  </button>
                </div>
                <p className="media-picker-hint">
                  真实厂商尚未选定，当前仅提供 Mock 演示图；密钥只会配置在服务端环境变量，不会发送到浏览器。
                </p>
              </div>
            </div>
          )}

          {activeTab === 'svg' && (
            <div className="media-picker-pane">
              <div className="media-picker-toolbar">
                <button type="button" onClick={() => svgFileRef.current?.click()}>
                  上传 .svg 文件
                </button>
                <input
                  ref={svgFileRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  style={{ display: 'none' }}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void handleSvgFile(file)
                  }}
                />
                <span className="media-picker-meta-inline">
                  服务端严格清洗（移除 script / foreignObject / on* 事件 / 外部引用），输出 2x PNG。
                </span>
              </div>
              <div className="media-picker-form">
                <label>
                  SVG 代码
                  <textarea
                    rows={8}
                    value={svgCode}
                    onChange={(event) => setSvgCode(event.target.value)}
                    placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">…</svg>'}
                    spellCheck={false}
                  />
                </label>
                <div className="media-picker-form-row">
                  <label>
                    alt
                    <input value={svgAlt} onChange={(event) => setSvgAlt(event.target.value)} placeholder="替代文本" />
                  </label>
                  <label>
                    caption
                    <input
                      value={svgCaption}
                      onChange={(event) => setSvgCaption(event.target.value)}
                      placeholder="图片说明（可选）"
                    />
                  </label>
                  <label>
                    credit
                    <input
                      value={svgCredit}
                      onChange={(event) => setSvgCredit(event.target.value)}
                      placeholder="来源署名（可选）"
                    />
                  </label>
                </div>
                <div className="media-picker-form-actions">
                  <button
                    type="button"
                    className="is-primary"
                    onClick={() => void handleSvgConvert(true)}
                    disabled={svgLoading}
                  >
                    {svgLoading ? '转换中…' : '转换为 2x PNG 并插入'}
                  </button>
                  <button type="button" onClick={() => void handleSvgConvert(false)} disabled={svgLoading}>
                    仅转换预览
                  </button>
                </div>
                {svgResult && (
                  <div className="media-picker-svg-result">
                    <img src={svgResult.media.url} alt={svgResult.media.alt || 'SVG 转 PNG 预览'} />
                    <div>
                      <div className="media-picker-url">{svgResult.media.url}</div>
                      <div className="media-picker-form-actions">
                        <button
                          type="button"
                          className="is-primary"
                          onClick={() =>
                            onInsert(svgResult.media, {
                              alt: svgAlt.trim() || svgResult.media.alt || '',
                              caption: svgCaption.trim() || svgResult.media.caption || '',
                              credit: svgCredit.trim() || svgResult.media.credit || '',
                            })
                          }
                        >
                          插入当前编辑器
                        </button>
                        <button type="button" onClick={() => void copyText(svgResult.markdown)}>
                          复制 Markdown
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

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
                  插入当前编辑器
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
    </div>
  )
}
