'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useField, useForm } from '@payloadcms/ui'
import {
  $createHorizontalRuleNode,
  $createLinkNode,
  $createUploadNode,
  $isLinkNode,
  $isUploadNode,
  createClientFeature,
  INSERT_BLOCK_COMMAND,
  TOGGLE_LINK_COMMAND,
} from '@payloadcms/richtext-lexical/client'
import {
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getNodeByKey,
  $getPreviousSelection,
  $getRoot,
  $getSelection,
  $isNodeSelection,
  $isRangeSelection,
  $setSelection,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND,
  OUTDENT_CONTENT_COMMAND,
} from '@payloadcms/richtext-lexical/lexical'
import {
  $createHeadingNode,
  $createQuoteNode,
  $isHeadingNode,
  $isQuoteNode,
} from '@payloadcms/richtext-lexical/lexical/rich-text'
import {
  $isListNode,
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
} from '@payloadcms/richtext-lexical/lexical/list'
import { $setBlocksType } from '@payloadcms/richtext-lexical/lexical/selection'
import { $insertNodeToNearestRoot } from '@payloadcms/richtext-lexical/lexical/utils'
import type { LexicalEditor, LexicalNode } from '@payloadcms/richtext-lexical/lexical'
import {
  normalizeFigureAlt,
  normalizeFigureCaption,
  normalizeFigureCredit,
} from '@site/shared'

import {
  beginEditorUpload,
  endEditorUpload,
  extractImageFiles,
  reportEditorUploadError,
  uploadEditorImage,
} from '../lib/editor-upload'
import { AiFigureAssistant, type AiFigureSelection } from './AiFigureAssistant'
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  CheckListIcon,
  EditorSelectionToolbar,
  EditorToolbar,
  HorizontalRuleIcon,
  IndentIcon,
  OutdentIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  UnderlineIcon,
  type BlockStyle,
  type EditorToolbarState,
  type SelectionRect,
} from './EditorToolbar'
import { ImageEditDialog, type EditableImageValue } from './ImageEditDialog'
import { MediaPicker } from './MediaPicker'
import type { MediaInsertFields, MediaItem, MediaTab } from './media-types'

interface LexicalSelectionBookmark {
  anchor: { key: string; offset: number; type: 'text' | 'element' }
  focus: { key: string; offset: number; type: 'text' | 'element' }
}

function captureLexicalBookmark(editor: LexicalEditor): LexicalSelectionBookmark | null {
  let bookmark: LexicalSelectionBookmark | null = null
  editor.getEditorState().read(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) return
    bookmark = {
      anchor: {
        key: selection.anchor.key,
        offset: selection.anchor.offset,
        type: selection.anchor.type,
      },
      focus: {
        key: selection.focus.key,
        offset: selection.focus.offset,
        type: selection.focus.type,
      },
    }
  })
  return bookmark
}

function restoreLexicalBookmark(bookmark: LexicalSelectionBookmark | null | undefined): void {
  if (!bookmark) return
  try {
    const selection = $createRangeSelection()
    selection.anchor.set(bookmark.anchor.key, bookmark.anchor.offset, bookmark.anchor.type)
    selection.focus.set(bookmark.focus.key, bookmark.focus.offset, bookmark.focus.type)
    $setSelection(selection)
  } catch {
    // 原位置已失效时使用当前选区插入
  }
}

function insertMediaNodes(
  editor: LexicalEditor,
  items: Array<{ media: MediaItem; fields: MediaInsertFields }>,
  onSynced?: (value: unknown) => void,
  bookmark?: LexicalSelectionBookmark | null,
): void {
  if (items.length === 0) return
  editor.update(
    () => {
      restoreLexicalBookmark(bookmark)
      for (const item of items) {
        const node = $createUploadNode({
          data: {
            relationTo: 'media',
            value: item.media.id,
            fields: {
              alt: item.fields.alt || '',
              caption: item.fields.caption || '',
              credit: item.fields.credit || '',
              url: item.media.url,
              width: item.media.width,
              height: item.media.height,
            },
          },
        })
        const selection = $getSelection() || $getPreviousSelection()
        if ($isRangeSelection(selection)) {
          $insertNodeToNearestRoot(node)
        } else {
          $getRoot().append(node)
        }
      }
    },
    { discrete: true },
  )
  if (onSynced) {
    // 显式把最新 Lexical JSON 写回 Payload 表单，确保自动保存/发布捕获新节点
    onSynced(editor.getEditorState().toJSON())
  }
}

function insertMediaNode(
  editor: LexicalEditor,
  media: MediaItem,
  fields: MediaInsertFields,
  onSynced?: (value: unknown) => void,
): void {
  insertMediaNodes(editor, [{ media, fields }], onSynced)
}

interface LexicalSelectionState {
  text: string
  rect: SelectionRect
}

function readLexicalSelection(editor: LexicalEditor): LexicalSelectionState | null {
  let result: LexicalSelectionState | null = null
  editor.getEditorState().read(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection) || selection.isCollapsed()) return
    const text = selection.getTextContent().trim()
    if (!text) return
    if (typeof window === 'undefined') return
    const native = window.getSelection()
    if (!native || native.rangeCount === 0) return
    const root = editor.getRootElement()
    if (root && native.anchorNode && !root.contains(native.anchorNode)) return
    const range = native.getRangeAt(0)
    const rect = range.getBoundingClientRect()
    if (!rect || (rect.width === 0 && rect.height === 0)) return
    result = {
      text,
      rect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      },
    }
  })
  return result
}

function computeToolbarState(editor: LexicalEditor): EditorToolbarState {
  const next: EditorToolbarState = { blockStyle: 'paragraph' }
  editor.getEditorState().read(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) return
    next.bold = selection.hasFormat('bold')
    next.italic = selection.hasFormat('italic')
    next.code = selection.hasFormat('code')
    next.underline = selection.hasFormat('underline')
    next.strikethrough = selection.hasFormat('strikethrough')
    next.subscript = selection.hasFormat('subscript')
    next.superscript = selection.hasFormat('superscript')
    const top = selection.anchor.getNode().getTopLevelElement()
    if (top) {
      if ($isHeadingNode(top)) {
        const tag = top.getTag()
        if (tag === 'h1' || tag === 'h2' || tag === 'h3') next.blockStyle = tag
      } else if ($isQuoteNode(top)) {
        next.quote = true
      } else if ($isListNode(top)) {
        const type = top.getListType()
        if (type === 'bullet') next.bulletList = true
        else if (type === 'number') next.orderedList = true
        else if (type === 'check') next.checklist = true
      }
    }
    let node: LexicalNode | null = selection.anchor.getNode()
    while (node) {
      if ($isLinkNode(node)) {
        next.link = true
        break
      }
      node = node.getParent()
    }
  })
  return next
}

interface LexicalCompactToolbarProps {
  editor: LexicalEditor
}

interface UploadOverlay {
  key: string
  rect: SelectionRect
  value: EditableImageValue
}

export const LexicalCompactToolbar: React.FC<LexicalCompactToolbarProps> = ({ editor }) => {
  const titleField = useField<string>({ path: 'title' })
  const contentField = useField<unknown>({ path: 'content' })
  const { setModified } = useForm()
  const [toolbarState, setToolbarState] = useState<EditorToolbarState>({
    blockStyle: 'paragraph',
  })
  const [selection, setSelection] = useState<LexicalSelectionState | null>(null)
  const [assistant, setAssistant] = useState<AiFigureSelection | null>(null)
  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)
  const [uploadOverlays, setUploadOverlays] = useState<UploadOverlay[]>([])
  const uploadOverlaysRef = useRef<UploadOverlay[]>([])
  const [hoverUploadKey, setHoverUploadKey] = useState<string | null>(null)
  const [selectedUploadKey, setSelectedUploadKey] = useState<string | null>(null)
  const [editingUpload, setEditingUpload] = useState<{ key: string; value: EditableImageValue } | null>(null)

  useEffect(() => {
    const update = () => {
      setToolbarState(computeToolbarState(editor))
      setSelection(readLexicalSelection(editor))
    }
    update()
    const unregister = editor.registerUpdateListener(() => update())
    const onNativeSelectionChange = () => {
      setSelection(readLexicalSelection(editor))
    }
    window.addEventListener('resize', update)
    document.addEventListener('selectionchange', onNativeSelectionChange)
    return () => {
      unregister()
      window.removeEventListener('resize', update)
      document.removeEventListener('selectionchange', onNativeSelectionChange)
    }
  }, [editor])

  useEffect(() => {
    uploadOverlaysRef.current = uploadOverlays
  }, [uploadOverlays])

  useEffect(() => {
    const refresh = () => {
      const next: UploadOverlay[] = []
      const rootEl = editor.getRootElement()
      const domUploads = rootEl
        ? (Array.from(rootEl.querySelectorAll('.LexicalEditorTheme__upload')) as HTMLElement[])
        : []
      let uploadDomIndex = 0
      editor.getEditorState().read(() => {
        const visit = (node: LexicalNode) => {
          if ($isUploadNode(node)) {
            const el =
              domUploads[uploadDomIndex] ||
              (editor.getElementByKey(node.getKey()) as HTMLElement | null)
            uploadDomIndex += 1
            if (el) {
              el.setAttribute('data-cms-upload-key', node.getKey())
              const rect = el.getBoundingClientRect()
              const data = node.getData() as {
                relationTo?: string
                value?: unknown
                fields?: Record<string, unknown>
              }
              const fields = (data.fields || {}) as Record<string, unknown>
              const domImg = el.querySelector('img') as HTMLImageElement | null
              const domUrl = domImg?.getAttribute('src') || ''
              const domWidth =
                domImg && domImg.naturalWidth > 0 ? domImg.naturalWidth : undefined
              const domHeight =
                domImg && domImg.naturalHeight > 0 ? domImg.naturalHeight : undefined
              const value: EditableImageValue = {
                url: typeof fields.url === 'string' && fields.url ? fields.url : domUrl,
                alt: typeof fields.alt === 'string' ? fields.alt : '',
                caption: typeof fields.caption === 'string' ? fields.caption : '',
                credit: typeof fields.credit === 'string' ? fields.credit : '',
                mediaId:
                  typeof data.value === 'number' || typeof data.value === 'string'
                    ? data.value
                    : undefined,
                width: typeof fields.width === 'number' ? fields.width : domWidth,
                height: typeof fields.height === 'number' ? fields.height : domHeight,
              }
              next.push({
                key: node.getKey(),
                rect: {
                  top: rect.top,
                  bottom: rect.bottom,
                  left: rect.left,
                  right: rect.right,
                  width: rect.width,
                  height: rect.height,
                },
                value,
              })
            }
          }
          const withChildren = node as unknown as { getChildren?: () => LexicalNode[] }
          if (typeof withChildren.getChildren === 'function') {
            for (const child of withChildren.getChildren()) visit(child)
          }
        }
        visit($getRoot())
      })
      setUploadOverlays((prev) => {
        if (prev.length === next.length) {
          const same = prev.every((item, index) => {
            const other = next[index]
            if (!other) return false
            return (
              item.key === other.key &&
              Math.abs(item.rect.top - other.rect.top) < 1 &&
              Math.abs(item.rect.left - other.rect.left) < 1 &&
              Math.abs(item.rect.right - other.rect.right) < 1 &&
              Math.abs(item.rect.bottom - other.rect.bottom) < 1 &&
              item.value.url === other.value.url &&
              item.value.alt === other.value.alt &&
              item.value.caption === other.value.caption &&
              item.value.credit === other.value.credit &&
              item.value.mediaId === other.value.mediaId
            )
          })
          if (same) return prev
        }
        return next
      })
    }
    let rafPending = false
    const scheduleRefresh = () => {
      if (rafPending) return
      rafPending = true
      window.requestAnimationFrame(() => {
        rafPending = false
        refresh()
      })
    }
    refresh()
    const raf = window.requestAnimationFrame(refresh)
    const unregister = editor.registerUpdateListener(() => {
      refresh()
      editor.getEditorState().read(() => {
        const selection = $getSelection()
        let key: string | null = null
        if ($isNodeSelection(selection)) {
          const nodes = selection.getNodes()
          const first = nodes[0]
          if (first && $isUploadNode(first)) key = first.getKey()
        } else if ($isRangeSelection(selection)) {
          let node: LexicalNode | null = selection.anchor.getNode()
          while (node) {
            if (node.getType() === 'upload') {
              key = node.getKey()
              break
            }
            node = node.getParent()
          }
        }
        setSelectedUploadKey(key)
      })
    })
    const root = editor.getRootElement()
    const onMouseMove = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      const uploadEl = target.closest('[data-cms-upload-key]') as HTMLElement | null
      const found = uploadEl?.getAttribute('data-cms-upload-key') || null
      setHoverUploadKey(found)
      if (found) scheduleRefresh()
    }
    const onMouseLeave = () => setHoverUploadKey(null)
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      const uploadEl = target.closest('[data-cms-upload-key]') as HTMLElement | null
      const key = uploadEl?.getAttribute('data-cms-upload-key')
      if (key) {
        setSelectedUploadKey(key)
        scheduleRefresh()
      }
    }
    if (root) {
      root.addEventListener('mousemove', onMouseMove)
      root.addEventListener('mouseleave', onMouseLeave)
      root.addEventListener('click', onClick)
    }
    const onScroll = () => scheduleRefresh()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    let observer: ResizeObserver | null = null
    if (root && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onScroll)
      observer.observe(root)
    }
    return () => {
      window.cancelAnimationFrame(raf)
      unregister()
      if (root) {
        root.removeEventListener('mousemove', onMouseMove)
        root.removeEventListener('mouseleave', onMouseLeave)
        root.removeEventListener('click', onClick)
      }
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
      observer?.disconnect()
    }
  }, [editor])

  const applyUploadEdit = (key: string, next: EditableImageValue) => {
    const normalizedAlt = normalizeFigureAlt(next.alt)
    const normalizedCaption = normalizeFigureCaption(next.caption)
    const normalizedCredit = normalizeFigureCredit(next.credit)
    const url = (next.url || '').trim()
    const hasNewMedia = next.mediaId !== undefined && next.mediaId !== ''
    editor.update(
      () => {
        const node = $getNodeByKey(key)
        if (!$isUploadNode(node)) return
        const data = node.getData() as {
          relationTo: string
          value: unknown
          fields?: Record<string, unknown>
          id?: string
        }
        const oldFields = (data.fields || {}) as Record<string, unknown>
        const newData = {
          ...data,
          relationTo: 'media',
          value: hasNewMedia ? next.mediaId : data.value,
          fields: {
            ...oldFields,
            alt: normalizedAlt,
            caption: normalizedCaption,
            credit: normalizedCredit,
            url,
            ...(next.width !== undefined ? { width: next.width } : {}),
            ...(next.height !== undefined ? { height: next.height } : {}),
          },
        }
        node.setData(newData as never)
        node.markDirty()
      },
      { discrete: true },
    )
    contentField.setValue(editor.getEditorState().toJSON())
    focusEditor()
  }

  const focusEditor = () => {
    requestAnimationFrame(() => {
      try {
        editor.focus()
      } catch {
        // 忽略焦点异常
      }
    })
  }

  const handleIncomingImages = useCallback(
    async (
      files: File[],
      mode: 'paste' | 'drop',
      bookmark: LexicalSelectionBookmark | null,
    ) => {
      if (files.length === 0) return
      const alt = mode === 'paste' ? '粘贴的图片' : '拖入的图片'
      beginEditorUpload(
        files.length > 1 ? `正在上传 ${files.length} 张图片…` : '正在上传图片…',
      )
      try {
        const results = await Promise.allSettled(
          files.map((file) => uploadEditorImage(file, alt)),
        )
        const items: Array<{ media: MediaItem; fields: MediaInsertFields }> = []
        const errors: string[] = []
        for (const result of results) {
          if (result.status === 'fulfilled') {
            const media = result.value
            items.push({
              media,
              fields: {
                alt: media.alt || alt,
                caption: media.caption || '',
                credit: media.credit || '',
              },
            })
          } else {
            errors.push(
              result.reason instanceof Error ? result.reason.message : '图片上传失败',
            )
          }
        }
        if (items.length > 0) {
          try {
            insertMediaNodes(
              editor,
              items,
              (value) => {
                contentField.setValue(value)
                setModified(true)
              },
              bookmark,
            )
            focusEditor()
          } catch (error) {
            console.error('[lexical] 插入粘贴图片失败', error)
            errors.push('图片已上传，但插入正文失败，请重试')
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
    [editor, contentField, setModified],
  )

  const incomingImagesHandlerRef = useRef(handleIncomingImages)
  incomingImagesHandlerRef.current = handleIncomingImages

  useEffect(() => {
    const attach = (root: HTMLElement | null): (() => void) | null => {
      if (!root) return null
      const onPaste = (event: ClipboardEvent) => {
        const files = extractImageFiles(event.clipboardData)
        if (files.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        const bookmark = captureLexicalBookmark(editor)
        void incomingImagesHandlerRef.current(files, 'paste', bookmark)
      }
      const onDrop = (event: DragEvent) => {
        const files = extractImageFiles(event.dataTransfer)
        if (files.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        const bookmark = captureLexicalBookmark(editor)
        void incomingImagesHandlerRef.current(files, 'drop', bookmark)
      }
      root.addEventListener('paste', onPaste, true)
      root.addEventListener('drop', onDrop, true)
      return () => {
        root.removeEventListener('paste', onPaste, true)
        root.removeEventListener('drop', onDrop, true)
      }
    }
    let cleanup = attach(editor.getRootElement())
    const unregister = editor.registerRootListener((root) => {
      cleanup?.()
      cleanup = attach(root)
    })
    return () => {
      unregister()
      cleanup?.()
    }
  }, [editor])

  const setBlockStyle = (style: BlockStyle) => {
    editor.update(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) return
      if (style === 'paragraph') {
        $setBlocksType(selection, () => $createParagraphNode())
      } else {
        $setBlocksType(selection, () => $createHeadingNode(style))
      }
    })
    focusEditor()
  }

  const formatText = (
    format:
      | 'bold'
      | 'italic'
      | 'code'
      | 'underline'
      | 'strikethrough'
      | 'subscript'
      | 'superscript',
  ) => {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, format)
    focusEditor()
  }

  const formatElement = (format: 'left' | 'center' | 'right') => {
    editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, format)
    focusEditor()
  }

  const indentContent = (direction: 'in' | 'out') => {
    editor.dispatchCommand(
      direction === 'in' ? INDENT_CONTENT_COMMAND : OUTDENT_CONTENT_COMMAND,
      undefined,
    )
    focusEditor()
  }

  const insertHorizontalRule = () => {
    editor.update(
      () => {
        const node = $createHorizontalRuleNode()
        const selection = $getSelection() || $getPreviousSelection()
        if ($isRangeSelection(selection)) {
          $insertNodeToNearestRoot(node)
        } else {
          $getRoot().append(node)
        }
      },
      { discrete: true },
    )
    focusEditor()
  }

  const toggleQuote = () => {
    editor.update(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) return
      const top = selection.anchor.getNode().getTopLevelElement()
      if (top && $isQuoteNode(top)) {
        $setBlocksType(selection, () => $createParagraphNode())
      } else {
        $setBlocksType(selection, () => $createQuoteNode())
      }
    })
    focusEditor()
  }

  const toggleList = (type: 'bullet' | 'number' | 'check') => {
    const isActive =
      (type === 'bullet' && toolbarState.bulletList) ||
      (type === 'number' && toolbarState.orderedList) ||
      (type === 'check' && toolbarState.checklist)
    if (isActive) {
      editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined)
    } else if (type === 'bullet') {
      editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)
    } else if (type === 'number') {
      editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)
    } else {
      editor.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined)
    }
    focusEditor()
  }

  const handleLink = () => {
    let selectedText = ''
    let existingUrl = ''
    editor.getEditorState().read(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) return
      selectedText = selection.getTextContent().trim()
      let node: LexicalNode | null = selection.anchor.getNode()
      while (node) {
        if ($isLinkNode(node)) {
          const fields = node.getFields() as { url?: string } | undefined
          existingUrl = fields?.url || ''
          break
        }
        node = node.getParent()
      }
    })
    const href = window.prompt('链接地址（https:// 或 / 开头）', existingUrl || 'https://')
    if (href === null) return
    const trimmed = href.trim()
    if (!trimmed) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null)
      focusEditor()
      return
    }
    let url = trimmed
    if (url.startsWith('/')) url = `${window.location.origin}${url}`
    if (!selectedText) {
      const label = window.prompt('链接文字', url)
      if (label === null) return
      const text = label.trim() || url
      editor.update(() => {
        const selection = $getSelection()
        if (!$isRangeSelection(selection)) return
        const linkNode = $createLinkNode({
          fields: { doc: null, linkType: 'custom', newTab: false, url },
        })
        linkNode.append($createTextNode(text))
        selection.insertNodes([linkNode])
      })
      focusEditor()
      return
    }
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, {
      fields: { doc: null, linkType: 'custom', newTab: false, url },
      text: selectedText,
    })
    focusEditor()
  }

  const openAssistant = (anchorRect: DOMRect) => {
    let text = selection?.text || ''
    let fullText = ''
    editor.getEditorState().read(() => {
      if (!text) {
        const current = $getSelection() || $getPreviousSelection()
        if ($isRangeSelection(current) && !current.isCollapsed()) {
          text = current.getTextContent().trim()
        }
      }
      fullText = $getRoot().getTextContent()
    })
    if (!text) return
    const title = typeof titleField.value === 'string' ? titleField.value.trim() : ''
    setAssistant({
      text,
      title,
      context: fullText.slice(0, 3000),
      anchorRect: {
        top: anchorRect.top,
        left: anchorRect.left,
        bottom: anchorRect.bottom,
        right: anchorRect.right,
      },
    })
    setSelection(null)
  }

  const insertCodeBlock = () => {
    editor.dispatchCommand(INSERT_BLOCK_COMMAND, { blockName: '', blockType: 'Code' })
    focusEditor()
  }

  const moreExtraItems = [
    {
      key: 'underline',
      label: '下划线',
      icon: <UnderlineIcon />,
      active: toolbarState.underline,
      onSelect: () => formatText('underline'),
    },
    {
      key: 'strikethrough',
      label: '删除线',
      icon: <StrikethroughIcon />,
      active: toolbarState.strikethrough,
      onSelect: () => formatText('strikethrough'),
    },
    {
      key: 'superscript',
      label: '上标',
      icon: <SuperscriptIcon />,
      active: toolbarState.superscript,
      onSelect: () => formatText('superscript'),
    },
    {
      key: 'subscript',
      label: '下标',
      icon: <SubscriptIcon />,
      active: toolbarState.subscript,
      onSelect: () => formatText('subscript'),
    },
    {
      key: 'checklist',
      label: '任务列表',
      icon: <CheckListIcon />,
      active: toolbarState.checklist,
      onSelect: () => toggleList('check'),
    },
    {
      key: 'horizontalRule',
      label: '水平分割线',
      icon: <HorizontalRuleIcon />,
      onSelect: insertHorizontalRule,
    },
    {
      key: 'alignLeft',
      label: '左对齐',
      icon: <AlignLeftIcon />,
      onSelect: () => formatElement('left'),
    },
    {
      key: 'alignCenter',
      label: '居中',
      icon: <AlignCenterIcon />,
      onSelect: () => formatElement('center'),
    },
    {
      key: 'alignRight',
      label: '右对齐',
      icon: <AlignRightIcon />,
      onSelect: () => formatElement('right'),
    },
    {
      key: 'outdent',
      label: '减少缩进',
      icon: <OutdentIcon />,
      onSelect: () => indentContent('out'),
    },
    {
      key: 'indent',
      label: '增加缩进',
      icon: <IndentIcon />,
      onSelect: () => indentContent('in'),
    },
  ]

  return (
    <>
      <EditorToolbar
        variant="lexical"
        state={toolbarState}
        onBlockStyle={setBlockStyle}
        onBold={() => formatText('bold')}
        onItalic={() => formatText('italic')}
        onLink={handleLink}
        onQuote={toggleQuote}
        onInlineCode={() => formatText('code')}
        onBulletList={() => toggleList('bullet')}
        onOrderedList={() => toggleList('number')}
        onInsertImage={() => setPickerTab('library')}
        onImportMarkdown={() => {
          window.dispatchEvent(new Event('immersive:open-import-markdown'))
        }}
        tableDisabledHint="Lexical 暂不支持表格"
        onAiFigure={(rect) => openAssistant(rect)}
        aiFigureDisabled={!selection}
        aiFigureTitle={selection ? '为选中的文字生成 AI 配图' : '请先在正文中选中一段文字'}
        onCodeBlock={insertCodeBlock}
        onPreview={() => {
          window.dispatchEvent(new CustomEvent('immersive:preview'))
        }}
        previewLabel="预览"
        moreExtraItems={moreExtraItems}
      />

      {selection &&
        !assistant &&
        !pickerTab &&
        typeof document !== 'undefined' &&
        createPortal(
          <EditorSelectionToolbar
            rect={selection.rect}
            state={toolbarState}
            onBold={() => formatText('bold')}
            onItalic={() => formatText('italic')}
            onCode={() => formatText('code')}
            onLink={handleLink}
            onAiFigure={(rect) => openAssistant(rect)}
            aiFigureTitle="AI 配图"
          />,
          document.body,
        )}

      {uploadOverlays.map((overlay) => {
        if (overlay.key !== hoverUploadKey && overlay.key !== selectedUploadKey) return null
        if (typeof document === 'undefined' || pickerTab || editingUpload) return null
        return createPortal(
          <button
            key={`edit-${overlay.key}`}
            type="button"
            className="editor-image-edit-btn"
            style={{
              position: 'fixed',
              top: Math.max(8, overlay.rect.top + 8),
              left: Math.max(8, overlay.rect.right - 96),
              zIndex: 100003,
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setEditingUpload({ key: overlay.key, value: overlay.value })
            }}
          >
            编辑图片
          </button>,
          document.body,
        )
      })}

      {editingUpload && (
        <ImageEditDialog
          value={editingUpload.value}
          onClose={() => {
            setEditingUpload(null)
            focusEditor()
          }}
          onSave={(next) => {
            applyUploadEdit(editingUpload.key, next)
            setEditingUpload(null)
            setSelectedUploadKey(editingUpload.key)
          }}
        />
      )}

      {pickerTab && (
        <MediaPicker
          initialTab={pickerTab}
          onClose={() => setPickerTab(null)}
          onInsert={(media, fields) => {
            insertMediaNode(editor, media, fields, (value) => contentField.setValue(value))
            setPickerTab(null)
            focusEditor()
          }}
        />
      )}

      {assistant && (
        <AiFigureAssistant
          selection={assistant}
          onClose={() => {
            setAssistant(null)
            focusEditor()
          }}
          onInsert={(media, fields) => {
            insertMediaNode(editor, media, fields, (value) => contentField.setValue(value))
            setAssistant(null)
            focusEditor()
          }}
        />
      )}
    </>
  )
}

export const MediaPickerFeatureClient = createClientFeature({
  toolbarFixed: {
    groups: [
      {
        type: 'buttons',
        key: 'immersiveCompact',
        order: 0,
        items: [
          {
            key: 'immersiveCompact',
            label: () => '编辑工具栏',
            Component: LexicalCompactToolbar,
          },
        ],
      },
    ],
  },
})
