import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-001 跨页回归（cross-page.spec）
// T-002 建立本文件并落地测试 T-06（AC-006 移动面板主题切换）；
// T-005 扩展：T-14b、T-15、T-16、T-22、T-N6（test-strategy.md §5/§6、api-contract.md §2/§3）。
//
// 说明（T-005）：这些用例属于对既有实现/最终形态的回归验证（预期先绿），
// 不是 TDD 红→绿流程；依据 tasks.md T-005「均为回归验证性质，非 TDD 红绿流」例外口径。
// 若出现红 = 发现回归缺陷，按任务卡记录 DEF-xxx 并回改对应切片。

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')

interface FixtureProduct {
  name: string
  slug: string
  _status?: string
  features?: Array<{ id?: string; text?: string | null }>
}

interface FixturePost {
  title: string
  slug: string
}

const fixtureProducts = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'products.json'), 'utf-8')) as FixtureProduct[]
const fixturePosts = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'posts.json'), 'utf-8')) as FixturePost[]
// FEAT-006 T-002：products.json 新增 1 条草稿夹具（测 /works 未发布不出现）；前台列表只渲染已发布作品，计数按已发布夹具过滤
const publishedFixtureProducts = fixtureProducts.filter((product) => product._status !== 'draft')
const primaryProduct = publishedFixtureProducts[0]
const detailPath = `/products/${primaryProduct.slug}`

const THEME_STORAGE_KEY = 'aicoglab-theme'
// SiteFooter.astro `.footer-note` 原样文本与 br 结构（T-14b / T-N6 / AC-014）
const FOOTER_NOTE_TEXT = 'Astro + Payload + PostgreSQL。本地优先，静态优先，不追踪读者。'
const FOOTER_NOTE_HTML_RE = /^Astro \+ Payload \+ PostgreSQL。<br\s*\/?>本地优先，静态优先，不追踪读者。$/
const BASE_ORIGIN = 'http://127.0.0.1:4399'

interface ThemeButtonState {
  set: string | null
  pressed: string | null
  active: boolean
  zone: 'header' | 'mobile' | 'other'
}

interface ThemeSnapshot {
  theme: string | null
  storage: string | null
  buttons: ThemeButtonState[]
}

async function readThemeSnapshot(page: Page): Promise<ThemeSnapshot> {
  return page.evaluate((key) => {
    const html = document.documentElement
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-set]')).map((btn) => ({
      set: btn.getAttribute('data-theme-set'),
      pressed: btn.getAttribute('aria-pressed'),
      active: btn.classList.contains('is-active'),
      zone: (btn.closest('.header-actions')
        ? 'header'
        : btn.closest('.mobile-theme-switch')
          ? 'mobile'
          : 'other') as ThemeButtonState['zone'],
    }))
    return {
      theme: html.dataset.theme ?? null,
      storage: (() => {
        try {
          return window.localStorage.getItem(key)
        } catch {
          return null
        }
      })(),
      buttons,
    }
  }, THEME_STORAGE_KEY)
}

/** 断言 4 枚按钮（header 2 + mobile 2）的 aria-pressed/is-active 均指向当前解析主题。 */
function expectAllButtonsSynced(snapshot: ThemeSnapshot, resolved: 'light' | 'dark'): void {
  expect(snapshot.buttons, '全页 [data-theme-set] 共 4 枚').toHaveLength(4)
  for (const btn of snapshot.buttons) {
    const selected = btn.set === resolved
    expect(btn.pressed, `${btn.zone} ${btn.set} aria-pressed`).toBe(String(selected))
    expect(btn.active, `${btn.zone} ${btn.set} is-active`).toBe(selected)
  }
}

/** 页面上两处主题组（header + 移动面板）同构：各恰 2 枚图标按钮、无文字节点、无 system 档。 */
async function expectThemeControlsIsomorphic(page: Page): Promise<void> {
  for (const groupSelector of ['.header-actions .theme-switch', '.mobile-theme-switch .theme-switch']) {
    const group = page.locator(groupSelector)
    await expect(group.locator('button'), `${groupSelector} 按钮数`).toHaveCount(2)
    await expect(group.locator('[data-theme-set="system"]')).toHaveCount(0)
    for (const set of ['light', 'dark'] as const) {
      const btn = group.locator(`button[data-theme-set="${set}"]`)
      await expect(btn.locator('svg'), `${groupSelector} ${set} 仅 1 个 SVG`).toHaveCount(1)
      expect(((await btn.textContent()) ?? '').trim(), `${groupSelector} ${set} 无文字节点`).toBe('')
      await expect(btn).toHaveAttribute('aria-label', set === 'light' ? '亮色主题' : '暗色主题')
    }
  }
  await expect(page.locator('.header-actions .theme-switch')).toBeVisible()
  await expect(page.locator('.mobile-theme-label')).toHaveText('主题')
}

function isMobileViewport(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) <= 960
}

/** 按视口选择可交互的主题控件：移动视口走移动面板按钮（顺带验证面板同构可用），桌面视口走 header 按钮。 */
async function clickThemeViaViewport(page: Page, set: 'light' | 'dark'): Promise<void> {
  if (isMobileViewport(page)) {
    const panel = page.locator('[data-mobile-nav]')
    if (!(await panel.isVisible())) {
      await page.locator('[data-nav-toggle]').click()
      await expect(panel).toBeVisible()
    }
    await panel.locator(`.mobile-theme-switch .theme-switch button[data-theme-set="${set}"]`).click()
  } else {
    await page.locator(`.header-actions .theme-switch button[data-theme-set="${set}"]`).click()
  }
}

/** 真实点击站内导航链接（桌面走 `.desktop-nav`，移动视口展开面板走 `#mobile-nav`），验证跨页导航偏好保留。 */
async function navigateViaSiteLink(page: Page, href: '/products' | '/blog'): Promise<void> {
  if (isMobileViewport(page)) {
    const panel = page.locator('[data-mobile-nav]')
    if (!(await panel.isVisible())) {
      await page.locator('[data-nav-toggle]').click()
      await expect(panel).toBeVisible()
    }
    await panel.locator(`nav a[href="${href}"]`).click()
  } else {
    await page.locator(`.desktop-nav a[href="${href}"]`).click()
  }
  await page.waitForURL((url) => url.pathname === href)
}

/** `.footer-note` 原样文本与 `<br>` 结构（AC-014 / T-14b / T-N6）。 */
async function expectFooterNoteIntact(page: Page): Promise<void> {
  const note = page.locator('.footer-note')
  await expect(note, '.footer-note 应恰有 1 个').toHaveCount(1)
  await expect(note).toBeVisible()
  const snapshot = await note.evaluate((el) => ({ text: el.textContent, html: el.innerHTML }))
  expect(snapshot.text, '.footer-note 文本原样').toBe(FOOTER_NOTE_TEXT)
  expect(snapshot.html, '.footer-note 含 br 结构').toMatch(FOOTER_NOTE_HTML_RE)
}

test.describe('跨页回归（cross-page）', () => {
  // ---------- T-06 AC-006 ----------
  test('T-06 AC-006 移动面板主题切换：2 枚图标按钮、无文字按钮、「主题」标签保留、点选一致、Esc 关闭不受影响', async ({
    page,
  }) => {
    const size = page.viewportSize()
    test.skip(!size || size.width > 600, 'T-06 仅移动视口 390（mobile project）')

    await page.goto('/')
    const panel = page.locator('[data-mobile-nav]')
    await expect(panel).toBeHidden()

    // 打开移动面板
    const toggle = page.locator('[data-nav-toggle]')
    await toggle.click()
    await expect(panel).toBeVisible()
    await expect(page.locator('body')).toHaveClass(/nav-open/)

    // 行标签「主题」保留（Q-003）
    await expect(page.locator('.mobile-theme-label')).toHaveText('主题')

    const mobileGroup = page.locator('.mobile-theme-switch .theme-switch')
    const buttons = mobileGroup.locator('button')
    await expect(buttons).toHaveCount(2)
    await expect(mobileGroup.locator('[data-theme-set="light"]')).toHaveCount(1)
    await expect(mobileGroup.locator('[data-theme-set="dark"]')).toHaveCount(1)
    await expect(mobileGroup.locator('[data-theme-set="system"]')).toHaveCount(0)

    for (const set of ['light', 'dark'] as const) {
      const btn = mobileGroup.locator(`button[data-theme-set="${set}"]`)
      await expect(btn, `${set} 按钮可见`).toBeVisible()
      await expect(btn.locator('svg')).toHaveCount(1)
      expect(((await btn.textContent()) ?? '').trim(), `${set} 按钮无文字节点`).toBe('')
      const label = set === 'light' ? '亮色主题' : '暗色主题'
      await expect(btn).toHaveAttribute('aria-label', label)
      await expect(btn).toHaveAttribute('title', label)
    }

    // 面板主题区无文字按钮文案（仅行标签「主题」）
    const switchText = (await page.locator('.mobile-theme-switch').textContent()) ?? ''
    expect(switchText).toContain('主题')
    for (const word of ['亮色', '暗色', '跟随系统', '系统']) {
      expect(switchText, `移动主题区不应含「${word}」`).not.toContain(word)
    }

    // 点选行为与桌面一致：点月亮 → 暗色；点太阳 → 亮色；4 枚按钮同步
    const sun = mobileGroup.locator('button[data-theme-set="light"]')
    const moon = mobileGroup.locator('button[data-theme-set="dark"]')

    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
    for (const selector of [
      '.header-actions .theme-switch button[data-theme-set="dark"]',
      '.mobile-theme-switch .theme-switch button[data-theme-set="dark"]',
    ]) {
      await expect(page.locator(selector)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator(selector)).toHaveClass(/is-active/)
    }
    for (const selector of [
      '.header-actions .theme-switch button[data-theme-set="light"]',
      '.mobile-theme-switch .theme-switch button[data-theme-set="light"]',
    ]) {
      await expect(page.locator(selector)).toHaveAttribute('aria-pressed', 'false')
    }

    await sun.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    for (const selector of [
      '.header-actions .theme-switch button[data-theme-set="light"]',
      '.mobile-theme-switch .theme-switch button[data-theme-set="light"]',
    ]) {
      await expect(page.locator(selector)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator(selector)).toHaveClass(/is-active/)
    }

    // Esc 关闭面板不受影响
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(page.locator('body')).not.toHaveClass(/nav-open/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  })

  // ---------- T-14b AC-014 ----------
  test('T-14b AC-014 首页/产品索引/文章列表/404/产品详情各页 .footer-note 文本与 br 结构原样', async ({ page }) => {
    for (const target of ['/', '/products', '/blog', '/404', detailPath]) {
      const response = await page.goto(target)
      expect(response, `${target} 有响应`).not.toBeNull()
      // /404 按设计返回 404 状态码（404.astro 显式设置）；其余页面应为 200
      const expectedStatus = target === '/404' ? 404 : 200
      expect(response?.status(), `${target} 状态码`).toBe(expectedStatus)
      await expectFooterNoteIntact(page)
    }
  })

  // ---------- T-15 AC-015 ----------
  test('T-15 AC-015 各页 200、main 关键结构存在、详情页 .section-head > p 保留、/products .page-topline 存在', async ({
    page,
  }) => {
    // /
    let response = await page.goto('/')
    expect(response?.status(), '/ 状态').toBe(200)
    await expect(page.locator('main#main')).toHaveCount(1)
    await expect(page.locator('.hero-grid')).toHaveCount(1)
    await expect(page.locator('#products .section-head')).toHaveCount(1)
    await expect(page.locator('#writing')).toHaveCount(1)
    await expect(page.locator('#about')).toHaveCount(1)

    // /products
    response = await page.goto('/products')
    expect(response?.status(), '/products 状态').toBe(200)
    await expect(page.locator('main#main.products-page')).toHaveCount(1)
    await expect(page.locator('.page-topline'), '/products .page-topline').toHaveCount(1)
    await expect(page.locator('.page-topline')).toBeVisible()
    await expect(page.locator('.products-index .product-row')).toHaveCount(publishedFixtureProducts.length)
    await expect(page.locator('.download-band')).toHaveCount(1)

    // /blog
    response = await page.goto('/blog')
    expect(response?.status(), '/blog 状态').toBe(200)
    await expect(page.locator('main#main.blog-page')).toHaveCount(1)
    await expect(page.locator('.page-topline')).toHaveCount(1)
    await expect(page.locator('.blog-list .post-item')).toHaveCount(fixturePosts.length)
    await expect(page.locator('.blog-aside')).toHaveCount(1)

    // /products/<夹具 slug>：详情页 `.section-head > p` 必须保留（AC-010/015，R-007）
    response = await page.goto(detailPath)
    expect(response?.status(), `${detailPath} 状态`).toBe(200)
    await expect(page.locator('main#main.product-page')).toHaveCount(1)
    await expect(page.locator('h1')).toContainText(primaryProduct.name)
    const featureIntro = page.locator('.product-features .section-head > p')
    await expect(featureIntro, '详情页 .section-head > p 计数 ≥1').toHaveCount(1)
    await expect(featureIntro).toBeVisible()
    await expect(featureIntro).toContainText(primaryProduct.name)
    // 共享规则计算样式生效（样式未被误删）
    const introStyles = await featureIntro.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { textAlign: cs.textAlign, fontSize: cs.fontSize }
    })
    expect(parseFloat(introStyles.fontSize), '详情页 .section-head > p 字号 > 0').toBeGreaterThan(0)
  })

  // ---------- T-N6 未知路由 404 兜底 ----------
  test('T-N6 AC-015 未知路由返回 404 页、header 主题控件可用、footer-note 原样', async ({ page }) => {
    const response = await page.goto('/no-such-route-for-tn6')
    expect(response?.status(), '未知路由状态码').toBe(404)
    await expect(page.locator('main#main')).toHaveCount(1)
    await expect(page.locator('.empty-panel')).toHaveCount(1)
    await expect(page.locator('.empty-panel .eyebrow')).toContainText('404 / NOT FOUND')
    await expectFooterNoteIntact(page)

    // header 主题控件可用：两枚图标按钮，点选切换生效，4 枚按钮同步，可往返
    await expectThemeControlsIsomorphic(page)
    const headerGroup = page.locator('.header-actions .theme-switch')
    await headerGroup.locator('button[data-theme-set="dark"]').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const darkState = await readThemeSnapshot(page)
    expect(darkState.storage).toBe('dark')
    expectAllButtonsSynced(darkState, 'dark')

    await headerGroup.locator('button[data-theme-set="light"]').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const lightState = await readThemeSnapshot(page)
    expect(lightState.storage).toBe('light')
    expectAllButtonsSynced(lightState, 'light')
  })

  // ---------- T-16 AC-016 ----------
  test('T-16 AC-016 /products 与 /blog：双主题组同构 2 图标按钮、点选切换生效、真实跨页导航偏好保留', async ({ page }) => {
    // /products
    let response = await page.goto('/products')
    expect(response?.status(), '/products 状态').toBe(200)
    await expectThemeControlsIsomorphic(page)

    await clickThemeViaViewport(page, 'dark')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark')
    expectAllButtonsSynced(await readThemeSnapshot(page), 'dark')

    // 跨页导航 /products → /blog（真实点击站内导航链接）：偏好保留（同一 localStorage 键）
    await navigateViaSiteLink(page, '/blog')
    await expect(page.locator('main#main.blog-page')).toHaveCount(1)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark')
    await expectThemeControlsIsomorphic(page)
    expectAllButtonsSynced(await readThemeSnapshot(page), 'dark')

    // /blog 点选切换生效（亮色 → 暗色）
    await clickThemeViaViewport(page, 'light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('light')
    expectAllButtonsSynced(await readThemeSnapshot(page), 'light')

    await clickThemeViaViewport(page, 'dark')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark')
    expectAllButtonsSynced(await readThemeSnapshot(page), 'dark')

    // 跨页导航 /blog → /products：再次保留暗色偏好
    await navigateViaSiteLink(page, '/products')
    await expect(page.locator('main#main.products-page')).toHaveCount(1)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_STORAGE_KEY)).toBe('dark')
    expectAllButtonsSynced(await readThemeSnapshot(page), 'dark')
  })

  // ---------- T-22 AC-025 ----------
  test('T-22 AC-025 首页与产品详情页全量请求同源 127.0.0.1:4399、无第三方域', async ({ page }) => {
    const requestUrls: string[] = []
    page.on('request', (request) => requestUrls.push(request.url()))

    for (const target of ['/', detailPath]) {
      requestUrls.length = 0
      const response = await page.goto(target, { waitUntil: 'networkidle' })
      expect(response?.status(), `${target} 状态`).toBe(200)
      expect(requestUrls.length, `${target} 收集到实际请求`).toBeGreaterThan(0)

      for (const rawUrl of requestUrls) {
        let parsed: URL
        try {
          parsed = new URL(rawUrl)
        } catch {
          throw new Error(`无法解析请求 URL：${rawUrl}`)
        }
        expect(parsed.origin, `${target} 请求应同源（无第三方域）：${rawUrl}`).toBe(BASE_ORIGIN)
      }
    }
  })
})
