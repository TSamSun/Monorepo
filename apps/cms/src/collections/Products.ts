import type { CollectionConfig } from 'payload'

/**
 * 软件产品集合。
 * - 字段覆盖 name / slug / summary / description / features / screenshots / videoUrl / pricingRef
 * - 标题、摘要、正文、功能项标记 localized，为 M3 多语言预留
 * - screenshots 与封面当前使用 URL，COS 媒体库接入后再替换为 media 关系
 * - 产品页按方案在 Astro 构建时静态生成，不要求秒级可见
 */
export const Products: CollectionConfig = {
  slug: 'products',
  labels: {
    singular: '产品',
    plural: '产品',
  },
  // FEAT-005 T-005（AC-003）：启用 Payload 原生 query presets（注入隐藏集合 payload-query-presets，需迁移），
  // 前端由自定义 SavedViewsBar chips 条消费（原生 QueryPresetBar 由 custom.scss 隐藏）。
  enableQueryPresets: true,
  admin: {
    group: '内容',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', '_status', 'publishedAt', 'updatedAt'],
    description: '软件产品信息；产品页在构建时静态生成。',
    components: {
      // 列表头部说明 + 品牌主色中文「新建产品」CTA（FEAT-003 CR-001 T-012 / AC-015）：
      // 替换默认 Description 渲染位置；custom.scss 将 .list-header 内部重排为原型 .page-head
      Description: '/components/ListPageHeader#ListPageHeader',
      // 列表保存视图 chips 条（FEAT-005 T-005 / AC-003）+ 列表状态筛选 tab（FEAT-003 T-005 / AC-004；
      // T-012 移入列表卡片工具栏 beforeListTable，与搜索框同行）；SavedViewsBar 位于卡片顶部（custom.scss 网格第 2 行）
      beforeListTable: [
        '/components/SavedViewsBar#SavedViewsBar',
        '/components/StatusTabs#StatusTabs',
      ],
      // FEAT-005 T-007（AC-004）：产品标准编辑页版本历史入口（查看/查看差异/恢复）
      edit: {
        beforeDocumentControls: ['/components/VersionHistoryEntry#VersionHistoryEntry'],
      },
    },
  },
  versions: {
    drafts: true,
    maxPerDoc: 20,
  },
  access: {
    read: ({ req: { user } }) => {
      if (user) return true
      return {
        _status: {
          equals: 'published',
        },
      }
    },
    create: ({ req: { user } }) => Boolean(user),
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) => Boolean(user),
  },
  hooks: {
    beforeChange: [
      ({ data }) => {
        if (typeof data.slug === 'string') {
          data.slug = data.slug.trim().toLowerCase()
        }
        if (data._status === 'published' && !data.publishedAt) {
          data.publishedAt = new Date().toISOString()
        }
        return data
      },
    ],
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: '产品信息',
          fields: [
            {
              name: 'name',
              label: '产品名称',
              type: 'text',
              required: true,
              localized: true,
            },
            {
              name: 'slug',
              label: 'Slug',
              type: 'text',
              required: true,
              unique: true,
              index: true,
              admin: {
                description: 'URL 片段，仅小写字母、数字和连字符，例如 my-app',
              },
              validate: (value: unknown) =>
                typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
                  ? true
                  : 'slug 只能包含小写字母、数字和连字符',
            },
            {
              name: 'summary',
              label: '摘要',
              type: 'textarea',
              localized: true,
              admin: {
                rows: 3,
              },
            },
            {
              name: 'description',
              label: '详细介绍',
              type: 'richText',
              localized: true,
            },
            {
              name: 'coverUrl',
              label: '封面图 URL',
              type: 'text',
              admin: {
                description: 'COS 媒体库待接入；当前填写外部图片 URL 或留空',
              },
            },
            {
              name: 'coverAlt',
              label: '封面图替代文本',
              type: 'text',
            },
            {
              name: 'tags',
              label: '标签',
              type: 'text',
              hasMany: true,
            },
            {
              name: 'features',
              label: '核心功能',
              type: 'array',
              labels: {
                singular: '功能',
                plural: '核心功能',
              },
              fields: [
                {
                  name: 'text',
                  label: '功能描述',
                  type: 'text',
                  required: true,
                  localized: true,
                },
              ],
            },
            {
              name: 'screenshots',
              label: '产品截图',
              type: 'array',
              labels: {
                singular: '截图',
                plural: '产品截图',
              },
              admin: {
                description: '当前填写图片 URL（COS 待接）',
              },
              fields: [
                {
                  name: 'url',
                  label: '图片 URL',
                  type: 'text',
                  required: true,
                },
                {
                  name: 'alt',
                  label: '替代文本',
                  type: 'text',
                },
              ],
            },
            {
              name: 'videoUrl',
              label: '演示视频 URL',
              type: 'text',
              admin: {
                description: '外部视频/演示链接（COS 视频能力待接入）',
              },
            },
            {
              name: 'pricingRef',
              label: '价格 / 购买引用',
              type: 'text',
              admin: {
                description: '价格方案标识或购买页引用（支付模块在 M5 接入）',
              },
            },
            {
              name: 'downloadUrl',
              label: '下载链接 URL',
              type: 'text',
              admin: {
                description: '可选。配置后产品列表与详情页展示下载按钮；留空则显示「下载即将开放」。',
              },
            },
            {
              name: 'downloadLabel',
              label: '下载按钮文案',
              type: 'text',
              localized: true,
              admin: {
                description: '可选。留空默认显示「下载」。',
              },
            },
          ],
        },
        {
          // FEAT-003 T-006（AC-005）：发布相关字段独立分区（纯 admin UI 重组，无 DB 迁移）
          label: '发布',
          fields: [
            {
              name: 'publishedAt',
              label: '发布时间',
              type: 'date',
              admin: {
                date: {
                  pickerAppearance: 'dayAndTime',
                },
                description: '首次发布自动填充，可手动调整',
              },
            },
          ],
        },
        {
          label: 'SEO',
          fields: [
            {
              name: 'seo',
              label: 'SEO 设置',
              type: 'group',
              fields: [
                {
                  name: 'metaTitle',
                  label: 'SEO 标题',
                  type: 'text',
                  localized: true,
                },
                {
                  name: 'metaDescription',
                  label: 'SEO 描述',
                  type: 'textarea',
                  localized: true,
                  admin: {
                    rows: 2,
                  },
                },
                {
                  name: 'ogImage',
                  label: 'OG 图片 URL',
                  type: 'text',
                },
                {
                  name: 'noindex',
                  label: '禁止搜索引擎索引',
                  type: 'checkbox',
                  defaultValue: false,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      // 复用 Payload drafts 自动生成的 _status 字段（sanitize 时按 name 深度合并，options 等沿用基线），
      // 仅追加列表 Cell 徽标（StatusBadge）；不改字段校验/hooks/access。
      name: '_status',
      type: 'select',
      options: [],
      admin: {
        components: {
          Cell: '/components/StatusBadge#StatusBadge',
        },
      },
    },
  ],
}
