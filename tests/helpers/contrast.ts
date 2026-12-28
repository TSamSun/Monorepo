/**
 * WCAG 2.1 相对亮度与对比度计算（供 T-18 / AC-021 使用：图标 currentColor vs 按钮背景 ≥ 3:1）。
 * 仅依赖原生能力，不引入额外依赖。
 *
 * 公式来源：WCAG 2.1 §1.4.3 / §1.4.11 定义的 relative luminance 与 contrast ratio。
 */

export interface Rgb {
  r: number
  g: number
  b: number
}

function clampChannel(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(255, Math.max(0, value))
}

/**
 * 解析 CSS 颜色字符串为 RGB。
 * 支持：`rgb(r, g, b)` / `rgba(r, g, b, a)`（getComputedStyle 的返回值）与 `#rgb`/`#rrggbb`。
 * 不支持的颜色格式（如 hsl()、命名色）返回 null，由调用方决定如何处理。
 */
export function parseCssColor(input: string): Rgb | null {
  const value = input.trim().toLowerCase()
  if (!value) return null

  const rgbMatch = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+[\d.%]+)?\s*\)$/)
  if (rgbMatch) {
    return {
      r: clampChannel(Number(rgbMatch[1])),
      g: clampChannel(Number(rgbMatch[2])),
      b: clampChannel(Number(rgbMatch[3])),
    }
  }

  const hexMatch = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)
  if (hexMatch) {
    const hex = hexMatch[1]
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
      }
    }
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    }
  }

  return null
}

function toRgb(input: string | Rgb): Rgb {
  if (typeof input !== 'string') return input
  const parsed = parseCssColor(input)
  if (!parsed) throw new Error(`unsupported CSS color: ${input}`)
  return parsed
}

/** WCAG 2.1 相对亮度（0 = 黑，1 = 白）。 */
export function relativeLuminance(color: string | Rgb): number {
  const { r, g, b } = toRgb(color)
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

/** WCAG 对比度（1 ~ 21），参数为前景色与背景色。 */
export function contrastRatio(foreground: string | Rgb, background: string | Rgb): number {
  const l1 = relativeLuminance(foreground)
  const l2 = relativeLuminance(background)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}
