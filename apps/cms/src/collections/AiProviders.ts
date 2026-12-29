import { APIError, type CollectionBeforeChangeHook, type CollectionConfig } from 'payload'

import { encryptSecret, getSecretLast4 } from '../lib/ai-provider-crypto'
import {
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_IMAGE_SIZE,
  defaultBaseUrlForType,
  normalizeBaseUrl,
  normalizeCapabilities,
  normalizeImageQuality,
  normalizeImageSize,
  normalizeProviderType,
  type AiProviderRecord,
} from '../lib/ai-providers'

const preserveKey: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  req,
  operation,
}) => {
  const next = { ...(data as Record<string, unknown>) }
  const original = originalDoc as unknown as AiProviderRecord | undefined
  const context = (req.context || {}) as Record<string, unknown>

  const rawType = next.type ?? original?.type
  const type = normalizeProviderType(rawType)
  const name = String(next.name ?? original?.name ?? '').trim()
  if (!name) {
    throw new APIError('请填写供应商名称', 400)
  }

  const baseUrl = normalizeBaseUrl(
    type,
    String(next.baseUrl ?? original?.baseUrl ?? '').trim() || defaultBaseUrlForType(type),
  )
  const model = String(next.model ?? original?.model ?? '').trim()
  const rawCapabilities = next.capabilities ?? original?.capabilities
  const capabilities = normalizeCapabilities(rawCapabilities)
  if (capabilities.length === 0) {
    throw new APIError('请至少选择一项能力（text / figure / image）', 400)
  }
  if (type === 'openai-images' && (capabilities.includes('text') || capabilities.includes('figure'))) {
    throw new APIError('openai-images 类型仅支持生图（image）能力', 400)
  }
  if (capabilities.includes('image') && type !== 'openai-images') {
    throw new APIError('生图（image）能力目前仅支持 openai-images 类型', 400)
  }
  const enabled = next.enabled === undefined ? original?.enabled !== false : Boolean(next.enabled)
  const defaultText =
    next.defaultText === undefined ? Boolean(original?.defaultText) : Boolean(next.defaultText)
  const defaultFigure =
    next.defaultFigure === undefined ? Boolean(original?.defaultFigure) : Boolean(next.defaultFigure)
  const defaultImage =
    next.defaultImage === undefined ? Boolean(original?.defaultImage) : Boolean(next.defaultImage)
  const imageSize = normalizeImageSize(next.imageSize ?? original?.imageSize ?? DEFAULT_IMAGE_SIZE)
  const imageQuality = normalizeImageQuality(
    next.imageQuality ?? original?.imageQuality ?? DEFAULT_IMAGE_QUALITY,
  )
  const sortOrder = (() => {
    const value = next.sortOrder ?? original?.sortOrder ?? 0
    const num = Number(value)
    return Number.isFinite(num) ? num : 0
  })()

  // API Key：明文只接收一次，加密保存后立即从提交数据中删除，绝不落库明文
  const inputKey = typeof next.apiKeyInput === 'string' ? next.apiKeyInput.trim() : ''
  let apiKeyEncrypted = ''
  let apiKeyLast4 = ''
  if (inputKey) {
    apiKeyEncrypted = encryptSecret(inputKey)
    apiKeyLast4 = getSecretLast4(inputKey)
  } else if (
    typeof next.apiKeyEncrypted === 'string' &&
    next.apiKeyEncrypted &&
    (!original || original.id === undefined)
  ) {
    // 允许初始化脚本直接写入密文
    apiKeyEncrypted = next.apiKeyEncrypted
    apiKeyLast4 =
      typeof next.apiKeyLast4 === 'string' && next.apiKeyLast4
        ? next.apiKeyLast4
        : ''
  } else if (original?.apiKeyEncrypted) {
    apiKeyEncrypted = original.apiKeyEncrypted
    apiKeyLast4 = original.apiKeyLast4 || ''
  }
  delete next.apiKeyInput

  if (enabled) {
    if (!baseUrl) throw new APIError('请填写 Base URL', 400)
    if ((type === 'openai-compatible' || type === 'openai-images') && !model) {
      throw new APIError('请填写模型名称', 400)
    }
    // 本地 Ollama 等 OpenAI 兼容服务可能无需 API Key；Napkin 必须有 Key
    if (type === 'napkin' && !apiKeyEncrypted) {
      throw new APIError('Napkin 供应商需要填写 API Key', 400)
    }
  }
  if (defaultText && !capabilities.includes('text')) {
    throw new APIError('设为默认文本供应商前，请勾选 text 能力', 400)
  }
  if (defaultFigure && !capabilities.includes('figure')) {
    throw new APIError('设为默认配图供应商前，请勾选 figure 能力', 400)
  }
  if (defaultImage && !capabilities.includes('image')) {
    throw new APIError('设为默认生图供应商前，请勾选 image 能力', 400)
  }
  if (defaultText && !enabled) throw new APIError('默认文本供应商必须启用', 400)
  if (defaultFigure && !enabled) throw new APIError('默认配图供应商必须启用', 400)
  if (defaultImage && !enabled) throw new APIError('默认生图供应商必须启用', 400)

  next.name = name
  next.type = type
  next.baseUrl = baseUrl
  next.model = model
  next.capabilities = capabilities
  next.enabled = enabled
  next.defaultText = defaultText
  next.defaultFigure = defaultFigure
  next.defaultImage = defaultImage
  next.imageSize = imageSize
  next.imageQuality = imageQuality
  next.sortOrder = sortOrder
  next.apiKeyEncrypted = apiKeyEncrypted
  next.apiKeyLast4 = apiKeyLast4

  // 同一能力只能有一个默认：保存新默认时自动取消其他记录的默认标记
  if (!context.skipProviderDefaultSync) {
    const currentId = operation === 'update' ? original?.id : undefined
    const clearOthers = async (field: 'defaultText' | 'defaultFigure' | 'defaultImage') => {
      const found = await req.payload.find({
        collection: 'ai-providers' as never,
        where: { [field]: { equals: true } } as never,
        limit: 100,
        depth: 0,
        pagination: false,
        overrideAccess: true,
      })
      const docs = Array.isArray(found?.docs) ? (found.docs as unknown as AiProviderRecord[]) : []
      for (const doc of docs) {
        if (currentId !== undefined && String(doc.id) === String(currentId)) continue
        await req.payload.update({
          collection: 'ai-providers' as never,
          id: doc.id,
          data: { [field]: false } as never,
          overrideAccess: true,
          context: { skipProviderDefaultSync: true },
        })
      }
    }
    if (defaultText) await clearOthers('defaultText')
    if (defaultFigure) await clearOthers('defaultFigure')
    if (defaultImage) await clearOthers('defaultImage')
  }

  return next
}

export const AiProviders: CollectionConfig = {
  slug: 'ai-providers',
  labels: {
    singular: 'AI 供应商',
    plural: 'AI 供应商',
  },
  disableBulkEdit: true,
  disableBulkDelete: true,
  admin: {
    group: '配置',
    components: {
      views: {
        list: {
          Component: '/components/ProviderListView#ProviderListView',
        },
      },
      edit: {
        SaveButton: '/components/ProviderSaveButton#ProviderSaveButton',
      },
    },
    useAsTitle: 'name',
    defaultColumns: [
      'name',
      'type',
      'model',
      'capabilities',
      'enabled',
      'defaultText',
      'defaultFigure',
      'defaultImage',
      'apiKeyLast4',
      'sortOrder',
    ],
    description:
      '统一管理 AI 文本、配图与生图供应商。API Key 使用 AES-256-GCM 加密保存，列表与接口只返回后 4 位掩码；同一能力只允许一个默认供应商。',
  },
  access: {
    read: ({ req: { user } }) => Boolean(user),
    create: ({ req: { user } }) => Boolean(user),
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) => Boolean(user),
  },
  hooks: {
    beforeChange: [preserveKey],
  },
  fields: [
    {
      name: 'name',
      label: '名称',
      type: 'text',
      required: true,
      admin: {
        description: '例如：DeepSeek、通义千问、豆包、OpenAI、OpenRouter、本地 Ollama、Napkin AI',
      },
    },
    {
      name: 'type',
      label: '类型',
      type: 'select',
      required: true,
      defaultValue: 'openai-compatible',
      options: [
        { label: 'OpenAI 兼容（通义 / 豆包 / OpenAI / OpenRouter / Ollama 等）', value: 'openai-compatible' },
        { label: 'OpenAI 兼容生图（/v1/images/generations）', value: 'openai-images' },
        { label: 'Napkin AI（仅配图）', value: 'napkin' },
        { label: 'Anthropic（适配接口预留）', value: 'anthropic' },
      ],
    },
    {
      name: 'baseUrl',
      label: 'Base URL',
      type: 'text',
      admin: {
        description:
          'OpenAI 兼容示例：https://api.deepseek.com/v1、https://dashscope.aliyuncs.com/compatible-mode/v1、http://127.0.0.1:11434/v1；生图留空默认 https://api.openai.com/v1；Napkin 留空默认 https://api.napkin.ai',
      },
    },
    {
      name: 'model',
      label: '模型',
      type: 'text',
      admin: {
        description: '例如 deepseek-chat、qwen-plus、gpt-4o-mini、llama3.1；生图可填 gpt-image-1 / dall-e-3；Napkin 可填 napkin-v1',
      },
    },
    {
      name: 'apiKeyInput',
      label: 'API Key',
      type: 'text',
      hooks: {
        // 永不回显已保存的 Key：读取时始终返回空字符串，仅用于写入新 Key
        afterRead: [() => ''],
      },
      admin: {
        description: '仅用于写入新 Key：保存后立即加密，接口与页面均不会回显；留空表示保持原 Key 不变。',
        components: {
          Field: '/components/AiProviderKeyField#AiProviderKeyField',
        },
      },
    },
    {
      name: 'apiKeyEncrypted',
      label: 'API Key 密文',
      type: 'text',
      access: {
        read: () => false,
      },
      admin: {
        hidden: true,
      },
    },
    {
      name: 'apiKeyLast4',
      label: 'API Key（掩码）',
      type: 'text',
      admin: {
        readOnly: true,
        components: {
          Cell: '/components/AiProviderKeyCell#AiProviderKeyCell',
        },
      },
    },
    {
      name: 'capabilities',
      label: '能力',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: ['text', 'figure'],
      options: [
        { label: '文本（text）', value: 'text' },
        { label: '配图（figure）', value: 'figure' },
        { label: '生图（image）', value: 'image' },
      ],
    },
    {
      name: 'enabled',
      label: '启用',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'defaultText',
      label: '默认文本',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: '同一时间只能有一个默认文本供应商',
      },
    },
    {
      name: 'defaultFigure',
      label: '默认配图',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: '同一时间只能有一个默认配图供应商',
      },
    },
    {
      name: 'defaultImage',
      label: '默认生图',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: '同一时间只能有一个默认生图供应商',
      },
    },
    {
      name: 'imageSize',
      label: '默认生图尺寸',
      type: 'select',
      defaultValue: DEFAULT_IMAGE_SIZE,
      options: [
        { label: '1024×1024（方形）', value: '1024x1024' },
        { label: '1536×1024（横向）', value: '1536x1024' },
        { label: '1024×1536（竖向）', value: '1024x1536' },
        { label: '1792×1024（横向，DALL·E 3）', value: '1792x1024' },
        { label: '1024×1792（竖向，DALL·E 3）', value: '1024x1792' },
        { label: 'auto（由模型决定）', value: 'auto' },
      ],
      admin: {
        description: '仅对生图（image）能力生效，调用 /v1/images/generations 时作为 size 参数。',
      },
    },
    {
      name: 'imageQuality',
      label: '默认生图质量',
      type: 'select',
      defaultValue: DEFAULT_IMAGE_QUALITY,
      options: [
        { label: 'auto（默认）', value: 'auto' },
        { label: 'standard', value: 'standard' },
        { label: 'hd', value: 'hd' },
        { label: 'low', value: 'low' },
        { label: 'medium', value: 'medium' },
        { label: 'high', value: 'high' },
      ],
      admin: {
        description: '仅对生图（image）能力生效；选择 auto 时不发送 quality 参数，由厂商默认决定。',
      },
    },
    {
      name: 'sortOrder',
      label: '排序',
      type: 'number',
      defaultValue: 0,
      admin: {
        description: '数字越小越靠前',
      },
    },
  ],
}
