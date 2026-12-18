import type { Endpoint, PayloadRequest } from 'payload'

import {
  normalizeBaseUrl,
  normalizeProviderType,
  providerFromInput,
  recordToResolvedProvider,
  testProviderConnection,
  type AiProviderRecord,
} from '../lib/ai-providers'

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
  return Response.json(data, { ...init, headers })
}

async function parseJsonBody(req: PayloadRequest): Promise<Record<string, unknown> | null> {
  try {
    const jsonFn = req.json
    if (typeof jsonFn !== 'function') return null
    const body = await jsonFn.call(req)
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

const aiProviderTest: Endpoint = {
  path: '/ai-provider/test',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return json({ error: 'Unauthorized' }, { status: 401 })
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })

      const rawId = body.id
      let saved: AiProviderRecord | null = null
      if (typeof rawId === 'string' || typeof rawId === 'number') {
        if (String(rawId).trim()) {
          try {
            const doc = await req.payload.findByID({
              collection: 'ai-providers' as never,
              id: rawId as never,
              depth: 0,
              overrideAccess: true,
            })
            saved = doc as unknown as AiProviderRecord
          } catch {
            saved = null
          }
        }
      }
      const savedProvider = saved ? recordToResolvedProvider(saved) : null

      const type = normalizeProviderType(body.type ?? savedProvider?.type)
      const baseUrl = normalizeBaseUrl(
        type,
        typeof body.baseUrl === 'string'
          ? body.baseUrl
          : savedProvider?.baseUrl || '',
      )
      const model =
        typeof body.model === 'string' ? body.model.trim() : savedProvider?.model || ''
      const name =
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim()
          : savedProvider?.name || '测试供应商'
      const inputKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
      const apiKey = inputKey || savedProvider?.apiKey || ''

      const provider = providerFromInput({
        id: saved?.id,
        name,
        type,
        baseUrl,
        model,
        apiKey,
      })
      const result = await testProviderConnection(provider)
      return json({
        ...result,
        provider: {
          id: provider.id,
          name: provider.name,
          type: provider.type,
          model: provider.model,
          baseUrl: provider.baseUrl,
        },
      })
    } catch (error) {
      req.payload.logger.error({ err: error, msg: 'ai-providers test failed' })
      return json({ ok: false, error: '测试连接失败，请稍后重试' }, { status: 500 })
    }
  },
}

export const aiProviderEndpoints: Endpoint[] = [aiProviderTest]
