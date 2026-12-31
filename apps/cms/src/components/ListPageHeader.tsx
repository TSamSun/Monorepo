'use client'

import Link from 'next/link'
import React from 'react'
import { useAuth, useConfig, useListDrawerContext } from '@payloadcms/ui'

/**
 * 文章/作品列表页头部说明与主 CTA（FEAT-003 CR-001 T-012 / AC-015；FEAT-006 T-001 改作品文案）。
 *
 * 经 `admin.components.Description` 注入，由 Payload `CollectionListHeader` 渲染在
 * `.list-header__after-header-content > .collection-list__sub-header` 内（clientProps: `{ collectionSlug, description }`）。
 * - 渲染原型 `.page-desc`：说明文本来自集合 `admin.description`（13px `--gray-600`，max-width 72ch）。
 * - 渲染原型 `.page-head` 右侧主 CTA：品牌主色 `--brand-700` 白字圆角 8px 按钮，文案「新建{singular}」
 *   （文章 →「新建文章」，作品 →「新建作品」；由集合 labels.singular 自动派生），加号图标内联 SVG，链接指向 `/admin/collections/{slug}/create`；
 *   权限由 `useAuth().permissions.collections[slug].create` 判断（无新建权限时不渲染）。
 * - `.list-header` 内部由 custom.scss 扁平化后按 `title / desc / cta / bulk` 网格区域排版；默认 Payload
 *   `ListCreateNewButton`（.list-header__title-actions）隐藏，保留在 DOM 中以维持既有逻辑。
 * - 抽屉内列表（媒体选择/关系抽屉）不渲染 CTA，仅保留说明文本。
 * - 注意：不使用 `.btn--style-primary` 类，避免与 tokens.spec 对空列表 `.no-results` 主按钮的断言混淆。
 */
export type ListPageHeaderProps = {
  collectionSlug?: string
  description?: string
}

function labelText(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.zh === 'string') return record.zh
    if (typeof record.en === 'string') return record.en
  }
  return fallback
}

export const ListPageHeader: React.FC<ListPageHeaderProps> = ({ collectionSlug, description }) => {
  const { config, getEntityConfig } = useConfig()
  const { permissions } = useAuth()
  const { isInDrawer } = useListDrawerContext()

  const descText = typeof description === 'string' ? description : ''
  const desc = descText ? <p className="list-page-head__desc">{descText}</p> : null
  if (isInDrawer) return desc

  const collectionConfig = collectionSlug ? getEntityConfig({ collectionSlug }) : null
  const singular = labelText(collectionConfig?.labels?.singular, '')
  const adminRoute = (config.routes.admin || '/admin').replace(/\/+$/, '')
  const createURL = collectionSlug ? `${adminRoute}/collections/${collectionSlug}/create` : null
  const canCreate = Boolean(collectionSlug && permissions?.collections?.[collectionSlug]?.create)

  return (
    <>
      {desc}
      {canCreate && createURL ? (
        <Link className="list-page-head__create" href={createURL} prefetch={false}>
          <svg className="list-page-head__plus" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M10 4v12M4 10h12" />
          </svg>
          <span>新建{singular}</span>
        </Link>
      ) : null}
    </>
  )
}
