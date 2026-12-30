import React from 'react'

/**
 * 后台顶栏默认头像（FEAT-003 CR-001 T-011 / AC-012）。
 *
 * 通过 `admin.avatar: { Component: '/components/UserAvatar#UserAvatar' }` 注册；
 * Payload 3.93 `DefaultTemplate` 以 `RenderServerComponent` 渲染自定义头像组件，并把
 * `serverProps`（含当前登录 `user`）传入服务端组件，因此本文件保持为服务端组件（不加 `'use client'`）。
 * 视觉对齐首版原型 `.avatar`（prototypes/FEAT-003/styles.css）：30px 圆形 + 品牌渐变
 * `--brand-500 → --brand-800` + 白色粗体首字母；纯 CSS/文字实现，无外部图片、不请求 Gravatar。
 */
type UserAvatarProps = {
  user?: {
    email?: string | null
  } | null
}

const FALLBACK_INITIALS = 'AC'

export function getAvatarInitials(email?: string | null): string {
  if (typeof email !== 'string') return FALLBACK_INITIALS
  const localPart = email.trim().split('@')[0] ?? ''
  const match = localPart.match(/[A-Za-z0-9]/)
  return match ? match[0].toUpperCase() : FALLBACK_INITIALS
}

export const UserAvatar: React.FC<UserAvatarProps> = ({ user }) => (
  <span className="avatar" aria-hidden="true">
    {getAvatarInitials(user?.email)}
  </span>
)
