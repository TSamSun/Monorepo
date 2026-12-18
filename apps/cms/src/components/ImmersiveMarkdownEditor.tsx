'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useField } from '@payloadcms/ui'
import { Editor, defaultValueCtx, editorViewCtx, rootCtx } from '@milkdown/kit/core'
import {
  commonmark,
  createCodeBlockCommand,
  setLinkCommand,
  toggleBlockquoteCommand,
  toggleBulletListCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleOrderedListCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInHeadingCommand,
} from '@milkdown/kit/preset/commonmark'
import { gfm, insertTableCommand } from '@milkdown/kit/preset/gfm'
import { clipboard } from '@milkdown/kit/plugin/clipboard'
import { cursor } from '@milkdown/kit/plugin/cursor'
import { history } from '@milkdown/kit/plugin/history'
import { listener, listenerCtx, listenerConfigCtx } from '@milkdown/kit/plugin/listener'
import { trailing } from '@milkdown/kit/plugin/trailing'
import {
  $nodeSchema,
  $remark,
  callCommand,
  getMarkdown,
  insertPos,
  replaceAll,
} from '@milkdown/kit/utils'
import {
  buildFigureHtml,
  formatFigureCredit,
  parseFigureHtml,
  type FigureParts,
} from '@site/shared'

import { buildMarkdownFigure } from '../lib/media-markdown'
import { AiFigureAssistant, type AiFigureSelection } from './AiFigureAssistant'
import { MediaPicker } from './MediaPicker'
import type { MediaTab } from './media-types'

interface EditorSelectionState {
  from: number
  to: number
  text: string
  top: number
  left: number
}

function walkMdast(
  node: unknown,
  visitor: (node: Record<string, unknown>, parent: Record<string, unknown>, index: number) => void,
): void {
  if (!node || typeof node !== 'object') return
  const record = node as Record<string, unknown>
  const children = Array.isArray(record.children) ? record.children : null
  if (!children) return
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]
    if (!child || typeof child !== 'object') continue
    const childRecord = child as Record<string, unknown>
    visitor(childRecord, record, index)
    walkMdast(childRecord, visitor)
  }
}

function isStandaloneSvg(value: string): boolean {
  const trimmed = value.trim()
  return /^<svg\b/i.test(trimmed) && /<\/svg>$/i.test(trimmed)
}

const figureSchema = $nodeSchema('figure', () => ({
  atom: true,
  group: 'block',
  inline: false,
  selectable: true,
  draggable: true,
  attrs: {
    url: { default: '' },
    alt: { default: '' },
    caption: { default: '' },
    credit: { default: '' },
  },
  toDOM: (node) => {
    const attrs = node.attrs as FigureParts
    const figureChildren: unknown[] = [
      ['img', { src: attrs.url, alt: attrs.alt, loading: 'lazy', contenteditable: 'false' }],
    ]
    if (attrs.caption || attrs.credit) {
      const captionChildren: unknown[] = []
      if (attrs.caption) captionChildren.push(attrs.caption)
      if (attrs.credit) {
        captionChildren.push([
          'span',
          { class: 'figure-credit' },
          formatFigureCredit(attrs.credit),
        ])
      }
      figureChildren.push([
        'figcaption',
        { contenteditable: 'false' },
        ...captionChildren,
      ])
    }
    return [
      'figure',
      { class: 'article-figure', 'data-type': 'figure', contenteditable: 'false' },
      ...figureChildren,
    ] as unknown as HTMLElement
  },
  parseDOM: [
    {
      tag: 'figure[data-type="figure"]',
      getAttrs: (dom) => {
        const html = (dom as HTMLElement).outerHTML
        return parseFigureHtml(html) || false
      },
    },
  ],
  parseMarkdown: {
    match: ({ type }) => type === 'figure',
    runner: (state, node, type) => {
      const record = node as unknown as Record<string, unknown>
      state.addNode(type, {
        url: typeof record.url === 'string' ? record.url : '',
        alt: typeof record.alt === 'string' ? record.alt : '',
        caption: typeof record.caption === 'string' ? record.caption : '',
        credit: typeof record.credit === 'string' ? record.credit : '',
      })
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'figure',
    runner: (state, node) => {
      const attrs = node.attrs as FigureParts
      state.addNode('html', undefined, buildFigureHtml(attrs))
    },
  },
}))

const rawSvgSchema = $nodeSchema('raw_svg', () => ({
  atom: true,
  group: 'block',
  inline: false,
  selectable: true,
  draggable: true,
  attrs: {
    value: { default: '' },
  },
  toDOM: (node) => {
    const wrapper = document.createElement('div')
    wrapper.className = 'immersive-raw-svg'
    wrapper.setAttribute('data-type', 'raw-svg')
    wrapper.setAttribute('contenteditable', 'false')
    wrapper.innerHTML = String(node.attrs.value || '')
    return wrapper
  },
  parseDOM: [
    {
      tag: 'div[data-type="raw-svg"]',
      getAttrs: (dom) => ({ value: (dom as HTMLElement).innerHTML }),
    },
  ],
  parseMarkdown: {
    match: ({ type }) => type === 'rawSvg',
    runner: (state, node, type) => {
      const record = node as unknown as Record<string, unknown>
      state.addNode(type, { value: typeof record.value === 'string' ? record.value : '' })
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'raw_svg',
    runner: (state, node) => {
      state.addNode('html', undefined, String(node.attrs.value || ''))
    },
  },
}))

const figureRemark = $remark('immersiveFigureTransform', () => () => (tree: unknown) => {
  walkMdast(tree, (node, parent, index) => {
    const children = parent.children as unknown[]
    if (node.type === 'html' && typeof node.value === 'string') {
      const parsed = parseFigureHtml(node.value)
      if (parsed) {
        children[index] = { type: 'figure', ...parsed }
        return
      }
      if (isStandaloneSvg(node.value)) {
        children[index] = { type: 'rawSvg', value: node.value.trim() }
      }
      return
    }
    if (node.type === 'paragraph') {
      const inner = Array.isArray(node.children) ? (node.children as unknown[]) : []
      if (inner.length === 0) return
      if (inner.length === 1) {
        const only = inner[0] as Record<string, unknown> | undefined
        if (only && only.type === 'html' && typeof only.value === 'string') {
          const parsed = parseFigureHtml(only.value)
          if (parsed) {
            children[index] = { type: 'figure', ...parsed }
            return
          }
          if (isStandaloneSvg(only.value)) {
            children[index] = { type: 'rawSvg', value: only.value.trim() }
            return
          }
        }
      }
      // 内联 SVG 会被 remark 拆成多个 html/text 行内节点，整段拼接后还原为 SVG 块
      const combined = inner
        .map((child) => {
          const record = child as Record<string, unknown> | undefined
          if (!record) return ''
          if (record.type === 'html' && typeof record.value === 'string') return record.value
          if (record.type === 'text' && typeof record.value === 'string') return record.value
          return ''
        })
        .join('')
      if (isStandaloneSvg(combined)) {
        children[index] = { type: 'rawSvg', value: combined.trim() }
      }
    }
  })
})

export const ImmersiveMarkdownEditor: React.FC = () => {
  const { value, setValue } = useField<string>({ path: 'contentMarkdown' })
  const titleField = useField<string>({ path: 'title' })
  const markdown = typeof value === 'string' ? value : ''
  const title = typeof titleField.value === 'string' ? titleField.value.trim() : ''

  const markdownRef = useRef(markdown)
  const titleRef = useRef(title)
  const setValueRef = useRef(setValue)
  markdownRef.current = markdown
  titleRef.current = title
  setValueRef.current = setValue

  const editorRootRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<Editor | null>(null)
  const editorReadyRef = useRef(false)
  const lastEmittedRef = useRef<string | null>(null)
  const figureRangeRef = useRef<{ from: number; to: number } | null>(null)
  const pickerRangeRef = useRef<{ from: number; to: number } | null>(null)

  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)
  const [selectionState, setSelectionState] = useState<EditorSelectionState | null>(null)
  const [aiFigureSelection, setAiFigureSelection] = useState<AiFigureSelection | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const refreshSelection = useCallback(() => {
    const editor = editorRef.current
    if (!editor || !editorReadyRef.current) return
    try {
      const view = editor.ctx.get(editorViewCtx)
      if (view.composing) return
      const selection = view.state.selection
      if (selection.empty) {
        setSelectionState(null)
        return
      }
      const text = view.state.doc.textBetween(selection.from, selection.to, '\n').trim()
      if (!text) {
        setSelectionState(null)
        return
      }
      const coords = view.coordsAtPos(selection.to)
      const top = Math.min(Math.max(8, coords.bottom + 8), Math.max(8, window.innerHeight - 52))
      const left = Math.min(Math.max(8, coords.left), Math.max(8, window.innerWidth - 116))
      setSelectionState({
        from: selection.from,
        to: selection.to,
        text,
        top,
        left,
      })
    } catch {
      setSelectionState(null)
    }
  }, [])

  useEffect(() => {
    const root = editorRootRef.current
    if (!root) return
    let disposed = false
    let instance: Editor | null = null
    const initialMarkdown = markdownRef.current
    lastEmittedRef.current = initialMarkdown

    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, root)
        ctx.set(defaultValueCtx, initialMarkdown)
        ctx.update(listenerConfigCtx, (prev) => ({ ...prev, debounce: 120 }))
        const manager = ctx.get(listenerCtx)
        manager.markdownUpdated((_innerCtx, nextMarkdown) => {
          if (nextMarkdown === lastEmittedRef.current) return
          lastEmittedRef.current = nextMarkdown
          setValueRef.current(nextMarkdown)
        })
        manager.selectionUpdated(() => {
          refreshSelection()
        })
        manager.mounted(() => {
          editorReadyRef.current = true
          refreshSelection()
        })
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(clipboard)
      .use(cursor)
      .use(trailing)
      .use(listener)
      .use([...figureSchema, ...figureRemark])
      .use([...rawSvgSchema])
      .create()
      .then((created) => {
        if (disposed) {
          void created.destroy()
          return
        }
        instance = created
        editorRef.current = created
        try {
          const current = created.action(getMarkdown())
          lastEmittedRef.current = current
          if (current !== markdownRef.current && markdownRef.current) {
            created.action(replaceAll(markdownRef.current, false))
          }
        } catch {
          // 忽略初始化同步异常
        }
      })
      .catch((error) => {
        console.error('[immersive-markdown] Milkdown 初始化失败', error)
      })

    return () => {
      disposed = true
      editorReadyRef.current = false
      editorRef.current = null
      if (instance) {
        void instance.destroy()
      }
    }
  }, [refreshSelection])

  // 外部字段值变化（例如切换文档）时同步到编辑器；自身编辑产生的值不重复写入
  useEffect(() => {
    const editor = editorRef.current
    if (!editor || !editorReadyRef.current) return
    if (markdown === lastEmittedRef.current) return
    try {
      const current = editor.action(getMarkdown())
      if (current === markdown) {
        lastEmittedRef.current = markdown
        return
      }
      lastEmittedRef.current = markdown
      editor.action(replaceAll(markdown, false))
    } catch {
      // 忽略同步异常
    }
  }, [markdown])

  useEffect(() => {
    if (!previewOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setPreviewOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [previewOpen])

  const focusEditor = () => {
    const editor = editorRef.current
    if (!editor) return
    requestAnimationFrame(() => {
      try {
        editor.ctx.get(editorViewCtx).focus()
      } catch {
        // 忽略焦点异常
      }
    })
  }

  const runCommand = (key: Parameters<typeof callCommand>[0], payload?: unknown) => {
    const editor = editorRef.current
    if (!editor) return
    editor.action(callCommand(key as never, payload as never))
    focusEditor()
    window.setTimeout(refreshSelection, 0)
  }

  const captureSelection = (): { from: number; to: number } => {
    const editor = editorRef.current
    if (!editor) return { from: 0, to: 0 }
    try {
      const view = editor.ctx.get(editorViewCtx)
      const selection = view.state.selection
      return { from: selection.from, to: selection.to }
    } catch {
      return { from: 0, to: 0 }
    }
  }

  const insertMarkdownBlock = (snippet: string, pos?: number) => {
    const editor = editorRef.current
    if (!editor) return
    try {
      const view = editor.ctx.get(editorViewCtx)
      const size = view.state.doc.content.size
      const rawTarget = typeof pos === 'number' ? pos : view.state.selection.to
      const target = Math.min(Math.max(0, rawTarget), size)
      editor.action(insertPos(snippet, target))
      focusEditor()
    } catch (error) {
      console.error('[immersive-markdown] 插入内容失败', error)
    }
  }

  const openPicker = (tab: MediaTab) => {
    pickerRangeRef.current = captureSelection()
    setPickerTab(tab)
  }

  const openAiFigure = (anchorRect: DOMRect) => {
    if (!selectionState) return
    const editor = editorRef.current
    if (!editor) return
    const { from, to, text } = selectionState
    let context = ''
    try {
      const view = editor.ctx.get(editorViewCtx)
      const doc = view.state.doc
      const contextFrom = Math.max(0, from - 1200)
      const contextTo = Math.min(doc.content.size, to + 1200)
      context = doc.textBetween(contextFrom, contextTo, '\n').slice(0, 6000)
    } catch {
      context = ''
    }
    figureRangeRef.current = { from, to }
    setAiFigureSelection({
      text,
      title: titleRef.current,
      context,
      anchorRect: {
        top: anchorRect.top,
        left: anchorRect.left,
        bottom: anchorRect.bottom,
        right: anchorRect.right,
      },
    })
    setSelectionState(null)
  }

  const handleLink = () => {
    const editor = editorRef.current
    if (!editor) return
    let selectedText = ''
    let isEmpty = true
    try {
      const view = editor.ctx.get(editorViewCtx)
      const selection = view.state.selection
      isEmpty = selection.empty
      selectedText = view.state.doc.textBetween(selection.from, selection.to, ' ')
    } catch {
      return
    }
    const href = window.prompt('链接地址（https:// 或 / 开头）', 'https://')
    if (!href || !href.trim()) return
    let text: string | undefined
    if (isEmpty) {
      const input = window.prompt('链接文字', selectedText || href.trim())
      if (input === null) return
      text = input.trim() || href.trim()
    }
    runCommand(setLinkCommand.key, { href: href.trim(), text })
  }

  const currentMarkdownForPreview = (): string => {
    const editor = editorRef.current
    if (editor && editorReadyRef.current) {
      try {
        return editor.action(getMarkdown())
      } catch {
        return markdownRef.current
      }
    }
    return markdownRef.current
  }

  const handlePreview = async () => {
    if (previewOpen) {
      setPreviewOpen(false)
      return
    }
    setPreviewOpen(true)
    setPreviewHtml(null)
    setPreviewError(null)
    setPreviewLoading(true)
    try {
      const response = await fetch('/api/markdown-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ markdown: currentMarkdownForPreview() }),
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

  const toolbarButtons = useMemo<Array<{ label: string; title: string; run: () => void }>>(
    () => [
      { label: '正文', title: '转为正文段落', run: () => runCommand(turnIntoTextCommand.key) },
      { label: 'H2', title: '二级标题', run: () => runCommand(wrapInHeadingCommand.key, 2) },
      { label: 'H3', title: '三级标题', run: () => runCommand(wrapInHeadingCommand.key, 3) },
      { label: 'B', title: '加粗', run: () => runCommand(toggleStrongCommand.key) },
      { label: 'I', title: '斜体', run: () => runCommand(toggleEmphasisCommand.key) },
      { label: '引用', title: '引用块', run: () => runCommand(toggleBlockquoteCommand.key) },
      { label: '代码', title: '行内代码', run: () => runCommand(toggleInlineCodeCommand.key) },
      { label: '代码块', title: '代码块', run: () => runCommand(createCodeBlockCommand.key) },
      { label: '• 列表', title: '无序列表', run: () => runCommand(toggleBulletListCommand.key) },
      { label: '1. 列表', title: '有序列表', run: () => runCommand(toggleOrderedListCommand.key) },
      { label: '链接', title: '插入链接', run: handleLink },
      { label: '表格', title: '插入 3×3 表格', run: () => runCommand(insertTableCommand.key, { row: 3, col: 3 }) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return (
    <div className="immersive-markdown">
      <div className="immersive-editor-toolbar" role="toolbar" aria-label="Markdown 工具栏">
        <div className="immersive-editor-toolbar__group">
          {toolbarButtons.map((button) => (
            <button
              key={button.label}
              type="button"
              title={button.title}
              onMouseDown={(event) => event.preventDefault()}
              onClick={button.run}
            >
              {button.label}
            </button>
          ))}
        </div>
        <div className="immersive-editor-toolbar__group">
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => openPicker('library')}
          >
            插入图片
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => openPicker('svg')}
          >
            SVG 转 PNG
          </button>
          <button
            type="button"
            className="ai-figure-toolbar-trigger"
            disabled={!selectionState}
            title={selectionState ? '为选中的文字生成 AI 配图' : '请先在正文中选中一段文字'}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => openAiFigure(event.currentTarget.getBoundingClientRect())}
          >
            AI 配图
          </button>
          <button
            type="button"
            className={previewOpen ? 'is-active' : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void handlePreview()}
            disabled={previewLoading}
          >
            {previewLoading ? '预览中…' : previewOpen ? '收起预览' : '预览'}
          </button>
        </div>
      </div>

      <div
        className="immersive-markdown-editor"
        onMouseUp={() => window.setTimeout(refreshSelection, 0)}
        onKeyUp={() => window.setTimeout(refreshSelection, 0)}
        onCompositionEnd={() => window.setTimeout(refreshSelection, 0)}
      >
        <div ref={editorRootRef} className="immersive-milkdown-root" />
      </div>

      {selectionState &&
        !aiFigureSelection &&
        !pickerTab &&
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
            focusEditor()
          }}
          onInsert={(media, fields) => {
            const snippet = buildFigureHtml({
              url: media.url,
              alt: fields.alt,
              caption: fields.caption,
              credit: fields.credit,
            })
            insertMarkdownBlock(snippet, figureRangeRef.current?.to)
            figureRangeRef.current = null
            setAiFigureSelection(null)
            setSelectionState(null)
          }}
        />
      )}

      {previewOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="immersive-md-preview-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Markdown 预览"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPreviewOpen(false)
            }}
          >
            <div className="immersive-md-preview-dialog">
              <div className="immersive-md-preview-head">
                <div>
                  <strong>Markdown 预览</strong>
                  <span>服务端渲染并清洗 HTML，与前台文章效果一致</span>
                </div>
                <button
                  type="button"
                  className="immersive-btn"
                  onClick={() => setPreviewOpen(false)}
                >
                  关闭
                </button>
              </div>
              <div className="immersive-md-preview-body">
                {previewLoading && <div className="immersive-muted">预览生成中…</div>}
                {previewError && (
                  <div className="immersive-alert is-error" role="alert">
                    预览失败：{previewError}
                  </div>
                )}
                {!previewLoading && !previewError && previewHtml !== null && (
                  previewHtml ? (
                    <div
                      className="md-preview immersive-md-preview"
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                    />
                  ) : (
                    <div className="immersive-muted">暂无内容可预览。</div>
                  )
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {pickerTab && (
        <MediaPicker
          initialTab={pickerTab}
          onClose={() => {
            setPickerTab(null)
            focusEditor()
          }}
          onInsert={(media, fields) => {
            insertMarkdownBlock(
              buildMarkdownFigure({
                url: media.url,
                alt: fields.alt,
                caption: fields.caption,
                credit: fields.credit,
              }),
              pickerRangeRef.current?.to,
            )
            pickerRangeRef.current = null
            setPickerTab(null)
            setSelectionState(null)
          }}
        />
      )}
    </div>
  )
}
