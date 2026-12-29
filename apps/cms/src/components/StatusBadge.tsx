'use client'

import React from 'react'

/**
 * 列表 `_status` 列状态徽标（FEAT-003 T-005 / AC-004）。
 * 经 Posts/Products 的 `_status` 字段 `admin.components.Cell` 注入（共用）：
 * - published → 「已发布」success 徽标
 * - draft / changed（草稿且存在已发布版本，Payload 以 _displayStatus='changed' 传入）→ 「草稿」neutral 徽标
 * 色值取 FEAT 状态 token（custom.scss ① 层：--success/--success-bg/--success-border、--neutral*）。
 * 契约见 docs/features/FEAT-003/03-design/details.md §2.3。
 */
export type StatusBadgeProps = {
  /** Payload RenderCell 传入：_status 或 _displayStatus（published / draft / changed） */
  cellData?: unknown
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ cellData }) => {
  const isPublished = cellData === 'published'
  const state = isPublished ? 'published' : 'draft'
  return (
    <span className={`status-badge is-${state}`} data-status={state}>
      <span className="status-badge__dot" aria-hidden="true" />
      {isPublished ? '已发布' : '草稿'}
    </span>
  )
}
