'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useField } from '@payloadcms/ui'
import { $createUploadNode, createClientFeature } from '@payloadcms/richtext-lexical/client'
import {
  $getPreviousSelection,
  $getRoot,
  $getSelection,
  $isRangeSelection,
} from '@payloadcms/richtext-lexical/lexical'
import { $insertNodeToNearestRoot } from '@payloadcms/richtext-lexical/lexical/utils'
import type { LexicalEditor } from '@payloadcms/richtext-lexical/lexical'

import { AiFigureAssistant, type AiFigureSelection } from './AiFigureAssistant'
import { MediaPicker } from './MediaPicker'
import type { MediaInsertFields, MediaItem } from './media-types'

function insertMediaNode(
  editor: LexicalEditor,
  media: MediaItem,
  fields: MediaInsertFields,
  onSynced?: (value: unknown) => void,
): void {
  editor.update(
    () => {
      const node = $createUploadNode({
        data: {
          relationTo: 'media',
          value: media.id,
          fields: {
            alt: fields.alt || '',
            caption: fields.caption || '',
            credit: fields.credit || '',
            url: media.url,
            width: media.width,
            height: media.height,
          },
        },
      })
      const selection = $getSelection() || $getPreviousSelection()
      if ($isRangeSelection(selection)) {
        $insertNodeToNearestRoot(node)
      } else {
        $getRoot().append(node)
      }
    },
    { discrete: true },
  )
  if (onSynced) {
    // 显式把最新 Lexical JSON 写回 Payload 表单，确保自动保存/发布捕获新节点
    onSynced(editor.getEditorState().toJSON())
  }
}

const MediaPickerToolbarButton: React.FC<{
  editor: LexicalEditor
  active?: boolean
  enabled?: boolean
  item: { key: string }
}> = ({ editor }) => {
  const [open, setOpen] = useState(false)
  const contentField = useField<unknown>({ path: 'content' })
  return (
    <>
      <button
        type="button"
        className="media-picker-toolbar-btn"
        title="插入图片 / 素材（媒体库、图库、AI 生图、SVG 转 PNG）"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault()
          setOpen(true)
        }}
      >
        图片
      </button>
      {open && (
        <MediaPicker
          initialTab="library"
          onClose={() => setOpen(false)}
          onInsert={(media, fields) => {
            insertMediaNode(editor, media, fields, (value) => contentField.setValue(value))
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

const AiFigureToolbarButton: React.FC<{
  editor: LexicalEditor
  active?: boolean
  enabled?: boolean
  item: { key: string }
}> = ({ editor }) => {
  const titleField = useField<string>({ path: 'title' })
  const contentField = useField<unknown>({ path: 'content' })
  const [selection, setSelection] = useState<{ text: string; rect: DOMRect | null } | null>(null)
  const [assistant, setAssistant] = useState<AiFigureSelection | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    const unregister = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const current = $getSelection()
        if ($isRangeSelection(current) && !current.isCollapsed()) {
          const text = current.getTextContent().trim()
          if (text) {
            let rect: DOMRect | null = null
            const native = typeof window !== 'undefined' ? window.getSelection() : null
            if (native && native.rangeCount > 0) {
              const range = native.getRangeAt(0)
              const rects = range.getClientRects()
              rect = rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect()
            }
            setSelection({
              text,
              rect: rect ? new DOMRect(rect.x, rect.y, rect.width, rect.height) : null,
            })
            return
          }
        }
        setSelection(null)
      })
    })
    return () => {
      unregister()
    }
  }, [editor])

  useEffect(() => {
    if (!hint) return
    const timer = window.setTimeout(() => setHint(null), 2600)
    return () => window.clearTimeout(timer)
  }, [hint])

  const readSelection = () => {
    let text = ''
    let fullText = ''
    editor.getEditorState().read(() => {
      const current = $getSelection() || $getPreviousSelection()
      if ($isRangeSelection(current) && !current.isCollapsed()) {
        text = current.getTextContent().trim()
      }
      fullText = $getRoot().getTextContent()
    })
    return { text, fullText }
  }

  const openAssistant = (anchorRect: DOMRect) => {
    const { text, fullText } = readSelection()
    const effectiveText = text || selection?.text || ''
    if (!effectiveText) {
      setHint('请先在正文中选中一段文字，再点击 AI 配图')
      return
    }
    const title = typeof titleField.value === 'string' ? titleField.value.trim() : ''
    setAssistant({
      text: effectiveText,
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

  const floatingStyle: React.CSSProperties =
    selection?.rect && typeof window !== 'undefined'
      ? {
          position: 'fixed',
          top: Math.min(Math.max(8, selection.rect.bottom + 10), window.innerHeight - 52),
          left: Math.min(Math.max(8, selection.rect.left), window.innerWidth - 116),
        }
      : { position: 'fixed', top: 96, left: 24 }

  return (
    <>
      <button
        type="button"
        className="media-picker-toolbar-btn ai-figure-toolbar-trigger"
        title="选中文字后使用 AI 生成配图"
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => openAssistant(event.currentTarget.getBoundingClientRect())}
      >
        AI 配图
      </button>
      {hint &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="ai-figure-toast" role="status">
            {hint}
          </div>,
          document.body,
        )}
      {selection &&
        !assistant &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            className="ai-figure-floating-btn"
            style={floatingStyle}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => openAssistant(event.currentTarget.getBoundingClientRect())}
          >
            AI 配图
          </button>,
          document.body,
        )}
      {assistant && (
        <AiFigureAssistant
          selection={assistant}
          onClose={() => setAssistant(null)}
          onInsert={(media, fields) => {
            insertMediaNode(editor, media, fields, (value) => contentField.setValue(value))
            editor.focus()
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
        key: 'mediaPicker',
        order: 5,
        items: [
          {
            key: 'mediaPicker',
            label: () => '图片 / 素材',
            Component: MediaPickerToolbarButton,
          },
          {
            key: 'aiFigure',
            label: () => 'AI 配图',
            Component: AiFigureToolbarButton,
          },
        ],
      },
    ],
  },
})
