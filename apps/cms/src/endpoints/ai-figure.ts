import crypto from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { AiTextError, generateAiFigureSvg, getAiTextStatus } from '../lib/ai-text'
import {
  AiProviderError,
  getEnvProviders,
  getProviderTimeoutMs,
  listProvidersForCapability,
  resolveProviderForCapability,
  toPublicProvider,
  type ResolvedAiProvider,
} from '../lib/ai-providers'
import { buildMarkdownFigure, createMediaFromBuffer } from '../lib/media-service'
import { generateNapkinVisual, NapkinError } from '../lib/napkin'
import { SvgValidationError, svgToPng } from '../lib/svg-sanitize'

function json(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers)
  headers.set('Cache-Control', 'no-store')
  return Response.json(data, { ...init, headers })
}

function unauthorized(): Response {
  return json({ error: 'Unauthorized' }, { status: 401 })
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

function errorResponse(error: unknown, req: PayloadRequest): Response {
  if (error instanceof AiTextError) {
    return json({ error: error.message, code: error.code }, { status: error.status })
  }
  if (error instanceof AiProviderError) {
    return json({ error: error.message, code: error.code }, { status: error.status })
  }
  if (error instanceof SvgValidationError) {
    return json({ error: error.message, code: 'SVG_VALIDATION_ERROR' }, { status: error.status })
  }
  if (error instanceof NapkinError) {
    return json({ error: error.message, code: error.code }, { status: error.status })
  }
  const maybe = error as { status?: number; message?: string }
  if (
    typeof maybe?.status === 'number' &&
    maybe.status >= 400 &&
    maybe.status < 600 &&
    maybe.message
  ) {
    return json({ error: maybe.message }, { status: maybe.status })
  }
  req.payload.logger.error({ err: error, msg: 'ai-figure endpoint failed' })
  return json({ error: '服务器内部错误，请稍后重试' }, { status: 500 })
}

const aiFigureStatus: Endpoint = {
  path: '/ai-figure/status',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    const resolved = await listProvidersForCapability(req.payload, 'figure')
    const providers = resolved.map((provider) => ({
      ...toPublicProvider(provider, 'figure'),
      timeoutSeconds: Math.round(getProviderTimeoutMs(provider) / 1000),
    }))
    let active: ResolvedAiProvider | null = null
    try {
      active = await resolveProviderForCapability(req.payload, 'figure')
    } catch {
      active = null
    }
    const textStatus = await getAiTextStatus(req.payload)
    const napkinProvider = resolved.find((provider) => provider.type === 'napkin')
    const napkinTimeout = napkinProvider
      ? Math.round(getProviderTimeoutMs(napkinProvider) / 1000)
      : 90
    const legacyProvider = active
      ? active.mock
        ? 'mock'
        : active.type === 'openai-compatible'
          ? 'openai-compatible'
          : active.type === 'napkin'
            ? 'napkin'
            : 'none'
      : 'none'
    return json({
      configured: providers.length > 0,
      provider: legacyProvider,
      model: active?.model || null,
      mock: Boolean(active?.mock),
      missingEnv: providers.length > 0 ? [] : ['AI 供应商'],
      providerId: active?.id || null,
      providerName: active?.name || null,
      defaultProviderId:
        providers.find((provider) => provider.isDefault)?.id || providers[0]?.id || null,
      providers,
      text: {
        configured: textStatus.configured,
        provider: textStatus.provider,
        model: textStatus.model,
        mock: textStatus.mock,
        providerId: textStatus.providerId,
        providerName: textStatus.providerName,
      },
      napkin: {
        available: Boolean(napkinProvider),
        label: napkinProvider ? '已配置' : '未配置',
        missingEnv: napkinProvider ? [] : ['NAPKIN_API_KEY'],
        timeoutSeconds: napkinTimeout,
      },
    })
  },
}

async function handleFigureGeneration(
  req: PayloadRequest,
  body: Record<string, unknown>,
  forcedProvider?: ResolvedAiProvider,
): Promise<Response> {
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) return json({ error: '请先选中要生成配图的文字' }, { status: 400 })
  if (text.length > 8_000) {
    return json({ error: '选中文字过长，请控制在 8000 字符以内' }, { status: 413 })
  }
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined
  const context = typeof body.context === 'string' ? body.context : undefined
  const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : undefined

  const provider =
    forcedProvider ?? (await resolveProviderForCapability(req.payload, 'figure', providerId))

  if (provider.type === 'anthropic') {
    throw new AiTextError('Anthropic 适配器接口已预留，尚未实现', 501, 'AI_PROVIDER_UNSUPPORTED')
  }

  if (provider.type === 'napkin') {
    const generated = await generateNapkinVisual(
      { text, title, context },
      {
        id: provider.id,
        name: provider.name,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        model: provider.model,
        timeoutMs: getProviderTimeoutMs(provider),
      },
    )
    const hash = crypto
      .createHash('sha256')
      .update(generated.buffer)
      .digest('hex')
      .slice(0, 16)
    const media = await createMediaFromBuffer(req.payload, {
      buffer: generated.buffer,
      mimetype: 'image/png',
      filename: `napkin-${hash}.png`,
      alt: generated.alt,
      caption: generated.caption,
      credit: generated.credit,
      source: 'ai',
      author: provider.name,
      license: `${provider.name} 生成内容（Free 套餐可能带水印）`,
      providerId: 'napkin',
      originalName: 'napkin.png',
    })
    return json(
      {
        media,
        markdown: buildMarkdownFigure({
          url: media.url,
          alt: media.alt,
          caption: media.caption,
          credit: media.credit,
        }),
        alt: media.alt,
        caption: media.caption,
        credit: media.credit,
        width: generated.width,
        height: generated.height,
        baseWidth: generated.width,
        baseHeight: generated.height,
        provider: generated.provider,
        mock: generated.provider.mock,
        requestId: generated.requestId,
      },
      { status: 201 },
    )
  }

  // OpenAI 兼容 / Mock：生成 SVG → 严格清洗 → 2x PNG → 上传 COS
  const generated = await generateAiFigureSvg({
    payload: req.payload,
    text,
    title,
    context,
    providerId,
    provider,
  })
  let converted: Awaited<ReturnType<typeof svgToPng>>
  try {
    converted = await svgToPng(generated.svg, 2)
  } catch (error) {
    if (error instanceof SvgValidationError) {
      throw new AiTextError(
        `AI 生成的 SVG 未通过安全清洗或渲染：${error.message}`,
        502,
        'AI_TEXT_INVALID_SVG',
      )
    }
    throw error
  }
  const hash = crypto
    .createHash('sha256')
    .update(generated.svg)
    .digest('hex')
    .slice(0, 16)
  const credit = generated.provider.mock
    ? 'AI 配图（Mock 演示）'
    : `AI 配图（${generated.provider.name}）`
  const media = await createMediaFromBuffer(req.payload, {
    buffer: converted.png,
    mimetype: 'image/png',
    filename: `ai-figure-${hash}.png`,
    alt: generated.alt,
    caption: generated.caption,
    credit,
    source: 'ai',
    author: generated.provider.mock ? 'AICOGLAB Mock AI' : generated.provider.name,
    license: 'AI 生成内容，请人工复核',
    providerId: generated.provider.mock ? 'mock-svg' : `svg:${generated.provider.id}`,
    originalName: 'ai-figure.svg',
  })
  return json(
    {
      media,
      markdown: buildMarkdownFigure({
        url: media.url,
        alt: media.alt,
        caption: media.caption,
        credit: media.credit,
      }),
      alt: media.alt,
      caption: media.caption,
      credit: media.credit,
      width: converted.width,
      height: converted.height,
      baseWidth: converted.baseWidth,
      baseHeight: converted.baseHeight,
      provider: generated.provider,
      mock: generated.provider.mock,
    },
    { status: 201 },
  )
}

const aiFigureGenerate: Endpoint = {
  path: '/ai-figure/generate',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      return await handleFigureGeneration(req, body)
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

const aiFigureNapkin: Endpoint = {
  path: '/ai-figure/napkin',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })
      const requestedId = typeof body.providerId === 'string' ? body.providerId.trim() : ''
      let napkinProvider: ResolvedAiProvider | undefined
      if (requestedId) {
        napkinProvider = await resolveProviderForCapability(req.payload, 'figure', requestedId)
        if (napkinProvider.type !== 'napkin') {
          throw new AiProviderError('所选供应商不是 Napkin AI', 400, 'AI_PROVIDER_TYPE_MISMATCH')
        }
      } else {
        const resolved = await listProvidersForCapability(req.payload, 'figure')
        napkinProvider =
          resolved.find((provider) => provider.type === 'napkin') ??
          getEnvProviders().find((provider) => provider.type === 'napkin')
      }
      if (!napkinProvider) {
        throw new AiProviderError(
          '未配置 Napkin AI 供应商，请在后台「设置 → AI 供应商」中添加或设置 NAPKIN_API_KEY',
          503,
          'NAPKIN_NOT_CONFIGURED',
        )
      }
      return await handleFigureGeneration(req, body, napkinProvider)
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

export const aiFigureEndpoints: Endpoint[] = [aiFigureStatus, aiFigureGenerate, aiFigureNapkin]
