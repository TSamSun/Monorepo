import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-001 T-004 清理死样式（architecture §6.1）并以静态断言保护共享规则（§6.2）
// 覆盖测试：T-10 静态部分（`.section-head > p` 规则仍在）、T-15 静态部分（死规则已移除 + 共享规则保留）
// T-14a「SiteFooter.astro 相对基线零 diff」历史守卫已按 FEAT-006（Q-D2 已确认，details ADR-6）退役：
// 页脚作品列/导航改版经用户确认纳入 AC-003，该零 diff 守卫与已确认改动必然冲突；其余 CSS 静态契约保留。
//
// 口径来源：03-design/architecture.md §6.1 删除清单、§6.2 保留清单；03-design/test-strategy.md §5（T-14a/T-15）
// 以及任务说明「T-003 报告注明 T-10 静态断言移交 T-004」。

const REPO_ROOT = path.resolve(__dirname, '../..')
const CSS_DIR = path.join(REPO_ROOT, 'apps/web/src/styles')

const css07b = readFileSync(path.join(CSS_DIR, 'style-07b.css'), 'utf-8')
const cssExtra = readFileSync(path.join(CSS_DIR, 'style-07b-extra.css'), 'utf-8')

// 以初始行/组定位并截取一条规则块（选择器列表 + 声明块）。
function extractRuleBlock(css: string, startsWith: string): string | null {
  const start = css.indexOf(startsWith)
  if (start < 0) return null
  const end = css.indexOf('}', start)
  if (end < 0) return null
  return css.slice(start, end + 1)
}

// FEAT-006（Q-D2）：T-14a SiteFooter 零 diff 守卫已退役（被 FEAT-006 AC-003 页脚改版取代），不再断言 SiteFooter diff。

test.describe('源码级静态契约（source-contract）', () => {
  // ---------- T-15 静态部分 ----------
  test('T-15 静态：architecture §6.1 死选择器已从两 CSS 移除', () => {
    // 仅服务被删元素的选择器（architecture §6.1）：此后不得再出现（含响应式覆写与暗色覆写）
    const deadIn07b = [
      '.hero-topline', // 覆盖 .hero-topline / -mid / -right / -right i 及 ≤760 响应式行
      '.about-by',
      '.about-facts', // 覆盖 .about-facts div/dt/dd 与 ≤760 覆写
      '.newsletter-meta',
    ]
    for (const token of deadIn07b) {
      expect(css07b.includes(token), `style-07b.css 不应再包含 ${token}`).toBe(false)
    }

    const deadInExtra = [
      '.hero-topline',
      '.about-by',
      '.about-facts', // 覆盖暗色覆写 html[data-theme="dark"] .about-facts div 与分组选择器行
      '.newsletter-meta', // 覆盖 .home-newsletter .newsletter-meta 死分支
      '.home-newsletter',
    ]
    for (const token of deadInExtra) {
      expect(cssExtra.includes(token), `style-07b-extra.css 不应再包含 ${token}`).toBe(false)
    }
  })

  // ---------- T-10 静态部分 + T-15 静态部分 ----------
  test('T-10/T-15 静态：architecture §6.2 共享与仍被使用的规则保留', () => {
    // 最高风险点（R-005/R-007）：产品详情页仍使用 `.section-head > p`，禁止删除
    expect(css07b, 'style-07b.css 应保留 .section-head > p 规则').toContain('.section-head > p')
    expect(css07b, 'style-07b.css 应保留 .section-head 基础规则').toContain('.section-head {')
    expect(css07b, 'style-07b.css 应保留 .section-head h2 规则').toContain('.section-head h2 {')
    // ≤760 响应式覆写保留
    expect(css07b).toContain('.section-head > p { text-align: left; max-width: none; }')

    // 产品/文章索引页仍使用 .page-topline（与 .hero-topline 不同类名）
    expect(css07b, 'style-07b.css 应保留 .page-topline 规则').toContain('.page-topline {')
    expect(css07b).toContain('.page-topline span:last-child')

    // 历史订阅表单样式不在本期清理授权内
    expect(css07b, 'style-07b.css 应保留 .newsletter-form 规则').toContain('.newsletter-form {')
    expect(css07b).toContain('.newsletter-form input {')
    expect(css07b, 'style-07b.css 应保留 .form-note 规则').toContain('.form-note {')

    // hero / about 其余规则保留（未标注内容，NG-2）
    expect(css07b).toContain('.hero-grid {')
    expect(css07b).toContain('.about-statement {')
    expect(css07b).toContain('.about-copy > p {')
    expect(css07b).toContain('.about-newsletter {')

    // CSS 变量共享主题 token 层保留（含暂无消费方的 --hero-faint）
    for (const variable of ['--hero-line:', '--hero-dim:', '--hero-faint:']) {
      expect(css07b, `style-07b.css 应保留 ${variable} 定义`).toContain(variable)
      expect(cssExtra, `style-07b-extra.css 应保留 ${variable} 暗色定义`).toContain(variable)
    }

    // 主题控件规则保留（T-002 已按 §5.2 适配，不得在 T-004 误删）
    for (const token of ['.theme-switch {', '.theme-switch button {', '.theme-switch button svg {', '.mobile-theme-switch {', '.mobile-theme-label {']) {
      expect(cssExtra, `style-07b-extra.css 应保留 ${token}`).toContain(token)
    }
  })

  // ---------- §6.1 extra 分组规则完整性的专项保护（R-005） ----------
  test('T-15 静态：extra 暗色分组规则仅摘除 .about-facts 一行，其余选择器与声明块原样保留', () => {
    const block = extractRuleBlock(cssExtra, 'html[data-theme="dark"] .article-end,')
    expect(block, 'extra 暗色分组规则（以 .article-end 起始）存在').not.toBeNull()
    if (!block) return

    const braceIndex = block.indexOf('{')
    const selectors = block
      .slice(0, braceIndex)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    expect(selectors).toEqual([
      'html[data-theme="dark"] .article-end',
      'html[data-theme="dark"] .section-head',
      'html[data-theme="dark"] .product-row',
      'html[data-theme="dark"] .blog-filters',
      'html[data-theme="dark"] .aside-block',
      'html[data-theme="dark"] .spec-table',
      'html[data-theme="dark"] .stats-strip',
      'html[data-theme="dark"] .product-quote',
      'html[data-theme="dark"] .faq-list',
    ])

    const declaration = block
      .slice(braceIndex + 1, -1)
      .trim()
      .replace(/\s+/g, ' ')
    expect(declaration, '分组声明块完整保留').toBe('border-color: var(--line);')
  })
})
