'use client'

import React, { useId, useRef } from 'react'
import { createPortal } from 'react-dom'

import { useModalFocusTrap } from './modal-focus'

export interface UnsavedLeaveDialogProps {
  open: boolean
  /** 目标页面中文描述（如「文章列表」），用于弹窗副标题 */
  targetLabel?: string
  saving: boolean
  error: string | null
  onContinue: () => void
  onSaveAndLeave: () => void
  onDiscardAndLeave: () => void
}

/**
 * 未保存离开确认弹窗（FEAT-005 T-008 / AC-004）：
 * - 仅在 open 时挂载内层弹窗（与 VersionDiffModal / MediaDialogShell 相同的条件挂载模式），
 *   确保焦点陷阱在 ref 就绪后挂载、初始焦点稳定落在安全项「继续编辑」；
 * - portal 至 body，`.leave-guard-overlay`（z-index 高于版本历史弹层，沉浸写作白名单放行）；
 * - 复用 `modal-focus.ts` 焦点陷阱：Tab 循环，Esc 视为继续编辑，关闭归还焦点；
 * - 三项操作：继续编辑 / 保存草稿并离开 / 放弃更改并离开；保存中禁用全部按钮防重复提交。
 */
export const UnsavedLeaveDialog: React.FC<UnsavedLeaveDialogProps> = (props) => {
  if (!props.open) return null
  return <UnsavedLeaveDialogContent {...props} />
}

const UnsavedLeaveDialogContent: React.FC<UnsavedLeaveDialogProps> = ({
  targetLabel,
  saving,
  error,
  onContinue,
  onSaveAndLeave,
  onDiscardAndLeave,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null)
  const continueRef = useRef<HTMLButtonElement | null>(null)
  const titleId = useId()

  useModalFocusTrap({
    active: true,
    containerRef: modalRef,
    initialFocusRef: continueRef,
    onEscape: saving ? undefined : onContinue,
  })

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="leave-guard-overlay"
      data-leave-guard
      role="dialog"
      aria-modal="true"
      aria-label="有未保存的更改"
      aria-labelledby={titleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onContinue()
      }}
    >
      <div className="leave-guard-modal" ref={modalRef} tabIndex={-1}>
        <div className="leave-guard__header">
          <div className="leave-guard__heading">
            <h2 className="leave-guard__title" id={titleId}>
              有未保存的更改
            </h2>
            <p className="leave-guard__subtitle">
              {targetLabel ? `即将离开至「${targetLabel}」` : '即将离开当前编辑页'}
            </p>
          </div>
          <button
            type="button"
            className="leave-guard__close"
            onClick={onContinue}
            disabled={saving}
            aria-label="关闭未保存提示"
          >
            ✕
          </button>
        </div>
        <div className="leave-guard__body">
          <p className="leave-guard__text">
            当前文档有尚未保存的修改。离开编辑页后，这些更改将丢失。
          </p>
          <p className="leave-guard__hint">
            可先保存草稿再离开；若校验未通过或保存失败，将留在当前页面并显示错误，已填内容不会丢失。
          </p>
          {error && (
            <div className="leave-guard__error" role="alert" data-leave-error>
              {error}
            </div>
          )}
        </div>
        <div className="leave-guard__footer">
          <button
            type="button"
            className="leave-guard-btn leave-guard-btn--danger"
            data-leave-action="discard"
            onClick={onDiscardAndLeave}
            disabled={saving}
          >
            放弃更改并离开
          </button>
          <button
            type="button"
            className="leave-guard-btn leave-guard-btn--secondary"
            data-leave-action="save"
            onClick={onSaveAndLeave}
            disabled={saving}
          >
            {saving ? '保存中…' : '保存草稿并离开'}
          </button>
          <button
            type="button"
            className="leave-guard-btn leave-guard-btn--primary"
            data-leave-action="continue"
            onClick={onContinue}
            disabled={saving}
            ref={continueRef}
          >
            继续编辑
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
