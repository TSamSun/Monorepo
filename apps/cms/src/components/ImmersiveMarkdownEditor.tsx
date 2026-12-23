'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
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
  normalizeFigureAlt,
  normalizeFigureCaption,
  normalizeFigureCredit,
  parseFigureHtml,
  type FigureParts,
} from '@site/shared'

import { buildMarkdownFigure } from '../lib/media-markdown'
import {
  beginEditorUpload,
  endEditorUpload,
  extractImageFiles,
  reportEditorUploadError,
  uploadEditorImage,
} from '../lib/editor-upload'
import { AiFigureAssistant, type AiFigureSelection } from './AiFigureAssistant'
import { ImageEditDialog, type EditableImageValue } from './ImageEditDialog'
import {
  EditorSelectionToolbar,
  EditorToolbar,
  type BlockStyle,
  type EditorToolbarState,
} from './EditorToolbar'
import { MediaPicker } from './MediaPicker'
import type { MediaTab } from './media-types'

interface EditorSelectionState {
  from: number
  to: number
  text: string
  rect: {
    top: number
    bottom: number
    left: number
    right: number
    width: number
    height: number
  }
}

interface SimpleRect {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

type FigureNodeAttrs = FigureParts & { nodeId?: string }

interface MarkdownImageHit {
  nodeType: 'figure' | 'image'
  pos: number
  nodeId?: string
  value: EditableImageValue
}

let figureIdCounter = 0

function createFigureId(): string {
  figureIdCounter += 1
  return `fig-${Date.now().toString(36)}-${figureIdCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`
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
    nodeId: { default: '' },
  },
  toDOM: (node) => {
    const attrs = node.attrs as FigureNodeAttrs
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
    const figureAttrs: Record<string, string> = {
      class: 'article-figure',
      'data-type': 'figure',
      contenteditable: 'false',
    }
    if (attrs.nodeId) figureAttrs['data-node-id'] = attrs.nodeId
    return ['figure', figureAttrs, ...figureChildren] as unknown as HTMLElement
  },
  parseDOM: [
    {
      tag: 'figure[data-type="figure"]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement
        const parsed = parseFigureHtml(el.outerHTML)
        if (!parsed) return false
        return {
          ...parsed,
          nodeId: el.getAttribute('data-node-id') || createFigureId(),
        }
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
        nodeId: createFigureId(),
      })
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === 'figure',
    runner: (state, node) => {
      const attrs = node.attrs as FigureNodeAttrs
      state.addNode(
        'html',
        undefined,
        buildFigureHtml({
          url: attrs.url,
          alt: attrs.alt,
          caption: attrs.caption,
          credit: attrs.credit,
        }),
      )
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


function readMarkdownToolbarState(editor: Editor | null): EditorToolbarState | null {
  if (!editor) return null
  try {
    const view = editor.ctx.get(editorViewCtx)
    const { $from } = view.state.selection
    let blockStyle: BlockStyle = 'paragraph'
    let quote = false
    let bulletList = false
    let orderedList = false
    for (let depth = $from.depth; depth > 0; depth -= 1) {
      const node = $from.node(depth)
      if (node.type.name === 'heading') {
        const level = Number(node.attrs.level)
        if (level === 1) blockStyle = 'h1'
        else if (level === 2) blockStyle = 'h2'
        else if (level === 3) blockStyle = 'h3'
      } else if (node.type.name === 'blockquote') {
        quote = true
      } else if (node.type.name === 'bullet_list') {
        bulletList = true
      } else if (node.type.name === 'ordered_list') {
        orderedList = true
      }
    }
    const marks = view.state.storedMarks || $from.marks()
    const hasMark = (name: string) => marks.some((mark) => mark.type.name === name)
    return {
      blockStyle,
      bold: hasMark('strong'),
      italic: hasMark('emphasis'),
      code: hasMark('inlineCode'),
      link: hasMark('link'),
      quote,
      bulletList,
      orderedList,
    }
  } catch {
    return null
  }
}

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
  const [hoverImage, setHoverImage] = useState<{ hit: MarkdownImageHit; rect: SimpleRect } | null>(null)
  const [selectedImage, setSelectedImage] = useState<{ hit: MarkdownImageHit; rect: SimpleRect } | null>(null)
  const [editingImage, setEditingImage] = useState<MarkdownImageHit | null>(null)
  const hoverElementRef = useRef<HTMLElement | null>(null)
  const selectedElementRef = useRef<HTMLElement | null>(null)
  const hoverClearTimerRef = useRef<number | null>(null)
  const [aiFigureSelection, setAiFigureSelection] = useState<AiFigureSelection | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [toolbarState, setToolbarState] = useState<EditorToolbarState>({
    blockStyle: 'paragraph',
  })

  const refreshSelection = useCallback(() => {
    const editor = editorRef.current
    if (!editor || !editorReadyRef.current) return
    try {
      const view = editor.ctx.get(editorViewCtx)
      if (view.composing) return
      const nextToolbarState = readMarkdownToolbarState(editor)
      if (nextToolbarState) setToolbarState(nextToolbarState)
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
      const start = view.coordsAtPos(selection.from)
      const end = view.coordsAtPos(selection.to)
      const left = Math.min(start.left, end.left)
      const right = Math.max(start.right, end.right)
      const top = Math.min(start.top, end.top)
      const bottom = Math.max(start.bottom, end.bottom)
      setSelectionState({
        from: selection.from,
        to: selection.to,
        text,
        rect: { top, bottom, left, right, width: Math.max(0, right - left), height: Math.max(0, bottom - top) },
      })
    } catch {
      setSelectionState(null)
    }
  }, [])

  const rectOf = (el: HTMLElement): SimpleRect => {
    const rect = el.getBoundingClientRect()
    return {
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    }
  }

  const resolveImageHit = useCallback(
    (target: HTMLElement): { hit: MarkdownImageHit; rect: SimpleRect; element: HTMLElement } | null => {
      const editor = editorRef.current
      if (!editor || !editorReadyRef.current) return null
      const root = editorRootRef.current
      if (!root || !root.contains(target)) return null
      try {
        const view = editor.ctx.get(editorViewCtx)
        const figureEl = target.closest('figure.article-figure') as HTMLElement | null
        if (figureEl && root.contains(figureEl)) {
          let found: MarkdownImageHit | null = null
          view.state.doc.descendants((node, pos) => {
            if (found) return false
            if (node.type.name === 'figure') {
              const dom = view.nodeDOM(pos)
              if (dom && (dom === figureEl || (dom as Element).contains(figureEl))) {
                const attrs = node.attrs as FigureNodeAttrs
                found = {
                  nodeType: 'figure',
                  pos,
                  nodeId: attrs.nodeId || '',
                  value: {
                    url: attrs.url || '',
                    alt: attrs.alt || '',
                    caption: attrs.caption || '',
                    credit: attrs.credit || '',
                  },
                }
                return false
              }
            }
            return true
          })
          if (found) return { hit: found, rect: rectOf(figureEl), element: figureEl }
        }
        const imgEl = target.closest('img') as HTMLImageElement | null
        if (
          imgEl &&
          root.contains(imgEl) &&
          !imgEl.classList.contains('ProseMirror-separator')
        ) {
          let found: MarkdownImageHit | null = null
          view.state.doc.descendants((node, pos) => {
            if (found) return false
            if (node.type.name === 'image') {
              const dom = view.nodeDOM(pos)
              if (dom && (dom === imgEl || (dom as Element).contains(imgEl))) {
                found = {
                  nodeType: 'image',
                  pos,
                  value: {
                    url: String(node.attrs.src || ''),
                    alt: String(node.attrs.alt || ''),
                    caption: String(node.attrs.title || ''),
                    credit: '',
                  },
                }
                return false
              }
            }
            return true
          })
          if (!found) {
            const plainImages = Array.from(root.querySelectorAll('img')).filter(
              (img) =>
                !img.closest('figure.article-figure') &&
                !img.classList.contains('ProseMirror-separator'),
            )
            const domIndex = plainImages.indexOf(imgEl)
            if (domIndex >= 0) {
              let idx = 0
              view.state.doc.descendants((node, pos) => {
                if (found) return false
                if (node.type.name === 'image') {
                  if (idx === domIndex) {
                    found = {
                      nodeType: 'image',
                      pos,
                      value: {
                        url: String(node.attrs.src || ''),
                        alt: String(node.attrs.alt || ''),
                        caption: String(node.attrs.title || ''),
                        credit: '',
                      },
                    }
                    return false
                  }
                  idx += 1
                }
                return true
              })
            }
          }
          if (found) return { hit: found, rect: rectOf(imgEl), element: imgEl }
        }
      } catch {
        return null
      }
      return null
    },
    [],
  )

  const cancelHoverClear = useCallback(() => {
    if (hoverClearTimerRef.current !== null) {
      window.clearTimeout(hoverClearTimerRef.current)
      hoverClearTimerRef.current = null
    }
  }, [])

  const scheduleHoverClear = useCallback(() => {
    cancelHoverClear()
    hoverClearTimerRef.current = window.setTimeout(() => {
      hoverElementRef.current = null
      setHoverImage(null)
    }, 220)
  }, [cancelHoverClear])

  const handleImageMouseMove = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement | null
    if (!target) return
    const resolved = resolveImageHit(target)
    if (!resolved) {
      if (hoverElementRef.current) scheduleHoverClear()
      return
    }
    cancelHoverClear()
    hoverElementRef.current = resolved.element
    setHoverImage((prev) => {
      if (
        prev &&
        prev.hit.nodeType === resolved.hit.nodeType &&
        prev.hit.pos === resolved.hit.pos &&
        prev.hit.nodeId === resolved.hit.nodeId &&
        Math.abs(prev.rect.top - resolved.rect.top) < 2 &&
        Math.abs(prev.rect.left - resolved.rect.left) < 2
      ) {
        return prev
      }
      return { hit: resolved.hit, rect: resolved.rect }
    })
  }

  const handleImageClick = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement | null
    if (!target) return
    const resolved = resolveImageHit(target)
    if (!resolved) {
      selectedElementRef.current = null
      setSelectedImage(null)
      return
    }
    selectedElementRef.current = resolved.element
    setSelectedImage({ hit: resolved.hit, rect: resolved.rect })
  }

  const applyImageEdit = (hit: MarkdownImageHit, next: EditableImageValue) => {
    const editor = editorRef.current
    if (!editor || !editorReadyRef.current) return
    try {
      const view = editor.ctx.get(editorViewCtx)
      const normalizedAlt = normalizeFigureAlt(next.alt)
      const normalizedCaption = normalizeFigureCaption(next.caption)
      const normalizedCredit = normalizeFigureCredit(next.credit)
      const url = (next.url || '').trim()

      if (hit.nodeType === 'figure') {
        let targetPos = -1
        if (hit.nodeId) {
          view.state.doc.descendants((node, pos) => {
            if (targetPos >= 0) return false
            if (node.type.name === 'figure' && (node.attrs as FigureNodeAttrs).nodeId === hit.nodeId) {
              targetPos = pos
              return false
            }
            return true
          })
        }
        if (targetPos < 0) {
          const candidate = view.state.doc.nodeAt(hit.pos)
          if (candidate && candidate.type.name === 'figure') targetPos = hit.pos
        }
        if (targetPos < 0) return
        const targetNode = view.state.doc.nodeAt(targetPos)
        if (!targetNode || targetNode.type.name !== 'figure') return
        const attrs = targetNode.attrs as FigureNodeAttrs
        view.dispatch(
          view.state.tr.setNodeMarkup(targetPos, undefined, {
            ...attrs,
            url,
            alt: normalizedAlt,
            caption: normalizedCaption,
            credit: normalizedCredit,
          }),
        )
      } else {
        const targetNode = view.state.doc.nodeAt(hit.pos)
        if (!targetNode || targetNode.type.name !== 'image') return
        const $pos = view.state.doc.resolve(hit.pos)
        const parent = $pos.parent
        const figureType = view.state.schema.nodes.figure
        if (
          figureType &&
          $pos.depth > 0 &&
          parent.type.name === 'paragraph' &&
          parent.childCount === 1
        ) {
          if (normalizedCaption || normalizedCredit) {
            const start = $pos.before()
            const figureNode = figureType.create({
              url,
              alt: normalizedAlt,
              caption: normalizedCaption,
              credit: normalizedCredit,
              nodeId: createFigureId(),
            })
            view.dispatch(view.state.tr.replaceWith(start, start + parent.nodeSize, figureNode))
          } else {
            view.dispatch(
              view.state.tr.setNodeMarkup(hit.pos, undefined, {
                src: url,
                alt: normalizedAlt,
                title: '',
              }),
            )
          }
        } else {
          view.dispatch(
            view.state.tr.setNodeMarkup(hit.pos, undefined, {
              src: url,
              alt: normalizedAlt,
              title: normalizedCaption || '',
            }),
          )
        }
      }
      const nextMarkdown = editor.action(getMarkdown())
      lastEmittedRef.current = nextMarkdown
      setValueRef.current(nextMarkdown)
    } catch (error) {
      console.error('[immersive-markdown] 更新图片失败', error)
    }
  }

  useEffect(() => {
    if (!hoverImage && !selectedImage) return
    const refresh = () => {
      const hoverEl = hoverElementRef.current
      if (hoverEl && hoverEl.isConnected) {
        setHoverImage((prev) => (prev ? { ...prev, rect: rectOf(hoverEl) } : prev))
      }
      const selectedEl = selectedElementRef.current
      if (selectedEl && selectedEl.isConnected) {
        setSelectedImage((prev) => (prev ? { ...prev, rect: rectOf(selectedEl) } : prev))
      }
    }
    window.addEventListener('scroll', refresh, true)
    window.addEventListener('resize', refresh)
    return () => {
      window.removeEventListener('scroll', refresh, true)
      window.removeEventListener('resize', refresh)
    }
  }, [hoverImage, selectedImage])

  useEffect(() => {
    return () => {
      cancelHoverClear()
    }
  }, [cancelHoverClear])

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

  const handleIncomingImages = useCallback(
    async (files: File[], mode: 'paste' | 'drop', targetPos: number) => {
      if (files.length === 0) return
      const alt = mode === 'paste' ? '粘贴的图片' : '拖入的图片'
      beginEditorUpload(
        files.length > 1 ? `正在上传 ${files.length} 张图片…` : '正在上传图片…',
      )
      try {
        const results = await Promise.allSettled(
          files.map((file) => uploadEditorImage(file, alt)),
        )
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
            errors.push(
              result.reason instanceof Error ? result.reason.message : '图片上传失败',
            )
          }
        }

        if (snippets.length > 0) {
          const editor = editorRef.current
          if (!editor || !editorReadyRef.current) {
            errors.push('编辑器尚未就绪，请重试')
          } else {
            try {
              const view = editor.ctx.get(editorViewCtx)
              const size = view.state.doc.content.size
              const target = Math.min(Math.max(0, targetPos), size)
              editor.action(insertPos(snippets.join('\n\n'), target))
              const nextMarkdown = editor.action(getMarkdown())
              lastEmittedRef.current = nextMarkdown
              setValueRef.current(nextMarkdown)
              focusEditor()
            } catch (error) {
              console.error('[immersive-markdown] 插入粘贴图片失败', error)
              errors.push('图片已上传，但插入正文失败，请重试')
            }
          }
        }

        if (errors.length > 0) {
          const unique = Array.from(new Set(errors))
          reportEditorUploadError(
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
        endEditorUpload()
      }
    },
    [],
  )

  useEffect(() => {
    const root = editorRootRef.current
    if (!root) return
    const onPaste = (event: ClipboardEvent) => {
      const files = extractImageFiles(event.clipboardData)
      if (files.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      const selection = captureSelection()
      void handleIncomingImages(files, 'paste', selection.to)
    }
    const onDrop = (event: DragEvent) => {
      const files = extractImageFiles(event.dataTransfer)
      if (files.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      let targetPos = captureSelection().to
      const editor = editorRef.current
      if (editor && (event.clientX || event.clientY)) {
        try {
          const view = editor.ctx.get(editorViewCtx)
          const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
          if (coords && typeof coords.pos === 'number') targetPos = coords.pos
        } catch {
          // 使用当前光标位置兜底
        }
      }
      void handleIncomingImages(files, 'drop', targetPos)
    }
    root.addEventListener('paste', onPaste, true)
    root.addEventListener('drop', onDrop, true)
    return () => {
      root.removeEventListener('paste', onPaste, true)
      root.removeEventListener('drop', onDrop, true)
    }
  }, [handleIncomingImages])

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

  const handleBlockStyle = (style: BlockStyle) => {
    if (style === 'paragraph') runCommand(turnIntoTextCommand.key)
    else if (style === 'h1') runCommand(wrapInHeadingCommand.key, 1)
    else if (style === 'h2') runCommand(wrapInHeadingCommand.key, 2)
    else runCommand(wrapInHeadingCommand.key, 3)
  }

  const handleBold = () => runCommand(toggleStrongCommand.key)
  const handleItalic = () => runCommand(toggleEmphasisCommand.key)
  const handleQuote = () => runCommand(toggleBlockquoteCommand.key)
  const handleInlineCode = () => runCommand(toggleInlineCodeCommand.key)
  const handleBulletList = () => runCommand(toggleBulletListCommand.key)
  const handleOrderedList = () => runCommand(toggleOrderedListCommand.key)
  const handleCodeBlock = () => runCommand(createCodeBlockCommand.key)
  const handleInsertTable = () => runCommand(insertTableCommand.key, { row: 3, col: 3 })

  return (
    <div className="immersive-markdown">
      <EditorToolbar
        variant="markdown"
        state={toolbarState}
        onBlockStyle={handleBlockStyle}
        onBold={handleBold}
        onItalic={handleItalic}
        onLink={handleLink}
        onQuote={handleQuote}
        onInlineCode={handleInlineCode}
        onBulletList={handleBulletList}
        onOrderedList={handleOrderedList}
        onInsertImage={() => openPicker('library')}
        onImportMarkdown={() => {
          window.dispatchEvent(new Event('immersive:open-import-markdown'))
        }}
        onInsertTable={handleInsertTable}
        onAiFigure={(rect) => openAiFigure(rect)}
        aiFigureDisabled={!selectionState}
        aiFigureTitle={selectionState ? '为选中的文字生成 AI 配图' : '请先在正文中选中一段文字'}
        onCodeBlock={handleCodeBlock}
        onPreview={() => void handlePreview()}
        previewLabel={previewLoading ? '预览中…' : previewOpen ? '关闭预览' : '预览'}
        previewActive={previewOpen}
        previewLoading={previewLoading}
      />

      <div
        className="immersive-markdown-editor"
        onMouseMove={handleImageMouseMove}
        onMouseLeave={scheduleHoverClear}
        onClick={handleImageClick}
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
          <EditorSelectionToolbar
            rect={selectionState.rect}
            state={toolbarState}
            onBold={handleBold}
            onItalic={handleItalic}
            onCode={handleInlineCode}
            onLink={handleLink}
            onAiFigure={(rect) => openAiFigure(rect)}
            aiFigureTitle="AI 配图"
          />,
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

      {(selectedImage || hoverImage) &&
        typeof document !== 'undefined' &&
        !pickerTab &&
        !editingImage &&
        createPortal(
          <button
            type="button"
            className="editor-image-edit-btn"
            style={{
              position: 'fixed',
              top: Math.max(8, (selectedImage || hoverImage)!.rect.top + 8),
              left: Math.max(
                8,
                (selectedImage || hoverImage)!.rect.right - 96,
              ),
              zIndex: 100003,
            }}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={cancelHoverClear}
            onMouseLeave={scheduleHoverClear}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              const active = selectedImage || hoverImage
              if (active) setEditingImage(active.hit)
            }}
          >
            编辑图片
          </button>,
          document.body,
        )}

      {editingImage && (
        <ImageEditDialog
          value={editingImage.value}
          onClose={() => {
            setEditingImage(null)
            focusEditor()
          }}
          onSave={(next) => {
            applyImageEdit(editingImage, next)
            setEditingImage(null)
            setSelectedImage(null)
            setHoverImage(null)
            focusEditor()
          }}
        />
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
