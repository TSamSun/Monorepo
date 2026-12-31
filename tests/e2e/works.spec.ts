import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-006 T-002 AC-002：/works 作品展示页（SSG + 排序 + 外链 + SEO）
// 夹具：tests/fixtures/cms/products.json（已发布 4 条：sortOrder 5/10 + 两条 sortOrder 为空的按 publishedAt 倒序；草稿 1 条不出现）
// 空态（无已发布作品）在 stub 恒返回夹具的 harness 下无法自动化，列入报告与验收清单作为人工验证步骤。

interface FixtureWork {
  name: string
  slug: string
  summary?: string | null
  linkUrl?: string | null
  sortOrder?: number | null
  coverUrl?: string | null
  tags?: string[] | null
  publishedAt?: string | null
  _status?: string
}

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')
const allFixtures = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'products.json'), 'utf-8')) as FixtureWork[]
const publishedFixtures = allFixtures.filter(
  (work) => work._status === 'published' || work._status === undefined,
)
const draftFixtures = allFixtures.filter((work) => work._status === 'draft')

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

const orderedFixtures = expectedOrder(publishedFixtures)

test.describe('作品展示页 /works（AC-002）', () => {
  test('夹具前提：存在已发布作品、含不同 sortOrder 与空 sortOrder 对、含草稿', () => {
    expect(publishedFixtures.length).toBeGreaterThanOrEqual(4)
    const numeric = publishedFixtures.filter((work) => typeof work.sortOrder === 'number')
    expect(numeric.length, '至少两条有 sortOrder 以验证升序').toBeGreaterThanOrEqual(2)
    expect(new Set(numeric.map((work) => work.sortOrder)).size, 'sortOrder 存在不同值').toBeGreaterThanOrEqual(2)
    expect(
      publishedFixtures.filter((work) => work.sortOrder == null).length,
      '至少两条 sortOrder 为空以验证 publishedAt 倒序',
    ).toBeGreaterThanOrEqual(2)
    expect(draftFixtures.length, '至少一条草稿夹具').toBeGreaterThanOrEqual(1)
    for (const work of orderedFixtures) {
      expect(work.linkUrl, `${work.slug} 夹具应有合法 linkUrl`).toMatch(/^https?:\/\//)
    }
  })

  test('GET /works 返回 200（SSG），页头与 canonical/title/description 为作品口径', async ({ page }) => {
    const response = await page.goto('/works')
    expect(response?.status()).toBe(200)
    await expect(page.locator('main#main.works-page')).toHaveCount(1)
    await expect(page.locator('body')).toHaveClass(/page-works/)

    // 页头版式
    await expect(page.locator('.page-head .page-topline')).toContainText(`WORKS // ${String(publishedFixtures.length).padStart(2, '0')}`)
    await expect(page.locator('.page-head .eyebrow')).toHaveText('WORKS / 作品索引')
    const readout = page.locator('.page-head .hero-readout')
    for (const label of ['WORKS', 'PAGES', 'LOCAL', 'UPDATED']) {
      await expect(readout.locator('dt').filter({ hasText: label })).toHaveCount(1)
    }

    // SEO
    expect(await page.title()).toBe('作品 — 作品索引 | AICOGLAB')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://aicoglab.com/works')
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    expect(description, 'meta description 非空').toBeTruthy()
    expect(description, 'meta description 为作品口径').toContain('作品')
    expect(description, 'meta description 不含产品口径').not.toContain('产品')
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
  })

  test('卡片数=已发布夹具数，未发布草稿不出现', async ({ page }) => {
    await page.goto('/works')
    const cards = page.locator('.work-grid > article.work-card')
    await expect(cards).toHaveCount(publishedFixtures.length)

    const bodyText = (await page.locator('main#main').textContent()) ?? ''
    for (const draft of draftFixtures) {
      expect(bodyText, `草稿 ${draft.slug} 不应出现在 /works`).not.toContain(draft.name)
      expect(bodyText, `草稿 ${draft.slug} 的链接不应出现`).not.toContain(draft.linkUrl ?? '\u0000')
    }
  })

  test('排序：sortOrder 升序，相同/空按 publishedAt 倒序（草稿排除）', async ({ page }) => {
    await page.goto('/works')
    const cards = page.locator('.work-grid > article.work-card')
    await expect(cards).toHaveCount(orderedFixtures.length)

    for (let i = 0; i < orderedFixtures.length; i += 1) {
      await expect(
        cards.nth(i).locator('h3'),
        `第 ${i + 1} 张卡片应为 ${orderedFixtures[i].name}（slug=${orderedFixtures[i].slug}）`,
      ).toContainText(orderedFixtures[i].name)
    }

    // 明确断言关键相对顺序：有 sortOrder 的排在有值者之后按 publishedAt 倒序
    const sortedSlugs = orderedFixtures.map((work) => work.slug)
    expect(sortedSlugs.indexOf('codepath')).toBeLessThan(sortedSlugs.indexOf('inknote'))
    expect(sortedSlugs.indexOf('stillnote')).toBeLessThan(sortedSlugs.indexOf('trailog'))
    expect(sortedSlugs.indexOf('inknote')).toBeLessThan(sortedSlugs.indexOf('stillnote'))
  })

  test('每张卡片：封面占位、W-nn 序号、time[datetime]、作品名/简介/标签、外链三属性', async ({ page }) => {
    await page.goto('/works')
    const cards = page.locator('.work-grid > article.work-card')

    for (let i = 0; i < orderedFixtures.length; i += 1) {
      const work = orderedFixtures[i]
      const card = cards.nth(i)
      const index = String(i + 1).padStart(2, '0')

      // 序号
      await expect(card.locator('.work-code'), `第 ${i + 1} 张卡片序号`).toHaveText(`W-${index}`)

      // 发布时间
      const time = card.locator('time')
      await expect(time).toHaveAttribute('datetime', work.publishedAt ?? '')
      expect(((await time.textContent()) ?? '').trim(), '发布时间文本非空').not.toBe('')

      // 作品名（副行首个标签）
      const heading = card.locator('h3')
      await expect(heading).toContainText(work.name)
      const firstTag = (work.tags ?? []).filter(Boolean)[0]
      if (firstTag) {
        await expect(heading.locator('small')).toHaveText(firstTag)
      }

      // 简介（CMS 实际 summary；空则兜底文案）
      const summary = work.summary?.trim() ? work.summary.trim() : '作品简介即将补充。'
      await expect(card.locator('.work-summary')).toHaveText(summary)

      // 标签 chips
      const tags = (work.tags ?? []).filter(Boolean)
      const chips = card.locator('.work-tags span')
      await expect(chips).toHaveCount(tags.length)
      for (let t = 0; t < tags.length; t += 1) {
        await expect(chips.nth(t)).toHaveText(tags[t])
      }

      // 封面：夹具 coverUrl 为空 → 占位组合（role=img + aria-label 含「占位画（无封面）」）
      if (!work.coverUrl) {
        const placeholder = card.locator('.work-cover-placeholder')
        await expect(placeholder).toHaveAttribute('role', 'img')
        await expect(placeholder).toHaveAttribute('aria-label', /占位画（无封面）/)
        await expect(placeholder.locator('img[src="/assets/ink-mountain.svg"]')).toHaveCount(1)
        await expect(placeholder.locator('img[src="/assets/circuit-grid.svg"]')).toHaveCount(1)
      }

      // 底部注记 + 外链三属性
      await expect(card.locator('.work-ext-note')).toHaveText('外部子站 · 新窗口')
      const link = card.locator('a.work-link')
      await expect(link).toHaveCount(1)
      await expect(link).toHaveAttribute('href', work.linkUrl ?? '')
      await expect(link).toHaveAttribute('target', '_blank')
      const rel = (await link.getAttribute('rel')) ?? ''
      expect(rel.split(/\s+/), 'rel 含 noopener').toContain('noopener')
      expect(rel.split(/\s+/), 'rel 含 noreferrer').toContain('noreferrer')
      await expect(link).toContainText('访问作品')
      await expect(link).not.toHaveAttribute('aria-disabled', 'true')
    }
  })

  test('加载 /works 无 pageerror 与 console.error，当前视口无横向溢出', async ({ page }) => {
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })

    const response = await page.goto('/works', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    await expect(page.locator('.work-grid > article.work-card')).toHaveCount(publishedFixtures.length)

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(overflow.scrollWidth, '无横向溢出').toBeLessThanOrEqual(overflow.innerWidth)

    expect(pageErrors, 'pageerror').toEqual([])
    expect(consoleErrors, 'console.error').toEqual([])
  })

  // FEAT-006 T-006 AC-007：暗色主题冒烟（新页面暗色 token + 当前视口无横向溢出）
  test('暗色主题下 /works 正常渲染、body 为暗色 token 且无横向溢出', async ({ page, context }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem('aicoglab-theme', 'dark')
      } catch {
        // 忽略
      }
    })

    const response = await page.goto('/works', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('.work-grid > article.work-card')).toHaveCount(publishedFixtures.length)

    const state = await page.evaluate(() => {
      const card = document.querySelector('.work-card')
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardVisible: card ? (card as HTMLElement).offsetHeight > 0 : false,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }
    })
    // 暗色 --bg #0e1412（theme.spec DARK_BG 同口径）
    expect(state.bodyBg).toBe('rgb(14, 20, 18)')
    expect(state.cardVisible, '暗色下作品卡可见').toBe(true)
    expect(state.cardBg, '暗色下卡片使用 surface token（非亮色白）').not.toBe('rgb(255, 255, 255)')
    expect(state.scrollWidth, '暗色无横向溢出').toBeLessThanOrEqual(state.innerWidth)
    expect(pageErrors, 'pageerror').toEqual([])
  })
})
