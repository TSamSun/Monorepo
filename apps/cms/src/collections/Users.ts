import type { CollectionConfig } from 'payload'

/**
 * 后台管理员账号（M1 仅保留 Payload 必需的最小集合）。
 * 前台会员与后台账号分离，会员体系在 M4 单独设计。
 */
export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  auth: true,
  fields: [
    // 邮箱与密码由 auth 自动提供
  ],
}
