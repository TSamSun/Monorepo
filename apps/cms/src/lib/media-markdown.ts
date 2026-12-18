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
  const captionHtml = [
    caption ? escapeHtml(caption) : '',
    credit ? `<span class="figure-credit">图源：${escapeHtml(credit)}</span>` : '',
  ]
    .filter(Boolean)
    .join(' ')
  return [
    '<figure class="article-figure">',
    `  <img src="${escapeHtml(input.url)}" alt="${escapeHtml(alt)}" loading="lazy" />`,
    captionHtml ? `  <figcaption>${captionHtml}</figcaption>` : '',
    '</figure>',
  ]
    .filter(Boolean)
    .join('\n')
}
