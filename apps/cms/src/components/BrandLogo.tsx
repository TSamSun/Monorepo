import React from 'react'

/**
 * 后台品牌标识（FEAT-003 T-003 / AC-002）。
 * - BrandLogo：登录页品牌（graphics.Logo），品牌青绿渐变方块 + AICOGLAB 文字，照首版原型 .brand__mark
 * - BrandIcon：后台顶栏 StepNav 首页图标位（graphics.Icon），仅方块标识
 * 纯 CSS 渐变与文字实现，无外部图片依赖；样式见 custom.scss「品牌标识」段。
 */
export const BrandLogo: React.FC = () => (
  <span className="brand">
    <span className="brand__mark" aria-hidden="true">
      AC
    </span>
    <span className="brand__text">
      <span className="brand__name">AICOGLAB</span>
      <span className="brand__sub">内容管理后台</span>
    </span>
  </span>
)

export const BrandIcon: React.FC = () => (
  <span className="brand__mark brand__mark--icon" aria-hidden="true">
    AC
  </span>
)
