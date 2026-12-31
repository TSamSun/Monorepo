'use client'

import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useConfig } from '@payloadcms/ui'

import { useModalFocusTrap } from './modal-focus'
import {
  buildBodySnapshot,
  fetchVersionSnapshot,
  formatFieldValue,
  formatStatusLabel,
  formatVersionTime,
  getPathValue,
  getVersionFieldDefs,
  getVersionTitle,
  normalizeForCompare,
  VersionRequestError,
  type VersionRecord,
} from './version-history-utils'

interface VersionDiffModalProps {
  collectionSlug: string
  version: VersionRecord
  /** 版本号标签，如 v2 */
  indexLabel: string
  /** 当前编辑内容（表单未保存数据） */
  currentData: Record<string, unknown>
  canUpdate: boolean
  /** 上层（恢复确认弹窗/恢复中）打开时暂停焦点陷阱 */
  trapActive: boolean
  onClose: () => void
  onRestore: () => void
}

type SnapshotState = 'loading' | 'loaded' | 'error'

/**
 * 版本差异弹窗（FEAT-005 T-007 / AC-004）：
 * - 打开时经 `GET /api/{slug}/versions/:versionId?depth=0` 读取该版本完整快照（失败可重试）；
 * - 字段级差异：左侧当前编辑内容（表单数据），右侧该版本快照；标注是否变化（data-diff-changed）；
 * - 正文快照：文章 Markdown 原文 / Lexical 纯文本摘要；产品详细介绍纯文本摘要（空则友好提示）；
 * - 仅只读展示，不修改任何数据；「恢复此版本」交由上层确认弹窗执行。
 */
export const VersionDiffModal: React.FC<VersionDiffModalProps> = ({
  collectionSlug,
  version,
  indexLabel,
  currentData,
  canUpdate,
  trapActive,
  onClose,
  onRestore,
}) => {
  const { config } = useConfig()
  const apiRoute = (config?.routes?.api || '/api').replace(/\/+$/, '')
  const modalRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  const [state, setState] = useState<SnapshotState>('loading')
  const [snapshot, setSnapshot] = useState<Record<string, unknown>>(version.snapshot)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    setError(null)
    void (async () => {
      try {
        const next = await fetchVersionSnapshot(collectionSlug, version.id, apiRoute, controller.signal)
        if (controller.signal.aborted) return
        setSnapshot(next)
        setState('loaded')
      } catch (err) {
        if (controller.signal.aborted) return
        setError(
          err instanceof VersionRequestError
            ? err.userMessage
            : '版本快照加载失败，请稍后重试',
        )
        setState('error')
      }
    })()
    return () => controller.abort()
  }, [collectionSlug, version.id, apiRoute, reloadKey])

  useModalFocusTrap({
    active: trapActive,
    containerRef: modalRef,
    onEscape: onClose,
  })

  const fieldDefs = useMemo(() => getVersionFieldDefs(collectionSlug), [collectionSlug])
  const rows = useMemo(() => {
    if (state !== 'loaded') return []
    return fieldDefs.map((def) => {
      const currentDisplay = formatFieldValue(def, getPathValue(currentData, def.key))
      const versionDisplay = formatFieldValue(def, getPathValue(snapshot, def.key))
      const changed =
        normalizeForCompare(currentDisplay) !== normalizeForCompare(versionDisplay)
      return {
        key: def.key,
        label: def.label,
        current: currentDisplay,
        version: versionDisplay,
        changed,
      }
    })
  }, [state, fieldDefs, currentData, snapshot])
  const changedCount = rows.filter((row) => row.changed).length
  const bodySnapshot = useMemo(() => buildBodySnapshot(collectionSlug, snapshot), [collectionSlug, snapshot])

  if (typeof document === 'undefined') return null

  const snapshotStatus = snapshot._status
  const versionTitle = getVersionTitle(collectionSlug, snapshot)

  return createPortal(
    <div
      className="vh-overlay vh-overlay--diff"
      role="dialog"
      aria-modal="true"
      aria-label="查看版本差异"
      aria-labelledby={titleId}
    >
      <div className="vh-modal vh-modal--diff" ref={modalRef} tabIndex={-1}>
        <div className="vh-modal__header">
          <div className="vh-modal__heading">
            <h2 className="vh-modal__title" id={titleId}>
              查看版本差异 · {indexLabel}
            </h2>
            <p className="vh-modal__subtitle">
              {versionTitle} · {formatVersionTime(version.updatedAt || version.createdAt)} ·{' '}
              {formatStatusLabel(snapshotStatus) || '状态未知'}
              {version.latest ? ' · 最新保存' : ''}
            </p>
          </div>
          <button
            type="button"
            className="vh-modal__close"
            onClick={onClose}
            aria-label="关闭差异查看"
            data-vh-diff-x
          >
            ✕
          </button>
        </div>

        <div className="vh-modal__body">
          {state === 'loading' && (
            <div className="vh-state vh-state--loading" role="status" data-vh-diff-state="loading">
              正在加载版本快照…
            </div>
          )}

          {state === 'error' && (
            <div className="vh-state vh-error" role="alert" data-vh-diff-state="error">
              <p className="vh-error__text">{error || '版本快照加载失败，请稍后重试'}</p>
              <button
                type="button"
                className="vh-btn"
                onClick={() => setReloadKey((value) => value + 1)}
                data-vh-action="diff-retry"
              >
                重试加载快照
              </button>
            </div>
          )}

          {state === 'loaded' && (
            <>
              <section className="vh-diff__section">
                <h3 className="vh-section__title">字段差异</h3>
                <p className="vh-diff__hint">
                  左侧为当前编辑内容（含未保存修改），右侧为 {indexLabel} 版本快照；仅做字段级对比，不修改任何数据。
                </p>
                <div className="vh-diff__head" aria-hidden="true">
                  <span>字段</span>
                  <span>当前编辑内容</span>
                  <span>{indexLabel} 版本快照</span>
                </div>
                <div className="vh-diff__rows">
                  {rows.map((row) => (
                    <div
                      key={row.key}
                      className={`vh-diff__row${row.changed ? ' is-changed' : ''}`}
                      data-diff-field={row.key}
                      data-diff-changed={row.changed ? 'true' : 'false'}
                    >
                      <span className="vh-diff__label">{row.label}</span>
                      <span
                        className={`vh-diff__value vh-diff__value--current${row.changed ? ' is-changed' : ''}`}
                        data-diff-current
                      >
                        {row.current.trim() ? row.current : '（空）'}
                      </span>
                      <span
                        className={`vh-diff__value vh-diff__value--version${row.changed ? ' is-changed' : ''}`}
                        data-diff-version
                      >
                        {row.version.trim() ? row.version : '（空）'}
                      </span>
                    </div>
                  ))}
                </div>
                {changedCount === 0 ? (
                  <p className="vh-diff__same" data-vh-diff-same>
                    当前编辑内容与该版本在这些字段上一致（无字段差异）。
                  </p>
                ) : (
                  <p className="vh-diff__summary" aria-live="polite">
                    共 {changedCount} 个字段存在差异（已高亮标记）。
                  </p>
                )}
              </section>

              <section className="vh-diff__section">
                <h3 className="vh-section__title">版本正文快照</h3>
                {bodySnapshot.empty ? (
                  <p className="vh-snapshot vh-snapshot--empty" data-vh-snapshot-empty>
                    {bodySnapshot.emptyText}
                  </p>
                ) : (
                  <>
                    <p className="vh-diff__hint">
                      {bodySnapshot.label}
                      {bodySnapshot.hint ? ` · ${bodySnapshot.hint}` : ''}
                    </p>
                    <pre className="vh-snapshot" data-vh-snapshot>
                      {bodySnapshot.text}
                    </pre>
                  </>
                )}
              </section>
            </>
          )}
        </div>

        <div className="vh-modal__footer">
          <button
            type="button"
            className="vh-btn"
            onClick={onClose}
            data-vh-diff-close
          >
            返回版本列表
          </button>
          {canUpdate && state === 'loaded' && (
            <button
              type="button"
              className="vh-btn vh-btn--primary"
              onClick={onRestore}
              data-vh-diff-restore
            >
              恢复此版本
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
