'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useField } from '@payloadcms/ui'
import {
  $createHorizontalRuleNode,
  $createLinkNode,
  $createUploadNode,
  $isLinkNode,
  createClientFeature,
  INSERT_BLOCK_COMMAND,
  TOGGLE_LINK_COMMAND,
} from '@payloadcms/richtext-lexical/client'
import {
  $createParagraphNode,
  $createTextNode,
  $getPreviousSelection,
  $getRoot,
  $getSelection,
  $isRangeSelection,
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
import { MediaPicker } from './MediaPicker'
import type { MediaInsertFields, MediaItem, MediaTab } from './media-types'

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

export const LexicalCompactToolbar: React.FC<LexicalCompactToolbarProps> = ({ editor }) => {
  const titleField = useField<string>({ path: 'title' })
  const contentField = useField<unknown>({ path: 'content' })
  const [toolbarState, setToolbarState] = useState<EditorToolbarState>({
    blockStyle: 'paragraph',
  })
  const [selection, setSelection] = useState<LexicalSelectionState | null>(null)
  const [assistant, setAssistant] = useState<AiFigureSelection | null>(null)
  const [pickerTab, setPickerTab] = useState<MediaTab | null>(null)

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

  const focusEditor = () => {
    requestAnimationFrame(() => {
      try {
        editor.focus()
      } catch {
        // 忽略焦点异常
      }
    })
  }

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
        onInsertSvg={() => setPickerTab('svg')}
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
