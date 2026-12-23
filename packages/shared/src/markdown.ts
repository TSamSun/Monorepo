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

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/
const HEADING_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/
const QUOTE_RE = /^ {0,3}>/
const LIST_ITEM_RE = /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/
const LIST_MARKER_RE = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]+|$)/
const HR_RE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/
const SETEXT_RE = /^ {0,3}(?:=+|-+)[ \t]*$/
const TABLE_SEPARATOR_RE =
  /^ {0,3}\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/
const IMAGE_LINE_RE =
  /^(?:!\[[^\]]*\]\([^)]*\)|!\[[^\]]*\]\[[^\]]*\]|\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\))[ \t]*$/
const HTML_BLOCK_RE =
  /^ {0,3}<(?:!--|!doctype|!\[cdata\[|\?|\/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul|svg|math)(?:\s|>|\/))/i
const SENTENCE_END_RE =
  /[\u3002\uff01\uff1f!?.…](?:[”’"'」』》）】〕〉\])])*$/
const HARD_BREAK_RE = /(?:\\|[ \t]{2,})$/

interface LineMeta {
  text: string
  plain: boolean
  hardBreak: boolean
}

function isTableRowLine(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  return TABLE_SEPARATOR_RE.test(trimmed) || /^\|.*\|$/.test(trimmed)
}

/**
 * 单换行段间距规范化（仅作用于渲染层，不改存储原文）：
 * 当连续两行都是普通正文，且前一行以中英文句末标点结尾时，把两行之间的单个换行提升为空行，
 * 渲染为两个 <p>，获得与主流中文排版一致的段间距。
 * 跳过代码块、列表、引用、表格、HTML 块、标题、图片/图注与硬换行（行尾 \ 或两个空格）。
 */
export function normalizeMarkdownParagraphSpacing(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const metas: LineMeta[] = []
  let fence: { char: string; length: number } | null = null
  let inHtmlBlock = false
  let inQuote = false
  let inList = false
  let inTable = false
  let nextIsSetext = false

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]
    const trimmed = raw.trim()
    const next = lines[index + 1] ?? ''

    if (fence) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(raw)
      if (
        match &&
        match[1][0] === fence.char &&
        match[1].length >= fence.length
      ) {
        fence = null
      }
      continue
    }

    const fenceOpen = FENCE_OPEN_RE.exec(raw)
    if (fenceOpen) {
      fence = { char: fenceOpen[1][0], length: fenceOpen[1].length }
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (!trimmed) {
      inHtmlBlock = false
      inQuote = false
      inList = false
      inTable = false
      nextIsSetext = false
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (inHtmlBlock) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (nextIsSetext) {
      nextIsSetext = false
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (HTML_BLOCK_RE.test(raw) && !/^ {0,3}<(?:https?:\/\/|mailto:)/i.test(raw)) {
      inHtmlBlock = true
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (inQuote) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }
    if (QUOTE_RE.test(raw)) {
      inQuote = true
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (inTable && !trimmed.includes('|')) {
      inTable = false
    }
    if (
      isTableRowLine(raw) ||
      (trimmed.includes('|') && TABLE_SEPARATOR_RE.test(next.trim()))
    ) {
      inTable = true
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (inList) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }
    if (HR_RE.test(raw)) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }
    if (LIST_MARKER_RE.test(raw) || LIST_ITEM_RE.test(raw)) {
      inList = true
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (HEADING_RE.test(raw) || SETEXT_RE.test(raw)) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }
    if (SETEXT_RE.test(next)) {
      nextIsSetext = true
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    if (/^(?: {4}|\t)/.test(raw)) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }
    if (IMAGE_LINE_RE.test(trimmed)) {
      metas.push({ text: raw, plain: false, hardBreak: false })
      continue
    }

    metas.push({
      text: raw,
      plain: true,
      hardBreak: HARD_BREAK_RE.test(raw),
    })
  }

  const output: string[] = []
  for (let index = 0; index < metas.length; index += 1) {
    const meta = metas[index]
    output.push(meta.text)
    if (index >= metas.length - 1) continue
    const current = meta
    const following = metas[index + 1]
    if (!current.plain || !following.plain) continue
    if (current.hardBreak) continue
    if (!SENTENCE_END_RE.test(current.text.trim())) continue
    output.push('')
  }
  return output.join('\n')
}

/**
 * 将 Markdown 渲染为可安全插入页面的 HTML：
 * - 渲染前规范化单换行段落间距（不改存储原文）
 * - marked 解析 GFM
 * - sanitize-html 仅保留白名单标签/属性
 * - 移除脚本、事件属性、iframe/object 等危险标签与 javascript:/data: 等危险协议
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  if (typeof markdown !== 'string' || !markdown.trim()) return ''
  const source = normalizeMarkdownParagraphSpacing(markdown)
  const rawHtml = marked.parse(source, {
    async: false,
    gfm: true,
    breaks: false,
  }) as string
  return cleanFigcaptionHtml(sanitizeHtml(rawHtml, SANITIZE_OPTIONS))
}
