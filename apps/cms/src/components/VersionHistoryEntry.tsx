'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDocumentInfo } from '@payloadcms/ui'

import { VersionHistoryDrawer } from './VersionHistoryDrawer'
import { RESTORE_NOTICE_KEY } from './version-history-utils'

interface VersionHistoryEntryProps {
  /** 入口来源：标准编辑页 doc-controls（beforeDocumentControls 槽位）或沉浸写作 topbar */
  entrySource?: 'doc-controls' | 'immersive'
  className?: string
}

/**
 * 版本历史入口按钮（FEAT-005 T-007 / AC-004）：
 * - 经 Posts/Products 的 `admin.components.edit.beforeDocumentControls` 注册（作品标准编辑页可见）；
 * - 文章编辑页默认进入沉浸写作覆盖层（底层表单被隐藏），因此 `ImmersiveWriting` topbar 也挂载本组件
 *   （`entrySource="immersive"`），确保文章与作品编辑页入口都可见可操作；
 * - 打开后渲染 `VersionHistoryDrawer`（portal 至 body，z-index 高于沉浸写作覆盖层）；
 * - 恢复成功 reload 后读取 sessionStorage 一次性提示并以 `role="status"` Toast 展示（portal 至 body，
 *   即使入口位于被隐藏的底层表单也可见）。
 */
export const VersionHistoryEntry: React.FC<VersionHistoryEntryProps> = ({
  entrySource = 'doc-controls',
  className,
}) => {
  const { id, collectionSlug, docPermissions, hasSavePermission } = useDocumentInfo()
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let message: string | null = null
    try {
      message = window.sessionStorage.getItem(RESTORE_NOTICE_KEY)
      if (message) window.sessionStorage.removeItem(RESTORE_NOTICE_KEY)
    } catch {
      // 忽略 sessionStorage 不可用
    }
    if (message) setNotice(message)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const handleOpen = useCallback(() => {
    setNotice(null)
    setOpen(true)
  }, [])

  const handleClose = useCallback(() => setOpen(false), [])

  if (typeof collectionSlug !== 'string' || !collectionSlug) return null

  const docId =
    id === undefined || id === null || id === '' ? null : String(id)
  const canUpdate =
    Boolean((docPermissions as { update?: unknown } | undefined)?.update) ||
    Boolean(hasSavePermission)

  return (
    <>
      <button
        type="button"
        className={`version-history-trigger${className ? ` ${className}` : ''}`}
        data-vh-entry={entrySource}
        onClick={handleOpen}
        aria-haspopup="dialog"
        title="查看版本历史、字段差异与恢复历史版本"
      >
        <svg
          className="version-history-trigger__icon"
          viewBox="0 0 16 16"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M2.2 8a5.8 5.8 0 1 0 1.7-4.1M2.2 2.6v2.6h2.6M8 4.6V8l2.2 1.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>版本历史</span>
      </button>

      {open && (
        <VersionHistoryDrawer
          open={open}
          onClose={handleClose}
          collectionSlug={collectionSlug}
          docId={docId}
          canUpdate={canUpdate}
        />
      )}

      {notice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="vh-toast" role="status">
            {notice}
          </div>,
          document.body,
        )}
    </>
  )
}
