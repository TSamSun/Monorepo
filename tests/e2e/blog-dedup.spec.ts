import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-006 T-004 AC-006：/blog 标签去重
// 覆盖：/blog 无 .tag-cloud / [data-blog-filter-link]（唯一标签入口为左侧 .blog-filters）、
// 右侧栏 .aside-label 恰为 STATUS / 状态 + NEWSLETTER / 每月一封（STATUS 保留标签数量统计）、
// 左侧筛选点击 → 列表过滤 + is-active/aria-pressed + 计数行/sr-only 播报 + 「全部」恢复、
// /blog meta description 与 NEWSLETTER 文案为作品口径（无「产品」）、0 pageerror/console.error、无横向溢出。

interface FixturePost {
  slug: string
  title: string
  tags?: string[] | null
}

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')
const fixturePosts = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'posts.json'), 'utf-8')) as FixturePost[]

const tagCounts = new Map<string, number>()
for (const post of fixturePosts) {
  for (const tag of post.tags ?? []) {
    const clean = tag.trim()
    if (!clean) continue
    tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1)
  }
}
const tags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'))

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

test.describe('/blog 标签去重（AC-006）', () => {
  test('夹具前提：至少 2 个标签且存在多篇同标签文章', () => {
    expect(tags.length, '夹具至少 2 个标签').toBeGreaterThanOrEqual(2)
    expect(
      tags.some(([, count]) => count >= 2),
      '夹具至少一个标签命中多篇文章',
    ).toBe(true)
  })

  test('右侧栏无标签云（.tag-cloud/[data-blog-filter-link] count 0），aside-label 恰为 STATUS + NEWSLETTER', async ({
    page,
  }) => {
    const response = await page.goto('/blog')
    expect(response?.status(), '/blog 状态').toBe(200)

    await expect(page.locator('.tag-cloud')).toHaveCount(0)
    await expect(page.locator('.tag-cloud-btn')).toHaveCount(0)
    await expect(page.locator('[data-blog-filter-link]')).toHaveCount(0)

    const aside = page.locator('.blog-aside')
    await expect(aside).toHaveCount(1)
    await expect(aside.locator('.aside-block')).toHaveCount(2)
    const labels = (await aside.locator('.aside-label').allTextContents()).map((label) => label.trim())
    expect(labels, '右侧栏仅 STATUS 与 NEWSLETTER 两块').toEqual(['STATUS / 状态', 'NEWSLETTER / 每月一封'])

    // 左侧筛选是唯一标签入口：全部 + 各标签（带计数）
    const filters = page.locator('.blog-filters')
    await expect(filters).toHaveCount(1)
    await expect(filters).toHaveAttribute('role', 'group')
    await expect(filters).toHaveAttribute('aria-label', '按标签筛选')
    const filterButtons = filters.locator('[data-blog-filter]')
    await expect(filterButtons).toHaveCount(tags.length + 1)
    await expect(filters.locator('[data-blog-filter="all"] span')).toHaveText(pad(fixturePosts.length))
    for (const [tag, count] of tags) {
      const btn = filters.locator(`[data-blog-filter="${tag}"]`)
      await expect(btn, `左侧筛选含标签「${tag}」`).toHaveCount(1)
      await expect(btn.locator('span'), `标签「${tag}」计数`).toHaveText(pad(count))
    }

    // STATUS 仍保留「标签数量」统计行（数据由 tags 派生）
    const status = aside.locator('.aside-block').filter({ hasText: 'STATUS / 状态' })
    await expect(status.locator('li').filter({ hasText: '文章总数' })).toContainText(pad(fixturePosts.length))
    await expect(status.locator('li').filter({ hasText: '标签数量' })).toContainText(pad(tags.length))
  })

  test('meta description 与 NEWSLETTER 文案为作品口径（无「产品」），订阅占位禁用', async ({ page }) => {
    await page.goto('/blog')

    const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? ''
    expect(description, '/blog meta description 含「作品构建」').toContain('作品构建')
    expect(description, '/blog meta description 不含「产品」').not.toContain('产品')

    const asideText = (await page.locator('.blog-aside').textContent()) ?? ''
    expect(asideText, '右侧栏文本含「作品更新」').toContain('作品更新')
    expect(asideText, '右侧栏文本不含「产品」').not.toContain('产品')

    const card = page.locator('.blog-aside .aside-sub')
    await expect(card).toHaveCount(1)
    await expect(card.locator('.aside-label')).toHaveText('NEWSLETTER / 每月一封')
    await expect(card).toContainText('订阅功能即将开放')
    await expect(card.locator('button')).toBeDisabled()
  })

  test('左侧「按标签筛选」：点击 → 列表过滤 + is-active/aria-pressed + sr-only 播报；逐标签计数一致；「全部」恢复', async ({
    page,
  }) => {
    await page.goto('/blog')

    const filters = page.locator('.blog-filters')
    const allBtn = filters.locator('[data-blog-filter="all"]')
    const listItems = page.locator('.blog-list > li')
    const visibleItems = page.locator('.blog-list > li:visible')
    const status = page.locator('[data-blog-status]')

    await expect(allBtn).toHaveClass(/is-active/)
    await expect(allBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(listItems).toHaveCount(fixturePosts.length)
    await expect(visibleItems).toHaveCount(fixturePosts.length)
    await expect(page.locator('.blog-count-line')).toContainText(`共 ${fixturePosts.length} 篇文章`)

    for (const [tag, count] of tags) {
      const btn = filters.locator(`[data-blog-filter="${tag}"]`)
      await btn.click()

      await expect(btn, `点击「${tag}」后按钮高亮`).toHaveClass(/is-active/)
      await expect(btn, `点击「${tag}」后 aria-pressed`).toHaveAttribute('aria-pressed', 'true')
      await expect(allBtn, `点击「${tag}」后「全部」取消高亮`).not.toHaveClass(/is-active/)
      await expect(allBtn).toHaveAttribute('aria-pressed', 'false')
      for (const [otherTag] of tags) {
        if (otherTag === tag) continue
        const otherBtn = filters.locator(`[data-blog-filter="${otherTag}"]`)
        await expect(otherBtn).not.toHaveClass(/is-active/)
        await expect(otherBtn).toHaveAttribute('aria-pressed', 'false')
      }

      const matching = fixturePosts.filter((post) =>
        (post.tags ?? []).map((value) => value.trim()).includes(tag),
      )
      expect(matching.length, `夹具「${tag}」命中数`).toBe(count)
      await expect(visibleItems, `标签「${tag}」可见文章数`).toHaveCount(count)

      const visibleSlugs = await visibleItems.evaluateAll((items) =>
        items.map((item) => item.id.replace(/^post-/, '')),
      )
      expect(visibleSlugs.sort(), `标签「${tag}」可见文章 slug`).toEqual(matching.map((post) => post.slug).sort())
      for (const post of fixturePosts) {
        const li = page.locator(`#post-${post.slug}`)
        if (matching.some((item) => item.slug === post.slug)) {
          await expect(li, `${post.slug} 命中「${tag}」应可见`).toBeVisible()
        } else {
          await expect(li, `${post.slug} 不命中「${tag}」应隐藏`).toBeHidden()
        }
      }

      await expect(status, `标签「${tag}」sr-only 播报`).toHaveText(`已显示 ${count} 篇文章。`)
    }

    // 「全部」恢复完整列表
    await allBtn.click()
    await expect(allBtn).toHaveClass(/is-active/)
    await expect(allBtn).toHaveAttribute('aria-pressed', 'true')
    for (const [tag] of tags) {
      const btn = filters.locator(`[data-blog-filter="${tag}"]`)
      await expect(btn).not.toHaveClass(/is-active/)
      await expect(btn).toHaveAttribute('aria-pressed', 'false')
    }
    await expect(visibleItems).toHaveCount(fixturePosts.length)
    await expect(status).toHaveText(`已显示 ${fixturePosts.length} 篇文章。`)
  })

  test('加载与筛选全程无 pageerror/console.error，当前视口无横向溢出', async ({ page }) => {
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })

    const response = await page.goto('/blog', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    await expect(page.locator('.blog-aside')).toBeVisible()

    await page.locator('.blog-filters [data-blog-filter]').nth(1).click()
    await expect(page.locator('[data-blog-status]')).not.toHaveText('')

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(overflow.scrollWidth, '无横向溢出').toBeLessThanOrEqual(overflow.innerWidth)

    expect(pageErrors, 'pageerror').toEqual([])
    expect(consoleErrors, 'console.error').toEqual([])
  })
})
