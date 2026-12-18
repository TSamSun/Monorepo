import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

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
]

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

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    figure: ['class'],
    figcaption: [],
    span: ['class'],
    code: ['class'],
    th: ['align'],
    td: ['align'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    a: ['http', 'https', 'mailto'],
    img: ['http', 'https'],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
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
  },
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
  return sanitizeHtml(rawHtml, SANITIZE_OPTIONS)
}
