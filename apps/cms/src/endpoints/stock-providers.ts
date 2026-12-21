import type { Endpoint, PayloadRequest } from 'payload'

import { decryptSecret } from '../lib/ai-provider-crypto'
import {
  isStockProvider,
  testStockProviderConnection,
  type StockProviderRecord,
} from '../lib/stock-providers'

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

const stockProviderTest: Endpoint = {
  path: '/stock-provider/test',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return json({ error: 'Unauthorized' }, { status: 401 })
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })

      const rawId = body.id
      let saved: StockProviderRecord | null = null
      if (typeof rawId === 'string' || typeof rawId === 'number') {
        if (String(rawId).trim()) {
          try {
            const doc = await req.payload.findByID({
              collection: 'stock-providers' as never,
              id: rawId as never,
              depth: 0,
              overrideAccess: true,
            })
            saved = doc as unknown as StockProviderRecord
          } catch {
            saved = null
          }
        }
      }
      const provider = body.provider ?? saved?.provider
      if (!isStockProvider(provider)) {
        return json({ ok: false, error: '请先选择图库供应商（Pexels / Unsplash / Pixabay）' }, { status: 400 })
      }
      const inputKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
      const apiKey = inputKey || decryptSecret(saved?.apiKeyEncrypted)
      const result = await testStockProviderConnection(provider, apiKey)
      return json({
        ...result,
        provider: {
          id: saved?.id,
          provider,
          name:
            (typeof body.name === 'string' && body.name.trim()) ||
            saved?.name ||
            provider,
        },
      })
    } catch (error) {
      req.payload.logger.error({ err: error, msg: 'stock-provider test failed' })
      return json({ ok: false, error: '测试连接失败，请稍后重试' }, { status: 500 })
    }
  },
}

export const stockProviderEndpoints: Endpoint[] = [stockProviderTest]
