'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  useAllFormFields,
  useConfig,
  useDocumentInfo,
  useField,
  useForm,
  useFormInitializing,
  useFormModified,
  useFormProcessing,
  useLocale,
} from '@payloadcms/ui'
import { RenderLexical } from '@payloadcms/richtext-lexical/client'

import {
  countVisibleCharacters,
  extractLexicalArticle,
  extractMarkdownArticle,
  formatClockTime,
  isValidSlugValue,
  normalizeSlug,
} from '../lib/content-text'
import { lexicalToMarkdown } from '../lib/lexical-to-markdown'
import { ImportMarkdownDialog } from './ImportMarkdownDialog'
import { ImmersiveMarkdownEditor } from './ImmersiveMarkdownEditor'
import { ImmersiveMetadataDrawer } from './ImmersiveMetadataDrawer'

const REOPEN_FLAG = 'immersive-writing:reopen-after-create'

type FormFieldsLike = Record<string, { value?: unknown } | undefined> | undefined

function buildRevisionFromFields(
  fields: FormFieldsLike,
  overrides?: { title?: string; slug?: string },
): string {
  const pick = (path: string) => fields?.[path]?.value ?? null
  return JSON.stringify({
    title: overrides?.title ?? pick('title'),
    slug: overrides?.slug ?? pick('slug'),
    excerpt: pick('excerpt'),
    contentFormat: pick('contentFormat'),
    contentMarkdown: pick('contentMarkdown'),
    content: pick('content'),
    coverUrl: pick('coverUrl'),
    coverAlt: pick('coverAlt'),
    tags: pick('tags'),
    publishedAt: pick('publishedAt'),
    metaTitle: pick('seo.metaTitle'),
    metaDescription: pick('seo.metaDescription'),
    ogImage: pick('seo.ogImage'),
    noindex: pick('seo.noindex'),
  })
}

function buildDraftDefaults(input: {
  title: string
  slug: string
  bodyText: string
}): { title?: string; slug?: string } {
  const defaults: { title?: string; slug?: string } = {}
  let title = input.title.trim()
  if (!title) {
    const firstLine =
      input.bodyText
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0) || ''
    title = firstLine.slice(0, 40) || '未命名草稿'
    defaults.title = title
  }
  const slug = input.slug.trim()
  if (!slug || !isValidSlugValue(slug)) {
    const words = `${title} ${input.bodyText.slice(0, 400)}`.match(/[A-Za-z][A-Za-z0-9]*/g) || []
    let candidate = normalizeSlug(words.slice(0, 5).join('-'))
    if (!candidate || candidate.length < 3) {
      candidate = `draft-${Date.now().toString(36)}`
    }
    defaults.slug = candidate
  }
  return defaults
}

function isPostEditRoute(): boolean {
  if (typeof window === 'undefined') return false
  const pathname = window.location.pathname.replace(/\/+$/, '')
  if (/\/versions(\/|$)/.test(pathname)) return false
  return /\/collections\/posts\/(create|[^/]+)$/.test(pathname)
}

/**
 * 按 Payload getFieldPaths 规则在客户端配置中定位字段 schemaPath。
 * 未命名 tabs / row 会带 `_index-N` 段，例如 collection.posts._index-0-0.content。
 */
function findFieldSchemaPath(
  fields: unknown[],
  targetName: string,
  parentSchemaPath: string,
  parentIndexPath = '',
): string | null {
  for (let index = 0; index < fields.length; index += 1) {
    const raw = fields[index]
    if (!raw || typeof raw !== 'object') continue
    const field = raw as Record<string, unknown>
    const type = typeof field.type === 'string' ? field.type : ''
    const name = typeof field.name === 'string' ? field.name : ''
    let schemaPath: string
    if (name) {
      schemaPath = parentSchemaPath ? `${parentSchemaPath}.${name}` : name
    } else {
      const parentSegments = parentSchemaPath.split('.')
      const parentIsUnnamed = parentSegments[parentSegments.length - 1]?.startsWith('_index-')
      const indexSuffix = `_index-${parentIndexPath ? `${parentIndexPath}-` : ''}${index}`
      schemaPath = parentIsUnnamed
        ? `${parentSchemaPath}-${index}`
        : parentSchemaPath
          ? `${parentSchemaPath}.${indexSuffix}`
          : indexSuffix
    }
    if (name === targetName) return schemaPath

    const childIndexPath = name
      ? ''
      : parentIndexPath
        ? `${parentIndexPath}-${index}`
        : `${index}`

    if (type === 'tabs' && Array.isArray(field.tabs)) {
      const tabs = field.tabs.map((tab) =>
        tab && typeof tab === 'object' ? { ...(tab as Record<string, unknown>), type: 'tab' } : tab,
      )
      const found = findFieldSchemaPath(tabs, targetName, schemaPath, childIndexPath)
      if (found) return found
    } else if (
      (type === 'tab' || type === 'row' || type === 'collapsible' || type === 'group') &&
      Array.isArray(field.fields)
    ) {
      const nextIndexPath = type === 'group' && name ? '' : childIndexPath
      const found = findFieldSchemaPath(field.fields, targetName, schemaPath, nextIndexPath)
      if (found) return found
    }
  }
  return null
}

export const ImmersiveWritingLauncher: React.FC = () => {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let shouldOpen = false
    try {
      if (window.sessionStorage.getItem(REOPEN_FLAG) === '1') {
        window.sessionStorage.removeItem(REOPEN_FLAG)
        shouldOpen = true
      }
    } catch {
      // 忽略 sessionStorage 不可用
    }
    // 新建/编辑文章始终进入沉浸写作；旧 ?defaultEdit=1 URL 自动清理参数并进入沉浸写作，不再展示旧编辑页
    if (isPostEditRoute()) {
      shouldOpen = true
      try {
        const url = new URL(window.location.href)
        if (url.searchParams.has('defaultEdit')) {
          url.searchParams.delete('defaultEdit')
          window.history.replaceState(
            window.history.state,
            '',
            `${url.pathname}${url.search}${url.hash}`,
          )
        }
      } catch {
        // 忽略 history 不可用
      }
    }
    if (shouldOpen) setOpen(true)
  }, [])

  useEffect(() => {
    if (!open) return
    document.body.classList.add('immersive-writing-open')
    return () => {
      document.body.classList.remove('immersive-writing-open')
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        className="immersive-launch-btn"
        onClick={() => setOpen(true)}
        title="全屏沉浸写作，正文与元数据分开"
      >
        沉浸写作
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <ImmersiveWritingOverlay />,
          document.body,
        )}
    </>
  )
}

const ImmersiveWritingOverlay: React.FC = () => {
  const { id, collectionSlug, hasPublishedDoc } = useDocumentInfo()
  const { config } = useConfig()
  const { submit } = useForm()
  const [fields] = useAllFormFields()
  const contentFormatField = useField<string>({ path: 'contentFormat' })
  const contentMarkdownField = useField<string>({ path: 'contentMarkdown' })
  const titleField = useField<string>({ path: 'title' })
  const slugField = useField<string>({ path: 'slug' })
  const modified = useFormModified()
  const processing = useFormProcessing()
  const initializing = useFormInitializing()
  const locale = useLocale()
  const localeCode = locale && typeof locale.code === 'string' ? locale.code : 'zh'
  const apiRoute = (config?.routes?.api || '/api').replace(/\/+$/, '')
  const slugCollection = collectionSlug || 'posts'
  const postId = id

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [lastSaveKind, setLastSaveKind] = useState<'auto' | 'manual' | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [previewFallbackUrl, setPreviewFallbackUrl] = useState<string | null>(null)

  const savingRef = useRef(false)
  const revisionRef = useRef('')
  const postIdRef = useRef(postId)
  const lastSavedRevisionRef = useRef<string | null>(null)
  const fieldsRef = useRef(fields)
  const titleValueRef = useRef('')
  const slugValueRef = useRef('')
  const bodyTextRef = useRef('')

  const contentSchemaPath = useMemo(() => {
    const collections = Array.isArray(config?.collections) ? config.collections : []
    const collection = collections.find((item) => item.slug === slugCollection)
    const found = collection
      ? findFieldSchemaPath(collection.fields as unknown[], 'content', slugCollection)
      : null
    return found ? `collection.${found}` : `collection.${slugCollection}.content`
  }, [config, slugCollection])

  const format = contentFormatField.value === 'markdown' ? 'markdown' : 'lexical'
  const markdownValue =
    typeof fields?.contentMarkdown?.value === 'string' ? fields.contentMarkdown.value : ''
  const lexicalValue = fields?.content?.value

  const bodyText = useMemo(() => {
    if (format === 'markdown') return extractMarkdownArticle(markdownValue).text
    return extractLexicalArticle(lexicalValue).text
  }, [format, markdownValue, lexicalValue])

  const wordCount = useMemo(() => countVisibleCharacters(bodyText), [bodyText])

  const contentMarkdownValue = useMemo(() => {
    if (typeof fields?.contentMarkdown?.value === 'string') return fields.contentMarkdown.value
    return typeof contentMarkdownField.value === 'string' ? contentMarkdownField.value : ''
  }, [fields, contentMarkdownField.value])

  const importExistingMarkdown = useMemo(() => {
    if (format === 'markdown') return contentMarkdownValue
    if (contentMarkdownValue.trim()) return contentMarkdownValue
    return lexicalToMarkdown(lexicalValue)
  }, [format, contentMarkdownValue, lexicalValue])

  const importHasExisting = useMemo(() => {
    if (format === 'markdown') return contentMarkdownValue.trim().length > 0
    return (
      countVisibleCharacters(extractLexicalArticle(lexicalValue).text) > 0 ||
      importExistingMarkdown.trim().length > 0
    )
  }, [format, contentMarkdownValue, lexicalValue, importExistingMarkdown])

  const handleImportMarkdown = useCallback(
    (imported: string, mode: 'replace' | 'append') => {
      const existing = importExistingMarkdown
      const next =
        mode === 'append' && existing.trim()
          ? `${existing.replace(/\s+$/, '')}\n\n${imported.trim()}`
          : imported
      contentMarkdownField.setValue(next)
      contentFormatField.setValue('markdown')
      setNotice('Markdown 已导入，正在自动保存草稿…')
    },
    [importExistingMarkdown, contentMarkdownField, contentFormatField],
  )

  useEffect(() => {
    const handler = () => setImportOpen(true)
    window.addEventListener('immersive:open-import-markdown', handler)
    return () => window.removeEventListener('immersive:open-import-markdown', handler)
  }, [])

  const statusValue =
    fields?._status?.value === 'published'
      ? 'published'
      : fields?._status?.value === 'draft'
        ? 'draft'
        : hasPublishedDoc
          ? 'published'
          : 'draft'

  const revision = useMemo(() => buildRevisionFromFields(fields), [fields])

  const titleRaw = typeof fields?.title?.value === 'string' ? fields.title.value : ''
  const titleValue = titleRaw.trim()
  const slugValue = typeof fields?.slug?.value === 'string' ? fields.slug.value.trim() : ''

  useEffect(() => {
    revisionRef.current = revision
  }, [revision])

  useEffect(() => {
    fieldsRef.current = fields
    titleValueRef.current = titleValue
    slugValueRef.current = slugValue
    bodyTextRef.current = bodyText
  }, [fields, titleValue, slugValue, bodyText])

  useEffect(() => {
    postIdRef.current = postId
  }, [postId])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const performSave = useCallback(
    async (mode: 'draft' | 'publish', options?: { auto?: boolean }): Promise<boolean> => {
      if (savingRef.current) return false
      if (initializing) {
        if (!options?.auto) setErrorMessage('表单尚未加载完成，请稍后重试')
        return false
      }
      const auto = Boolean(options?.auto)
      const currentId = postIdRef.current
      const capturedRevision = revisionRef.current
      savingRef.current = true
      setSaving(true)
      setSaveState('saving')
      setErrorMessage(null)
      try {
        const isDraft = mode === 'draft'
        const search = isDraft
          ? `?locale=${encodeURIComponent(localeCode)}&depth=0&fallback-locale=null&draft=true`
          : `?locale=${encodeURIComponent(localeCode)}&depth=0`
        const action = `${apiRoute}/${slugCollection}${currentId ? `/${currentId}` : ''}${search}`
        if (!currentId) {
          try {
            window.sessionStorage.setItem(REOPEN_FLAG, '1')
          } catch {
            // 忽略 sessionStorage 不可用
          }
        }
        // 新建文章可直接写正文并自动保存草稿：缺少标题/Slug 时在提交数据中补默认值
        const draftDefaults =
          !currentId && isDraft
            ? buildDraftDefaults({
                title: titleValueRef.current,
                slug: slugValueRef.current,
                bodyText: bodyTextRef.current,
              })
            : {}
        const overrides: Record<string, unknown> = {
          _status: isDraft ? 'draft' : 'published',
          ...draftDefaults,
        }
        const result = await submit({
          action,
          method: currentId ? 'PATCH' : 'POST',
          overrides,
          skipValidation: isDraft,
          disableSuccessStatus: true,
          disableFormWhileProcessing: !auto,
        })

        const response = result && 'res' in result ? result.res : undefined
        if (!result || !response || !response.ok) {
          if (!currentId) {
            try {
              window.sessionStorage.removeItem(REOPEN_FLAG)
            } catch {
              // 忽略 sessionStorage 不可用
            }
          }
          setSaveState('error')
          if (!auto) {
            setErrorMessage(
              !result
                ? '请先检查必填字段（标题、Slug 等）后再保存'
                : `保存失败（HTTP ${response?.status ?? '未知'}），请稍后重试`,
            )
          }
          return false
        }

        if (Object.keys(draftDefaults).length > 0) {
          lastSavedRevisionRef.current = buildRevisionFromFields(fieldsRef.current, draftDefaults)
          if (draftDefaults.title) titleField.setValue(draftDefaults.title)
          if (draftDefaults.slug) slugField.setValue(draftDefaults.slug)
        } else {
          lastSavedRevisionRef.current = capturedRevision
        }
        setLastSavedAt(new Date())
        setLastSaveKind(auto ? 'auto' : 'manual')
        setSaveState('saved')
        if (!auto) {
          setNotice(isDraft ? '草稿已保存' : '已发布，前台 SSR 页面刷新即见')
        }
        return true
      } catch (error) {
        if (!currentId) {
          try {
            window.sessionStorage.removeItem(REOPEN_FLAG)
          } catch {
            // 忽略 sessionStorage 不可用
          }
        }
        setSaveState('error')
        if (!auto) {
          setErrorMessage(error instanceof Error ? error.message : '保存失败，请稍后重试')
        }
        return false
      } finally {
        savingRef.current = false
        setSaving(false)
      }
    },
    [apiRoute, slugCollection, localeCode, submit, initializing, titleField, slugField],
  )

  // 自动保存：停止输入约 2.5 秒后保存草稿；新建文档只要标题或正文有内容即可自动建草稿。
  useEffect(() => {
    if (initializing || processing || saving) return
    if (!modified) return
    if (revision === lastSavedRevisionRef.current) return
    if (
      !postIdRef.current &&
      titleValue.length === 0 &&
      countVisibleCharacters(bodyText) === 0
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      void performSave('draft', { auto: true })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [
    revision,
    modified,
    processing,
    initializing,
    saving,
    titleValue,
    bodyText,
    performSave,
  ])

  // Ctrl/Cmd + S 保存草稿，拦截 Payload 默认快捷键避免重复提交。
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return
      event.preventDefault()
      event.stopPropagation()
      if (!savingRef.current) void performSave('draft')
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [performSave])

  const handlePublish = async () => {
    setErrorMessage(null)
    setPreviewFallbackUrl(null)
    if (!titleValue) {
      setErrorMessage('发布前请填写标题')
      setDrawerOpen(true)
      return
    }
    if (!slugValue || !isValidSlugValue(slugValue)) {
      setErrorMessage('发布前请填写合法 Slug（小写字母、数字和连字符）')
      setDrawerOpen(true)
      return
    }
    await performSave('publish')
  }

  const handlePreview = async () => {
    setErrorMessage(null)
    setPreviewFallbackUrl(null)
    const previewSlug = slugValue.toLowerCase()
    if (!previewSlug) {
      setErrorMessage('请先在元数据中填写 Slug，再预览')
      setDrawerOpen(true)
      return
    }
    if (!isValidSlugValue(previewSlug)) {
      setErrorMessage('Slug 只能包含小写字母、数字和连字符')
      setDrawerOpen(true)
      return
    }
    if (!postIdRef.current) {
      const ok = await performSave('draft')
      if (ok) setNotice('草稿已保存，页面刷新后可在沉浸写作中再次点击预览')
      return
    }

    const previewWindow = window.open('', '_blank')
    try {
      if (modified || saveState === 'error') {
        const ok = await performSave('draft')
        if (!ok) {
          previewWindow?.close()
          return
        }
      }
      const response = await fetch(
        `/api/preview-token?slug=${encodeURIComponent(previewSlug)}`,
        { credentials: 'same-origin' },
      )
      let data: unknown = null
      try {
        data = await response.json()
      } catch {
        // 忽略非 JSON 响应
      }
      if (!response.ok) {
        const detail = (data as { error?: string } | null)?.error
        throw new Error(detail || `获取预览链接失败（HTTP ${response.status}）`)
      }
      const url = (data as { previewUrl?: string } | null)?.previewUrl
      if (!url) throw new Error('预览链接为空')
      if (previewWindow) {
        previewWindow.opener = null
        previewWindow.location.href = url
      } else {
        setPreviewFallbackUrl(url)
        setNotice('浏览器拦截了新窗口，请点击下方链接打开预览')
      }
    } catch (error) {
      previewWindow?.close()
      setErrorMessage(error instanceof Error ? error.message : '预览打开失败')
    }
  }

  const previewActionRef = useRef<() => void>(() => {})
  previewActionRef.current = () => {
    void handlePreview()
  }

  useEffect(() => {
    const handler = () => previewActionRef.current()
    window.addEventListener('immersive:preview', handler)
    return () => window.removeEventListener('immersive:preview', handler)
  }, [])

  const handleBackToList = async () => {
    if (savingRef.current) {
      setNotice('正在保存，请稍候…')
      return
    }
    // 有未保存更改时先自动保存草稿，等待表单同步完成，避免浏览器离开确认弹窗，再直接回到文章列表
    if (modified && !initializing) {
      await performSave('draft', { auto: true })
      const startedAt = Date.now()
      while (Date.now() - startedAt < 1500) {
        const label = document.querySelector('.immersive-save-state')?.textContent || ''
        if (!label.includes('未保存') && !label.includes('保存中')) break
        await new Promise((resolve) => window.setTimeout(resolve, 50))
      }
    }
    window.location.href = '/admin/collections/posts'
  }

  const saveStateLabel = useMemo(() => {
    if (initializing) return '加载中…'
    if (processing || saveState === 'saving' || saving) return '保存中…'
    if (saveState === 'error') return '保存失败'
    if (modified) return '未保存更改'
    if (saveState === 'saved' && lastSavedAt) {
      const prefix = lastSaveKind === 'auto' ? '已自动保存' : '已保存'
      return `${prefix} ${formatClockTime(lastSavedAt)}`
    }
    return postId ? '已保存' : '尚未保存'
  }, [initializing, processing, saveState, saving, modified, lastSavedAt, lastSaveKind, postId])

  return (
    <div className="immersive-overlay" role="dialog" aria-modal="true" aria-label="沉浸写作">
      <header className="immersive-topbar">
        <div className="immersive-topbar__left">
          <button
            type="button"
            className="immersive-btn is-ghost"
            onClick={handleBackToList}
            title="返回文章列表"
          >
            ← 返回
          </button>
          <span className="immersive-topbar__title">沉浸写作</span>
        </div>

        <div className="immersive-topbar__center">
          <label className="immersive-format">
            <span>正文格式</span>
            <select
              value={format}
              onChange={(event) => contentFormatField.setValue(event.target.value)}
              aria-label="正文格式"
            >
              <option value="lexical">Lexical 富文本</option>
              <option value="markdown">Markdown</option>
            </select>
          </label>
        </div>

        <div className="immersive-topbar__meta">
          <span className={`immersive-status-pill is-${statusValue}`}>
            {statusValue === 'published' ? '已发布' : '草稿'}
          </span>
          <span className="immersive-word-count">{wordCount} 字</span>
          <span
            className={`immersive-save-state ${modified ? 'is-modified' : saveState === 'saved' ? 'is-saved' : ''}`}
          >
            {saveStateLabel}
          </span>
        </div>

        <div className="immersive-topbar__actions">
          <button
            type="button"
            className="immersive-btn"
            onClick={() => void performSave('draft')}
            disabled={processing || initializing || saving}
          >
            {saving ? '保存中…' : '保存草稿'}
          </button>
          <button
            type="button"
            className="immersive-btn"
            onClick={() => void handlePreview()}
            disabled={processing || initializing || saving}
          >
            预览
          </button>
          <button
            type="button"
            className="immersive-btn is-primary"
            onClick={() => void handlePublish()}
            disabled={processing || initializing || saving}
          >
            发布
          </button>
          <button
            type="button"
            className={`immersive-btn is-drawer-toggle ${drawerOpen ? 'is-active' : ''}`}
            onClick={() => setDrawerOpen((value) => !value)}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? '收起元数据' : '元数据'}
          </button>
        </div>
      </header>

      {(errorMessage || notice || previewFallbackUrl) && (
        <div className="immersive-topbar-notices">
          {errorMessage && (
            <div className="immersive-alert is-error" role="alert">
              {errorMessage}
              <button
                type="button"
                className="immersive-link-btn"
                onClick={() => setErrorMessage(null)}
              >
                关闭
              </button>
            </div>
          )}
          {notice && <div className="immersive-alert is-success">{notice}</div>}
          {previewFallbackUrl && (
            <div className="immersive-alert is-notice">
              <a href={previewFallbackUrl} target="_blank" rel="noreferrer">
                打开草稿预览
              </a>
              <button
                type="button"
                className="immersive-link-btn"
                onClick={() => setPreviewFallbackUrl(null)}
              >
                关闭
              </button>
            </div>
          )}
        </div>
      )}

      <div className={`immersive-body ${drawerOpen ? 'is-drawer-open' : ''}`}>
        <main className="immersive-main">
          <div className="immersive-canvas">
            <div className="immersive-canvas-head">
              <input
                type="text"
                className="immersive-title-input"
                value={titleRaw}
                onChange={(event) => titleField.setValue(event.target.value)}
                placeholder="输入文章标题…"
                aria-label="文章标题"
                spellCheck={false}
              />
              <div className="immersive-canvas-sub">
                <span>{postId ? '编辑文章' : '新建文章'}</span>
                <span>正文自动保存草稿 · 元数据在右侧抽屉</span>
              </div>
            </div>
            {format === 'markdown' ? (
              initializing ? (
                <div className="immersive-loading">正在加载 Markdown 编辑器…</div>
              ) : (
                <ImmersiveMarkdownEditor />
              )
            ) : (
              <div className="immersive-lexical">
                <RenderLexical
                  name="content"
                  path="content"
                  schemaPath={contentSchemaPath}
                  label={false}
                  Loading={
                    <div className="immersive-loading">正在加载 Lexical 编辑器…</div>
                  }
                />
              </div>
            )}
          </div>
        </main>
        <ImmersiveMetadataDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          postId={postId}
        />
      </div>
      {importOpen && (
        <ImportMarkdownDialog
          hasExistingContent={importHasExisting}
          onClose={() => setImportOpen(false)}
          onImport={handleImportMarkdown}
        />
      )}
    </div>
  )
}
