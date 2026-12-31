import { postgresAdapter } from '@payloadcms/db-postgres'
import { BlocksFeature, CodeBlock, FixedToolbarFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { renderMarkdown, SITE_NAME } from '@site/shared'
import { config as loadEnv } from 'dotenv'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { AiProviders } from './collections/AiProviders'
import { Media } from './collections/Media'
import { Posts } from './collections/Posts'
import { Products } from './collections/Products'
import { StockProviders } from './collections/StockProviders'
import { Users } from './collections/Users'
import { aiFigureEndpoints } from './endpoints/ai-figure'
import { aiMetadataEndpoints } from './endpoints/ai-metadata'
import { aiProviderEndpoints } from './endpoints/ai-providers'
import { dashboardStatsEndpoint } from './endpoints/dashboard-stats'
import { importMarkdownEndpoint } from './endpoints/import-markdown'
import { mediaToolsEndpoints } from './endpoints/media-tools'
import { stockProviderEndpoints } from './endpoints/stock-providers'
import { SiteSettings } from './globals/SiteSettings'
import { ensureAiProvidersFromEnv } from './lib/ai-providers'
import { ensureStockProvidersFromEnv } from './lib/stock-providers'
import { getCosStorageConfig } from './lib/media-config'
import { MediaPickerFeature } from './lib/media-picker-feature'
import { signPreviewToken, verifyPreviewToken } from './lib/preview-token'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// 环境变量集中在仓库根目录 .env；Next.js 自身的 env 加载不会覆盖已存在的变量。
loadEnv({ path: path.resolve(dirname, '../../..', '.env') })

const siteUrl = (process.env.SITE_URL || 'http://localhost:4321').replace(/\/$/, '')

const cosConfig = getCosStorageConfig()

const mediaStoragePlugin = cosConfig
  ? s3Storage({
      enabled: true,
      alwaysInsertFields: true,
      disableLocalStorage: true,
      collections: {
        media: {
          prefix: 'media',
          generateFileURL: ({ filename, prefix }) => {
            const segments = [prefix, filename]
              .filter((part): part is string => Boolean(part))
              .flatMap((part) => part.split('/'))
              .filter(Boolean)
              .map((part) => encodeURIComponent(part))
            return `${cosConfig.publicBaseUrl}/${segments.join('/')}`
          },
        },
      },
      bucket: cosConfig.bucket,
      config: {
        endpoint: cosConfig.endpoint,
        region: cosConfig.region,
        credentials: cosConfig.credentials,
        forcePathStyle: cosConfig.forcePathStyle,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      },
    })
  : s3Storage({
      // 本地开发未配置 COS 时关闭 S3 适配器，但仍保留统一字段，避免本地/生产 schema 漂移。
      enabled: false,
      alwaysInsertFields: true,
      collections: { media: true },
      bucket: process.env.COS_BUCKET?.trim() || 'local-media',
      config: {},
    })

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: ` | ${SITE_NAME}`,
    },
    // 后台顶栏默认头像（CR-001 T-011 / AC-012）：自定义品牌渐变圆形头像（UserAvatar），不加载 Gravatar 外链图片
    avatar: {
      Component: '/components/UserAvatar#UserAvatar',
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      // 自定义首页 Dashboard（FEAT-003 T-004 / AC-003）：替换 Payload 默认首页。
      // 注：Payload 3.93 DashboardView 会把 req 的 locale 对象（含 toString 方法，不可跨 RSC 序列化）
      // 作为 clientProps 传给自定义视图；这里用 clientProps.locale = undefined 覆盖并在发送前剔除，
      // 避免「Functions cannot be passed directly to Client Components」错误（客户端用 useConfig/i18n 即可）。
      views: {
        dashboard: {
          Component: {
            path: '/components/AdminDashboard#AdminDashboard',
            clientProps: { locale: undefined },
          },
        },
      },
      // 侧边导航顶部品牌块（CR-001 T-010 / AC-011）：渲染在 nav__wrap 之前、nav__scroll 顶部
      beforeNav: ['/components/SidebarBrand#SidebarBrand'],
      // 侧边导航「概览」分组 + 仪表盘链接（/admin 由自定义 Dashboard 渲染）
      beforeNavLinks: ['/components/DashboardNav#DashboardNav'],
      // 品牌标识：登录页 Logo 与后台顶栏图标（纯 CSS，无外部图片）
      graphics: {
        Logo: '/components/BrandLogo#BrandLogo',
        Icon: '/components/BrandLogo#BrandIcon',
      },
    },
  },
  // 后台 UI 语言策略（FEAT-003 / D-4）：英文 UI + 中文实体名 + 列表空态/分页/搜索/批量选择等关键文案中文覆盖。
  // Payload 3.93 在 initI18n 中把 config.i18n.translations[language] 与内置 en 语言包深度合并（deepMergeSimple），
  // 仅覆盖所列键，不整体切换后台 UI 语言。键名核实来源（本地 3.93 源码，2026-12-29）：
  // - @payloadcms/translations/dist/languages/en.js（general:* 键名与占位符）
  // - @payloadcms/ui/dist/views/List/index.js、elements/NoListResults、elements/PageControls、elements/PerPage、
  //   elements/ListControls、elements/SelectAll、views/List/ListSelection（实际使用的键）
  i18n: {
    translations: {
      en: {
        general: {
          noResultsFound: '未找到结果',
          noResultsDescription: '请调整筛选条件或搜索关键词后重试。',
          noResults: '未找到{{label}}',
          perPage: '每页 {{limit}} 条',
          of: '共',
          searchBy: '搜索 {{label}}',
          columns: '列',
          selectAll: '选择全部 {{count}} {{label}}',
          selectAllRows: '选择全部行',
          deselectAllRows: '取消选择全部行',
          selectedCount: '已选 {{count}} 个{{label}}',
          // CR-001 T-012（AC-014 / AC-015）：列表头部新建按钮与筛选工具栏关键文案中文化
          // - createNew / createNewLabel：默认 ListCreateNewButton（已由中文品牌 CTA 取代并隐藏）与
          //   NoListResults 空态操作按钮（`createNewLabel`）
          // - filters / filterWhere / noFiltersSet / addFilter / or / and：ListControls「筛选」按钮与 WhereBuilder 面板
          createNew: '新建',
          createNewLabel: '新建{{label}}',
          filters: '筛选',
          filterWhere: '筛选{{label}}',
          noFiltersSet: '未设置筛选条件',
          addFilter: '添加筛选条件',
          or: '或',
          and: '且',
          // FEAT-005 T-006（AC-003 批量增强 / Q-007 保留原生 PublishMany + 中文文案）：
          // - confirm / cancel：原生 ConfirmationModal 确认/取消按钮（批量发布确认弹窗由 PublishMany 传入）
          // - updatedCountSuccessfully：批量发布/取消发布成功计数 Toast（{{count}} 为受影响文档数，{{label}} 为集合复数名）
          // 键名与占位符核实来源（本地 3.93 源码，2026-12-31）：
          // @payloadcms/translations/dist/languages/en.js（general:*）、@payloadcms/ui/dist/elements/ConfirmationModal/index.js、
          // @payloadcms/ui/dist/elements/PublishMany/DrawerContent.js:111
          confirm: '确认',
          cancel: '取消',
          updatedCountSuccessfully: '已成功更新 {{count}} 个{{label}}',
        },
        // 批量发布（原生 PublishMany）中文覆盖：按钮/确认弹窗标题与正文/发布中标签
        // 核实来源（本地 3.93 源码，2026-12-31）：en.js（version:*）、
        // @payloadcms/ui/dist/elements/PublishMany/index.js:95-97（version:publish）、
        // PublishMany/DrawerContent.js:144-150（aboutToPublishSelection/confirmPublish/publishing）
        // 说明：
        // - 单条编辑页发布按钮使用 version:publishChanges，不受本处 version:publish 覆盖影响；
        // - aboutToPublishSelection 仅提供 {{label}}（集合复数名「文章」/「作品」），原生弹窗为共用静态文案，
        //   无法按集合区分，故同时写明「文章发布后前台立即生效；作品页为构建时生成，需下次构建后生效」；
        // - 原生行为保留：确认弹窗、自动跳过已发布（_status not_equals published）、
        //   未填发布时间由 beforeChange 自动补当前时间、计数 Toast/错误聚合。
        version: {
          publish: '批量发布',
          confirmPublish: '确认批量发布',
          aboutToPublishSelection:
            '即将批量发布所选的{{label}}：已发布的{{label}}会自动跳过；未填写发布时间的会自动补为当前时间。文章发布后前台立即生效；作品页为构建时生成，需下次构建后生效。',
          publishing: '发布中…',
        },
      },
    },
  },
  // 导航分组顺序 = 集合数组首次出现顺序（@payloadcms/ui groupNavItems）：
  // 内容（文章/作品）→ 素材（媒体库）→ 配置（AI 供应商/图库供应商 + 站点设置全局）→ 系统（用户管理）
  collections: [Posts, Products, Media, AiProviders, StockProviders, Users],
  globals: [SiteSettings],
  onInit: async (payload) => {
    await ensureAiProvidersFromEnv(payload)
    await ensureStockProvidersFromEnv(payload)
  },
  plugins: [mediaStoragePlugin],
  // 仅保留简体中文单语言（CR-001 T-011 / AC-013，用户确认 Q-002：移除 Locale 切换、保留中文）。
  // 说明：各集合已有 localized 字段配置与数据库结构保持不变、不新增迁移；Payload 3.93 在
  // sanitizeConfig 中按 locales 生成 localeCodes，请求未包含的 locale（如 ?locale=en）在
  // fallback:true 时回落 defaultLocale（zh），/api/posts、/api/preview 等接口行为不变。
  // Payload 只要存在 localization 就仍会渲染顶栏 Localizer，已在 custom.scss 中隐藏其 UI 入口。
  localization: {
    locales: [{ label: '简体中文', code: 'zh' }],
    defaultLocale: 'zh',
    fallback: true,
  },
  cors: (process.env.CORS_ORIGINS || 'http://localhost:4321')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // 后台文章保存默认用 multipart/form-data 提交 `_payload` 字段；
  // Payload/busboy 默认 fieldSize 仅 1MB，长 Markdown 或内嵌图片会被 413 拒绝。
  bodyParser: {
    limits: {
      fieldSize: 20 * 1024 * 1024,
      fields: 50,
      fileSize: 20 * 1024 * 1024,
      files: 10,
    },
  },
  endpoints: [
    dashboardStatsEndpoint,
    ...mediaToolsEndpoints,
    importMarkdownEndpoint,
    ...aiMetadataEndpoints,
    ...aiFigureEndpoints,
    ...aiProviderEndpoints,
    ...stockProviderEndpoints,
    {
      path: '/health',
      method: 'get',
      handler: () =>
        Response.json({
          ok: true,
          service: 'cms',
        }),
    },
    {
      // 后台 Markdown 编辑器预览：仅登录管理员可用，返回服务端清洗后的 HTML
      path: '/markdown-preview',
      method: 'post',
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }
        let body: { markdown?: unknown }
        try {
          if (typeof req.json !== 'function') {
            return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
          }
          body = (await req.json()) as { markdown?: unknown }
        } catch {
          return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
        }
        const markdown = typeof body?.markdown === 'string' ? body.markdown : ''
        if (markdown.length > 200_000) {
          return Response.json({ error: 'Markdown content too large' }, { status: 413 })
        }
        return Response.json(
          { html: renderMarkdown(markdown) },
          { headers: { 'Cache-Control': 'no-store' } },
        )
      },
    },
    {
      // 仅后台已登录用户可获取草稿预览令牌
      path: '/preview-token',
      method: 'get',
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 })
        }
        const slug = (req.searchParams?.get('slug') || '').trim()
        if (!slug) {
          return Response.json({ error: 'Missing slug' }, { status: 400 })
        }
        const result = await req.payload.find({
          collection: 'posts',
          where: { slug: { equals: slug } },
          draft: true,
          limit: 1,
          depth: 0,
          overrideAccess: true,
          locale: 'zh',
        })
        const post = result.docs[0]
        if (!post) {
          return Response.json({ error: 'Post not found' }, { status: 404 })
        }
        const token = signPreviewToken({
          postId: post.id,
          slug: typeof post.slug === 'string' ? post.slug : slug,
        })
        return Response.json(
          {
            token,
            expiresIn: 3600,
            previewUrl: `${siteUrl}/blog/preview/${encodeURIComponent(slug)}?token=${encodeURIComponent(token)}`,
          },
          { headers: { 'Cache-Control': 'no-store' } },
        )
      },
    },
    {
      // 凭有效预览令牌读取草稿/已发布内容（含最新 draft 版本）
      path: '/preview',
      method: 'get',
      handler: async (req) => {
        const token = req.searchParams?.get('token') || ''
        if (!token) {
          return Response.json({ error: 'Missing preview token' }, { status: 401 })
        }
        const tokenPayload = verifyPreviewToken(token)
        if (!tokenPayload) {
          return Response.json({ error: 'Invalid or expired preview token' }, { status: 403 })
        }
        try {
          const post = await req.payload.findByID({
            collection: 'posts',
            id: tokenPayload.postId,
            draft: true,
            depth: 1,
            overrideAccess: true,
            locale: 'zh',
          })
          if (!post || post.slug !== tokenPayload.slug) {
            return Response.json({ error: 'Post not found' }, { status: 404 })
          }
          return Response.json(
            { post },
            {
              headers: {
                'Cache-Control': 'no-store',
                'X-Robots-Tag': 'noindex, nofollow',
              },
            },
          )
        } catch {
          return Response.json({ error: 'Post not found' }, { status: 404 })
        }
      },
    },
  ],
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      // 使用沉浸写作自定义紧凑工具栏与浮动工具条，移除 Payload 默认浮动工具栏
      ...defaultFeatures.filter((feature) => (feature as { key?: string })?.key !== 'toolbarInline'),
      FixedToolbarFeature(),
      MediaPickerFeature(),
      BlocksFeature({
        blocks: [CodeBlock()],
      }),
    ],
  }),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
    push: process.env.NODE_ENV !== 'production',
  }),
  sharp,
})
