import { APIError, type CollectionBeforeChangeHook, type CollectionConfig } from 'payload'

import { encryptSecret, getSecretLast4 } from '../lib/ai-provider-crypto'
import { isStockProvider, type StockProviderRecord } from '../lib/stock-providers'

const preserveKey: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  req,
  operation,
}) => {
  const next = { ...(data as Record<string, unknown>) }
  const original = originalDoc as unknown as StockProviderRecord | undefined
  const context = (req.context || {}) as Record<string, unknown>

  const provider = next.provider ?? original?.provider
  if (!isStockProvider(provider)) {
    throw new APIError('请选择图库供应商（Pexels / Unsplash / Pixabay）', 400)
  }
  const name = String(next.name ?? original?.name ?? '').trim()
  if (!name) {
    throw new APIError('请填写图库供应商名称', 400)
  }

  const enabled = next.enabled === undefined ? original?.enabled !== false : Boolean(next.enabled)
  const isDefault =
    next.isDefault === undefined ? Boolean(original?.isDefault) : Boolean(next.isDefault)
  const sortOrder = (() => {
    const value = next.sortOrder ?? original?.sortOrder ?? 0
    const num = Number(value)
    return Number.isFinite(num) ? num : 0
  })()

  // API Key：明文只接收一次，AES-256-GCM 加密保存后立即从提交数据中删除；留空保留原值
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
    apiKeyEncrypted = next.apiKeyEncrypted
    apiKeyLast4 =
      typeof next.apiKeyLast4 === 'string' && next.apiKeyLast4 ? next.apiKeyLast4 : ''
  } else if (original?.apiKeyEncrypted) {
    apiKeyEncrypted = original.apiKeyEncrypted
    apiKeyLast4 = original.apiKeyLast4 || ''
  }
  delete next.apiKeyInput

  if (isDefault) {
    if (!enabled) throw new APIError('默认图库供应商必须启用', 400)
    if (!apiKeyEncrypted) throw new APIError('设为默认图库供应商前，请先填写 API Key', 400)
  }

  next.provider = provider
  next.name = name
  next.enabled = enabled
  next.isDefault = isDefault
  next.sortOrder = sortOrder
  next.apiKeyEncrypted = apiKeyEncrypted
  next.apiKeyLast4 = apiKeyLast4

  // 同一时间只能有一个默认图库供应商：保存新默认时自动取消其他记录的默认标记
  if (isDefault && !context.skipStockProviderDefaultSync) {
    const currentId = operation === 'update' ? original?.id : undefined
    const found = await req.payload.find({
      collection: 'stock-providers' as never,
      where: { isDefault: { equals: true } } as never,
      limit: 100,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    const docs = Array.isArray(found?.docs) ? (found.docs as unknown as StockProviderRecord[]) : []
    for (const doc of docs) {
      if (currentId !== undefined && String(doc.id) === String(currentId)) continue
      await req.payload.update({
        collection: 'stock-providers' as never,
        id: doc.id,
        data: { isDefault: false } as never,
        overrideAccess: true,
        context: { skipStockProviderDefaultSync: true },
      })
    }
  }

  return next
}

export const StockProviders: CollectionConfig = {
  slug: 'stock-providers',
  labels: {
    singular: '图库供应商',
    plural: '图库供应商',
  },
  disableBulkEdit: true,
  disableBulkDelete: true,
  admin: {
    group: '设置',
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
    defaultColumns: ['provider', 'name', 'enabled', 'isDefault', 'apiKeyLast4', 'sortOrder'],
    description:
      '管理免费图库（Pexels / Unsplash / Pixabay）接入配置。API Key 使用 AES-256-GCM 加密保存，列表只显示后 4 位掩码；同一时间只允许一个默认图库供应商。',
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
      name: 'provider',
      label: '供应商',
      type: 'select',
      required: true,
      unique: true,
      options: [
        { label: 'Pexels', value: 'pexels' },
        { label: 'Unsplash', value: 'unsplash' },
        { label: 'Pixabay', value: 'pixabay' },
      ],
      admin: {
        description: '每个供应商仅保留一条记录，对应 MediaPicker「图库」中的来源。',
      },
    },
    {
      name: 'name',
      label: '名称',
      type: 'text',
      required: true,
      admin: {
        description: '展示名称，例如 Pexels / Unsplash / Pixabay。',
      },
    },
    {
      name: 'apiKeyInput',
      label: 'API Key',
      type: 'text',
      hooks: {
        afterRead: [() => ''],
      },
      admin: {
        description:
          '仅用于写入新 Key：保存后立即加密，接口与页面均不会回显；编辑时留空表示保持原 Key 不变。',
        components: {
          Field: '/components/StockProviderKeyField#StockProviderKeyField',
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
      name: 'enabled',
      label: '启用',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'isDefault',
      label: '默认',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: '同一时间只能有一个默认图库供应商；MediaPicker 打开「图库」时默认选中。',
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
