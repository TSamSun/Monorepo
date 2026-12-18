'use client'

import React, { useState } from 'react'
import { $createUploadNode, createClientFeature } from '@payloadcms/richtext-lexical/client'
import {
  $getPreviousSelection,
  $getRoot,
  $getSelection,
  $isRangeSelection,
} from '@payloadcms/richtext-lexical/lexical'
import { $insertNodeToNearestRoot } from '@payloadcms/richtext-lexical/lexical/utils'
import type { LexicalEditor } from '@payloadcms/richtext-lexical/lexical'

import { MediaPicker } from './MediaPicker'
import type { MediaInsertFields, MediaItem } from './media-types'

function insertMediaNode(editor: LexicalEditor, media: MediaItem, fields: MediaInsertFields): void {
  editor.update(() => {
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
  })
}

const MediaPickerToolbarButton: React.FC<{
  editor: LexicalEditor
  active?: boolean
  enabled?: boolean
  item: { key: string }
}> = ({ editor }) => {
  const [open, setOpen] = useState(false)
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
            insertMediaNode(editor, media, fields)
            setOpen(false)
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
        ],
      },
    ],
  },
})
