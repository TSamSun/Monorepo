import crypto from 'node:crypto'
import type { Endpoint, PayloadRequest } from 'payload'

import { AiTextError, generateAiFigureSvg, getAiTextStatus } from '../lib/ai-text'
import { buildMarkdownFigure, createMediaFromBuffer } from '../lib/media-service'
import {
  generateNapkinVisual,
  getNapkinStatus,
  NapkinError,
} from '../lib/napkin'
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
    const status = getAiTextStatus()
    const napkin = getNapkinStatus()
    return json({
      configured: status.configured,
      provider: status.provider,
      model: status.model,
      mock: status.mock,
      missingEnv: status.missingEnv,
      napkin: {
        available: napkin.configured,
        label: napkin.configured ? '已配置' : '未配置',
        missingEnv: napkin.missingEnv,
        timeoutSeconds: Math.round(napkin.timeoutMs / 1000),
      },
    })
  },
}

const aiFigureGenerate: Endpoint = {
  path: '/ai-figure/generate',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    try {
      const body = await parseJsonBody(req)
      if (!body) return json({ error: 'Invalid JSON body' }, { status: 400 })

      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text) return json({ error: '请先选中要生成配图的文字' }, { status: 400 })
      if (text.length > 8_000) {
        return json({ error: '选中文字过长，请控制在 8000 字符以内' }, { status: 413 })
      }
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined
      const context = typeof body.context === 'string' ? body.context : undefined

      const generated = await generateAiFigureSvg({ text, title, context })

      let converted: Awaited<ReturnType<typeof svgToPng>>
      try {
        // 严格复用现有 SVG 清洗与 2x PNG 转换链路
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
      const credit = generated.provider.mock ? 'AI 配图（Mock 演示）' : 'AI 配图（DeepSeek）'
      const media = await createMediaFromBuffer(req.payload, {
        buffer: converted.png,
        mimetype: 'image/png',
        filename: `ai-figure-${hash}.png`,
        alt: generated.alt,
        caption: generated.caption,
        credit,
        source: 'ai',
        author: generated.provider.mock ? 'AICOGLAB Mock AI' : 'DeepSeek',
        license: 'AI 生成内容，请人工复核',
        providerId: generated.provider.mock ? 'mock-svg' : 'deepseek-svg',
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

      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text) return json({ error: '请先选中要生成配图的文字' }, { status: 400 })
      if (text.length > 8_000) {
        return json({ error: '选中文字过长，请控制在 8000 字符以内' }, { status: 413 })
      }
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : undefined
      const context = typeof body.context === 'string' ? body.context : undefined

      const generated = await generateNapkinVisual({ text, title, context })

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
        author: 'Napkin AI',
        license: 'Napkin AI 生成内容（Free 套餐可能带水印）',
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
    } catch (error) {
      return errorResponse(error, req)
    }
  },
}

export const aiFigureEndpoints: Endpoint[] = [aiFigureStatus, aiFigureGenerate, aiFigureNapkin]
