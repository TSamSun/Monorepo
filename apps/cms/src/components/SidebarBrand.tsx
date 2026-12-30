'use client'

import React from 'react'

/**
 * 侧边导航顶部品牌块（FEAT-003 CR-001 T-010 / AC-011）。
 * 经 admin.components.beforeNav 注入到 `<aside class="nav">` 的滚动容器顶部（`nav__wrap` 之前），
 * 结构照首版原型 .brand：AC 渐变方块 + AICOGLAB + 副标题「内容管理后台」。
 * 纯 CSS 渐变与文字实现，无外部图片依赖；样式见 custom.scss「侧边导航原型化」段。
 */
export const SidebarBrand: React.FC = () => (
  <div className="sidebar-brand">
    <span className="brand">
      <span className="brand__mark" aria-hidden="true">
        AC
      </span>
      <span className="brand__text">
        <span className="brand__name">AICOGLAB</span>
        <span className="brand__sub">内容管理后台</span>
      </span>
    </span>
  </div>
)
