'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { MediaPicker } from './MediaPicker'
import type { MediaItem } from './media-types'

export interface EditableImageValue {
  url: string
  alt: string
  caption: string
  credit: string
  mediaId?: number | string
  width?: number
  height?: number
}

interface ImageEditDialogProps {
  value: EditableImageValue
  onClose: () => void
  onSave: (next: EditableImageValue) => void
}

export const ImageEditDialog: React.FC<ImageEditDialogProps> = ({ value, onClose, onSave }) => {
  const [draft, setDraft] = useState<EditableImageValue>({
    url: value.url || '',
    alt: value.alt || '',
    caption: value.caption || '',
    credit: value.credit || '',
    mediaId: value.mediaId,
    width: value.width,
    height: value.height,
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [replaceNotice, setReplaceNotice] = useState<string | null>(null)

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pickerOpen) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose, pickerOpen])

  const handleReplace = (media: MediaItem, fields: { alt: string; caption: string; credit: string }) => {
    setDraft({
      url: media.url,
      alt: fields.alt || media.alt || '',
      caption: fields.caption || media.caption || '',
      credit: fields.credit || media.credit || media.author || '',
      mediaId: media.id,
      width: media.width,
      height: media.height,
    })
    setPickerOpen(false)
    setReplaceNotice('已选择新图片，点击「保存」后生效')
  }

  return (
    <>
      {createPortal(
        <div
          className="image-edit-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="编辑图片"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
        >
          <div className="image-edit-dialog">
            <div className="image-edit-head">
              <div>
                <strong>编辑图片</strong>
                <span>修改 alt、图注、署名，或从媒体库重新选一张图替换</span>
              </div>
              <button type="button" className="image-edit-close" onClick={onClose} aria-label="关闭">
                ✕
              </button>
            </div>
            <div className="image-edit-body">
              <div className="image-edit-preview">
                {draft.url ? (
                  <img src={draft.url} alt={draft.alt || '图片预览'} />
                ) : (
                  <div className="image-edit-preview-empty">暂无图片</div>
                )}
                <button
                  type="button"
                  className="image-edit-replace-btn"
                  onClick={() => setPickerOpen(true)}
                >
                  换图
                </button>
              </div>
              <div className="image-edit-fields">
                <label>
                  alt（替代文本）
                  <input
                    value={draft.alt}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, alt: event.target.value }))
                    }
                    placeholder="用于无障碍与 SEO"
                  />
                </label>
                <label>
                  caption（图注）
                  <textarea
                    rows={2}
                    value={draft.caption}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, caption: event.target.value }))
                    }
                    placeholder="显示在图片下方，可留空"
                  />
                </label>
                <label>
                  credit（署名）
                  <input
                    value={draft.credit}
                    onChange={(event) =>
                      setDraft((prev) => ({ ...prev, credit: event.target.value }))
                    }
                    placeholder="例如：摄影师 / 图源"
                  />
                </label>
                {replaceNotice && <div className="image-edit-notice">{replaceNotice}</div>}
              </div>
            </div>
            <div className="image-edit-actions">
              <button type="button" className="image-edit-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="image-edit-btn is-primary"
                onClick={() => onSave(draft)}
              >
                保存
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {pickerOpen && (
        <MediaPicker
          initialTab="library"
          mode="replace"
          onClose={() => setPickerOpen(false)}
          onInsert={handleReplace}
        />
      )}
    </>
  )
}
