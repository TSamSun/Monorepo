import { cleanFigcaptionHtml } from '@site/shared'

export interface TocItem {
  id: string
  label: string
  index: string
}

export interface EnhancedArticle {
  html: string
  toc: TocItem[]
  readingMinutes: number
  wordCount: number
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
}

function countWords(text: string): number {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return 0
  const cjk = normalized.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0
  const latin = normalized.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9_'-]+/g)?.length ?? 0
  return cjk + latin
}

/**
 * 为 Lexical / Markdown 渲染出的正文补充 07B 文章页所需结构：
 * - h2 自动编号与锚点，并生成目录
 * - blockquote / pre 套用设计稿样式
 * - 首段添加 lead 样式
 */
export function enhanceArticleHtml(rawHtml: string): EnhancedArticle {
  let html = cleanFigcaptionHtml(rawHtml || '')
  const toc: TocItem[] = []
  let headingIndex = 0

  html = html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (_match, attrs: string, inner: string) => {
    headingIndex += 1
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs)
    const id = idMatch ? idMatch[1] : `s${headingIndex}`
    const index = String(headingIndex).padStart(2, '0')
    const label = stripTags(inner).replace(/\s+/g, ' ').trim()
    toc.push({ id, label, index })
    const cleanedAttrs = attrs.replace(/\bid\s*=\s*["'][^"']*["']/i, '').trim()
    const attrText = cleanedAttrs ? ` ${cleanedAttrs}` : ''
    const hasIndex = /class\s*=\s*["'][^"']*h2-index/i.test(inner)
    const body = hasIndex ? inner : `<span class="h2-index">${index}</span>${inner}`
    return `<h2 id="${id}"${attrText}>${body}</h2>`
  })

  html = html.replace(/<blockquote(?![^>]*class=)/gi, '<blockquote class="article-quote"')
  html = html.replace(/<blockquote class="([^"]*)"/gi, (_m, cls: string) => {
    return cls.includes('article-quote') ? `<blockquote class="${cls}"` : `<blockquote class="article-quote ${cls}"`
  })

  let codeIndex = 0
  html = html.replace(/<pre><code([^>]*)>([\s\S]*?)<\/code><\/pre>/gi, (_m, attrs: string, code: string) => {
    codeIndex += 1
    const langMatch = /class\s*=\s*["'][^"']*language-([a-z0-9-]+)/i.exec(attrs)
    const lang = langMatch ? langMatch[1].toUpperCase() : 'CODE'
    return [
      '<div class="code-block">',
      `<div class="code-head"><span class="code-lang">${lang} / ${String(codeIndex).padStart(2, '0')}</span>`,
      '<button type="button" class="copy-btn" data-copy>复制代码</button></div>',
      `<pre><code${attrs}>${code}</code></pre>`,
      '</div>',
    ].join('')
  })

  html = html.replace(/^(\s*)<p>/, '$1<p class="lead">')

  const text = stripTags(html)
  const wordCount = countWords(text)
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 400))

  return { html, toc, readingMinutes, wordCount }
}
