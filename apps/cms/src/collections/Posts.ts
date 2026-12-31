import type { CollectionConfig } from 'payload'

import { hasLexicalContent, normalizePostFormat, validatePostContent } from '../lib/post-save'
import { signPreviewToken } from '../lib/preview-token'

const siteUrl = (process.env.SITE_URL || 'http://localhost:4321').replace(/\/$/, '')

/**
 * 文章集合。
 * - 启用 Payload drafts（_status: draft / published）与版本历史
 * - 正文使用 Lexical richText；标题/摘要/正文/SEO 字段标记 localized，为 M3 多语言预留
 * - 封面当前使用 URL 字段，COS 媒体库接入后再替换为 media 关系
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: {
    singular: '文章',
    plural: '文章',
  },
  // FEAT-005 T-005（AC-003）：启用 Payload 原生 query presets（注入隐藏集合 payload-query-presets，需迁移），
  // 前端由自定义 SavedViewsBar chips 条消费（原生 QueryPresetBar 由 custom.scss 隐藏）。
  enableQueryPresets: true,
  admin: {
    group: '内容',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', '_status', 'publishedAt', 'updatedAt'],
    description: '文章支持草稿与发布；发布后无需重建，前台 SSR 页面立即生效。',
    components: {
      // 列表头部说明 + 品牌主色中文「新建文章」CTA（FEAT-003 CR-001 T-012 / AC-015）：
      // 替换默认 Description 渲染位置；custom.scss 将 .list-header 内部重排为原型 .page-head
      Description: '/components/ListPageHeader#ListPageHeader',
      // 列表保存视图 chips 条（FEAT-005 T-005 / AC-003）+ 列表状态筛选 tab（FEAT-003 T-005 / AC-004；
      // T-012 移入列表卡片工具栏 beforeListTable，与搜索框同行）；SavedViewsBar 位于卡片顶部（custom.scss 网格第 2 行）
      beforeListTable: [
        '/components/SavedViewsBar#SavedViewsBar',
        '/components/StatusTabs#StatusTabs',
      ],
      edit: {
        // FEAT-005 T-007（AC-004）：版本历史入口。文章编辑页默认进入沉浸写作覆盖层（底层表单隐藏），
        // 入口同时挂载在 ImmersiveWriting topbar（entrySource="immersive"）确保可见可操作；
        // 此处注册保留标准编辑页槽位（与 ImmersiveWritingLauncher 共存）。
        // FEAT-005 T-008（AC-004）：未保存离开拦截守卫（站内锚点点击 + beforeunload + 三操作弹窗），
        // 与沉浸写作 topbar 返回/版本恢复 reload 共用；标准表单槽位保留，不覆盖既有组件。
        beforeDocumentControls: [
          '/components/ImmersiveWriting#ImmersiveWritingLauncher',
          '/components/VersionHistoryEntry#VersionHistoryEntry',
          '/components/UnsavedLeaveGuard#UnsavedLeaveGuard',
        ],
      },
    },
    preview: async (doc, { req }) => {
      // 预览令牌只在已登录后台会话中签发，未登录时返回 null（不显示可用预览链接）
      if (!req.user) return null
      const slug = typeof doc.slug === 'string' ? doc.slug.trim() : ''
      const postId = doc.id
      if (!slug || (typeof postId !== 'number' && typeof postId !== 'string')) return null
      try {
        const token = signPreviewToken({ postId, slug })
        return `${siteUrl}/blog/preview/${encodeURIComponent(slug)}?token=${encodeURIComponent(token)}`
      } catch {
        return null
      }
    },
  },
  versions: {
    drafts: true,
    maxPerDoc: 20,
  },
  access: {
    // 未登录用户只能读取已发布文章；草稿仅后台登录用户或带有效预览令牌的预览接口可见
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
          label: '内容',
          fields: [
            {
              name: 'title',
              label: '标题',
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
                description: 'URL 片段，仅小写字母、数字和连字符，例如 hello-world',
              },
              validate: (value: unknown) =>
                typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
                  ? true
                  : 'slug 只能包含小写字母、数字和连字符',
            },
            {
              name: 'excerpt',
              label: '摘要',
              type: 'textarea',
              localized: true,
              admin: {
                rows: 3,
                description: '列表与 SEO 默认描述使用；留空时回退到正文摘要或标题',
              },
            },
            {
              name: 'contentFormat',
              label: '正文格式',
              type: 'select',
              required: true,
              defaultValue: 'lexical',
              options: [
                {
                  label: 'Lexical 富文本',
                  value: 'lexical',
                },
                {
                  label: 'Markdown',
                  value: 'markdown',
                },
              ],
              admin: {
                description:
                  '默认 Lexical。切换格式只改变预览/前台渲染来源，不会自动转换或删除另一字段的内容。',
              },
            },
            {
              type: 'ui',
              name: 'contentFormatNotice',
              admin: {
                components: {
                  Field: '/components/ContentFormatNotice#ContentFormatNotice',
                },
              },
            },
            {
              name: 'content',
              label: '正文（Lexical，仅 lexical 生效）',
              type: 'richText',
              localized: true,
              validate: (value, { siblingData }) => {
                const sibling = siblingData as { contentFormat?: unknown } | undefined
                if (normalizePostFormat(sibling?.contentFormat) !== 'lexical') return true
                if (hasLexicalContent(value)) return true
                return (
                  validatePostContent({ contentFormat: 'lexical', content: value })[0] ||
                  'Lexical 正文（content）不能为空'
                )
              },
              admin: {
                description: '仅当正文格式为 Lexical 富文本时生效；切换为 Markdown 后此字段保留但不渲染。',
              },
            },
            {
              name: 'contentMarkdown',
              label: 'Markdown 正文（仅 markdown 生效）',
              type: 'textarea',
              localized: true,
              validate: (value, { siblingData }) => {
                const sibling = siblingData as { contentFormat?: unknown } | undefined
                if (normalizePostFormat(sibling?.contentFormat) !== 'markdown') return true
                if (typeof value === 'string' && value.trim().length > 0) return true
                return (
                  validatePostContent({ contentFormat: 'markdown', contentMarkdown: value })[0] ||
                  'Markdown 正文（contentMarkdown）不能为空'
                )
              },
              admin: {
                rows: 24,
                description:
                  '仅当正文格式为 Markdown 时生效。支持标题、列表、引用、代码块、链接、图片等；保存/预览/前台渲染时由服务端清洗 HTML。',
                components: {
                  Field: '/components/MarkdownEditor#MarkdownEditor',
                },
              },
            },
            {
              name: 'coverUrl',
              label: '封面图 URL',
              type: 'text',
              admin: {
                description: 'COS 媒体库待接入；当前填写外部图片 URL，留空时前台使用占位样式',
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
              admin: {
                description: '输入后按回车添加标签',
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
                  admin: {
                    description: '留空时使用文章标题',
                  },
                },
                {
                  name: 'metaDescription',
                  label: 'SEO 描述',
                  type: 'textarea',
                  localized: true,
                  admin: {
                    rows: 2,
                    description: '留空时使用摘要',
                  },
                },
                {
                  name: 'ogImage',
                  label: 'OG 图片 URL',
                  type: 'text',
                  admin: {
                    description: '社交分享图 URL（COS 待接）；留空时回退到封面图',
                  },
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
