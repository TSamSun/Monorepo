import type { CollectionConfig } from 'payload'

/**
 * 作品集合（FEAT-006 T-001 / AC-001、AC-003 后台部分；集合 slug 仍为 `products`，沿用 products 改造——Q-001）。
 * - 前台以「作品」口径呈现：`linkUrl`（作品链接，必填，仅 http/https 合法 URL）为「访问作品」外链来源，
 *   `sortOrder`（排序，数字、可空，值小者优先）控制 /works 排序
 * - 旧产品字段（features / screenshots / videoUrl / pricingRef / downloadUrl / downloadLabel）保留不删，
 *   仅兼容历史数据，前台作品页不消费
 * - 字段覆盖 name / slug / summary / linkUrl / sortOrder / description / features / screenshots / videoUrl / pricingRef
 * - 标题、摘要、正文、功能项标记 localized，为 M3 多语言预留
 * - screenshots 与封面当前使用 URL，COS 媒体库接入后再替换为 media 关系
 * - 作品页按方案在 Astro 构建时静态生成，不要求秒级可见
 */

/** FEAT-006 T-001（AC-001）：作品链接必填与协议校验文案（details §2.2 / 原型 §6.2） */
export const WORK_LINK_URL_REQUIRED = '作品链接为必填：前台「访问作品」按钮直接使用该地址。'
export const WORK_LINK_URL_INVALID =
  '作品链接需以 http:// 或 https:// 开头，且为合法 URL（不允许 ftp、javascript 等协议）'

/**
 * 作品链接校验：必填 + 仅接受 http/https 合法 URL（允许子域名与外部链接，如 http://localhost:3000）。
 * 注意：Payload 自定义 `validate` 会替换该字段默认校验（含 `required`），因此空值在此返回必填文案。
 */
export function validateWorkLinkUrl(value: unknown): true | string {
  if (typeof value !== 'string' || value.trim() === '') return WORK_LINK_URL_REQUIRED
  const raw = value.trim()
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return WORK_LINK_URL_INVALID
    if (!parsed.hostname) return WORK_LINK_URL_INVALID
    return true
  } catch {
    return WORK_LINK_URL_INVALID
  }
}

export const Products: CollectionConfig = {
  slug: 'products',
  labels: {
    singular: '作品',
    plural: '作品',
  },
  // FEAT-005 T-005（AC-003）：启用 Payload 原生 query presets（注入隐藏集合 payload-query-presets，需迁移），
  // 前端由自定义 SavedViewsBar chips 条消费（原生 QueryPresetBar 由 custom.scss 隐藏）。
  enableQueryPresets: true,
  admin: {
    group: '内容',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', '_status', 'publishedAt', 'updatedAt'],
    description: '作品信息；作品页在构建时静态生成。',
    components: {
      // 列表头部说明 + 品牌主色中文「新建作品」CTA（FEAT-003 CR-001 T-012 / AC-015；FEAT-006 T-001 改作品文案）：
      // 替换默认 Description 渲染位置；custom.scss 将 .list-header 内部重排为原型 .page-head
      Description: '/components/ListPageHeader#ListPageHeader',
      // 列表保存视图 chips 条（FEAT-005 T-005 / AC-003）+ 列表状态筛选 tab（FEAT-003 T-005 / AC-004；
      // T-012 移入列表卡片工具栏 beforeListTable，与搜索框同行）；SavedViewsBar 位于卡片顶部（custom.scss 网格第 2 行）
      beforeListTable: [
        '/components/SavedViewsBar#SavedViewsBar',
        '/components/StatusTabs#StatusTabs',
      ],
      // FEAT-005 T-007（AC-004）：作品标准编辑页版本历史入口（查看/查看差异/恢复）；
      // FEAT-005 T-008（AC-004）：未保存离开拦截守卫（站内锚点点击 + beforeunload + 三操作弹窗），与既有入口共存
      edit: {
        beforeDocumentControls: [
          '/components/VersionHistoryEntry#VersionHistoryEntry',
          '/components/UnsavedLeaveGuard#UnsavedLeaveGuard',
        ],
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
          label: '作品信息',
          fields: [
            {
              name: 'name',
              label: '作品名称',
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
              // FEAT-006 T-001（AC-001）：作品链接（必填，仅 http/https 合法 URL；非 localized）
              name: 'linkUrl',
              label: '作品链接',
              type: 'text',
              required: true,
              admin: {
                description:
                  '必填。前台『访问作品』直接使用该地址；允许子域名与外部链接，仅 http/https。',
              },
              validate: validateWorkLinkUrl,
            },
            {
              // FEAT-006 T-001（AC-001）：排序（数字、可空、无默认值；值小者优先）
              name: 'sortOrder',
              label: '排序',
              type: 'number',
              admin: {
                description: '值小者优先；留空按发布时间倒序（排在有排序值的作品之后）。',
              },
            },
            {
              name: 'description',
              label: '详细介绍',
              type: 'richText',
              localized: true,
              admin: {
                description: '旧字段（保留）：前台作品页不消费。',
              },
            },
            {
              name: 'coverUrl',
              label: '封面图 URL',
              type: 'text',
              admin: {
                description:
                  'COS 媒体库待接入；当前填写外部图片 URL 或留空（作品卡封面，留空用占位画）',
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
              admin: {
                description: '旧字段（保留）：前台作品页不消费。',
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
              label: '作品截图',
              type: 'array',
              labels: {
                singular: '截图',
                plural: '作品截图',
              },
              admin: {
                description: '旧字段（保留）：前台作品页不消费。当前填写图片 URL（COS 待接）',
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
                description: '旧字段（保留）：前台作品页不消费。外部视频/演示链接（COS 视频能力待接入）',
              },
            },
            {
              name: 'pricingRef',
              label: '价格 / 购买引用',
              type: 'text',
              admin: {
                description: '旧字段（保留）：前台作品页不消费。价格方案标识或购买页引用（支付模块在 M5 接入）',
              },
            },
            {
              name: 'downloadUrl',
              label: '下载链接 URL',
              type: 'text',
              admin: {
                description:
                  '旧字段（保留）：前台作品页不消费。历史下载链接（现有记录的作品链接已由迁移从该字段回填）。',
              },
            },
            {
              name: 'downloadLabel',
              label: '下载按钮文案',
              type: 'text',
              localized: true,
              admin: {
                description: '旧字段（保留）：前台作品页不消费。留空默认显示「下载」。',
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
