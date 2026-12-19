'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useField } from '@payloadcms/ui'

import {
  countVisibleCharacters,
  extractLexicalArticle,
  extractMarkdownArticle,
  fromDateTimeLocalValue,
  isValidSlugValue,
  normalizeSlug,
  normalizeTagList,
  parseTagsInput,
  toDateTimeLocalValue,
} from '../lib/content-text'
import { MediaPicker } from './MediaPicker'
import type { MediaTab } from './media-types'

interface AiTextProviderOption {
  id: string
  name: string
  type: string
  model: string
  mock: boolean
  isDefault: boolean
}

interface AiTextStatusResponse {
  configured: boolean
  provider: 'openai-compatible' | 'mock' | 'none'
  model: string | null
  mock: boolean
  missingEnv: string[]
  providerId?: string | null
  providerName?: string | null
  providerType?: string | null
  defaultProviderId?: string | null
  providers?: AiTextProviderOption[]
}

interface AiSuggestionResponse {
  title: string
  slug: string
  excerpt: string
  tags: string[]
  metaTitle: string
  metaDescription: string
  coverUrl: string
  coverAlt: string
}

interface AiGenerateResponse {
  suggestion: AiSuggestionResponse
  provider: { id: string; name?: string; type?: string; model: string; mock: boolean }
  segments?: number
  progress?: {
    stage: string
    completed: number
    total: number
    segments: number
    chunked: boolean
  }
  meta?: {
    extractedChars: number
    units: number
    budgetUnits: number
    chunked: boolean
    segments: number
    summaryRounds: number
    summaryCalls: number
  }
}

type AiFieldKey = 'title' | 'slug' | 'excerpt' | 'tags' | 'metaTitle' | 'metaDescription' | 'cover'

interface AiDraft {
  title: string
  slug: string
  excerpt: string
  tagsText: string
  metaTitle: string
  metaDescription: string
  coverUrl: string
  coverAlt: string
}

const EMPTY_SELECTION: Record<AiFieldKey, boolean> = {
  title: false,
  slug: false,
  excerpt: false,
  tags: false,
  metaTitle: false,
  metaDescription: false,
  cover: false,
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function truncate(value: string, max = 48): string {
  if (value.length <= max) return value
  return `${value.slice(0, max)}…`
}

interface ImmersiveMetadataDrawerProps {
  open: boolean
  onClose: () => void
  postId?: number | string
}

export const ImmersiveMetadataDrawer: React.FC<ImmersiveMetadataDrawerProps> = ({
  open,
  onClose,
  postId,
}) => {
  const titleField = useField<string>({ path: 'title' })
  const slugField = useField<string>({ path: 'slug' })
  const excerptField = useField<string>({ path: 'excerpt' })
  const tagsField = useField<string[]>({ path: 'tags' })
  const coverUrlField = useField<string>({ path: 'coverUrl' })
  const coverAltField = useField<string>({ path: 'coverAlt' })
  const metaTitleField = useField<string>({ path: 'seo.metaTitle' })
  const metaDescriptionField = useField<string>({ path: 'seo.metaDescription' })
  const ogImageField = useField<string>({ path: 'seo.ogImage' })
  const noindexField = useField<boolean>({ path: 'seo.noindex' })
  const publishedAtField = useField<string | null>({ path: 'publishedAt' })
  const contentFormatField = useField<string>({ path: 'contentFormat' })
  const contentMarkdownField = useField<string>({ path: 'contentMarkdown' })
  const contentField = useField<unknown>({ path: 'content' })

  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)
  const [tagInput, setTagInput] = useState('')

  const [aiStatus, setAiStatus] = useState<AiTextStatusResponse | null>(null)
  const [aiStatusLoading, setAiStatusLoading] = useState(true)
  const [aiStatusError, setAiStatusError] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiNotice, setAiNotice] = useState<string | null>(null)
  const [aiDraft, setAiDraft] = useState<AiDraft | null>(null)
  const [aiSelected, setAiSelected] = useState<Record<AiFieldKey, boolean>>(EMPTY_SELECTION)
  const [aiProvider, setAiProvider] = useState<{
    id: string
    name?: string
    type?: string
    model: string
    mock: boolean
  } | null>(null)
  const [aiProviderId, setAiProviderId] = useState('')

  const fetchAiStatus = useCallback(async () => {
    setAiStatusLoading(true)
    setAiStatusError(null)
    try {
      const response = await fetch('/api/ai-metadata/status', {
        credentials: 'same-origin',
      })
      let data: unknown = null
      try {
        data = await response.json()
      } catch {
        // 忽略非 JSON 响应
      }
      if (!response.ok) {
        const detail = (data as { error?: string } | null)?.error
        throw new Error(detail || `读取 AI 状态失败（HTTP ${response.status}）`)
      }
      const status = data as AiTextStatusResponse
      const providers = Array.isArray(status?.providers) ? status.providers : []
      setAiStatus({
        configured: Boolean(status?.configured),
        provider: status?.provider || 'none',
        model: status?.model ?? null,
        mock: Boolean(status?.mock),
        missingEnv: Array.isArray(status?.missingEnv) ? status.missingEnv : [],
        providerId: status?.providerId ?? null,
        providerName: status?.providerName ?? null,
        providerType: status?.providerType ?? null,
        defaultProviderId:
          status?.defaultProviderId ?? providers.find((item) => item.isDefault)?.id ?? null,
        providers,
      })
      setAiProviderId((prev) => {
        if (prev && providers.some((item) => item.id === prev)) return prev
        return (
          status?.defaultProviderId ??
          providers.find((item) => item.isDefault)?.id ??
          providers[0]?.id ??
          ''
        )
      })
    } catch (error) {
      setAiStatus(null)
      setAiStatusError(error instanceof Error ? error.message : '读取 AI 状态失败')
    } finally {
      setAiStatusLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAiStatus()
  }, [fetchAiStatus])

  const currentTags = useMemo(() => normalizeTagList(tagsField.value), [tagsField.value])
  const formatValue = contentFormatField.value === 'markdown' ? 'markdown' : 'lexical'
  const slugValue = asText(slugField.value)
  const slugInvalid = Boolean(slugValue.trim()) && !isValidSlugValue(slugValue.trim())

  const addTags = (raw: string) => {
    const incoming = parseTagsInput(raw)
    if (incoming.length === 0) {
      setTagInput('')
      return
    }
    const next = normalizeTagList([...currentTags, ...incoming])
    if (next.length !== currentTags.length) {
      tagsField.setValue(next)
    }
    setTagInput('')
  }

  const removeTag = (tag: string) => {
    tagsField.setValue(currentTags.filter((item) => item !== tag))
  }

  const handleGenerate = async () => {
    setAiError(null)
    setAiNotice(null)
    if (!aiStatus?.configured) {
      setAiError('AI 文本服务未配置，请先在服务端配置环境变量')
      return
    }

    let content: unknown
    if (formatValue === 'markdown') {
      const markdownContent = asText(contentMarkdownField.value)
      content = markdownContent
      if (countVisibleCharacters(extractMarkdownArticle(markdownContent).text) === 0) {
        setAiError('请先在正文画布输入内容，再使用 AI 生成')
        return
      }
    } else {
      content = contentField.value ?? null
      if (countVisibleCharacters(extractLexicalArticle(content).text) === 0) {
        setAiError('请先在正文画布输入内容，再使用 AI 生成')
        return
      }
    }

    setAiLoading(true)
    try {
      const response = await fetch('/api/ai-metadata/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          format: formatValue,
          content,
          title: asText(titleField.value).trim() || undefined,
          postId,
          providerId: aiProviderId || undefined,
        }),
      })
      let data: unknown = null
      try {
        data = await response.json()
      } catch {
        // 忽略非 JSON 响应
      }
      if (!response.ok) {
        const detail = (data as { error?: string } | null)?.error
        throw new Error(detail || `AI 生成失败（HTTP ${response.status}）`)
      }
      const parsed = data as AiGenerateResponse
      const suggestion = parsed?.suggestion
      if (!suggestion || typeof suggestion !== 'object') {
        throw new Error('AI 返回结果格式不正确')
      }
      const draft: AiDraft = {
        title: asText(suggestion.title),
        slug: normalizeSlug(asText(suggestion.slug)),
        excerpt: asText(suggestion.excerpt),
        tagsText: Array.isArray(suggestion.tags)
          ? normalizeTagList(suggestion.tags).join(', ')
          : '',
        metaTitle: asText(suggestion.metaTitle),
        metaDescription: asText(suggestion.metaDescription),
        coverUrl: asText(suggestion.coverUrl),
        coverAlt: asText(suggestion.coverAlt),
      }
      setAiDraft(draft)
      setAiProvider(parsed.provider ?? null)
      const segments = parsed.meta?.segments ?? parsed.segments ?? 1
      if (parsed.meta?.chunked || segments > 1) {
        setAiNotice(
          `正文较长，已按 ${segments} 段摘要（${parsed.meta?.summaryCalls ?? segments} 次分段调用）后生成元数据。`,
        )
      }
      setAiSelected({
        title: !asText(titleField.value).trim() && Boolean(draft.title),
        slug: !asText(slugField.value).trim() && Boolean(draft.slug),
        excerpt: !asText(excerptField.value).trim() && Boolean(draft.excerpt),
        tags: currentTags.length === 0 && Boolean(draft.tagsText.trim()),
        metaTitle: !asText(metaTitleField.value).trim() && Boolean(draft.metaTitle),
        metaDescription:
          !asText(metaDescriptionField.value).trim() && Boolean(draft.metaDescription),
        cover: !asText(coverUrlField.value).trim() && Boolean(draft.coverUrl),
      })
    } catch (error) {
      setAiDraft(null)
      setAiError(error instanceof Error ? error.message : 'AI 生成失败')
    } finally {
      setAiLoading(false)
    }
  }

  const draftFieldToSelection: Record<keyof AiDraft, AiFieldKey> = {
    title: 'title',
    slug: 'slug',
    excerpt: 'excerpt',
    tagsText: 'tags',
    metaTitle: 'metaTitle',
    metaDescription: 'metaDescription',
    coverUrl: 'cover',
    coverAlt: 'cover',
  }

  const updateDraft = <K extends keyof AiDraft>(key: K, value: AiDraft[K]) => {
    setAiDraft((previous) => (previous ? { ...previous, [key]: value } : previous))
    // 手动修改生成结果时自动勾选对应字段，避免改完却忘记勾选
    const selectionKey = draftFieldToSelection[key]
    setAiSelected((previous) =>
      previous[selectionKey] ? previous : { ...previous, [selectionKey]: true },
    )
  }

  const toggleAiField = (key: AiFieldKey) => {
    setAiSelected((previous) => ({ ...previous, [key]: !previous[key] }))
  }

  const selectedCount = useMemo(() => {
    if (!aiDraft) return 0
    let count = 0
    if (aiSelected.title && aiDraft.title.trim()) count += 1
    if (aiSelected.slug && aiDraft.slug.trim()) count += 1
    if (aiSelected.excerpt && aiDraft.excerpt.trim()) count += 1
    if (aiSelected.tags && parseTagsInput(aiDraft.tagsText).length > 0) count += 1
    if (aiSelected.metaTitle && aiDraft.metaTitle.trim()) count += 1
    if (aiSelected.metaDescription && aiDraft.metaDescription.trim()) count += 1
    if (aiSelected.cover && aiDraft.coverUrl.trim()) count += 1
    return count
  }, [aiDraft, aiSelected])

  const applyAi = () => {
    if (!aiDraft) return
    setAiError(null)
    let applied = 0

    if (aiSelected.title && aiDraft.title.trim()) {
      titleField.setValue(aiDraft.title.trim())
      applied += 1
    }
    if (aiSelected.slug) {
      const normalized = normalizeSlug(aiDraft.slug)
      if (!normalized || !isValidSlugValue(normalized)) {
        setAiError('Slug 只能包含小写字母、数字和连字符，请修改后再应用')
        return
      }
      slugField.setValue(normalized)
      applied += 1
    }
    if (aiSelected.excerpt && aiDraft.excerpt.trim()) {
      excerptField.setValue(aiDraft.excerpt.trim())
      applied += 1
    }
    if (aiSelected.tags) {
      const tags = parseTagsInput(aiDraft.tagsText)
      if (tags.length > 0) {
        tagsField.setValue(tags)
        applied += 1
      }
    }
    if (aiSelected.metaTitle && aiDraft.metaTitle.trim()) {
      metaTitleField.setValue(aiDraft.metaTitle.trim())
      applied += 1
    }
    if (aiSelected.metaDescription && aiDraft.metaDescription.trim()) {
      metaDescriptionField.setValue(aiDraft.metaDescription.trim())
      applied += 1
    }
    if (aiSelected.cover && aiDraft.coverUrl.trim()) {
      coverUrlField.setValue(aiDraft.coverUrl.trim())
      if (aiDraft.coverAlt.trim()) {
        coverAltField.setValue(aiDraft.coverAlt.trim())
      }
      applied += 1
    }

    if (applied === 0) {
      setAiError('请至少勾选一项有内容的字段')
      return
    }
    setAiDraft(null)
    setAiSelected(EMPTY_SELECTION)
    setAiNotice(`已应用 ${applied} 项到表单，可继续编辑后保存。`)
  }

  const cancelAi = () => {
    setAiDraft(null)
    setAiSelected(EMPTY_SELECTION)
    setAiError(null)
  }

  const renderAiRow = (
    key: AiFieldKey,
    label: string,
    current: string,
    editor: React.ReactNode,
  ) => {
    const hasCurrent = Boolean(current.trim())
    return (
      <div className="immersive-ai-row" key={key}>
        <label className="immersive-ai-row__check">
          <input
            type="checkbox"
            checked={aiSelected[key]}
            onChange={() => toggleAiField(key)}
          />
          <span>{label}</span>
        </label>
        <div className="immersive-ai-row__current">
          {hasCurrent ? (
            <span title={current}>当前：{truncate(current)}</span>
          ) : (
            <span className="is-empty">当前为空</span>
          )}
          {hasCurrent && <span className="immersive-ai-overwrite">勾选后将覆盖</span>}
        </div>
        {editor}
      </div>
    )
  }

  return (
    <>
      <aside
        className={`immersive-drawer ${open ? 'is-open' : ''}`}
        aria-hidden={!open}
        aria-label="文章元数据"
      >
        <div className="immersive-drawer__header">
          <div>
            <strong>文章元数据</strong>
            <span>标题、Slug、封面、SEO 与发布时间</span>
          </div>
          <button type="button" onClick={onClose} className="immersive-drawer__close">
            收起
          </button>
        </div>

        <div className="immersive-drawer__body">
          <div className="immersive-ai-box">
            <div className="immersive-ai-box__row">
              <div>
                <strong>AI 生成元数据</strong>
                <p className="immersive-hint">
                  根据正文生成标题、Slug、摘要、标签与 SEO；先预览勾选再应用，不直接覆盖已有内容。
                </p>
              </div>
              <button
                type="button"
                className={`immersive-btn is-ai ${aiStatus && !aiStatus.configured ? 'is-unconfigured' : ''}`}
                onClick={handleGenerate}
                disabled={aiStatusLoading || aiLoading || !aiStatus?.configured}
                title={
                  aiStatus && !aiStatus.configured
                    ? `未配置：${aiStatus.missingEnv.join(' / ') || '请设置服务端 AI 文本环境变量'}`
                    : undefined
                }
              >
                {aiStatusLoading
                  ? '检查中…'
                  : !aiStatus
                    ? '不可用'
                    : !aiStatus.configured
                      ? '未配置'
                      : aiLoading
                        ? '生成中…'
                        : 'AI 生成'}
              </button>
            </div>
            {aiStatusError && (
              <div className="immersive-alert is-error" role="alert">
                {aiStatusError}
                <button
                  type="button"
                  className="immersive-link-btn"
                  onClick={() => void fetchAiStatus()}
                >
                  重试
                </button>
              </div>
            )}
            {aiStatus && !aiStatus.configured && (
              <div className="immersive-alert is-notice">
                未配置 AI 文本服务（{aiStatus.missingEnv.join(' / ') || '缺少环境变量'}），按钮已禁用，不会伪造生成结果。
              </div>
            )}
            {aiStatus?.configured && (aiStatus.providers?.length || 0) > 1 && (
              <label className="immersive-ai-provider-select">
                <span>文本供应商</span>
                <select
                  value={aiProviderId}
                  onChange={(event) => setAiProviderId(event.target.value)}
                >
                  {aiStatus.providers?.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.model ? ` · ${item.model}` : ''}
                      {item.mock ? '（Mock）' : ''}
                      {item.isDefault ? ' · 默认' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {aiStatus?.configured && (
              <div className="immersive-hint">
                {aiStatus.mock
                  ? `Mock 演示模式 · ${aiStatus.providerName || 'Mock'} · ${aiStatus.model || 'mock-text-v1'}（本地测试用，非真实 AI 输出）`
                  : `供应商：${aiStatus.providerName || '已配置'} · 模型：${
                      aiStatus.model || '已配置'
                    } · 服务端调用，密钥不下发浏览器`}
              </div>
            )}
            {aiError && (
              <div className="immersive-alert is-error" role="alert">
                {aiError}
              </div>
            )}
            {aiNotice && <div className="immersive-alert is-success">{aiNotice}</div>}
          </div>

          {aiDraft && (
            <div className="immersive-ai-preview">
              <div className="immersive-ai-preview__head">
                <strong>AI 生成结果预览</strong>
                {aiProvider?.mock ? (
                  <span className="immersive-badge is-mock">
                    Mock 演示 · {aiProvider?.name || 'Mock'} · {aiProvider?.model || 'mock'}
                  </span>
                ) : (
                  <span className="immersive-badge">
                    {[aiProvider?.name, aiProvider?.model].filter(Boolean).join(' · ') || 'AI'}
                  </span>
                )}
              </div>
              <p className="immersive-hint">
                勾选要应用的字段，可先手动修改生成内容；未勾选的字段不会被覆盖。
              </p>

              {renderAiRow(
                'title',
                '标题',
                asText(titleField.value),
                <input
                  type="text"
                  value={aiDraft.title}
                  onChange={(event) => updateDraft('title', event.target.value)}
                  placeholder="文章标题"
                />,
              )}

              {renderAiRow(
                'slug',
                'Slug（英文短 slug，可手动改）',
                asText(slugField.value),
                <div className="immersive-ai-slug">
                  <input
                    type="text"
                    value={aiDraft.slug}
                    onChange={(event) => updateDraft('slug', event.target.value)}
                    onBlur={() => updateDraft('slug', normalizeSlug(aiDraft.slug))}
                    placeholder="english-short-slug"
                  />
                  {aiDraft.slug.trim() && !isValidSlugValue(normalizeSlug(aiDraft.slug)) && (
                    <span className="immersive-field-error">只能包含小写字母、数字和连字符</span>
                  )}
                </div>,
              )}

              {renderAiRow(
                'excerpt',
                '摘要',
                asText(excerptField.value),
                <textarea
                  rows={3}
                  value={aiDraft.excerpt}
                  onChange={(event) => updateDraft('excerpt', event.target.value)}
                  placeholder="文章摘要"
                />,
              )}

              {renderAiRow(
                'tags',
                '标签（逗号分隔）',
                currentTags.join(', '),
                <input
                  type="text"
                  value={aiDraft.tagsText}
                  onChange={(event) => updateDraft('tagsText', event.target.value)}
                  placeholder="标签1, 标签2"
                />,
              )}

              {renderAiRow(
                'metaTitle',
                'SEO 标题',
                asText(metaTitleField.value),
                <input
                  type="text"
                  value={aiDraft.metaTitle}
                  onChange={(event) => updateDraft('metaTitle', event.target.value)}
                  placeholder="SEO 标题"
                />,
              )}

              {renderAiRow(
                'metaDescription',
                'SEO 描述',
                asText(metaDescriptionField.value),
                <textarea
                  rows={3}
                  value={aiDraft.metaDescription}
                  onChange={(event) => updateDraft('metaDescription', event.target.value)}
                  placeholder="SEO 描述"
                />,
              )}

              {aiDraft.coverUrl.trim() ? (
                <div className="immersive-ai-row">
                  <label className="immersive-ai-row__check">
                    <input
                      type="checkbox"
                      checked={aiSelected.cover}
                      onChange={() => toggleAiField('cover')}
                    />
                    <span>封面（建议使用正文第一张图片）</span>
                  </label>
                  <div className="immersive-ai-row__current">
                    {asText(coverUrlField.value).trim() ? (
                      <>
                        <span title={asText(coverUrlField.value)}>
                          当前：{truncate(asText(coverUrlField.value))}
                        </span>
                        <span className="immersive-ai-overwrite">勾选后将覆盖</span>
                      </>
                    ) : (
                      <span className="is-empty">当前为空</span>
                    )}
                  </div>
                  <div className="immersive-ai-cover">
                    <img src={aiDraft.coverUrl} alt={aiDraft.coverAlt || '封面建议'} />
                    <div className="immersive-ai-cover__inputs">
                      <input
                        type="text"
                        value={aiDraft.coverUrl}
                        onChange={(event) => updateDraft('coverUrl', event.target.value)}
                        placeholder="封面图片 URL"
                      />
                      <input
                        type="text"
                        value={aiDraft.coverAlt}
                        onChange={(event) => updateDraft('coverAlt', event.target.value)}
                        placeholder="封面替代文本（alt）"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="immersive-ai-cover-empty">
                  正文中未检测到图片，封面建议留空（不会覆盖现有封面）。
                </div>
              )}

              <div className="immersive-ai-preview__actions">
                <button
                  type="button"
                  className="immersive-btn is-primary"
                  onClick={applyAi}
                  disabled={selectedCount === 0}
                >
                  应用所选（{selectedCount}）
                </button>
                <button type="button" className="immersive-btn" onClick={cancelAi}>
                  取消
                </button>
              </div>
            </div>
          )}

          <div className="immersive-drawer-section">
            <div className="immersive-drawer-section__title">正文格式</div>
            <label className="immersive-field">
              <span>当前生效正文</span>
              <select
                value={formatValue}
                onChange={(event) => contentFormatField.setValue(event.target.value)}
              >
                <option value="lexical">Lexical 富文本</option>
                <option value="markdown">Markdown</option>
              </select>
              <small>切换只改变渲染来源，不会自动转换或删除另一字段内容。</small>
            </label>
          </div>

          <div className="immersive-drawer-section">
            <div className="immersive-drawer-section__title">基础信息</div>
            <label className="immersive-field" htmlFor="immersive-meta-title">
              <span>标题</span>
              <input
                id="immersive-meta-title"
                type="text"
                value={asText(titleField.value)}
                onChange={(event) => titleField.setValue(event.target.value)}
                placeholder="文章标题"
              />
            </label>

            <label className="immersive-field" htmlFor="immersive-meta-slug">
              <span>Slug</span>
              <input
                id="immersive-meta-slug"
                type="text"
                value={slugValue}
                onChange={(event) => slugField.setValue(event.target.value)}
                onBlur={() => slugField.setValue(normalizeSlug(slugValue))}
                placeholder="english-short-slug"
                className={slugInvalid ? 'is-invalid' : undefined}
              />
              {slugInvalid ? (
                <small className="immersive-field-error">
                  只能包含小写字母、数字和连字符，例如 hello-world
                </small>
              ) : (
                <small>URL 片段，仅小写字母、数字和连字符；可手动修改。</small>
              )}
            </label>

            <label className="immersive-field" htmlFor="immersive-meta-excerpt">
              <span>摘要</span>
              <textarea
                id="immersive-meta-excerpt"
                rows={3}
                value={asText(excerptField.value)}
                onChange={(event) => excerptField.setValue(event.target.value)}
                placeholder="列表与 SEO 默认描述使用"
              />
            </label>

            <div className="immersive-field">
              <span>标签</span>
              <div className="immersive-tags">
                {currentTags.map((tag) => (
                  <span className="immersive-tag" key={tag}>
                    {tag}
                    <button
                      type="button"
                      aria-label={`移除标签 ${tag}`}
                      onClick={() => removeTag(tag)}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
                      event.preventDefault()
                      addTags(tagInput)
                    } else if (event.key === 'Backspace' && !tagInput && currentTags.length > 0) {
                      removeTag(currentTags[currentTags.length - 1])
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) addTags(tagInput)
                  }}
                  placeholder="输入标签后按回车"
                />
              </div>
              <small>支持回车或逗号添加，点击 × 移除。</small>
            </div>

            <div className="immersive-field">
              <span>封面</span>
              <div className="immersive-cover-actions">
                <button type="button" className="immersive-btn" onClick={() => setPickerTab('library')}>
                  从媒体库选择
                </button>
                {asText(coverUrlField.value).trim() && (
                  <button
                    type="button"
                    className="immersive-btn is-danger"
                    onClick={() => {
                      coverUrlField.setValue('')
                      coverAltField.setValue('')
                    }}
                  >
                    清除封面
                  </button>
                )}
              </div>
              <input
                type="text"
                value={asText(coverUrlField.value)}
                onChange={(event) => coverUrlField.setValue(event.target.value)}
                placeholder="封面图 URL"
              />
              <input
                type="text"
                value={asText(coverAltField.value)}
                onChange={(event) => coverAltField.setValue(event.target.value)}
                placeholder="封面替代文本（alt）"
              />
              {asText(coverUrlField.value).trim() && (
                <div className="immersive-cover-preview">
                  <img src={asText(coverUrlField.value)} alt={asText(coverAltField.value) || '封面预览'} />
                </div>
              )}
              <small>留空时前台使用占位样式；可手动填写 URL 或从媒体库选择。</small>
            </div>

            <label className="immersive-field" htmlFor="immersive-meta-published-at">
              <span>发布时间</span>
              <input
                id="immersive-meta-published-at"
                type="datetime-local"
                value={toDateTimeLocalValue(publishedAtField.value)}
                onChange={(event) => {
                  const next = fromDateTimeLocalValue(event.target.value)
                  publishedAtField.setValue(next)
                }}
              />
              <small>留空时首次发布自动填充当前时间，可手动调整。</small>
            </label>
          </div>

          <div className="immersive-drawer-section">
            <div className="immersive-drawer-section__title">SEO</div>
            <label className="immersive-field" htmlFor="immersive-meta-meta-title">
              <span>SEO 标题</span>
              <input
                id="immersive-meta-meta-title"
                type="text"
                value={asText(metaTitleField.value)}
                onChange={(event) => metaTitleField.setValue(event.target.value)}
                placeholder="留空时使用文章标题"
              />
            </label>
            <label className="immersive-field" htmlFor="immersive-meta-meta-description">
              <span>SEO 描述</span>
              <textarea
                id="immersive-meta-meta-description"
                rows={3}
                value={asText(metaDescriptionField.value)}
                onChange={(event) => metaDescriptionField.setValue(event.target.value)}
                placeholder="留空时使用摘要"
              />
            </label>
            <label className="immersive-field" htmlFor="immersive-meta-og-image">
              <span>OG 图片 URL</span>
              <input
                id="immersive-meta-og-image"
                type="text"
                value={asText(ogImageField.value)}
                onChange={(event) => ogImageField.setValue(event.target.value)}
                placeholder="留空时回退到封面图"
              />
            </label>
            <label className="immersive-checkbox">
              <input
                type="checkbox"
                checked={Boolean(noindexField.value)}
                onChange={(event) => noindexField.setValue(event.target.checked)}
              />
              <span>禁止搜索引擎索引（noindex）</span>
            </label>
          </div>
        </div>
      </aside>

      {pickerTab && (
        <MediaPicker
          initialTab={pickerTab}
          onClose={() => setPickerTab(null)}
          onInsert={(media, fields) => {
            coverUrlField.setValue(media.url)
            coverAltField.setValue(fields.alt || media.alt || '')
            setPickerTab(null)
          }}
        />
      )}
    </>
  )
}
