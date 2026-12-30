'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'
import { useConfig } from '@payloadcms/ui'

/**
 * 「概览」导航分组入口（FEAT-003 T-003 / AC-002）。
 * 经 admin.components.beforeNavLinks 注入到侧边导航最前：渲染「概览」分组标题 + 「仪表盘」链接。
 * 当前 /admin 仍为 Payload 默认首页（T-004 将替换为自定义 Dashboard）；位于 admin 根路径时标记 aria-current="page"。
 */
export const DashboardNav: React.FC = () => {
  const { config } = useConfig()
  const pathname = usePathname() || ''
  const adminRoute = (config.routes.admin || '/admin').replace(/\/+$/, '') || '/admin'
  const isActive = pathname.replace(/\/+$/, '') === adminRoute

  return (
    <div className="nav-group dashboard-nav" id="nav-group-概览" role="group" aria-label="概览">
      <div className="nav-group__label dashboard-nav__label">概览</div>
      <div className="nav-group__content">
        <Link
          className="nav__link dashboard-nav__link"
          href={adminRoute}
          id="nav-dashboard"
          prefetch={false}
          aria-current={isActive ? 'page' : undefined}
        >
          {isActive ? <span className="nav__link-indicator" aria-hidden="true" /> : null}
          <span className="nav__link-label">仪表盘</span>
        </Link>
      </div>
    </div>
  )
}
