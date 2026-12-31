import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-006 T-003 AC-003（前台）：全站「作品」文案与导航
// 覆盖：主导航（桌面 + 移动）四项 href/文案与当前项高亮（aria-current）、首页 Hero/readout/#works 卡片外链、
// 页脚 SITEMAP/WORKS 列/全部作品 ↔ 外链属性、搜索弹窗空态文案、/、/works、/about、/blog 可见文案不含「产品」。
// 口径：文章正文/文章摘要属内容不受 AC-003 约束（原型 design-notes §6-7），走查时排除 `.article-body`/`[data-article-body]`/`.post-item p`；
//       T-004 已清理 /blog 侧栏 NEWSLETTER 与 meta 的「产品」文案，走查不再排除 `.aside-sub`（/blog 可见文案含侧栏须无「产品」）。

interface FixtureWork {
  name: string
  slug: string
  linkUrl?: string | null
  sortOrder?: number | null
  publishedAt?: string | null
  _status?: string
}

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')
const fixtureWorks = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'products.json'), 'utf-8')) as FixtureWork[]
const publishedWorks = fixtureWorks.filter((work) => work._status === 'published' || work._status === undefined)

/** 与实现独立的期望排序：sortOrder 升序（空/NaN 视为 +∞）→ publishedAt 倒序（缺失最旧）→ slug 字典序。 */
function expectedOrder(works: FixtureWork[]): FixtureWork[] {
  const orderOf = (work: FixtureWork): number =>
    typeof work.sortOrder === 'number' && !Number.isNaN(work.sortOrder) ? work.sortOrder : Number.POSITIVE_INFINITY
  return [...works].sort((a, b) => {
    const oa = orderOf(a)
    const ob = orderOf(b)
    if (oa !== ob) return oa < ob ? -1 : 1
    const pa = a.publishedAt ?? ''
    const pb = b.publishedAt ?? ''
    if (pa !== pb) return pa < pb ? 1 : -1
    if (a.slug !== b.slug) return a.slug < b.slug ? -1 : 1
    return 0
  })
}

const orderedWorks = expectedOrder(publishedWorks)

const NAV_ITEMS = [
  { href: '/', label: '首页', code: '01' },
  { href: '/works', label: '作品', code: '02' },
  { href: '/blog', label: '文章', code: '03' },
  { href: '/about', label: '关于', code: '04' },
] as const

function relIncludes(rel: string | null, token: string): boolean {
  return (rel ?? '').split(/\s+/).includes(token)
}

/** 采集页面可见文本（仅排除文章正文/摘要内容，按原型 design-notes §6-7 口径；不排除侧栏 NEWSLETTER）。 */
async function copyTextWithoutContent(page: Page): Promise<string> {
  return page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement
    for (const selector of [
      '.article-body',
      '[data-article-body]',
      '.post-item p',
      '.search-modal',
      'script',
      'style',
    ]) {
      clone.querySelectorAll(selector).forEach((el) => el.remove())
    }
    return clone.textContent ?? ''
  })
}

test.describe('站点文案与导航（site-copy.spec · AC-003）', () => {
  test('主导航（桌面 + 移动）四项 href/文案为 首页/作品/文章/关于', async ({ page }) => {
    await page.goto('/')

    const desktopLinks = page.locator('.desktop-nav a')
    await expect(desktopLinks).toHaveCount(NAV_ITEMS.length)
    const mobileLinks = page.locator('#mobile-nav nav a')
    await expect(mobileLinks).toHaveCount(NAV_ITEMS.length)

    for (let i = 0; i < NAV_ITEMS.length; i += 1) {
      const item = NAV_ITEMS[i]
      const desktop = desktopLinks.nth(i)
      await expect(desktop, `桌面导航第 ${i + 1} 项 href`).toHaveAttribute('href', item.href)
      await expect(desktop.locator('i'), `桌面导航第 ${i + 1} 项编号`).toHaveText(item.code)
      await expect(desktop, `桌面导航第 ${i + 1} 项文案`).toContainText(item.label)

      const mobile = mobileLinks.nth(i)
      await expect(mobile, `移动导航第 ${i + 1} 项 href`).toHaveAttribute('href', item.href)
      await expect(mobile.locator('span'), `移动导航第 ${i + 1} 项编号`).toHaveText(item.code)
      await expect(mobile, `移动导航第 ${i + 1} 项文案`).toContainText(item.label)
    }

    // 全站不再出现旧 /#about 与 /products 导航入口
    await expect(page.locator('.desktop-nav a[href="/products"]')).toHaveCount(0)
    await expect(page.locator('.desktop-nav a[href="/#about"]')).toHaveCount(0)
    await expect(page.locator('#mobile-nav a[href="/products"]')).toHaveCount(0)
    await expect(page.locator('#mobile-nav a[href="/#about"]')).toHaveCount(0)
  })

  test('/works 与 /about 当前项高亮（桌面 + 移动，is-active + aria-current=page）', async ({ page }) => {
    for (const target of ['/works', '/about'] as const) {
      const response = await page.goto(target)
      expect(response?.status(), `${target} 状态`).toBe(200)

      for (const item of NAV_ITEMS) {
        const active = item.href === target
        for (const scope of ['.desktop-nav', '#mobile-nav nav']) {
          const link = page.locator(`${scope} a[href="${item.href}"]`)
          if (active) {
            await expect(link, `${target} ${scope} ${item.href} is-active`).toHaveClass(/is-active/)
            await expect(link, `${target} ${scope} ${item.href} aria-current`).toHaveAttribute('aria-current', 'page')
          } else {
            await expect(link, `${target} ${scope} ${item.href} 不激活`).not.toHaveClass(/is-active/)
            await expect(link, `${target} ${scope} ${item.href} 无 aria-current`).not.toHaveAttribute(
              'aria-current',
              'page',
            )
          }
        }
      }
    }

    // 移动视口展开移动面板后当前项仍可见且高亮
    const size = page.viewportSize()
    if (size && size.width <= 960) {
      await page.goto('/about')
      await page.locator('[data-nav-toggle]').click()
      await expect(page.locator('[data-mobile-nav]')).toBeVisible()
      const aboutMobile = page.locator('#mobile-nav nav a[href="/about"]')
      await expect(aboutMobile).toBeVisible()
      await expect(aboutMobile).toHaveAttribute('aria-current', 'page')
    }
  })

  test('/blog/<slug> 归属「文章」高亮，/works 与 /about 不激活', async ({ page }) => {
    const response = await page.goto('/blog/local-first-system-notes')
    expect(response?.status(), '/blog/<slug> 状态').toBe(200)

    for (const scope of ['.desktop-nav', '#mobile-nav nav']) {
      await expect(page.locator(`${scope} a[href="/blog"]`)).toHaveAttribute('aria-current', 'page')
      await expect(page.locator(`${scope} a[href="/works"]`)).not.toHaveAttribute('aria-current', 'page')
      await expect(page.locator(`${scope} a[href="/about"]`)).not.toHaveAttribute('aria-current', 'page')
    }
  })

  test('首页 Hero「查看作品」→ /works、readout WORKS、#works 前 3 张卡片外链可达', async ({ page }) => {
    await page.goto('/')

    const heroPrimary = page.locator('.hero-actions a').first()
    await expect(heroPrimary).toHaveAttribute('href', '/works')
    await expect(heroPrimary).toContainText('查看作品')

    const readoutLabels = await page.locator('.hero-readout dt').allTextContents()
    expect(readoutLabels.map((label) => label.trim()), 'readout 含 WORKS').toContain('WORKS')
    expect(readoutLabels.map((label) => label.trim()), 'readout 不含 PRODUCTS').not.toContain('PRODUCTS')

    await expect(page.locator('#products')).toHaveCount(0)
    const section = page.locator('#works')
    await expect(section).toHaveCount(1)
    await expect(section.locator('.section-head .section-kicker')).toHaveText('01 // WORKS')

    const cards = section.locator('.work-grid > article.work-card')
    await expect(cards).toHaveCount(3)
    for (let i = 0; i < 3; i += 1) {
      const work = orderedWorks[i]
      const card = cards.nth(i)
      await expect(card.locator('h3')).toContainText(work.name)
      const link = card.locator('a.work-link')
      await expect(link, `首页第 ${i + 1} 张卡片外链`).toHaveCount(1)
      await expect(link).toHaveAttribute('href', work.linkUrl ?? '')
      await expect(link).toHaveAttribute('target', '_blank')
      const rel = await link.getAttribute('rel')
      expect(relIncludes(rel, 'noopener'), 'rel 含 noopener').toBe(true)
      expect(relIncludes(rel, 'noreferrer'), 'rel 含 noreferrer').toBe(true)
    }

    // 首页 meta description 为作品口径
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description ?? '', '首页 meta description 含「作品构建」').toContain('作品构建')
    expect(description ?? '', '首页 meta description 不含「产品构建」').not.toContain('产品')
  })

  test('页脚 SITEMAP 作品/关于、WORKS / 作品列前 3 作品外链与全部作品 ↗', async ({ page }) => {
    await page.goto('/works')

    const footer = page.locator('footer.site-footer')
    const sitemap = footer.locator('.footer-col').filter({ hasText: 'SITEMAP / 站点' })
    await expect(sitemap.locator('a[href="/works"]'), 'SITEMAP 作品').toHaveText('作品')
    await expect(sitemap.locator('a[href="/about"]'), 'SITEMAP 关于').toHaveText('关于')
    await expect(sitemap.locator('a[href="/products"]')).toHaveCount(0)
    await expect(sitemap.locator('a[href="/#about"]')).toHaveCount(0)

    const worksCol = footer.locator('.footer-col').filter({ hasText: 'WORKS / 作品' })
    await expect(worksCol).toHaveCount(1)
    await expect(worksCol.locator('.footer-label')).toHaveText('WORKS / 作品')

    for (let i = 0; i < 3; i += 1) {
      const work = orderedWorks[i]
      const link = worksCol.locator(`a[href="${work.linkUrl}"]`)
      await expect(link, `页脚第 ${i + 1} 个作品外链存在`).toHaveCount(1)
      await expect(link).toContainText(work.name)
      await expect(link).toContainText('↗')
      await expect(link).toHaveAttribute('target', '_blank')
      const rel = await link.getAttribute('rel')
      expect(relIncludes(rel, 'noopener'), '页脚外链 rel 含 noopener').toBe(true)
      expect(relIncludes(rel, 'noreferrer'), '页脚外链 rel 含 noreferrer').toBe(true)
    }

    const allWorks = worksCol.locator('a[href="/works"]')
    await expect(allWorks, '页脚全部作品入口').toHaveCount(1)
    await expect(allWorks).toContainText('全部作品')
    await expect(allWorks).toContainText('↗')

    // 旧产品文案不再出现
    const footerText = (await footer.textContent()) ?? ''
    expect(footerText).not.toContain('产品')
    expect(footerText).not.toContain('PRODUCTS')
  })

  test('搜索弹窗空态文案为「文章列表与作品索引」', async ({ page }) => {
    await page.goto('/')

    const size = page.viewportSize()
    if (size && size.width <= 960) {
      await page.locator('[data-nav-toggle]').click()
      await page.locator('[data-mobile-nav] [data-search-open]').click()
    } else {
      await page.locator('.header-actions [data-search-open]').click()
    }

    const modal = page.locator('.search-modal')
    await expect(modal).toBeVisible()
    const soon = modal.locator('.search-soon')
    await expect(soon).toContainText('文章列表与作品索引')
    const soonText = (await soon.textContent()) ?? ''
    expect(soonText).not.toContain('产品')
  })

  test('可见文案不含「产品」：/、/works、/about、/blog（含 /blog 侧栏 NEWSLETTER；仅排除文章正文/摘要内容）', async ({
    page,
  }) => {
    for (const target of ['/', '/works', '/about', '/blog']) {
      const response = await page.goto(target)
      expect(response?.status(), `${target} 状态`).toBe(200)
      const text = await copyTextWithoutContent(page)
      expect(text, `${target} 可见文案不应含「产品」`).not.toContain('产品')
    }
  })
})
