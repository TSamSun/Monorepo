import crypto from 'node:crypto'
import path from 'node:path'
import type { CollectionConfig } from 'payload'

import { validateRasterImage, ImageValidationError } from '../lib/image-validation'
import {
  ALLOWED_IMAGE_MIME_TYPES,
  assertMediaStorageReady,
  isCosConfigured,
  isProductionRuntime,
} from '../lib/media-config'

interface IncomingUploadFile {
  data?: Buffer
  mimetype?: string
  type?: string
  name?: string
  size?: number
  tempFilePath?: string
}

async function readUploadBuffer(file: IncomingUploadFile & { arrayBuffer?: () => Promise<ArrayBuffer> }): Promise<Buffer> {
  if (Buffer.isBuffer(file.data)) return file.data
  if (typeof file.arrayBuffer === 'function') {
    return Buffer.from(await file.arrayBuffer())
  }
  throw new ImageValidationError('无法读取上传文件内容')
}

/**
 * 媒体库（图片素材）。
 * - 生产环境强制走腾讯云 COS（S3 兼容），禁止写服务器本地磁盘
 * - 本地开发未配置 COS 时回退到 apps/cms/media 本地目录
 * - 所有管理操作仅管理员可用；上传文件名随机化并校验 MIME / 大小 / 尺寸
 */
export const Media: CollectionConfig = {
  slug: 'media',
  labels: {
    singular: '媒体',
    plural: '媒体库',
  },
  admin: {
    group: '素材',
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'alt', 'source', 'credit', 'width', 'height', 'updatedAt'],
    // FEAT-005 T-001：媒体库工作台搜索覆盖文件名 / alt / 署名（Payload 列表 search 参数按这些字段 like 查询）
    // FEAT-005 T-002：补充 originalName（卡片/列表主标题显示的原始文件名），使「搜索文件名」可命中可见名称
    listSearchableFields: ['filename', 'originalName', 'alt', 'credit'],
    description:
      '文章配图与素材。生产环境文件保存在腾讯云 COS；支持后台上传、图库导入与 AI 生图，并可在媒体库中编辑元数据。',
    components: {
      views: {
        // FEAT-005 T-001（AC-001 主视图）：自定义媒体库工作台列表视图（网格/列表切换、来源与缺 alt 筛选、治理条）
        list: {
          Component: '/components/MediaWorkbenchView#MediaWorkbenchView',
        },
      },
    },
  },
  access: {
    // 媒体文件作为已发布文章的公开资源允许读取（生产由 COS 公有读提供）；
    // 所有素材管理接口（上传/删除/图库/AI/SVG）与集合写操作均要求管理员登录。
    read: () => true,
    create: ({ req: { user } }) => Boolean(user),
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) => Boolean(user),
  },
  upload: {
    staticDir: path.resolve(process.cwd(), 'media'),
    mimeTypes: [...ALLOWED_IMAGE_MIME_TYPES],
    disableLocalStorage: isProductionRuntime() && !isCosConfigured(),
    pasteURL: false,
    crop: false,
    focalPoint: false,
    filesRequiredOnCreate: true,
    bulkUpload: false,
  },
  hooks: {
    beforeOperation: [
      async ({ operation, req }) => {
        if (operation !== 'create' && operation !== 'update') return
        if (!req.file) return

        assertMediaStorageReady()

        const file = req.file as unknown as IncomingUploadFile & {
          arrayBuffer?: () => Promise<ArrayBuffer>
        }
        const buffer = await readUploadBuffer(file)
        const validated = await validateRasterImage({
          buffer,
          declaredMime: file.mimetype || file.type,
          declaredName: file.name,
        })

        const randomName = `${crypto.randomBytes(16).toString('hex')}.${validated.extension}`
        req.file = {
          ...(file as unknown as Record<string, unknown>),
          data: validated.buffer,
          mimetype: validated.mimeType,
          name: randomName,
          size: validated.size,
        } as unknown as typeof req.file
      },
    ],
  },
  fields: [
    {
      name: 'alt',
      label: '替代文本（alt）',
      type: 'text',
      admin: {
        description: '用于无障碍与 SEO；插入文章时会一并保留。',
      },
    },
    {
      name: 'caption',
      label: '图片说明（caption）',
      type: 'textarea',
      admin: {
        rows: 2,
        description: '显示在图片下方；可留空。',
      },
    },
    {
      name: 'credit',
      label: '来源署名（credit）',
      type: 'text',
      admin: {
        description: '例如摄影师 / 平台名称或「图源：...」，插入文章时会保留。',
      },
    },
    {
      name: 'source',
      label: '来源类型',
      type: 'select',
      required: true,
      defaultValue: 'upload',
      options: [
        { label: '本地上传', value: 'upload' },
        { label: 'Pexels 图库', value: 'pexels' },
        { label: 'Unsplash 图库', value: 'unsplash' },
        { label: 'Pixabay 图库', value: 'pixabay' },
        { label: 'AI 生图', value: 'ai' },
        { label: 'SVG 图片（历史）', value: 'svg' },
      ],
    },
    {
      name: 'sourceUrl',
      label: '来源页面链接',
      type: 'text',
      admin: {
        description: '图库原图页面或素材来源链接。',
      },
    },
    {
      name: 'author',
      label: '作者',
      type: 'text',
    },
    {
      name: 'authorUsername',
      label: '作者用户名',
      type: 'text',
      admin: {
        description: '图库作者用户名（例如 Unsplash username），用于署名与溯源。',
      },
    },
    {
      name: 'authorUrl',
      label: '作者主页链接',
      type: 'text',
    },
    {
      name: 'license',
      label: '许可信息',
      type: 'text',
      admin: {
        description: '例如 Pexels License / Unsplash License / Mock 演示用途。',
      },
    },
    {
      name: 'providerId',
      label: '图库 / Provider ID',
      type: 'text',
      admin: {
        hidden: true,
      },
    },
    {
      name: 'originalName',
      label: '原始文件名',
      type: 'text',
      admin: {
        readOnly: true,
      },
    },
  ],
}
