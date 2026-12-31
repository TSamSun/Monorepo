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
import {
  clearEditorUploadError,
  useEditorUploadState,
} from '../lib/editor-upload'
import {
  formatPostSaveError,
  formatUnknownSaveError,
  validatePostContent,
} from '../lib/post-save'
import { ImportMarkdownDialog } from './ImportMarkdownDialog'
import { ImmersiveMarkdownEditor } from './ImmersiveMarkdownEditor'
import { ImmersiveMetadataDrawer } from './ImmersiveMetadataDrawer'
import { VersionHistoryEntry } from './VersionHistoryEntry'
import {
  isLeavePromptOpen,
  registerLeaveSaveDraftHandler,
  requestGuardedLeave,
  subscribeLeavePrompt,
} from './leave-guard-bus'
import { isVersionRestorePending } from './version-history-utils'

const REOPEN_FLAG = 'immersive-writing:reopen-after-create'
const SAVE_TIMEOUT_MS = 60_000
const MAX_SAVE_BODY_BYTES = 20 * 1024 * 1024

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
  const { getData, dispatchFields, setModified } = useForm()
  const [fields] = useAllFormFields()
  const contentFormatField = useField<string>({ path: 'contentFormat' })
  const contentMarkdownField = useField<string>({ path: 'contentMarkdown' })
  const titleField = useField<string>({ path: 'title' })
  const slugField = useField<string>({ path: 'slug' })
  const modified = useFormModified()
  const initializing = useFormInitializing()
  const locale = useLocale()
  const localeCode = locale && typeof locale.code === 'string' ? locale.code : 'zh'
  const apiRoute = (config?.routes?.api || '/api').replace(/\/+$/, '')
  const adminRoute = (config?.routes?.admin || '/admin').replace(/\/+$/, '')
  const slugCollection = collectionSlug || 'posts'
  const postId = id
  const [resolvedPostId, setResolvedPostId] = useState<number | string | undefined>(postId)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)
  const [lastSaveKind, setLastSaveKind] = useState<'auto' | 'manual' | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [previewFallbackUrl, setPreviewFallbackUrl] = useState<string | null>(null)
  // FEAT-005 T-008（AC-004）：未保存离开弹窗打开期间暂停自动保存/Ctrl+S（放弃更改并离开时不落库）
  const [leavePromptOpen, setLeavePromptOpen] = useState(false)

  const editorUpload = useEditorUploadState()
  const uploadingImages = editorUpload.active > 0
  const uploadingImagesRef = useRef(false)
  uploadingImagesRef.current = uploadingImages
  const savingRef = useRef(false)
  const revisionRef = useRef('')
  const postIdRef = useRef(postId)
  const lastSavedRevisionRef = useRef<string | null>(null)
  const lastFailedRevisionRef = useRef<string | null>(null)
  const fieldsRef = useRef(fields)
  const titleValueRef = useRef('')
  const slugValueRef = useRef('')
  const bodyTextRef = useRef('')
  const modifiedRef = useRef(modified)
  modifiedRef.current = modified

  useEffect(() => subscribeLeavePrompt(setLeavePromptOpen), [])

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
    setResolvedPostId(postId)
  }, [postId])

  useEffect(() => {
    postIdRef.current = resolvedPostId
  }, [resolvedPostId])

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
      if (uploadingImagesRef.current) {
        if (!options?.auto) setErrorMessage('图片正在上传，请稍候再保存或发布')
        return false
      }
      const auto = Boolean(options?.auto)
      const currentId = postIdRef.current
      const capturedRevision = revisionRef.current
      const isDraft = mode === 'draft'
      savingRef.current = true
      setSaving(true)
      setSaveState('saving')
      setErrorMessage(null)
      if (!auto) lastFailedRevisionRef.current = null
      try {
        const formData = ((getData() || {}) as Record<string, unknown>) || {}
        // 新建文章可直接写正文并自动保存草稿：缺少标题/Slug 时在提交数据中补默认值
        const draftDefaults =
          !currentId && isDraft
            ? buildDraftDefaults({
                title: titleValueRef.current,
                slug: slugValueRef.current,
                bodyText: bodyTextRef.current,
              })
            : {}
        const title =
          draftDefaults.title ??
          (typeof formData.title === 'string' ? formData.title : titleValueRef.current)
        const slug =
          draftDefaults.slug ??
          (typeof formData.slug === 'string' ? formData.slug : slugValueRef.current)
        const contentFormat = formData.contentFormat === 'markdown' ? 'markdown' : 'lexical'
        const contentMarkdown =
          typeof formData.contentMarkdown === 'string' ? formData.contentMarkdown : ''
        const payload: Record<string, unknown> = {
          title,
          slug,
          excerpt: formData.excerpt ?? null,
          contentFormat,
          contentMarkdown,
          coverUrl: formData.coverUrl ?? null,
          coverAlt: formData.coverAlt ?? null,
          tags: Array.isArray(formData.tags) ? formData.tags : [],
          publishedAt: formData.publishedAt ?? null,
          _status: isDraft ? 'draft' : 'published',
        }
        if (formData.seo && typeof formData.seo === 'object') {
          payload.seo = formData.seo
        }
        if ('content' in formData) {
          payload.content = formData.content ?? null
        }

        if (!isDraft) {
          if (!String(title ?? '').trim()) {
            setSaveState('error')
            setErrorMessage('发布失败：请填写标题（title）')
            setDrawerOpen(true)
            return false
          }
          if (!isValidSlugValue(String(slug ?? '').trim())) {
            setSaveState('error')
            setErrorMessage('发布失败：Slug 只能包含小写字母、数字和连字符')
            setDrawerOpen(true)
            return false
          }
          const contentIssues = validatePostContent({
            contentFormat,
            content: payload.content,
            contentMarkdown,
          })
          if (contentIssues.length > 0) {
            setSaveState('error')
            setErrorMessage(`发布失败：${contentIssues.join('；')}`)
            setDrawerOpen(true)
            return false
          }
        }

        const serialized = JSON.stringify(payload)
        const bodyBytes = new TextEncoder().encode(serialized).length
        if (bodyBytes > MAX_SAVE_BODY_BYTES) {
          setSaveState('error')
          setErrorMessage(
            `保存失败：正文数据约 ${(bodyBytes / 1024 / 1024).toFixed(1)}MB，超过 ${MAX_SAVE_BODY_BYTES / 1024 / 1024}MB 上限，请移除内嵌 base64 图片后重试`,
          )
          lastFailedRevisionRef.current = capturedRevision
          return false
        }

        const search = isDraft
          ? `?locale=${encodeURIComponent(localeCode)}&depth=0&fallback-locale=null&draft=true`
          : `?locale=${encodeURIComponent(localeCode)}&depth=0`
        const action = `${apiRoute}/${slugCollection}${currentId ? `/${currentId}` : ''}${search}`
        const controller = new AbortController()
        const timeout = window.setTimeout(() => controller.abort(), SAVE_TIMEOUT_MS)
        let response: Response
        try {
          response = await fetch(action, {
            method: currentId ? 'PATCH' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            credentials: 'same-origin',
            body: serialized,
            signal: controller.signal,
          })
        } finally {
          window.clearTimeout(timeout)
        }

        let data: unknown = null
        let parseFailed = false
        try {
          data = await response.json()
        } catch {
          parseFailed = true
          data = null
        }
        if (!response.ok) {
          const fallback = parseFailed
            ? `保存失败（HTTP ${response.status}）：服务端返回了非 JSON 响应`
            : undefined
          const detail = formatPostSaveError(response.status, data, fallback)
          setSaveState('error')
          lastFailedRevisionRef.current = capturedRevision
          setErrorMessage(auto ? `自动保存失败：${detail}` : detail)
          return false
        }

        const doc = (data as { doc?: Record<string, unknown> } | null)?.doc
        if (!doc || typeof doc !== 'object') {
          setSaveState('error')
          lastFailedRevisionRef.current = capturedRevision
          setErrorMessage('保存失败：服务端响应格式无效（缺少 doc）')
          return false
        }

        let savedId = currentId
        if (!savedId && (typeof doc.id === 'number' || typeof doc.id === 'string')) {
          savedId = doc.id
          postIdRef.current = savedId
          setResolvedPostId(savedId)
          try {
            const nextUrl = new URL(window.location.href)
            nextUrl.pathname = `${adminRoute}/collections/${slugCollection}/${savedId}`
            window.history.replaceState(
              window.history.state,
              '',
              `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
            )
          } catch {
            // 忽略 history 不可用
          }
        }

        lastFailedRevisionRef.current = null
        const syncedOverrides: { title?: string; slug?: string } = {}
        if (draftDefaults.title) {
          titleField.setValue(draftDefaults.title)
          syncedOverrides.title = draftDefaults.title
        }
        if (draftDefaults.slug) {
          slugField.setValue(draftDefaults.slug)
          syncedOverrides.slug = draftDefaults.slug
        }
        const serverSlug = typeof doc.slug === 'string' ? doc.slug : undefined
        if (serverSlug && serverSlug !== slug) {
          slugField.setValue(serverSlug)
          syncedOverrides.slug = serverSlug
        }
        if (doc.publishedAt !== undefined) {
          dispatchFields({ type: 'UPDATE', path: 'publishedAt', value: doc.publishedAt })
        }
        if (typeof doc._status === 'string') {
          dispatchFields({ type: 'UPDATE', path: '_status', value: doc._status })
        }
        if (typeof doc.updatedAt === 'string') {
          dispatchFields({ type: 'UPDATE', path: 'updatedAt', value: doc.updatedAt })
        }
        lastSavedRevisionRef.current = buildRevisionFromFields(
          fieldsRef.current,
          syncedOverrides,
        )
        const userEditedDuringSave = revisionRef.current !== capturedRevision
        if (!userEditedDuringSave) setModified(false)
        setLastSavedAt(new Date())
        setLastSaveKind(auto ? 'auto' : 'manual')
        setSaveState('saved')
        if (!auto) {
          setNotice(isDraft ? '草稿已保存' : '已发布，前台 SSR 页面刷新即见')
        }
        return true
      } catch (error) {
        setSaveState('error')
        lastFailedRevisionRef.current = capturedRevision
        const detail = formatUnknownSaveError(error)
        setErrorMessage(auto ? `自动保存失败：${detail}` : detail)
        return false
      } finally {
        savingRef.current = false
        setSaving(false)
      }
    },
    [
      apiRoute,
      adminRoute,
      slugCollection,
      localeCode,
      getData,
      dispatchFields,
      setModified,
      initializing,
      titleField,
      slugField,
    ],
  )

  // FEAT-005 T-008（AC-004）：离开守卫「保存草稿并离开」复用沉浸写作既有保存草稿实现（performSave）。
  // 自动保存在途时先等待其结束，再根据是否仍有未保存更改决定是否补存。
  const performSaveRef = useRef(performSave)
  performSaveRef.current = performSave

  useEffect(() => {
    return registerLeaveSaveDraftHandler(async () => {
      if (savingRef.current) {
        await new Promise<void>((resolve) => {
          const startedAt = Date.now()
          const timer = window.setInterval(() => {
            if (!savingRef.current || Date.now() - startedAt > 10_000) {
              window.clearInterval(timer)
              resolve()
            }
          }, 100)
        })
      }
      if (isVersionRestorePending()) return false
      if (!modifiedRef.current) return true
      return performSaveRef.current('draft')
    })
  }, [])

  // 自动保存：停止输入约 2.5 秒后保存草稿；新建文档只要标题或正文有内容即可自动建草稿。
  // 保存失败后不自动重试同一版本，避免 413/校验错误导致「保存中…」死循环；用户修改或手动重试即可。
  useEffect(() => {
    if (initializing || saving || uploadingImages) return
    if (!modified) return
    // FEAT-005 T-008：离开确认弹窗打开期间暂停自动保存，避免「放弃更改」前被自动保存落库
    if (leavePromptOpen) return
    if (revision === lastSavedRevisionRef.current) return
    if (revision === lastFailedRevisionRef.current) return
    if (
      !postIdRef.current &&
      titleValue.length === 0 &&
      countVisibleCharacters(bodyText) === 0
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      // FEAT-005 T-007：版本恢复请求进行中暂停自动保存，避免旧编辑内容覆盖刚恢复的快照
      if (isVersionRestorePending()) return
      if (isLeavePromptOpen()) return
      void performSave('draft', { auto: true })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [
    revision,
    modified,
    initializing,
    saving,
    uploadingImages,
    leavePromptOpen,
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
      if (!savingRef.current && !isVersionRestorePending() && !isLeavePromptOpen()) {
        void performSave('draft')
      }
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [performSave])

  const handlePublish = async () => {
    setErrorMessage(null)
    setPreviewFallbackUrl(null)
    if (uploadingImagesRef.current) {
      setErrorMessage('图片正在上传，请稍候再发布')
      return
    }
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
    if (uploadingImagesRef.current) {
      setNotice('图片正在上传，请稍候再离开…')
      return
    }
    if (savingRef.current) {
      setNotice('正在保存，请稍候…')
      return
    }
    // FEAT-005 T-008（AC-004）：有未保存更改时交由离开守卫统一弹窗（继续编辑 / 保存草稿并离开 / 放弃更改并离开），
    // 与标准编辑页/版本恢复共用同一守卫；守卫不可用时退回原有「先自动保存草稿再返回」逻辑。
    if (
      modified &&
      !initializing &&
      requestGuardedLeave(`${adminRoute}/collections/${slugCollection}`)
    ) {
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
    if (uploadingImages) return '图片上传中…'
    if (saving || saveState === 'saving') return '保存中…'
    if (saveState === 'error') return '保存失败'
    if (modified) return '未保存更改'
    if (saveState === 'saved' && lastSavedAt) {
      const prefix = lastSaveKind === 'auto' ? '已自动保存' : '已保存'
      return `${prefix} ${formatClockTime(lastSavedAt)}`
    }
    return resolvedPostId ? '已保存' : '尚未保存'
  }, [
    initializing,
    uploadingImages,
    saveState,
    saving,
    modified,
    lastSavedAt,
    lastSaveKind,
    resolvedPostId,
  ])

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
          {/* FEAT-005 T-007（AC-004）：沉浸写作覆盖层下仍需可见可点的版本历史入口 */}
          <VersionHistoryEntry entrySource="immersive" />
          <button
            type="button"
            className="immersive-btn"
            onClick={() => void performSave('draft')}
            disabled={initializing || saving || uploadingImages}
          >
            {saving ? '保存中…' : uploadingImages ? '图片上传中…' : '保存草稿'}
          </button>
          <button
            type="button"
            className="immersive-btn"
            onClick={() => void handlePreview()}
            disabled={initializing || saving || uploadingImages}
          >
            预览
          </button>
          <button
            type="button"
            className="immersive-btn is-primary"
            onClick={() => void handlePublish()}
            disabled={initializing || saving || uploadingImages}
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

      {(errorMessage || editorUpload.error || editorUpload.message || notice || previewFallbackUrl) && (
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
          {editorUpload.error && (
            <div className="immersive-alert is-error" role="alert">
              {editorUpload.error}
              <button
                type="button"
                className="immersive-link-btn"
                onClick={() => clearEditorUploadError()}
              >
                关闭
              </button>
            </div>
          )}
          {editorUpload.message && (
            <div className="immersive-alert is-notice" role="status">
              {editorUpload.message}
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
                <span>{resolvedPostId ? '编辑文章' : '新建文章'}</span>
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
          postId={resolvedPostId}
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
