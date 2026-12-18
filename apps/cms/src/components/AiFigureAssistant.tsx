'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { MediaInsertFields, MediaItem } from './media-types'

export interface AiFigureSelection {
  text: string
  title?: string
  context?: string
  anchorRect?: {
    top: number
    left: number
    bottom: number
    right: number
  } | null
}

export interface AiFigureProviderOption {
  id: string
  name: string
  type: 'openai-compatible' | 'anthropic' | 'napkin'
  model: string
  mock: boolean
  isDefault: boolean
  capabilities: string[]
  source?: string
  timeoutSeconds?: number
}

interface AiFigureStatusResponse {
  configured: boolean
  provider: string
  model: string | null
  mock: boolean
  missingEnv: string[]
  providerId?: string | null
  providerName?: string | null
  defaultProviderId?: string | null
  providers?: AiFigureProviderOption[]
  napkin?: {
    available: boolean
    label?: string
    missingEnv?: string[]
    timeoutSeconds?: number
  }
}

interface AiFigureProviderSummary {
  id: string
  name?: string
  type?: string
  model: string
  mock: boolean
}

interface AiFigureGenerateResponse {
  media?: MediaItem
  alt?: string
  caption?: string
  credit?: string
  width?: number
  height?: number
  provider?: AiFigureProviderSummary
  mock?: boolean
}

interface AiFigureResult {
  media: MediaItem
  width?: number
  height?: number
  provider?: AiFigureProviderSummary
  mock: boolean
}

interface AiFigureAssistantProps {
  selection: AiFigureSelection
  onClose: () => void
  onInsert: (media: MediaItem, fields: MediaInsertFields) => void
}

type Stage = 'menu' | 'loading' | 'preview' | 'error'

function excerpt(value: string, max = 96): string {
  const compact = value.replace(/\s+/g, ' ').trim()
  if (compact.length <= max) return compact
  return `${compact.slice(0, max)}…`
}

function providerTypeLabel(type: string): string {
  if (type === 'napkin') return 'Napkin AI'
  if (type === 'anthropic') return 'Anthropic'
  return 'OpenAI 兼容'
}

function providerOptionHint(provider: AiFigureProviderOption): string {
  if (provider.type === 'anthropic') return '适配器接口预留，暂未实现'
  if (provider.type === 'napkin') {
    return `${provider.name} · ${provider.model || 'napkin-v1'} · 异步生成 PNG（约 10–60 秒，最长 ${
      provider.timeoutSeconds || 90
    } 秒）`
  }
  if (provider.mock) return `Mock 演示 · ${provider.model || 'mock'}`
  return `${providerTypeLabel(provider.type)} · ${provider.model || '已配置'} · 生成 SVG → PNG`
}

export const AiFigureAssistant: React.FC<AiFigureAssistantProps> = ({
  selection,
  onClose,
  onInsert,
}) => {
  const [stage, setStage] = useState<Stage>('menu')
  const [status, setStatus] = useState<AiFigureStatusResponse | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiFigureResult | null>(null)
  const [alt, setAlt] = useState('')
  const [caption, setCaption] = useState('')
  const [credit, setCredit] = useState('')
  const [activeProvider, setActiveProvider] = useState<AiFigureProviderOption | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let cancelled = false
    setStatusLoading(true)
    fetch('/api/ai-figure/status', { credentials: 'same-origin' })
      .then(async (response) => {
        if (!response.ok) return null
        return (await response.json()) as AiFigureStatusResponse
      })
      .then((data) => {
        if (cancelled) return
        if (data) setStatus(data)
      })
      .catch(() => {
        // 状态读取失败时仍允许点击生成，由生成接口返回明确错误
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const handleGenerate = async (provider: AiFigureProviderOption) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setActiveProvider(provider)
    setStage('loading')
    setError(null)
    setResult(null)
    const timeoutMs =
      provider.type === 'napkin'
        ? Math.max(95_000, (provider.timeoutSeconds || 90) * 1000 + 5_000)
        : 35_000
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    try {
      const response = await fetch('/api/ai-figure/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          text: selection.text,
          title: selection.title,
          context: selection.context,
          providerId: provider.id,
        }),
        signal: controller.signal,
      })
      if (!response.ok) {
        let detail = `请求失败（HTTP ${response.status}）`
        try {
          const body = (await response.json()) as { error?: string }
          if (body?.error) detail = body.error
        } catch {
          // 忽略非 JSON 错误响应
        }
        throw new Error(detail)
      }
      const data = (await response.json()) as AiFigureGenerateResponse
      if (!data.media || !data.media.url) {
        throw new Error('生成响应缺少媒体信息')
      }
      setResult({
        media: data.media,
        width: data.width,
        height: data.height,
        provider: data.provider,
        mock: Boolean(data.mock ?? data.provider?.mock),
      })
      setAlt(data.alt || data.media.alt || '')
      setCaption(data.caption || data.media.caption || '')
      setCredit(data.credit || data.media.credit || '')
      setStage('preview')
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        if (timedOut) {
          setError(
            provider.type === 'napkin'
              ? `${provider.name} 生成超时（${Math.round(timeoutMs / 1000)} 秒），请稍后重试`
              : `${provider.name} 配图生成超时，请稍后重试`,
          )
          setStage('error')
        }
        return
      }
      setError(err instanceof Error ? err.message : 'AI 配图生成失败')
      setStage('error')
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  const providers = useMemo<AiFigureProviderOption[]>(() => {
    if (Array.isArray(status?.providers) && status.providers.length > 0) {
      return status.providers
    }
    if (status?.providerId && status.providerName) {
      return [
        {
          id: status.providerId,
          name: status.providerName,
          type: status.provider === 'napkin' ? 'napkin' : 'openai-compatible',
          model: status.model || '',
          mock: Boolean(status.mock),
          isDefault: true,
          capabilities: ['figure'],
        },
      ]
    }
    return []
  }, [status])

  const menuStyle = useMemo<React.CSSProperties>(() => {
    if (typeof window === 'undefined') return { position: 'fixed', top: 120, left: 24 }
    const width = 340
    const estimatedHeight = Math.min(460, 150 + providers.length * 68)
    const anchor = selection.anchorRect
    const top = anchor
      ? Math.min(
          Math.max(12, anchor.bottom + 6),
          Math.max(12, window.innerHeight - estimatedHeight - 12),
        )
      : Math.min(120, Math.max(12, window.innerHeight - estimatedHeight - 12))
    const left = anchor
      ? Math.min(Math.max(12, anchor.left), Math.max(12, window.innerWidth - width - 12))
      : Math.max(12, window.innerWidth / 2 - width / 2)
    return { position: 'fixed', top, left, width }
  }, [selection.anchorRect, providers.length])

  if (stage === 'menu') {
    return createPortal(
      <>
        <div className="ai-figure-menu-backdrop" onClick={onClose} aria-hidden="true" />
        <div className="ai-figure-menu" role="menu" aria-label="AI 配图" style={menuStyle}>
          <div className="ai-figure-menu__head">
            <strong>AI 配图</strong>
            <span>根据选中文字生成配图并插入光标位置</span>
          </div>
          <div className="ai-figure-menu__selection">“{excerpt(selection.text, 72)}”</div>
          {statusLoading && !status && (
            <div className="ai-figure-menu__empty">正在读取 AI 供应商配置…</div>
          )}
          {!statusLoading && providers.length === 0 && (
            <div className="ai-figure-menu__empty">
              未配置可用的配图供应商，请在后台「设置 → AI 供应商」中添加并启用。
            </div>
          )}
          {providers.map((provider) => {
            const disabled = provider.type === 'anthropic'
            return (
              <button
                key={provider.id}
                type="button"
                role="menuitem"
                className="ai-figure-menu__item"
                disabled={disabled}
                aria-disabled={disabled}
                title={disabled ? 'Anthropic 适配器接口预留，尚未实现' : providerOptionHint(provider)}
                onClick={() => void handleGenerate(provider)}
              >
                <span className="ai-figure-menu__item-main">
                  <strong>
                    {provider.name}
                    {provider.model ? <small className="ai-figure-model"> · {provider.model}</small> : null}
                  </strong>
                  {provider.isDefault && <em className="ai-figure-badge is-ready">默认</em>}
                  {provider.mock && <em className="ai-figure-badge is-mock">Mock</em>}
                  {disabled && <em className="ai-figure-badge is-muted">待实现</em>}
                </span>
                <small>{providerOptionHint(provider)}</small>
              </button>
            )
          })}
        </div>
      </>,
      document.body,
    )
  }

  const dialogTitle =
    stage === 'preview'
      ? 'AI 配图预览'
      : stage === 'error'
        ? 'AI 配图生成失败'
        : 'AI 配图生成中'

  const resultProvider = result?.provider
  const resultProviderLabel = resultProvider
    ? result.mock
      ? `${resultProvider.name || 'Mock 演示'} · ${resultProvider.model || 'mock'}`
      : `${resultProvider.name || resultProvider.model || 'AI 供应商'} · ${resultProvider.model || ''}`
    : ''

  const providerLabel =
    stage === 'preview' && result
      ? resultProviderLabel
      : stage === 'loading' && activeProvider
        ? `${activeProvider.name} · ${activeProvider.model || providerTypeLabel(activeProvider.type)}`
        : '错误'

  const activeProviderName = activeProvider?.name || 'AI 供应商'
  const activeIsNapkin = activeProvider?.type === 'napkin'

  return createPortal(
    <div
      className="ai-figure-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="ai-figure-dialog" role="dialog" aria-modal="true" aria-label={dialogTitle}>
        <div className="ai-figure-dialog__header">
          <div>
            <strong>{dialogTitle}</strong>
            <span className={`ai-figure-badge${stage === 'preview' && result?.mock ? ' is-mock' : ''}`}>
              {providerLabel}
            </span>
          </div>
          <button
            type="button"
            className="ai-figure-close"
            onClick={onClose}
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <div className="ai-figure-dialog__body">
          <div className="ai-figure-selection-quote">
            选中文字：“{excerpt(selection.text, 140)}”
          </div>

          {stage === 'loading' && (
            <div className="ai-figure-loading" role="status">
              <div className="ai-figure-spinner" aria-hidden="true" />
              <div>
                <strong>
                  {activeIsNapkin
                    ? `正在用 ${activeProviderName} 生成 PNG 配图…`
                    : `正在用 ${activeProviderName} 生成 SVG 配图…`}
                </strong>
                <p>
                  {activeIsNapkin
                    ? '正在异步提交、轮询状态并下载 PNG，校验后上传 COS，最长等待 90 秒。'
                    : '生成后将依次执行 SVG 安全清洗、2x PNG 转换并上传 COS，再显示预览。'}
                </p>
              </div>
            </div>
          )}

          {stage === 'error' && (
            <div className="ai-figure-error" role="alert">
              <strong>生成失败，未插入任何内容</strong>
              <p>{error || 'AI 配图生成失败，请稍后重试'}</p>
            </div>
          )}

          {stage === 'preview' && result && (
            <>
              <div className="ai-figure-preview">
                <img src={result.media.url} alt={alt || 'AI 配图预览'} />
              </div>
              <div className="ai-figure-meta">
                {result.width && result.height ? `${result.width}×${result.height} · ` : ''}
                {resultProvider
                  ? `${resultProvider.name || providerTypeLabel(resultProvider.type || '')} · ${
                      resultProvider.model || ''
                    } · `
                  : ''}
                {resultProvider?.type === 'napkin'
                  ? 'PNG 校验 → COS · Free 套餐可能带水印'
                  : 'SVG 安全清洗 → 2x PNG → COS'}
                {result.mock ? ' · Mock 演示，非真实输出' : ''}
              </div>
              <div className="ai-figure-fields">
                <label>
                  alt（替代文本）
                  <input
                    value={alt}
                    onChange={(event) => setAlt(event.target.value)}
                    placeholder="图片替代文本"
                  />
                </label>
                <label>
                  caption（图片说明）
                  <textarea
                    rows={2}
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                    placeholder="显示在图片下方"
                  />
                </label>
                <label>
                  credit（来源署名，可选）
                  <input
                    value={credit}
                    onChange={(event) => setCredit(event.target.value)}
                    placeholder={`例如：AI 配图（${resultProvider?.name || 'DeepSeek'}）`}
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <div className="ai-figure-dialog__actions">
          {stage === 'loading' && (
            <button type="button" className="immersive-btn" onClick={onClose}>
              取消
            </button>
          )}
          {stage === 'error' && (
            <>
              <button type="button" className="immersive-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="immersive-btn is-primary"
                disabled={!activeProvider}
                onClick={() => {
                  if (activeProvider) void handleGenerate(activeProvider)
                }}
              >
                重试
              </button>
            </>
          )}
          {stage === 'preview' && result && (
            <>
              <button type="button" className="immersive-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="immersive-btn is-primary"
                onClick={() => {
                  onInsert(result.media, {
                    alt: alt.trim(),
                    caption: caption.trim(),
                    credit: credit.trim(),
                  })
                  onClose()
                }}
              >
                确认插入当前光标位置
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
