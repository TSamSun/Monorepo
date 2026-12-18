import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import sharp from 'sharp'

import {
  MAX_SVG_BASE_DIMENSION,
  MAX_SVG_BASE_PIXELS,
  MAX_SVG_BYTES,
  MAX_SVG_DEPTH,
  MAX_SVG_NODES,
  MAX_SVG_TEXT_LENGTH,
} from './media-config'

const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'title',
  'desc',
  'symbol',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'pattern',
])

const ALLOWED_ATTRIBUTES = new Set([
  'xmlns',
  'xmlns:xlink',
  'viewBox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'transform',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'id',
  'href',
  'xlink:href',
  'dx',
  'dy',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'clip-path',
  'mask',
  'clipPathUnits',
  'maskUnits',
  'preserveAspectRatio',
  'version',
])

const SAFE_XMLNS = new Set(['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink'])

interface XmlAttr {
  name: string
  value: string
}

interface XmlNode {
  nodeType: number
  nodeValue: string | null
  localName?: string
  attributes?: { length: number; item(index: number): XmlAttr | null }
  childNodes: ArrayLike<XmlNode>
  getAttribute?(name: string): string | null
  setAttribute?(name: string, value: string): void
  removeAttribute?(name: string): void
  removeChild?(child: XmlNode): void
}

interface XmlElement extends XmlNode {
  localName: string
  attributes: { length: number; item(index: number): XmlAttr | null }
  childNodes: ArrayLike<XmlNode>
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  removeChild(child: XmlNode): void
}

export class SvgValidationError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = 'SvgValidationError'
    this.status = status
  }
}

function isUnsafeAttributeValue(name: string, raw: string): boolean {
  const value = raw.trim()
  if (!value) return false
  if (value.length > 2000) return true
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) return true
  const lower = value.toLowerCase()
  if (
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    lower.includes('data:') ||
    lower.includes('file:') ||
    lower.includes('@import') ||
    lower.includes('expression(') ||
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('//')
  ) {
    return true
  }
  if (name === 'href' || name === 'xlink:href') {
    return !value.startsWith('#') || value.length < 2
  }
  if (name === 'xmlns' || name === 'xmlns:xlink') {
    return !SAFE_XMLNS.has(value)
  }
  if (lower.includes('url(')) {
    // 只允许内部引用 url(#gradientId)，禁止任何外部/数据 URL。
    const stripped = lower.replace(/url\(\s*#[a-z0-9_:-]+\s*\)/g, '')
    if (stripped.includes('url(')) return true
  }
  return false
}

function parseDimension(value: string | null): number | null {
  if (!value) return null
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(value)
  if (!match) return null
  const num = Number(match[1])
  return Number.isFinite(num) && num > 0 ? num : null
}

function parseViewBox(value: string | null): { width: number; height: number } | null {
  if (!value) return null
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map((part) => Number(part))
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null
  const [, , width, height] = parts
  if (width <= 0 || height <= 0) return null
  return { width, height }
}

/**
 * 严格清洗 SVG：
 * - 拒绝 DOCTYPE / ENTITY、脚本、foreignObject、事件属性、外部引用与 style
 * - 白名单元素/属性，限制大小、节点数、深度与文本长度
 * - 根据 viewBox / width / height 计算基准尺寸，并输出 scale 倍尺寸的 SVG（默认 2x）
 */
export function sanitizeSvg(input: string, scale = 2): {
  svg: string
  baseWidth: number
  baseHeight: number
  outputWidth: number
  outputHeight: number
} {
  if (typeof input !== 'string' || !input.trim()) {
    throw new SvgValidationError('SVG 内容不能为空')
  }
  const bytes = Buffer.byteLength(input, 'utf8')
  if (bytes > MAX_SVG_BYTES) {
    throw new SvgValidationError(
      `SVG 文件超过大小限制（最大 ${Math.round(MAX_SVG_BYTES / 1024)}KB）`,
      413,
    )
  }
  if (/<!DOCTYPE/i.test(input) || /<!ENTITY/i.test(input)) {
    throw new SvgValidationError('SVG 不允许包含 DOCTYPE 或 ENTITY 声明')
  }

  // xmldom 的 DOM 类型与 lib.dom 存在命名冲突，这里使用最小结构类型进行严格遍历。
  let doc: { documentElement: XmlElement }
  try {
    doc = new DOMParser({
      onError: (level, message) => {
        if (level === 'error' || level === 'fatalError') {
          throw new Error(message)
        }
      },
    }).parseFromString(input, 'image/svg+xml') as unknown as typeof doc
  } catch {
    throw new SvgValidationError('SVG 不是有效的 XML 文档')
  }

  const root = doc.documentElement
  if (!root || root.nodeType !== 1 || root.localName !== 'svg') {
    throw new SvgValidationError('根节点必须是 <svg>')
  }

  let nodeCount = 0
  let textLength = 0

  const sanitizeElement = (element: XmlElement, depth: number): boolean => {
    if (depth > MAX_SVG_DEPTH) {
      throw new SvgValidationError(`SVG 嵌套层级超过限制（最大 ${MAX_SVG_DEPTH} 层）`)
    }
    const tag = element.localName
    if (!ALLOWED_ELEMENTS.has(tag)) {
      return false
    }
    nodeCount += 1
    if (nodeCount > MAX_SVG_NODES) {
      throw new SvgValidationError(`SVG 节点数量超过限制（最大 ${MAX_SVG_NODES} 个）`, 413)
    }

    const attrs = Array.from({ length: element.attributes.length }, (_, i) => element.attributes.item(i))
    for (const attr of attrs) {
      if (!attr) continue
      const name = attr.name
      if (
        !ALLOWED_ATTRIBUTES.has(name) ||
        name.toLowerCase().startsWith('on') ||
        name.toLowerCase() === 'style' ||
        isUnsafeAttributeValue(name, attr.value)
      ) {
        element.removeAttribute(name)
      }
    }

    const children = Array.from(element.childNodes) as XmlNode[]
    for (const child of children) {
      if (child.nodeType === 1) {
        const el = child as XmlElement
        if (!sanitizeElement(el, depth + 1)) {
          element.removeChild(child)
        }
      } else if (child.nodeType === 3) {
        const value = child.nodeValue ?? ''
        if (tag === 'text' || tag === 'tspan' || tag === 'title' || tag === 'desc') {
          textLength += value.length
          if (textLength > MAX_SVG_TEXT_LENGTH) {
            throw new SvgValidationError('SVG 文本内容超过限制', 413)
          }
          if (/<|>/.test(value)) {
            child.nodeValue = value.replace(/[<>]/g, '')
          }
        } else if (value.trim()) {
          // 非文本元素中的裸文本没有意义，直接移除。
          element.removeChild(child)
        }
      } else if (child.nodeType === 8 || child.nodeType === 7 || child.nodeType === 4) {
        // 注释、处理指令、CDATA 一律移除。
        element.removeChild(child)
      }
    }
    return true
  }

  sanitizeElement(root, 0)

  const viewBox = parseViewBox(root.getAttribute('viewBox'))
  const width = parseDimension(root.getAttribute('width')) ?? viewBox?.width ?? 1200
  const height = parseDimension(root.getAttribute('height')) ?? viewBox?.height ?? 800
  if (
    width > MAX_SVG_BASE_DIMENSION ||
    height > MAX_SVG_BASE_DIMENSION ||
    width * height > MAX_SVG_BASE_PIXELS
  ) {
    throw new SvgValidationError(
      `SVG 尺寸超过限制（单边最大 ${MAX_SVG_BASE_DIMENSION}px，总像素不超过 ${MAX_SVG_BASE_PIXELS}）`,
      413,
    )
  }
  const safeScale = Number.isFinite(scale) && scale > 0 && scale <= 4 ? scale : 2
  const outputWidth = Math.round(width * safeScale)
  const outputHeight = Math.round(height * safeScale)

  if (!viewBox) {
    root.setAttribute('viewBox', `0 0 ${width} ${height}`)
  }
  root.setAttribute('width', String(outputWidth))
  root.setAttribute('height', String(outputHeight))
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  if (!root.getAttribute('preserveAspectRatio')) {
    root.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  }

  const svg = new XMLSerializer().serializeToString(root as never)
  return {
    svg,
    baseWidth: Math.round(width),
    baseHeight: Math.round(height),
    outputWidth,
    outputHeight,
  }
}

export async function svgToPng(input: string, scale = 2): Promise<{
  png: Buffer
  width: number
  height: number
  baseWidth: number
  baseHeight: number
}> {
  const result = sanitizeSvg(input, scale)
  let png: Buffer
  try {
    png = await sharp(Buffer.from(result.svg, 'utf8'), {
      density: 96,
      limitInputPixels: 16_000_000,
      failOn: 'error',
    })
      .resize(result.outputWidth, result.outputHeight, { fit: 'fill' })
      .png({ compressionLevel: 9 })
      .toBuffer()
  } catch {
    throw new SvgValidationError('SVG 渲染失败，请检查 SVG 内容是否受支持')
  }
  return {
    png,
    width: result.outputWidth,
    height: result.outputHeight,
    baseWidth: result.baseWidth,
    baseHeight: result.baseHeight,
  }
}
