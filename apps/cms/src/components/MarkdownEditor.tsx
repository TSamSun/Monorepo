'use client'

import React, { useRef, useState } from 'react'
import { useField, useFormFields } from '@payloadcms/ui'
import type { TextareaFieldClientProps } from 'payload'

import { buildMarkdownFigure } from '../lib/media-markdown'
import { extractImageFiles, uploadEditorImage } from '../lib/editor-upload'
import { MediaPicker } from './MediaPicker'
import type { MediaTab } from './media-types'

const PREVIEW_STYLES = `
.md-preview { color: var(--theme-elevation-800, #17171c); font-size: 15px; line-height: 1.8; }
.md-preview > * + * { margin-top: 1rem; }
.md-preview h1, .md-preview h2, .md-preview h3, .md-preview h4, .md-preview h5, .md-preview h6 {
  margin-top: 1.6rem; font-weight: 600; line-height: 1.3; letter-spacing: -0.01em;
}
.md-preview h1 { font-size: 1.75rem; }
.md-preview h2 { font-size: 1.5rem; }
.md-preview h3 { font-size: 1.25rem; }
.md-preview h4 { font-size: 1.1rem; }
.md-preview p { color: inherit; }
.md-preview a { color: var(--theme-success-500, #2563eb); text-decoration: underline; text-underline-offset: 3px; }
.md-preview strong { font-weight: 600; }
.md-preview ul, .md-preview ol { padding-left: 1.4rem; }
.md-preview ul { list-style: disc; }
.md-preview ol { list-style: decimal; }
.md-preview li + li { margin-top: 0.35rem; }
.md-preview blockquote {
  border-left: 3px solid var(--theme-elevation-300, #b8b8c0);
  padding: 0.2rem 0 0.2rem 1rem;
  color: var(--theme-elevation-600, #5f5f6a);
}
.md-preview code {
  border: 1px solid var(--theme-elevation-150, #d8d8de);
  border-radius: 0.35rem;
  background: rgba(127, 127, 127, 0.12);
  padding: 0.1rem 0.35rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
}
.md-preview pre {
  overflow-x: auto;
  border-radius: 0.75rem;
  background: #17171c;
  padding: 0.9rem 1rem;
  color: #f7f7f5;
}
.md-preview pre code { border: 0; background: transparent; padding: 0; color: inherit; }
.md-preview hr { border: 0; border-top: 1px solid var(--theme-elevation-150, #d8d8de); margin: 1.6rem 0; }
.md-preview img { max-width: 100%; height: auto; border-radius: 0.75rem; }
.md-preview table { width: 100%; border-collapse: collapse; font-size: 0.92em; }
.md-preview th, .md-preview td { border: 1px solid var(--theme-elevation-150, #d8d8de); padding: 0.45rem 0.6rem; text-align: left; }
`

export const MarkdownEditor: React.FC<TextareaFieldClientProps> = ({ field, path, readOnly }) => {
  const { value, setValue, showError, errorMessage, disabled } = useField<string>()
  const format = useFormFields(
    ([fields]) => (fields?.contentFormat?.value as string | undefined) ?? 'lexical',
  )
  const isMarkdown = format === 'markdown'
  const markdown = typeof value === 'string' ? value : ''

  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const selectionRef = useRef<{ start: number; end: number } | null>(null)

  const openPicker = (tab: MediaTab) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? markdown.length
    const end = el?.selectionEnd ?? start
    selectionRef.current = { start, end }
    setPickerTab(tab)
  }

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current
    const start = Math.min(selectionRef.current?.start ?? markdown.length, markdown.length)
    const end = Math.min(selectionRef.current?.end ?? start, markdown.length)
    const before = markdown.slice(0, start)
    const after = markdown.slice(end)
    const leading = before && !before.endsWith('\n') ? '\n\n' : ''
    const trailing = after && !after.startsWith('\n') ? '\n\n' : ''
    const inserted = `${leading}${snippet}${trailing}`
    const next = `${before}${inserted}${after}`
    setValue(next)
    setPickerTab(null)
    const nextPos = before.length + inserted.length
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(nextPos, nextPos)
    })
  }

  const captureTextareaSelection = () => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? markdown.length
    const end = el?.selectionEnd ?? start
    selectionRef.current = { start, end }
  }

  const handleImageFiles = async (files: File[], mode: 'paste' | 'drop') => {
    if (files.length === 0) return
    const alt = mode === 'paste' ? '粘贴的图片' : '拖入的图片'
    setUploadingImage(true)
    setUploadError(null)
    try {
      const results = await Promise.allSettled(files.map((file) => uploadEditorImage(file, alt)))
      const snippets: string[] = []
      const errors: string[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          const media = result.value
          snippets.push(
            buildMarkdownFigure({
              url: media.url,
              alt: media.alt || alt,
              caption: media.caption || '',
              credit: media.credit || '',
            }),
          )
        } else {
          errors.push(result.reason instanceof Error ? result.reason.message : '图片上传失败')
        }
      }
      if (snippets.length > 0) {
        insertAtCursor(snippets.join('\n\n'))
      }
      if (errors.length > 0) {
        const unique = Array.from(new Set(errors))
        setUploadError(
          unique
            .map((message) =>
              message.startsWith('图片上传失败') || message.startsWith('网络异常')
                ? message
                : `图片上传失败：${message}`,
            )
            .join('；'),
        )
      }
    } finally {
      setUploadingImage(false)
    }
  }

  const label =
    typeof field?.label === 'string'
      ? field.label
      : typeof (field?.label as { zh?: string } | undefined)?.zh === 'string'
        ? (field.label as { zh: string }).zh
        : 'Markdown 正文'
  const description =
    typeof field?.admin?.description === 'string' ? field.admin.description : undefined

  const handlePreview = async () => {
    setLoading(true)
    setPreviewError(null)
    try {
      const response = await fetch('/api/markdown-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ markdown }),
      })
      if (!response.ok) {
        let detail = `HTTP ${response.status}`
        try {
          const body = (await response.json()) as { error?: string }
          if (body?.error) detail = body.error
        } catch {
          // ignore parse error
        }
        throw new Error(detail)
      }
      const data = (await response.json()) as { html?: string }
      setPreviewHtml(typeof data.html === 'string' ? data.html : '')
    } catch (error) {
      setPreviewHtml(null)
      setPreviewError(error instanceof Error ? error.message : '预览生成失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="field-type textarea" style={{ marginBottom: 24 }}>
      <style>{PREVIEW_STYLES}</style>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 6,
          flexWrap: 'wrap',
        }}
      >
        <label htmlFor={`markdown-${path}`} className="field-label" style={{ margin: 0 }}>
          {label}
        </label>
        <span
          style={{
            fontSize: 12,
            padding: '2px 8px',
            borderRadius: 999,
            border: '1px solid var(--theme-elevation-150, #d8d8de)',
            color: isMarkdown
              ? 'var(--theme-success-600, #15803d)'
              : 'var(--theme-warning-600, #b45309)',
          }}
        >
          当前格式：{isMarkdown ? 'Markdown（本字段生效）' : 'Lexical（本字段不生效）'}
        </span>
      </div>
      {description && (
        <div className="field-description" style={{ marginTop: 0, marginBottom: 8 }}>
          {description}
        </div>
      )}
      {!isMarkdown && (
        <div
          style={{
            marginBottom: 8,
            padding: '8px 10px',
            borderRadius: 6,
            fontSize: 12,
            lineHeight: 1.6,
            border: '1px solid var(--theme-warning-300, #f0c36d)',
            background: 'var(--theme-warning-50, rgba(245, 158, 11, 0.1))',
          }}
        >
          当前正文格式为 Lexical，此处内容会保存，但不会在预览页或前台渲染；如需生效请将“正文格式”切换为 Markdown。
        </div>
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 8,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => openPicker('library')}
          disabled={disabled || Boolean(readOnly)}
          style={{
            padding: '6px 12px',
            borderRadius: 6,
            border: '1px solid var(--theme-elevation-200, #c8c8d0)',
            background: 'var(--theme-elevation-50, #f4f4f6)',
            color: 'var(--theme-elevation-800, #17171c)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          插入图片
        </button>
        <span style={{ fontSize: 12, color: 'var(--theme-elevation-500, #7a7a86)' }}>
          从媒体库、免费图库或 AI 生图选择素材，插入到当前光标位置。
        </span>
      </div>
      {uploadingImage && (
        <div style={{ fontSize: 12, color: 'var(--theme-elevation-500, #7a7a86)', marginBottom: 8 }}>
          正在上传图片…
        </div>
      )}
      {uploadError && (
        <div
          role="alert"
          style={{
            marginBottom: 8,
            padding: '8px 10px',
            borderRadius: 6,
            fontSize: 13,
            color: 'var(--theme-error-600, #b91c1c)',
            border: '1px solid var(--theme-error-300, #fca5a5)',
            background: 'var(--theme-error-50, rgba(239, 68, 68, 0.08))',
          }}
        >
          {uploadError}
          <button
            type="button"
            onClick={() => setUploadError(null)}
            style={{ marginLeft: 8, textDecoration: 'underline', background: 'none', border: 0, cursor: 'pointer' }}
          >
            关闭
          </button>
        </div>
      )}
      <textarea
        ref={textareaRef}
        id={`markdown-${path}`}
        name={path}
        value={markdown}
        onChange={(event) => setValue(event.target.value)}
        onPaste={(event) => {
          const files = extractImageFiles(event.clipboardData)
          if (files.length === 0) return
          event.preventDefault()
          captureTextareaSelection()
          void handleImageFiles(files, 'paste')
        }}
        onDrop={(event) => {
          const files = extractImageFiles(event.dataTransfer)
          if (files.length === 0) return
          event.preventDefault()
          captureTextareaSelection()
          void handleImageFiles(files, 'drop')
        }}
        disabled={disabled || Boolean(readOnly)}
        rows={22}
        spellCheck={false}
        placeholder={'# 标题\n\n正文段落，支持 **加粗**、列表、引用、代码块、链接与图片。'}
        style={{
          width: '100%',
          minHeight: 420,
          padding: 12,
          borderRadius: 6,
          border: '1px solid var(--theme-elevation-150, #d8d8de)',
          background: 'var(--theme-elevation-0, #fff)',
          color: 'var(--theme-elevation-800, #17171c)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: 13,
          lineHeight: 1.65,
          resize: 'vertical',
          tabSize: 2,
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={handlePreview}
          disabled={loading || disabled || Boolean(readOnly)}
          style={{
            padding: '7px 14px',
            borderRadius: 6,
            border: '1px solid var(--theme-elevation-200, #c8c8d0)',
            background: 'var(--theme-elevation-50, #f4f4f6)',
            color: 'var(--theme-elevation-800, #17171c)',
            cursor: loading ? 'wait' : 'pointer',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          {loading ? '预览生成中…' : '预览 Markdown'}
        </button>
        {previewHtml !== null && (
          <button
            type="button"
            onClick={() => setPreviewHtml(null)}
            style={{
              padding: '7px 14px',
              borderRadius: 6,
              border: '1px solid var(--theme-elevation-200, #c8c8d0)',
              background: 'transparent',
              color: 'var(--theme-elevation-700, #3f3f48)',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            收起预览
          </button>
        )}
        <span style={{ fontSize: 12, color: 'var(--theme-elevation-500, #7a7a86)' }}>
          预览由服务端渲染并清洗 HTML（移除脚本、事件属性与危险协议）。
        </span>
      </div>
      {previewError && (
        <div
          role="alert"
          style={{
            marginTop: 10,
            padding: '8px 10px',
            borderRadius: 6,
            fontSize: 13,
            color: 'var(--theme-error-600, #b91c1c)',
            border: '1px solid var(--theme-error-300, #fca5a5)',
            background: 'var(--theme-error-50, rgba(239, 68, 68, 0.08))',
          }}
        >
          预览失败：{previewError}
        </div>
      )}
      {showError && errorMessage && (
        <div className="field-error" style={{ marginTop: 8, color: 'var(--theme-error-600, #b91c1c)' }}>
          {errorMessage}
        </div>
      )}
      {previewHtml !== null && (
        <div
          style={{
            marginTop: 12,
            border: '1px solid var(--theme-elevation-150, #d8d8de)',
            borderRadius: 8,
            padding: 16,
            background: 'var(--theme-elevation-0, #fff)',
          }}
        >
          <div
            style={{
              marginBottom: 10,
              paddingBottom: 8,
              borderBottom: '1px solid var(--theme-elevation-100, #e6e6ea)',
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: 'var(--theme-elevation-500, #7a7a86)',
            }}
          >
            Markdown 预览（清洗后）
          </div>
          {previewHtml ? (
            <div className="md-preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          ) : (
            <div style={{ fontSize: 13, color: 'var(--theme-elevation-500, #7a7a86)' }}>
              暂无内容可预览。
            </div>
          )}
        </div>
      )}
      {pickerTab && (
        <MediaPicker
          initialTab={pickerTab}
          onClose={() => setPickerTab(null)}
          onInsert={(media, fields) => {
            insertAtCursor(
              buildMarkdownFigure({
                url: media.url,
                alt: fields.alt,
                caption: fields.caption,
                credit: fields.credit,
              }),
            )
          }}
        />
      )}
    </div>
  )
}
