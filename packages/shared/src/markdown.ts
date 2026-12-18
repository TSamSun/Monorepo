import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

import { cleanFigcaptionHtml } from './figure'

const SVG_TAGS = [
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'title',
  'desc',
]

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'em',
  'del',
  's',
  'blockquote',
  'ul',
  'ol',
  'li',
  'pre',
  'code',
  'a',
  'img',
  'figure',
  'figcaption',
  'span',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  ...SVG_TAGS,
]

const SVG_PAINT_ATTRIBUTES = [
  'fill',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'transform',
]

const SVG_ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  svg: [
    'xmlns',
    'viewBox',
    'width',
    'height',
    'preserveAspectRatio',
    'role',
    'aria-label',
    'aria-hidden',
    'focusable',
  ],
  g: [...SVG_PAINT_ATTRIBUTES, 'clip-path', 'mask'],
  path: [...SVG_PAINT_ATTRIBUTES, 'd', 'clip-path'],
  rect: [...SVG_PAINT_ATTRIBUTES, 'x', 'y', 'width', 'height', 'rx', 'ry'],
  circle: [...SVG_PAINT_ATTRIBUTES, 'cx', 'cy', 'r'],
  ellipse: [...SVG_PAINT_ATTRIBUTES, 'cx', 'cy', 'rx', 'ry'],
  line: [...SVG_PAINT_ATTRIBUTES, 'x1', 'y1', 'x2', 'y2'],
  polyline: [...SVG_PAINT_ATTRIBUTES, 'points'],
  polygon: [...SVG_PAINT_ATTRIBUTES, 'points'],
  text: [
    ...SVG_PAINT_ATTRIBUTES,
    'x',
    'y',
    'dx',
    'dy',
    'text-anchor',
    'dominant-baseline',
    'font-family',
    'font-size',
    'font-weight',
  ],
  tspan: [
    ...SVG_PAINT_ATTRIBUTES,
    'x',
    'y',
    'dx',
    'dy',
    'text-anchor',
    'font-family',
    'font-size',
    'font-weight',
  ],
  defs: [],
  linearGradient: ['x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform', 'spreadMethod'],
  radialGradient: ['cx', 'cy', 'r', 'fx', 'fy', 'gradientUnits', 'gradientTransform', 'spreadMethod'],
  stop: ['offset', 'stop-color', 'stop-opacity'],
  clipPath: ['clipPathUnits'],
  mask: ['maskUnits', 'x', 'y', 'width', 'height'],
  title: [],
  desc: [],
}

for (const tag of SVG_TAGS) {
  SVG_ALLOWED_ATTRIBUTES[tag] = [...(SVG_ALLOWED_ATTRIBUTES[tag] ?? []), 'id', 'class']
}

function sanitizeSvgAttributes(attribs: Record<string, string>): Record<string, string> {
  const next = { ...attribs }
  for (const [key, value] of Object.entries(next)) {
    if (typeof value !== 'string') continue
    if (/javascript:/i.test(value) || /url\s*\(\s*['"]?(?!#)/i.test(value)) {
      delete next[key]
    }
  }
  return next
}

function svgTransform(tagName: string, attribs: Record<string, string>) {
  return { tagName, attribs: sanitizeSvgAttributes(attribs) }
}

function isSafeLink(href: string): boolean {
  const value = href.trim()
  if (!value) return false
  if (value.startsWith('/') || value.startsWith('#')) return true
  return /^(https?:\/\/|mailto:)/i.test(value)
}

function isSafeImageSrc(src: string): boolean {
  const value = src.trim()
  if (!value) return false
  if (value.startsWith('/')) return true
  return /^https?:\/\//i.test(value)
}

const ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
  figure: ['class'],
  figcaption: [],
  span: ['class'],
  code: ['class'],
  th: ['align'],
  td: ['align'],
  ...SVG_ALLOWED_ATTRIBUTES,
}

const TRANSFORM_TAGS: NonNullable<sanitizeHtml.IOptions['transformTags']> = {
  a: (tagName, attribs) => {
    const href = typeof attribs.href === 'string' ? attribs.href : ''
    if (!isSafeLink(href)) {
      return { tagName: 'span', attribs: {} }
    }
    const next = { ...attribs }
    if (/^https?:\/\//i.test(href.trim())) {
      next.target = '_blank'
      next.rel = 'noopener noreferrer'
    } else {
      delete next.target
      delete next.rel
    }
    return { tagName, attribs: next }
  },
  img: (tagName, attribs) => {
    const src = typeof attribs.src === 'string' ? attribs.src : ''
    if (!isSafeImageSrc(src)) {
      return { tagName: 'span', attribs: {} }
    }
    return { tagName, attribs: { ...attribs, loading: 'lazy' } }
  },
}

for (const tag of SVG_TAGS) {
  TRANSFORM_TAGS[tag] = svgTransform
  TRANSFORM_TAGS[tag.toLowerCase()] = svgTransform
}

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: ALLOWED_ATTRIBUTES,
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    a: ['http', 'https', 'mailto'],
    img: ['http', 'https'],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  parser: {
    lowerCaseAttributeNames: false,
  },
  transformTags: TRANSFORM_TAGS,
}

/**
 * 将 Markdown 渲染为可安全插入页面的 HTML：
 * - marked 解析 GFM
 * - sanitize-html 仅保留白名单标签/属性
 * - 移除脚本、事件属性、iframe/object 等危险标签与 javascript:/data: 等危险协议
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  if (typeof markdown !== 'string' || !markdown.trim()) return ''
  const rawHtml = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: false,
  }) as string
  return cleanFigcaptionHtml(sanitizeHtml(rawHtml, SANITIZE_OPTIONS))
}
