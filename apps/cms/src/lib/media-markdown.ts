import { buildFigureHtml } from '@site/shared'

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function buildMarkdownFigure(input: {
  url: string
  alt?: string
  caption?: string
  credit?: string
}): string {
  const alt = (input.alt || '').trim()
  const caption = (input.caption || '').trim()
  const credit = (input.credit || '').trim()
  if (!caption && !credit) {
    return `![${alt.replace(/[\[\]]/g, '')}](${input.url})`
  }
  return buildFigureHtml({ url: input.url, alt, caption, credit })
}
