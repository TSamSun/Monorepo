type LexicalNode = Record<string, unknown>

const FORMAT_BOLD = 1
const FORMAT_ITALIC = 2
const FORMAT_STRIKETHROUGH = 4
const FORMAT_UNDERLINE = 8
const FORMAT_CODE = 16
const FORMAT_SUBSCRIPT = 32
const FORMAT_SUPERSCRIPT = 64

function asRecord(value: unknown): LexicalNode | null {
  return value && typeof value === 'object' ? (value as LexicalNode) : null
}

function childrenOf(node: LexicalNode): LexicalNode[] {
  return Array.isArray(node.children)
    ? node.children.map(asRecord).filter((child): child is LexicalNode => Boolean(child))
    : []
}

function formatText(text: string, format: number): string {
  let output = text
  if (format & FORMAT_CODE) output = `\`${output}\``
  if (format & FORMAT_BOLD) output = `**${output}**`
  if (format & FORMAT_ITALIC) output = `*${output}*`
  if (format & FORMAT_STRIKETHROUGH) output = `~~${output}~~`
  if (format & FORMAT_UNDERLINE) output = `<u>${output}</u>`
  if (format & FORMAT_SUBSCRIPT) output = `<sub>${output}</sub>`
  if (format & FORMAT_SUPERSCRIPT) output = `<sup>${output}</sup>`
  return output
}

function uploadToMarkdown(node: LexicalNode): string {
  const fields = asRecord(asRecord(node.value)?.fields) || asRecord(node.fields) || {}
  const url = typeof fields.url === 'string' ? fields.url : ''
  const alt = typeof fields.alt === 'string' ? fields.alt : ''
  if (!url) return ''
  return `![${alt}](${url})`
}

function serializeInline(node: LexicalNode): string {
  const type = typeof node.type === 'string' ? node.type : ''
  if (type === 'text') {
    const text = typeof node.text === 'string' ? node.text : ''
    const format = typeof node.format === 'number' ? node.format : 0
    return formatText(text, format)
  }
  if (type === 'linebreak') return '\n'
  if (type === 'link') {
    const fields = asRecord(node.fields) || {}
    const url = typeof fields.url === 'string' ? fields.url : ''
    const label = childrenOf(node).map(serializeInline).join('')
    if (!url) return label
    return `[${label || url}](${url})`
  }
  if (type === 'upload') return uploadToMarkdown(node)
  if (type === 'paragraph' || type === 'heading' || type === 'quote' || type === 'listitem') {
    return childrenOf(node).map(serializeInline).join('')
  }
  const children = childrenOf(node)
  if (children.length) return children.map(serializeInline).join('')
  return typeof node.text === 'string' ? node.text : ''
}

function serializeList(node: LexicalNode, depth: number): string {
  const listType = typeof node.listType === 'string' ? node.listType : 'bullet'
  const indent = '  '.repeat(depth)
  const items: string[] = []
  let number = 1
  for (const item of childrenOf(node)) {
    const itemChildren = childrenOf(item)
    const inlineParts: string[] = []
    const nestedLists: string[] = []
    for (const child of itemChildren) {
      if (child.type === 'list') {
        nestedLists.push(serializeList(child, depth + 1))
      } else {
        inlineParts.push(serializeInline(child))
      }
    }
    let prefix = `${indent}- `
    if (listType === 'number') prefix = `${indent}${number}. `
    else if (listType === 'check') {
      const checked = item.checked === true || item.checked === 'true'
      prefix = `${indent}- [${checked ? 'x' : ' '}] `
    }
    number += 1
    const line = `${prefix}${inlineParts.join('')}`.trimEnd()
    if (line.trim()) items.push(line)
    if (nestedLists.length) items.push(...nestedLists)
  }
  return items.join('\n')
}

function serializeBlock(node: LexicalNode, depth = 0): string {
  const type = typeof node.type === 'string' ? node.type : ''
  if (type === 'root') {
    return childrenOf(node)
      .map((child) => serializeBlock(child, depth))
      .filter((part) => part.trim())
      .join('\n\n')
  }
  if (type === 'paragraph') {
    return childrenOf(node).map(serializeInline).join('')
  }
  if (type === 'heading') {
    const tag = typeof node.tag === 'string' ? node.tag.toLowerCase() : 'h2'
    const level = Number(tag.replace('h', '')) || 2
    return `${'#'.repeat(Math.min(6, Math.max(1, level)))} ${childrenOf(node)
      .map(serializeInline)
      .join('')}`
  }
  if (type === 'quote') {
    const inner = childrenOf(node)
      .map((child) => serializeBlock(child, depth))
      .filter((part) => part.trim())
      .join('\n')
    return inner
      .split('\n')
      .map((line) => `> ${line}`.trimEnd())
      .join('\n')
  }
  if (type === 'list') return serializeList(node, depth)
  if (type === 'listitem') return childrenOf(node).map(serializeInline).join('')
  if (type === 'horizontalrule' || type === 'horizontal-rule') return '---'
  if (type === 'code' || type === 'code-highlight') {
    const code = childrenOf(node)
      .map((child) => (typeof child.text === 'string' ? child.text : serializeInline(child)))
      .join('')
    return `\`\`\`\n${code}\n\`\`\``
  }
  if (type === 'block') {
    const fields = asRecord(node.fields) || {}
    if (fields.blockType === 'Code') {
      const code = typeof fields.code === 'string' ? fields.code : ''
      const language = typeof fields.language === 'string' ? fields.language : ''
      return `\`\`\`${language}\n${code}\n\`\`\``
    }
    const inner = childrenOf(node).map((child) => serializeBlock(child, depth)).join('\n\n')
    return inner
  }
  if (type === 'upload') return uploadToMarkdown(node)
  if (type === 'linebreak') return ''
  const children = childrenOf(node)
  if (children.length) {
    return children.map((child) => serializeBlock(child, depth)).join('\n\n')
  }
  return serializeInline(node)
}

/** 将 Lexical JSON 粗略转换为 Markdown，用于导入 Markdown 时「追加」到现有 Lexical 正文。 */
export function lexicalToMarkdown(value: unknown): string {
  const record = asRecord(value)
  if (!record) return ''
  const root = asRecord(record.root) || record
  if (!root) return ''
  return serializeBlock(root).replace(/\n{3,}/g, '\n\n').trim()
}
