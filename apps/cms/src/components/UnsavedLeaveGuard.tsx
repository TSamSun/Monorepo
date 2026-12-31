'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  useConfig,
  useDocumentInfo,
  useForm,
  useFormInitializing,
  useFormModified,
  useLocale,
} from '@payloadcms/ui'

import { UnsavedLeaveDialog } from './UnsavedLeaveDialog'
import {
  getLeaveSaveDraftHandler,
  registerLeaveRequestHandler,
  setLeavePromptOpen,
} from './leave-guard-bus'
import { isVersionRestorePending } from './version-history-utils'

function normalizeRoute(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : fallback
  const withSlash = raw.startsWith('/') ? raw : `/${raw}`
  return withSlash.replace(/\/+$/, '') || '/'
}

function describeTarget(href: string, adminRoute: string): string {
  try {
    const url = new URL(href, 'http://localhost')
    const pathname = url.pathname.replace(/\/+$/, '')
    if (pathname === adminRoute || pathname === '') return '仪表盘'
    if (pathname === `${adminRoute}/collections/posts`) return '文章列表'
    if (pathname === `${adminRoute}/collections/products`) return '作品列表'
    if (pathname === `${adminRoute}/collections/media`) return '媒体库'
    if (pathname.startsWith(`${adminRoute}/collections/`)) return '其他内容列表'
    if (pathname.startsWith(`${adminRoute}/globals/`)) return '站点设置'
    return '其他后台页面'
  } catch {
    return '其他后台页面'
  }
}

/**
 * 未保存离开拦截守卫（FEAT-005 T-008 / AC-004 · ADR-005 / Q-006）：
 * - dirty 来源：`useFormModified()`（标准表单与文章沉浸写作覆盖层共用同一 Payload form 状态）；
 * - 站内导航：window 捕获阶段监听指向其他 admin 路由的 `<a href>` 点击，dirty 时阻止跳转并弹中文确认弹窗
 *   （「继续编辑 / 保存草稿并离开 / 放弃更改并离开」）；同页/hash、外部链接、新标签页、带修饰键、下载链接不拦截；
 *   使用 window 捕获 + stopImmediatePropagation 优先于 Payload 原生 LeaveWithoutSaving（document 捕获，英文确认）；
 * - beforeunload：dirty 时设置 `preventDefault`/`returnValue`（浏览器原生确认）；保存中与版本恢复 reload 期间跳过；
 * - 「保存草稿并离开」：优先复用沉浸写作注册的既有保存草稿实现；标准表单走 Payload `submit`（先客户端校验，
 *   通过后保存为草稿，复用既有校验文案/错误展示）；成功后才跳转，失败留在当前页并展示错误；保存中禁用按钮；
 * - 「放弃更改并离开」：清除表单 modified 后经 Next router 跳转（不触发 beforeunload），未保存修改不落库；
 * - 已知限制（A-005）：Next App Router 程序化 `router.push` 无公开守卫钩子，本守卫仅覆盖锚点点击 + beforeunload
 *   + 已显式接入的沉浸写作「返回」/ 版本恢复 reload；其他未接入的程序化导航不在覆盖范围。
 */
export const UnsavedLeaveGuard: React.FC = () => {
  const { config } = useConfig()
  const { id, collectionSlug } = useDocumentInfo()
  const { submit, setModified } = useForm()
  const modified = useFormModified()
  const initializing = useFormInitializing()
  const locale = useLocale()
  const router = useRouter()

  const apiRoute = normalizeRoute(config?.routes?.api, '/api')
  const adminRoute = normalizeRoute(config?.routes?.admin, '/admin')
  const localeCode = locale && typeof locale.code === 'string' ? locale.code : 'zh'

  const [pendingTarget, setPendingTarget] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pendingRef = useRef<string | null>(null)
  const savingRef = useRef(false)
  const modifiedRef = useRef(modified)
  const initializingRef = useRef(initializing)
  modifiedRef.current = modified
  initializingRef.current = initializing

  const closeDialog = useCallback(() => {
    if (savingRef.current) return
    pendingRef.current = null
    setLeavePromptOpen(false)
    setPendingTarget(null)
    setError(null)
  }, [])

  const openDialog = useCallback((targetHref: string) => {
    if (savingRef.current) return
    pendingRef.current = targetHref
    setLeavePromptOpen(true)
    setPendingTarget(targetHref)
    setError(null)
  }, [])

  // 守卫卸载时清理「弹窗打开」标记（外部导航/切换页面）
  useEffect(() => {
    return () => {
      if (pendingRef.current) {
        pendingRef.current = null
        setLeavePromptOpen(false)
      }
    }
  }, [])

  // 程序化离开请求（沉浸写作「返回」）：dirty 时接管并弹窗
  useEffect(() => {
    return registerLeaveRequestHandler((targetHref) => {
      if (initializingRef.current || savingRef.current) return false
      if (!modifiedRef.current) return false
      if (isVersionRestorePending()) return false
      if (pendingRef.current) return true
      openDialog(targetHref)
      return true
    })
  }, [openDialog])

  // 站内 admin 锚点点击捕获
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return
      if (event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!modifiedRef.current || initializingRef.current || savingRef.current) return
      if (isVersionRestorePending()) return
      if (pendingRef.current) return
      const target = event.target
      if (!(target instanceof Element)) return
      const anchor = target.closest('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      // 确认是锚点点击且处于 dirty 后，先阻止事件继续传播到 document 捕获阶段：
      // Payload 原生 LeaveWithoutSaving 在 document 捕获监听锚点点击（英文确认框），
      // 本守卫已统一接管离开提示；对下方「放行」的链接（外部/target=_blank/修饰键/下载/同页 hash）
      // 仅 stopPropagation 不 preventDefault，保留浏览器默认行为（新标签/下载/默认跳转），避免误弹原生英文确认框。
      event.stopPropagation()
      if (anchor.closest('[data-leave-guard]')) return
      if (anchor.target && anchor.target.toLowerCase() !== '_self') return
      if (anchor.hasAttribute('download')) return
      if (anchor.getAttribute('aria-disabled') === 'true') return
      const hrefAttr = anchor.getAttribute('href') || ''
      if (!hrefAttr || hrefAttr.startsWith('#') || /^(javascript|mailto|tel):/i.test(hrefAttr)) return
      let url: URL
      try {
        url = new URL(anchor.href, window.location.href)
      } catch {
        return
      }
      if (url.origin !== window.location.origin) return
      const current = new URL(window.location.href)
      // 同路径（hash / query 变化）不视为离开页面
      if (url.pathname === current.pathname) return
      // 仅拦截后台内部路由
      if (url.pathname !== adminRoute && !url.pathname.startsWith(`${adminRoute}/`)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      openDialog(`${url.pathname}${url.search}${url.hash}`)
    }
    window.addEventListener('click', handleClick, true)
    return () => window.removeEventListener('click', handleClick, true)
  }, [adminRoute, openDialog])

  // beforeunload：dirty 时触发浏览器原生确认；恢复版本/保存中不拦截
  useEffect(() => {
    if (!modified || initializing) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isVersionRestorePending()) return
      if (savingRef.current) return
      if (!modifiedRef.current) return
      event.preventDefault()
      event.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [modified, initializing])

  const handleSaveAndLeave = useCallback(async () => {
    const targetHref = pendingRef.current
    if (!targetHref || savingRef.current) return
    setError(null)
    savingRef.current = true
    setSaving(true)
    try {
      const immersiveSave = getLeaveSaveDraftHandler()
      let ok = false
      if (immersiveSave) {
        try {
          ok = await immersiveSave()
        } catch {
          ok = false
        }
      } else {
        // 复用 Payload 表单提交（与 SaveDraftButton 相同 action/method/overrides）：服务端返回非 2xx（校验错误/网络异常）
        // 时 submit 会展示字段错误/Toast 并返回非 ok，守卫留在当前页不导航；成功才离开。
        const hasId = id !== undefined && id !== null && id !== ''
        const search = `?locale=${encodeURIComponent(localeCode)}&depth=0&fallback-locale=null&draft=true`
        const action = `${apiRoute}/${collectionSlug || ''}${hasId ? `/${id}` : ''}${search}`
        try {
          const result = await submit({
            action,
            method: hasId ? 'PATCH' : 'POST',
            overrides: { _status: 'draft' },
          })
          ok = Boolean(result && result.res && result.res.ok)
        } catch {
          ok = false
        }
      }
      if (!ok) {
        setError('保存失败：请检查并修正表单中的错误后重试，当前仍留在编辑页。')
        return
      }
      pendingRef.current = null
      setLeavePromptOpen(false)
      setPendingTarget(null)
      setError(null)
      setModified(false)
      router.push(targetHref)
      router.refresh()
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [apiRoute, collectionSlug, id, localeCode, router, setModified, submit])

  const handleDiscardAndLeave = useCallback(() => {
    const targetHref = pendingRef.current
    if (!targetHref || savingRef.current) return
    pendingRef.current = null
    setLeavePromptOpen(false)
    setPendingTarget(null)
    setError(null)
    setModified(false)
    router.push(targetHref)
    router.refresh()
  }, [router, setModified])

  const targetLabel = useMemo(
    () => (pendingTarget ? describeTarget(pendingTarget, adminRoute) : undefined),
    [pendingTarget, adminRoute],
  )

  return (
    <UnsavedLeaveDialog
      open={Boolean(pendingTarget)}
      targetLabel={targetLabel}
      saving={saving}
      error={error}
      onContinue={closeDialog}
      onSaveAndLeave={() => void handleSaveAndLeave()}
      onDiscardAndLeave={handleDiscardAndLeave}
    />
  )
}
