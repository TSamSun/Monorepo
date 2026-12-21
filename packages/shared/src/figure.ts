export interface CleanFigureTextOptions {
  /** 权重上限：中文按 1、其他字符按 0.6 计，默认 60（约 60 个中文字 / 100 个英文字符） */
  maxUnits?: number
  /** 是否优先只取第一句，默认 true */
  preferFirstSentence?: boolean
  /** 清理后为空时的回退文案，默认空字符串 */
  fallback?: string
}

const DEFAULT_MAX_UNITS = 60
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/

export function escapeFigureHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function decodeFigureEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#x0*27;/gi, "'")
    .replace(/&#0*38;|&amp;/gi, '&')
    .replace(/&#x0*26;/gi, '&')
    .replace(/&#(\d+);/g, (_m, code: string) => {
      const num = Number(code)
      return Number.isFinite(num) && num > 0 && num <= 0x10ffff ? String.fromCodePoint(num) : ' '
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, code: string) => {
      const num = Number.parseInt(code, 16)
      return Number.isFinite(num) && num > 0 && num <= 0x10ffff ? String.fromCodePoint(num) : ' '
    })
}

export function stripFigureHtmlTags(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
}

function stripMarkdownSyntax(value: string): string {
  let text = value.replace(/\r\n?/g, '\n')
  // 代码围栏
  text = text.replace(/```[a-zA-Z0-9_+-]*[ \t]*\n?([\s\S]*?)```/g, ' $1 ')
  // 图片与链接语法：保留可读文字
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, ' $1 ')
  // 行内 HTML 标签
  text = stripFigureHtmlTags(text)
  // 标题、引用、列表、分隔线
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, '')
  text = text.replace(/^[ \t]*(?:>[ \t]*|[-*+][ \t]+|\d+[.)][ \t]+)+/gm, '')
  text = text.replace(/^[ \t]*([-*_])\1{2,}[ \t]*$/gm, ' ')
  // 行内代码与强调符号
  text = text.replace(/`([^`]*)`/g, '$1')
  text = text.replace(/`/g, '')
  text = text.replace(/\*\*|__|~~|\*|_/g, '')
  text = text.replace(/#{2,}/g, ' ')
  text = text.replace(/^#{1,6}[ \t]*/gm, '')
  // 折叠空白
  return text.replace(/\s+/g, ' ').trim()
}

function pickFirstSentence(value: string): string {
  const text = value.trim()
  if (!text) return ''
  const match = text.match(/^[^。！？!?]{1,200}[。！？!?]?/)
  const first = (match?.[0] || text).trim()
  if (first.length >= 4) return first
  return text
}

function limitByUnits(value: string, maxUnits: number): string {
  const chars = Array.from(value)
  let units = 0
  let result = ''
  let truncated = false
  for (const char of chars) {
    const weight = CJK_RE.test(char) ? 1 : 0.6
    if (units + weight > maxUnits + 0.0001) {
      truncated = true
      break
    }
    result += char
    units += weight
  }
  if (!truncated) return result.trim()
  return result.replace(/[\s,，、;；:：\-—]+$/g, '').trim()
}

/**
 * 清理选中文字/Markdown 片段，用于 AI 配图的 caption 与 alt：
 * 去掉标题符、强调符号、行内代码、链接/图片语法、列表/引用符号与 HTML 标签，
 * 折叠空白，优先取第一句，并截到约 60 个中文字 / 100 个英文字符。
 */
export function cleanFigureText(raw: string | null | undefined, options: CleanFigureTextOptions = {}): string {
  const input = typeof raw === 'string' ? raw : ''
  const fallback = options.fallback ?? ''
  let text = stripMarkdownSyntax(input)
  if (!text) return fallback
  if (options.preferFirstSentence !== false) {
    text = pickFirstSentence(text)
  }
  text = limitByUnits(text, options.maxUnits ?? DEFAULT_MAX_UNITS)
  if (!text) return fallback
  return text
}

/** 规范化多行图注：统一换行符，保留用户输入的换行与完整内容，不截断、不折叠成单行。 */
export function normalizeFigureCaption(raw: string | null | undefined): string {
  const input = typeof raw === 'string' ? raw : ''
  return input
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** 规范化 alt：保持单行，不截断用户编辑内容。 */
export function normalizeFigureAlt(raw: string | null | undefined): string {
  const input = typeof raw === 'string' ? raw : ''
  return input.replace(/\r\n?/g, ' ').replace(/\s+/g, ' ').trim()
}

/** 规范化来源署名核心文案：去掉已有「图源：」前缀，保留完整内容。 */
export function normalizeFigureCredit(raw: string | null | undefined): string {
  const input = typeof raw === 'string' ? raw : ''
  return input
    .replace(/\r\n?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^图源\s*[:：]\s*/i, '')
    .trim()
}

/** 归一化来源署名：去掉已有「图源：」前缀，返回核心文案（空则回退 AI 配图）。 */
export function cleanFigureCredit(raw: string | null | undefined): string {
  return normalizeFigureCredit(raw) || 'AI 配图'
}

/** 生成统一格式的来源署名文案：图源：xxx */
export function formatFigureCredit(raw: string | null | undefined): string {
  const core = normalizeFigureCredit(raw)
  return `图源：${core || 'AI 配图'}`
}

export interface FigureParts {
  url: string
  alt: string
  caption: string
  credit: string
}

export function buildFigureHtml(input: {
  url: string
  alt?: string | null
  caption?: string | null
  credit?: string | null
}): string {
  const url = (input.url || '').trim()
  const alt = normalizeFigureAlt(input.alt ?? '')
  const caption = normalizeFigureCaption(input.caption ?? '')
  const rawCredit = typeof input.credit === 'string' ? input.credit.trim() : ''
  const credit = rawCredit ? normalizeFigureCredit(rawCredit) : ''
  const captionHtml = [
    caption ? escapeFigureHtml(caption) : '',
    credit ? `<span class="figure-credit">${escapeFigureHtml(formatFigureCredit(credit))}</span>` : '',
  ]
    .filter(Boolean)
    .join(' ')
  return [
    '<figure class="article-figure">',
    `  <img src="${escapeFigureHtml(url)}" alt="${escapeFigureHtml(alt)}" loading="lazy" />`,
    captionHtml ? `  <figcaption>${captionHtml}</figcaption>` : '',
    '</figure>',
  ]
    .filter(Boolean)
    .join('\n')
}

function readHtmlAttr(tag: string, name: string): string {
  const doubleQuote = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)
  if (doubleQuote) return decodeFigureEntities(doubleQuote[1]).trim()
  const singleQuote = new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i').exec(tag)
  if (singleQuote) return decodeFigureEntities(singleQuote[1]).trim()
  const bare = new RegExp(`\\b${name}\\s*=\\s*([^\\s>]+)`, 'i').exec(tag)
  return bare ? decodeFigureEntities(bare[1]).trim() : ''
}

const FIGURE_BLOCK_RE = /^\s*<figure\b[^>]*class\s*=\s*["'][^"']*article-figure[^"']*["'][^>]*>([\s\S]*?)<\/figure>\s*$/i

/** 解析 `<figure class="article-figure">` 块；不匹配时返回 null。 */
function stripFigureCaptionHtml(html: string): string {
  return decodeFigureEntities(
    stripFigureHtmlTags(html.replace(/<br\s*\/?>/gi, '\n')),
  )
}

export function parseFigureHtml(html: string): FigureParts | null {
  const match = FIGURE_BLOCK_RE.exec(html)
  if (!match) return null
  const inner = match[1]
  const imgTag = /<img\b[^>]*>/i.exec(inner)?.[0] || ''
  const url = readHtmlAttr(imgTag, 'src')
  if (!url) return null
  const alt = readHtmlAttr(imgTag, 'alt')
  const figcaption = /<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i.exec(inner)?.[1] ?? ''
  const creditSpan = /<span[^>]*class\s*=\s*["'][^"']*figure-credit[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(
    figcaption,
  )
  const creditInner = creditSpan ? stripFigureCaptionHtml(creditSpan[1]) : ''
  const withoutCredit = figcaption.replace(
    /<span[^>]*class\s*=\s*["'][^"']*figure-credit[^"']*["'][^>]*>[\s\S]*?<\/span>/gi,
    ' ',
  )
  const captionText = stripFigureCaptionHtml(withoutCredit)
  return {
    url,
    alt: normalizeFigureAlt(alt),
    caption: normalizeFigureCaption(captionText),
    credit: creditSpan ? normalizeFigureCredit(creditInner) : '',
  }
}

/**
 * 渲染层兜底：清理已有 figcaption 中的 Markdown 符号（如 `### 标题`、`**粗体**`、长段文字），
 * 保留 `figure-credit` 署名结构。适用于 Markdown 渲染与 Lexical 输出的 HTML。
 */
export function cleanFigcaptionHtml(html: string): string {
  if (!html || !/<figcaption/i.test(html)) return html
  return html.replace(
    /<figcaption([^>]*)>([\s\S]*?)<\/figcaption>/gi,
    (_match, attrs: string, inner: string) => {
      const creditRegex = /<span[^>]*class\s*=\s*["'][^"']*figure-credit[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi
      let creditCore = ''
      let hasCredit = false
      let m: RegExpExecArray | null
      while ((m = creditRegex.exec(inner)) !== null) {
        hasCredit = true
        const text = stripFigureCaptionHtml(m[1])
        const cleaned = normalizeFigureCredit(text)
        if (cleaned) creditCore = cleaned
      }
      const withoutCredit = inner.replace(
        /<span[^>]*class\s*=\s*["'][^"']*figure-credit[^"']*["'][^>]*>[\s\S]*?<\/span>/gi,
        ' ',
      )
      const captionText = stripFigureCaptionHtml(withoutCredit)
      const caption = normalizeFigureCaption(captionText)
      const parts: string[] = []
      if (caption) parts.push(escapeFigureHtml(caption))
      if (hasCredit) {
        parts.push(
          `<span class="figure-credit">${escapeFigureHtml(`图源：${creditCore || 'AI 配图'}`)}</span>`,
        )
      }
      if (parts.length === 0) return ''
      return `<figcaption${attrs}>${parts.join(' ')}</figcaption>`
    },
  )
}
