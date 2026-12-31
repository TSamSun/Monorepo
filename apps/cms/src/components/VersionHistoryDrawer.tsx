'use client'

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAllFormFields, useConfig, useForm, useFormModified } from '@payloadcms/ui'

import { useModalFocusTrap } from './modal-focus'
import { VersionDiffModal } from './VersionDiffModal'
import {
  beginVersionRestore,
  endVersionRestore,
  fetchVersionList,
  formatDateTimeValue,
  formatStatusLabel,
  formatVersionIndex,
  formatVersionTime,
  getCollectionLabel,
  getDocTitle,
  getVersionSlug,
  getVersionTitle,
  RESTORE_NOTICE_KEY,
  requestRestoreVersion,
  statusTone,
  VersionRequestError,
  VERSION_HISTORY_LIMIT,
  type VersionRecord,
} from './version-history-utils'

interface VersionHistoryDrawerProps {
  open: boolean
  onClose: () => void
  collectionSlug: string
  docId: string | null
  canUpdate: boolean
}

type ListState = 'idle' | 'loading' | 'loaded' | 'error'

interface ConfirmTarget {
  version: VersionRecord
  indexLabel: string
}

interface RestoreConfirmDialogProps {
  target: ConfirmTarget
  collectionSlug: string
  restoring: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

const RestoreConfirmDialog: React.FC<RestoreConfirmDialogProps> = ({
  target,
  collectionSlug,
  restoring,
  error,
  onCancel,
  onConfirm,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null)
  const cancelRef = useRef<HTMLButtonElement | null>(null)
  const titleId = useId()
  const snapshot = target.version.snapshot
  const title = getVersionTitle(collectionSlug, snapshot)
  const statusLabel = formatStatusLabel(snapshot._status) || '状态未知'
  const time = formatVersionTime(target.version.updatedAt || target.version.createdAt)

  useModalFocusTrap({
    active: true,
    containerRef: modalRef,
    initialFocusRef: cancelRef,
    onEscape: restoring ? undefined : onCancel,
  })

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="vh-overlay vh-overlay--confirm"
      role="dialog"
      aria-modal="true"
      aria-label="确认恢复版本"
      aria-labelledby={titleId}
    >
      <div className="vh-modal vh-modal--confirm" ref={modalRef} tabIndex={-1}>
        <div className="vh-modal__header">
          <div className="vh-modal__heading">
            <h2 className="vh-modal__title" id={titleId}>
              确认恢复版本
            </h2>
            <p className="vh-modal__subtitle">
              {title} · {target.indexLabel} · {time} · {statusLabel}
            </p>
          </div>
          <button
            type="button"
            className="vh-modal__close"
            onClick={onCancel}
            disabled={restoring}
            aria-label="关闭恢复确认"
          >
            ✕
          </button>
        </div>
        <div className="vh-modal__body">
          <div className="vh-confirm__text">
            <p>
              将把文档恢复为 <strong>{target.indexLabel}</strong> 的内容与状态（{statusLabel}）。
              恢复会生成一条新的版本记录，历史版本不会丢失。
            </p>
            <p>编辑器中尚未保存的修改将被覆盖；恢复成功后页面会重新加载以显示恢复后的内容。</p>
          </div>
          {error && (
            <div className="vh-error" role="alert" data-vh-confirm-error>
              {error}
            </div>
          )}
        </div>
        <div className="vh-modal__footer">
          <button
            type="button"
            className="vh-btn"
            onClick={onCancel}
            disabled={restoring}
            ref={cancelRef}
            data-vh-confirm-cancel
          >
            取消
          </button>
          <button
            type="button"
            className="vh-btn vh-btn--danger"
            onClick={onConfirm}
            disabled={restoring}
            data-vh-confirm-ok
          >
            {restoring ? '恢复中…' : '确认恢复'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * 版本历史抽屉（FEAT-005 T-007 / AC-004 · Q-005 / details §1.4 / §5.4）：
 * - 列表：`GET /api/{slug}/versions?where[parent][equals]=<id>&sort=-updatedAt&limit=20&depth=0`；
 * - 恢复：确认后 `POST /api/{slug}/versions/:id?draft=false&depth=0`（Payload `restoreVersion`，
 *   生成新版本不丢历史；状态以该版本为准）；成功后写 sessionStorage 一次性提示并 reload 编辑页；
 * - 只读：`canUpdate=false`（`docPermissions.update` / `hasSavePermission` 均非真实值）时隐藏「恢复」；
 * - 新建未保存文档（无 id）不发请求，显示「新建文档保存后才会生成版本记录」。
 */
export const VersionHistoryDrawer: React.FC<VersionHistoryDrawerProps> = ({
  open,
  onClose,
  collectionSlug,
  docId,
  canUpdate,
}) => {
  const { config } = useConfig()
  const apiRoute = (config?.routes?.api || '/api').replace(/\/+$/, '')
  // 订阅表单数据仅在抽屉打开时生效（抽屉关闭即卸载），避免沉浸写作输入时每键全量 reduce/unflatten 的性能开销
  const [fields] = useAllFormFields()
  const form = useForm()
  const modified = useFormModified()
  const currentData = useMemo(() => {
    if (!fields) return {} as Record<string, unknown>
    const getData = (form as { getData?: () => unknown } | undefined)?.getData
    if (typeof getData !== 'function') return {} as Record<string, unknown>
    try {
      const data = getData()
      return data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
    } catch {
      return {} as Record<string, unknown>
    }
  }, [fields, form])
  const drawerRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()

  const [listState, setListState] = useState<ListState>('idle')
  const [versions, setVersions] = useState<VersionRecord[]>([])
  const [totalDocs, setTotalDocs] = useState(0)
  const [listError, setListError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [diffTarget, setDiffTarget] = useState<ConfirmTarget | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)

  const anyLayerAbove = Boolean(diffTarget || confirmTarget)

  useModalFocusTrap({
    active: open && !anyLayerAbove,
    containerRef: drawerRef,
    onEscape: onClose,
  })

  useEffect(() => {
    if (!open) return
    if (!docId) {
      setVersions([])
      setTotalDocs(0)
      setListError(null)
      setListState('loaded')
      return
    }
    const controller = new AbortController()
    setListState('loading')
    setListError(null)
    void (async () => {
      try {
        const result = await fetchVersionList(collectionSlug, docId, apiRoute, controller.signal)
        if (controller.signal.aborted) return
        setVersions(result.versions)
        setTotalDocs(result.totalDocs)
        setListState('loaded')
      } catch (error) {
        if (controller.signal.aborted) return
        setListError(
          error instanceof VersionRequestError
            ? error.userMessage
            : '版本列表加载失败，请稍后重试',
        )
        setListState('error')
      }
    })()
    return () => controller.abort()
  }, [open, collectionSlug, docId, apiRoute, reloadKey])

  const collectionLabel = getCollectionLabel(collectionSlug)
  const currentTitle = getDocTitle(collectionSlug, currentData) || '（未填写标题）'
  const currentSlug = typeof currentData.slug === 'string' ? currentData.slug.trim() : ''
  const currentStatus = currentData._status
  const total = Math.max(totalDocs, versions.length)
  const isNewDoc = !docId

  const openDiff = useCallback((version: VersionRecord, indexLabel: string) => {
    setRestoreError(null)
    setConfirmTarget(null)
    setDiffTarget({ version, indexLabel })
  }, [])

  const requestRestore = useCallback((version: VersionRecord, indexLabel: string) => {
    setRestoreError(null)
    setConfirmTarget({ version, indexLabel })
  }, [])

  const closeConfirm = useCallback(() => {
    if (restoring) return
    setConfirmTarget(null)
    setRestoreError(null)
  }, [restoring])

  const handleConfirmRestore = useCallback(async () => {
    if (!confirmTarget || restoring) return
    setRestoring(true)
    setRestoreError(null)
    beginVersionRestore()
    try {
      await requestRestoreVersion(collectionSlug, confirmTarget.version.id, apiRoute)
      // FEAT-005 T-008（AC-004）：恢复成功 reload 前清除表单 modified 并等待状态提交，
      // 避免未保存编辑状态触发 beforeunload（含 Payload 原生 LeaveWithoutSaving 守卫）阻断恢复后的刷新；
      // 恢复中标记 isVersionRestorePending() 同时让未保存离开守卫跳过 beforeunload。
      const setModified = (form as { setModified?: (modified: boolean) => void } | undefined)
        ?.setModified
      try {
        if (typeof setModified === 'function') setModified(false)
      } catch {
        // 忽略 setModified 不可用
      }
      await new Promise<void>((resolve) => {
        if (typeof window === 'undefined') {
          resolve()
          return
        }
        window.setTimeout(resolve, 60)
      })
      await new Promise<void>((resolve) => {
        if (typeof window === 'undefined') {
          resolve()
          return
        }
        window.setTimeout(resolve, 60)
      })
      try {
        window.sessionStorage.setItem(
          RESTORE_NOTICE_KEY,
          `已恢复为 ${confirmTarget.indexLabel} 快照，并生成新的版本记录（历史版本保留）。`,
        )
      } catch {
        // 忽略 sessionStorage 不可用
      }
      window.location.reload()
    } catch (error) {
      endVersionRestore()
      setRestoring(false)
      setRestoreError(
        error instanceof VersionRequestError
          ? error.userMessage
          : '恢复失败：网络异常，请检查网络连接后重试',
      )
    }
  }, [confirmTarget, restoring, collectionSlug, apiRoute, form])

  const visibleVersions = useMemo(() => versions, [versions])

  if (typeof document === 'undefined') return null

  return (
    <>
      {createPortal(
        <div
          className="vh-overlay vh-overlay--drawer"
          role="dialog"
          aria-modal="true"
          aria-label="版本历史"
          aria-labelledby={titleId}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !anyLayerAbove) onClose()
          }}
        >
          <aside className="vh-drawer" ref={drawerRef} tabIndex={-1}>
            <div className="vh-drawer__header">
              <div className="vh-drawer__heading">
                <h2 className="vh-drawer__title" id={titleId}>
                  版本历史
                </h2>
                <p className="vh-drawer__subtitle">
                  {collectionLabel}
                  {docId ? ` #${docId}` : '（新建，尚未保存）'} · {currentTitle}
                </p>
              </div>
              <button
                type="button"
                className="vh-drawer__close"
                onClick={onClose}
                aria-label="关闭版本历史"
                data-vh-close
              >
                ✕
              </button>
            </div>

            <p className="vh-drawer__hint">
              最多保留 {VERSION_HISTORY_LIMIT} 个版本记录（versions.maxPerDoc: {VERSION_HISTORY_LIMIT}）；
              恢复任意版本会生成一条新的版本记录，历史记录不会丢失。
            </p>

            <div className="vh-drawer__body">
              <section className="vh-current" aria-label="当前编辑内容">
                <div className="vh-current__head">
                  <span className="vh-current__badge">当前</span>
                  <span
                    className={`vh-status is-${statusTone(currentStatus)}`}
                    data-vh-current-status
                  >
                    {formatStatusLabel(currentStatus) || '草稿'}
                  </span>
                  {modified && (
                    <span className="vh-current__modified">本地有未保存更改（尚未生成版本）</span>
                  )}
                </div>
                <p className="vh-current__title" data-vh-current-title>
                  {currentTitle}
                </p>
                {currentSlug && <p className="vh-current__slug">Slug：{currentSlug}</p>}
              </section>

              {listState === 'loading' && (
                <div className="vh-state vh-state--loading" role="status" data-vh-state="loading">
                  <span className="vh-spinner" aria-hidden="true" />
                  正在加载版本历史…
                </div>
              )}

              {listState === 'error' && (
                <div className="vh-state vh-error" role="alert" data-vh-state="error">
                  <p className="vh-error__text">{listError || '版本列表加载失败，请稍后重试'}</p>
                  <button
                    type="button"
                    className="vh-btn"
                    onClick={() => setReloadKey((value) => value + 1)}
                    data-vh-action="retry"
                  >
                    重试
                  </button>
                </div>
              )}

              {listState === 'loaded' && isNewDoc && (
                <div className="vh-state vh-state--empty" data-vh-state="empty">
                  <p className="vh-empty__title">尚无版本历史</p>
                  <p className="vh-empty__text">新建文档保存后才会生成版本记录；保存草稿或发布后即可在此查看与恢复历史版本。</p>
                </div>
              )}

              {listState === 'loaded' && !isNewDoc && visibleVersions.length === 0 && (
                <div className="vh-state vh-state--empty" data-vh-state="empty">
                  <p className="vh-empty__title">暂无版本历史记录</p>
                  <p className="vh-empty__text">保存草稿或发布后会生成版本记录。</p>
                </div>
              )}

              {listState === 'loaded' && !isNewDoc && visibleVersions.length > 0 && (
                <ul className="vh-list" data-vh-list>
                  {visibleVersions.map((version, index) => {
                    const indexLabel = formatVersionIndex(total, index)
                    const snapshot = version.snapshot
                    const title = getVersionTitle(collectionSlug, snapshot)
                    const time = formatVersionTime(version.updatedAt || version.createdAt)
                    const status = snapshot._status
                    const slug = getVersionSlug(snapshot)
                    const isLatest = index === 0
                    return (
                      <li
                        key={version.id}
                        className={`vh-item${isLatest ? ' is-latest' : ''}`}
                        data-vh-version-id={version.id}
                        data-vh-version-index={indexLabel}
                      >
                        <span className="vh-item__mark">{indexLabel}</span>
                        <div className="vh-item__main">
                          <p className="vh-item__title">{title}</p>
                          <p className="vh-item__meta">
                            <span className={`vh-status is-${statusTone(status)}`}>
                              {formatStatusLabel(status) || '草稿'}
                            </span>
                            <time className="vh-item__time" dateTime={version.updatedAt || version.createdAt}>
                              {time}
                            </time>
                            {isLatest && <span className="vh-item__latest">最新保存</span>}
                          </p>
                          {slug && <p className="vh-item__slug">Slug：{slug}</p>}
                          {snapshot.publishedAt ? (
                            <p className="vh-item__slug">
                              发布时间：{formatDateTimeValue(snapshot.publishedAt)}
                            </p>
                          ) : null}
                        </div>
                        <div className="vh-item__actions">
                          <button
                            type="button"
                            className="vh-btn vh-btn--small"
                            onClick={() => openDiff(version, indexLabel)}
                            data-vh-action="diff"
                            aria-label={`查看差异 ${indexLabel} ${title}`}
                          >
                            查看差异
                          </button>
                          {canUpdate && (
                            <button
                              type="button"
                              className="vh-btn vh-btn--small vh-btn--danger-outline"
                              onClick={() => requestRestore(version, indexLabel)}
                              data-vh-action="restore"
                              aria-label={`恢复 ${indexLabel} ${title}`}
                            >
                              恢复
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <div className="vh-drawer__footer">
              <button
                type="button"
                className="vh-btn"
                onClick={() => setReloadKey((value) => value + 1)}
                data-vh-action="refresh"
              >
                刷新列表
              </button>
              <span className="vh-drawer__spacer" />
              <button type="button" className="vh-btn" onClick={onClose} data-vh-close-footer>
                关闭
              </button>
            </div>
          </aside>
        </div>,
        document.body,
      )}

      {diffTarget && (
        <VersionDiffModal
          collectionSlug={collectionSlug}
          version={diffTarget.version}
          indexLabel={diffTarget.indexLabel}
          currentData={currentData}
          canUpdate={canUpdate}
          trapActive={!confirmTarget}
          onClose={() => {
            setDiffTarget(null)
            setConfirmTarget(null)
            setRestoreError(null)
          }}
          onRestore={() =>
            requestRestore(diffTarget.version, diffTarget.indexLabel)
          }
        />
      )}

      {confirmTarget && (
        <RestoreConfirmDialog
          target={confirmTarget}
          collectionSlug={collectionSlug}
          restoring={restoring}
          error={restoreError}
          onCancel={closeConfirm}
          onConfirm={() => void handleConfirmRestore()}
        />
      )}
    </>
  )
}
