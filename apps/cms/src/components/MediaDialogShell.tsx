'use client'

import React, { useId, useRef } from 'react'
import { createPortal } from 'react-dom'

import { useModalFocusTrap } from './modal-focus'

interface MediaDialogShellProps {
  /** 对话框可访问名称（role="dialog" 的 aria-label，同时作为标题文案） */
  ariaLabel: string
  title: string
  subtitle?: string
  /** 追加到 .media-dialog 上的修饰类（如 media-dialog--alt） */
  className?: string
  onClose: () => void
  /** 关闭按钮/Esc/遮罩点击是否禁用（例如保存/上传进行中） */
  closeDisabled?: boolean
  initialFocusRef?: React.RefObject<HTMLElement | null>
  footer?: React.ReactNode
  children: React.ReactNode
}

/**
 * 媒体库工作台弹窗外壳（FEAT-005 T-002）：
 * - 经 createPortal 挂到 document.body，`role="dialog"` + `aria-modal` + `aria-label`
 * - 复用既有 `useModalFocusTrap`（焦点锁定/循环、Esc 关闭、关闭归还焦点）
 * - 仅使用 FEAT 既有 token 的 `.media-dialog*` 组件级样式（见 custom.scss）
 */
export const MediaDialogShell: React.FC<MediaDialogShellProps> = ({
  ariaLabel,
  title,
  subtitle,
  className,
  onClose,
  closeDisabled = false,
  initialFocusRef,
  footer,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()

  useModalFocusTrap({
    active: true,
    containerRef: dialogRef,
    initialFocusRef,
    onEscape: closeDisabled ? undefined : onClose,
  })

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className={`media-dialog-overlay${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={titleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose()
      }}
    >
      <div className="media-dialog" ref={dialogRef} tabIndex={-1}>
        <div className="media-dialog__header">
          <div className="media-dialog__heading">
            <h2 className="media-dialog__title" id={titleId}>
              {title}
            </h2>
            {subtitle ? <p className="media-dialog__subtitle">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            className="media-dialog__close"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label="关闭弹窗"
            data-dialog-close="true"
          >
            ✕
          </button>
        </div>
        <div className="media-dialog__body">{children}</div>
        {footer ? <div className="media-dialog__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
