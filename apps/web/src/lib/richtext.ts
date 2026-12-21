import type { LexicalNode } from '@site/shared'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replaceAll('`', '&#96;')
}

function safeHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const href = raw.trim()
  if (!href) return null
  if (href.startsWith('/') || href.startsWith('#')) return href
  if (/^(https?:|mailto:)/i.test(href)) return href
  return null
}

function renderText(node: LexicalNode): string {
  const text = escapeHtml(typeof node.text === 'string' ? node.text : '')
  if (!text) return ''
  const format = Number(node.format ?? 0)
  let html = text
  if (format & 16) html = `<code>${html}</code>`
  if (format & 1) html = `<strong>${html}</strong>`
  if (format & 2) html = `<em>${html}</em>`
  if (format & 8) html = `<u>${html}</u>`
  if (format & 4) html = `<s>${html}</s>`
  if (format & 32) html = `<sub>${html}</sub>`
  if (format & 64) html = `<sup>${html}</sup>`
  return html
}

function renderChildren(node: LexicalNode): string {
  return Array.isArray(node.children) ? node.children.map(renderNode).join('') : ''
}

function renderNode(node: LexicalNode): string {
  if (!node || typeof node !== 'object') return ''
  switch (node.type) {
    case 'text':
      return renderText(node)
    case 'linebreak':
      return '<br />'
    case 'paragraph':
      return `<p>${renderChildren(node)}</p>`
    case 'heading': {
      const tag = /^h[1-6]$/.test(node.tag ?? '') ? (node.tag as string) : 'h2'
      return `<${tag}>${renderChildren(node)}</${tag}>`
    }
    case 'list': {
      const tag = node.listType === 'number' ? 'ol' : 'ul'
      return `<${tag}>${renderChildren(node)}</${tag}>`
    }
    case 'listitem':
      return `<li>${renderChildren(node)}</li>`
    case 'quote':
      return `<blockquote>${renderChildren(node)}</blockquote>`
    case 'link': {
      const href = safeHref(node.fields?.url ?? node.url)
      if (!href) return renderChildren(node)
      const newTab = Boolean(node.fields?.newTab)
      const target = newTab ? ' target="_blank"' : ''
      const rel = newTab ? ' rel="noopener noreferrer"' : ''
      return `<a href="${escapeAttr(href)}"${target}${rel}>${renderChildren(node)}</a>`
    }
    case 'horizontalrule':
      return '<hr />'
    case 'upload': {
      const fields = (node.fields ?? {}) as Record<string, unknown>
      const populated = (node.value && typeof node.value === 'object' ? node.value : {}) as Record<
        string,
        unknown
      >
      const pick = (key: string): string => {
        const fromFields = fields[key]
        if (typeof fromFields === 'string' && fromFields.trim()) return fromFields
        const fromMedia = populated[key]
        return typeof fromMedia === 'string' ? fromMedia : ''
      }
      const url = pick('url')
      if (!url) return ''
      const alt = pick('alt')
      const caption = pick('caption')
      const credit = (pick('credit') || pick('author')).replace(/^图源\s*[:：]\s*/i, '').trim()
      const width = typeof fields.width === 'number' ? fields.width : null
      const height = typeof fields.height === 'number' ? fields.height : null
      const dimensionAttrs =
        width && height ? ` width="${width}" height="${height}"` : ''
      const captionHtml = [
        caption ? escapeHtml(caption) : '',
        credit ? `<span class="figure-credit">图源：${escapeHtml(credit)}</span>` : '',
      ]
        .filter(Boolean)
        .join(' ')
      return [
        '<figure class="article-figure">',
        `<img src="${escapeAttr(url)}" alt="${escapeAttr(alt)}"${dimensionAttrs} loading="lazy" />`,
        captionHtml ? `<figcaption>${captionHtml}</figcaption>` : '',
        '</figure>',
      ]
        .filter(Boolean)
        .join('')
    }
    case 'code':
      return `<pre><code>${escapeHtml(node.children?.map((child) => child.text ?? '').join('') ?? '')}</code></pre>`
    case 'block': {
      const fields = (node.fields ?? {}) as { blockType?: string; code?: string; language?: string }
      if (fields.blockType === 'Code') {
        const language =
          typeof fields.language === 'string' && /^[a-z0-9-]+$/i.test(fields.language)
            ? ` class="language-${fields.language}"`
            : ''
        return `<pre><code${language}>${escapeHtml(typeof fields.code === 'string' ? fields.code : '')}</code></pre>`
      }
      return ''
    }
    case 'root':
      return renderChildren(node)
    default:
      if (Array.isArray(node.children)) return renderChildren(node)
      if (typeof node.text === 'string') return renderText(node)
      return ''
  }
}

export function renderLexical(content: unknown): string {
  const root = (content as { root?: LexicalNode } | null | undefined)?.root
  if (!root || !Array.isArray(root.children)) return ''
  return root.children.map(renderNode).join('')
}
