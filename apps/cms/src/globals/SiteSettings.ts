import type { GlobalConfig } from 'payload'

/**
 * 站点级设置。
 * 社交渠道使用数组配置，后续新增 B 站、小红书等只需在后台增加数据，
 * 前端按 enabled + placements 自动渲染，无需修改代码。
 */
export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: '站点设置',
  admin: {
    group: '配置',
    description: '管理全站展示的社交渠道、二维码与关注入口。',
  },
  access: {
    read: () => true,
    update: ({ req: { user } }) => Boolean(user),
  },
  fields: [
    {
      name: 'socialChannels',
      label: '社交渠道',
      type: 'array',
      labels: {
        singular: '渠道',
        plural: '社交渠道',
      },
      admin: {
        initCollapsed: false,
        description:
          '配置后按 enabled 与 placements 展示在页脚、文章底部或首页关于区。二维码类渠道填写 qrCodeUrl；链接类渠道填写 url。',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'platform',
              label: '平台',
              type: 'select',
              required: true,
              defaultValue: 'wechat',
              options: [
                { label: '微信公众号', value: 'wechat' },
                { label: '哔哩哔哩', value: 'bilibili' },
                { label: '小红书', value: 'xiaohongshu' },
                { label: 'GitHub', value: 'github' },
                { label: '邮箱', value: 'email' },
                { label: '其他', value: 'other' },
              ],
            },
            {
              name: 'enabled',
              label: '启用',
              type: 'checkbox',
              defaultValue: true,
            },
            {
              name: 'sortOrder',
              label: '排序',
              type: 'number',
              defaultValue: 0,
              admin: {
                description: '数字越小越靠前。',
              },
            },
          ],
        },
        {
          name: 'label',
          label: '显示名称',
          type: 'text',
          required: true,
          admin: {
            description: '例如：公众号、哔哩哔哩、小红书。',
          },
        },
        {
          name: 'accountName',
          label: '账号名称',
          type: 'text',
          admin: {
            description: '例如：AICOGLAB 公众号。',
          },
        },
        {
          name: 'handle',
          label: '账号 ID / 昵称',
          type: 'text',
          admin: {
            description: '用于展示 @handle 或微信号等账号标识。',
          },
        },
        {
          name: 'url',
          label: '链接 URL',
          type: 'text',
          admin: {
            description: '链接类渠道填写主页链接；微信公众号等二维码渠道可留空。',
          },
        },
        {
          name: 'qrCodeUrl',
          label: '二维码图片 URL',
          type: 'text',
          admin: {
            description:
              '可填写站内静态路径（如 /assets/social/wechat-qrcode.jpg）或 COS 地址；仅二维码类渠道需要。',
          },
        },
        {
          name: 'description',
          label: '简短说明',
          type: 'textarea',
          admin: {
            rows: 2,
          },
        },
        {
          name: 'placements',
          label: '展示位置',
          type: 'select',
          hasMany: true,
          defaultValue: ['footer', 'article', 'about'],
          options: [
            { label: '全站页脚', value: 'footer' },
            { label: '文章详情底部', value: 'article' },
            { label: '首页关于区', value: 'about' },
          ],
        },
      ],
    },
  ],
}
