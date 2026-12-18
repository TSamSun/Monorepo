'use client'

import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useField } from '@payloadcms/ui'

import { buildMarkdownFigure } from '../lib/media-markdown'
import { AiFigureAssistant, type AiFigureSelection } from './AiFigureAssistant'
import { MediaPicker } from './MediaPicker'
import type { MediaTab } from './media-types'

interface MarkdownSelectionState {
  start: number
  end: number
  text: string
  top: number
  left: number
}

export const ImmersiveMarkdownEditor: React.FC = () => {
  const { value, setValue } = useField<string>({ path: 'contentMarkdown' })
  const titleField = useField<string>({ path: 'title' })
  const markdown = typeof value === 'string' ? value : ''
  const title = typeof titleField.value === 'string' ? titleField.value.trim() : ''

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const selectionRef = useRef<{ start: number; end: number } | null>(null)
  const figureSelectionRef = useRef<{ start: number; end: number } | null>(null)
  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [selectionState, setSelectionState] = useState<MarkdownSelectionState | null>(null)
  const [aiFigureSelection, setAiFigureSelection] = useState<AiFigureSelection | null>(null)

  const focusSelection = (start: number, end: number) => {
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(start, end)
    })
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
    setValue(`${before}${inserted}${after}`)
    setPickerTab(null)
    focusSelection(before.length + inserted.length, before.length + inserted.length)
  }

  // AI 配图插入到选区末尾，保留用户选中的原文
  const insertFigureAfterSelection = (snippet: string) => {
    const el = textareaRef.current
    const end = Math.min(
      figureSelectionRef.current?.end ?? el?.selectionEnd ?? markdown.length,
      markdown.length,
    )
    const before = markdown.slice(0, end)
    const after = markdown.slice(end)
    const leading = before && !before.endsWith('\n') ? '\n\n' : ''
    const trailing = after && !after.startsWith('\n') ? '\n\n' : ''
    const inserted = `${leading}${snippet}${trailing}`
    setValue(`${before}${inserted}${after}`)
    setAiFigureSelection(null)
    setSelectionState(null)
    focusSelection(before.length + inserted.length, before.length + inserted.length)
  }

  const updateSelectionState = (point?: { top: number; left: number }) => {
    const el = textareaRef.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? start
    const text = markdown.slice(start, end).trim()
    if (!text) {
      setSelectionState(null)
      return
    }
    const rect = el.getBoundingClientRect()
    const top = point ? Math.min(Math.max(8, point.top + 12), window.innerHeight - 52) : rect.top + 54
    const left = point
      ? Math.min(Math.max(8, point.left), window.innerWidth - 116)
      : rect.left + 24
    setSelectionState({ start, end, text, top, left })
  }

  const openAiFigure = (anchorRect: DOMRect) => {
    const el = textareaRef.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? start
    const selected = markdown.slice(start, end).trim()
    if (!selected) {
      setSelectionState(null)
      return
    }
    figureSelectionRef.current = { start, end }
    const contextStart = Math.max(0, start - 1200)
    const contextEnd = Math.min(markdown.length, end + 1200)
    setAiFigureSelection({
      text: selected,
      title,
      context: markdown.slice(contextStart, contextEnd),
      anchorRect: {
        top: anchorRect.top,
        left: anchorRect.left,
        bottom: anchorRect.bottom,
        right: anchorRect.right,
      },
    })
    setSelectionState(null)
  }

  const openPicker = (tab: MediaTab) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? markdown.length
    const end = el?.selectionEnd ?? start
    selectionRef.current = { start, end }
    setPickerTab(tab)
  }

  const wrapSelection = (prefix: string, suffix: string, placeholder: string) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? markdown.length
    const end = el?.selectionEnd ?? start
    const selected = markdown.slice(start, end) || placeholder
    const next = `${markdown.slice(0, start)}${prefix}${selected}${suffix}${markdown.slice(end)}`
    setValue(next)
    const selStart = start + prefix.length
    focusSelection(selStart, selStart + selected.length)
  }

  const prefixLine = (prefix: string) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? markdown.length
    const lineStart = markdown.lastIndexOf('\n', Math.max(0, start - 1)) + 1
    const next = `${markdown.slice(0, lineStart)}${prefix}${markdown.slice(lineStart)}`
    setValue(next)
    focusSelection(start + prefix.length, start + prefix.length)
  }

  const handlePreview = async () => {
    if (previewHtml !== null) {
      setPreviewHtml(null)
      setPreviewError(null)
      return
    }
    setPreviewLoading(true)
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
          // 忽略解析失败
        }
        throw new Error(detail)
      }
      const data = (await response.json()) as { html?: string }
      setPreviewHtml(typeof data.html === 'string' ? data.html : '')
    } catch (error) {
      setPreviewHtml(null)
      setPreviewError(error instanceof Error ? error.message : '预览生成失败')
    } finally {
      setPreviewLoading(false)
    }
  }

  return (
    <div className="immersive-markdown">
      <div className="immersive-editor-toolbar" role="toolbar" aria-label="Markdown 工具栏">
        <div className="immersive-editor-toolbar__group">
          <button type="button" title="二级标题" onClick={() => prefixLine('## ')}>
            H2
          </button>
          <button type="button" title="加粗" onClick={() => wrapSelection('**', '**', '加粗文字')}>
            B
          </button>
          <button
            type="button"
            title="斜体"
            onClick={() => wrapSelection('*', '*', '斜体文字')}
          >
            I
          </button>
          <button type="button" title="引用" onClick={() => prefixLine('> ')}>
            引用
          </button>
          <button type="button" title="行内代码" onClick={() => wrapSelection('`', '`', '代码')}>
            代码
          </button>
          <button
            type="button"
            title="链接"
            onClick={() => wrapSelection('[', '](https://)', '链接文字')}
          >
            链接
          </button>
        </div>
        <div className="immersive-editor-toolbar__group">
          <button type="button" onClick={() => openPicker('library')}>
            插入图片
          </button>
          <button type="button" onClick={() => openPicker('svg')}>
            SVG 转 PNG
          </button>
          <button
            type="button"
            className="ai-figure-toolbar-trigger"
            disabled={!selectionState}
            title={
              selectionState
                ? '为选中的文字生成 AI 配图'
                : '请先在正文中选中一段文字'
            }
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => openAiFigure(event.currentTarget.getBoundingClientRect())}
          >
            AI 配图
          </button>
          <button
            type="button"
            className={previewHtml !== null ? 'is-active' : undefined}
            onClick={handlePreview}
            disabled={previewLoading}
          >
            {previewLoading ? '预览中…' : previewHtml !== null ? '收起预览' : '预览 Markdown'}
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        className="immersive-markdown-textarea"
        value={markdown}
        onChange={(event) => setValue(event.target.value)}
        onSelect={(event) => {
          const native = event.nativeEvent as MouseEvent | KeyboardEvent
          if ('clientX' in native && typeof native.clientX === 'number' && native.clientX > 0) {
            updateSelectionState({ top: native.clientY, left: native.clientX })
          } else {
            updateSelectionState()
          }
        }}
        onMouseUp={(event) =>
          updateSelectionState({ top: event.clientY, left: event.clientX })
        }
        onKeyUp={() => updateSelectionState()}
        spellCheck={false}
        placeholder={'# 标题\n\n开始写作，支持 Markdown 语法。可通过上方工具栏插入图片、SVG 转 PNG 或预览渲染效果。'}
      />

      {selectionState &&
        !aiFigureSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            className="ai-figure-floating-btn"
            style={{ top: selectionState.top, left: selectionState.left }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => openAiFigure(event.currentTarget.getBoundingClientRect())}
          >
            AI 配图
          </button>,
          document.body,
        )}

      {aiFigureSelection && (
        <AiFigureAssistant
          selection={aiFigureSelection}
          onClose={() => {
            setAiFigureSelection(null)
            const range = figureSelectionRef.current
            if (range) focusSelection(range.start, range.end)
          }}
          onInsert={(media, fields) => {
            insertFigureAfterSelection(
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

      {previewError && (
        <div className="immersive-alert is-error" role="alert">
          预览失败：{previewError}
        </div>
      )}

      {previewHtml !== null && (
        <div className="immersive-md-preview-wrap">
          <div className="immersive-md-preview-label">Markdown 预览（服务端清洗后）</div>
          {previewHtml ? (
            <div
              className="md-preview immersive-md-preview"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : (
            <div className="immersive-muted">暂无内容可预览。</div>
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
