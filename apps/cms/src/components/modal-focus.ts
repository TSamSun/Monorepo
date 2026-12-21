'use client'

import { useEffect, useRef } from 'react'

interface FocusRef {
  readonly current: HTMLElement | null
}

interface ModalFocusTrapOptions {
  active: boolean
  containerRef: FocusRef
  initialFocusRef?: FocusRef
  onEscape?: () => void
  restoreFocus?: boolean
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false
    if (el.tabIndex < 0) return false
    if (el.getClientRects().length === 0) return false
    return true
  })
}

/**
 * 模态弹窗焦点陷阱：
 * - 打开时锁定页面滚动并把焦点移入弹窗
 * - Tab / Shift+Tab 在弹窗内循环，焦点逃逸时拉回
 * - Esc 交给调用方处理（先关闭上层选择器或弹窗）
 * - 关闭时归还焦点（若原焦点仍在文档中）
 */
export function useModalFocusTrap({
  active,
  containerRef,
  initialFocusRef,
  onEscape,
  restoreFocus = true,
}: ModalFocusTrapOptions): void {
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  useEffect(() => {
    if (!active) return
    if (typeof document === 'undefined') return
    const container = containerRef.current
    if (!container) return

    const previousActive =
      restoreFocus && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusInside = () => {
      const preferred = initialFocusRef?.current
      if (
        preferred &&
        container.contains(preferred) &&
        !preferred.hasAttribute('disabled') &&
        preferred.getClientRects().length > 0
      ) {
        preferred.focus()
        return
      }
      const focusables = getFocusableElements(container)
      if (focusables.length > 0) {
        focusables[0].focus()
        return
      }
      if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1')
      container.focus()
    }

    const frame = window.requestAnimationFrame(focusInside)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onEscapeRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const focusables = getFocusableElements(container)
      if (focusables.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const current = document.activeElement
      if (event.shiftKey) {
        if (!(current instanceof Node) || !container.contains(current) || current === first) {
          event.preventDefault()
          last.focus()
        }
      } else if (!(current instanceof Node) || !container.contains(current) || current === last) {
        event.preventDefault()
        first.focus()
      }
    }

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof Node) || container.contains(target)) return
      const focusables = getFocusableElements(container)
      if (focusables.length > 0) focusables[0].focus()
      else container.focus()
    }

    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn, true)

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      document.body.style.overflow = previousOverflow
      if (restoreFocus && previousActive && previousActive.isConnected) {
        try {
          previousActive.focus()
        } catch {
          // 忽略焦点归还异常
        }
      }
    }
  }, [active, containerRef, initialFocusRef, restoreFocus])
}
