import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

interface FixtureProduct {
  id: string
  name: string
  slug: string
  features?: Array<{ id?: string; text?: string | null }>
}

interface FixturePost {
  id: string
  title: string
  slug: string
}

function readFixture<T>(name: string): T {
  const file = path.resolve(__dirname, '../fixtures/cms', name)
  return JSON.parse(readFileSync(file, 'utf-8')) as T
}

const products = readFixture<FixtureProduct[]>('products.json')
const posts = readFixture<FixturePost[]>('posts.json')
const primaryProduct = products[0]
const primaryPost = posts[0]

// T-001 冒烟：验证 stub CMS + 构建产物 + 双 project 的测试基建链路可用。
// 断言针对现状代码基线（before），本期新断言自 T-002 起按 TDD 先红后绿。
test.describe('E2E harness 冒烟（T-001）', () => {
  test('GET /healthz 返回 200', async ({ request }) => {
    const response = await request.get('/healthz')
    expect(response.status()).toBe(200)
    const body = (await response.json()) as { ok?: boolean; service?: string }
    expect(body).toMatchObject({ ok: true, service: 'web' })
  })

  test('首页 200 且渲染现状基线元素与夹具数据', async ({ page }) => {
    test.skip(
      !primaryPost,
      '夹具 posts.json 为空，无法验证运行期 SSR 命中 stub',
    )
    const response = await page.goto('/')
    expect(response?.status()).toBe(200)
    // T-003 删除 .hero-topline 后，基线断言改为 hero 主体 .hero-grid 存在（不再依赖已删元素）
    await expect(page.locator('.hero-grid')).toHaveCount(1)
    // 运行期 SSR 命中 stub：首页「最近写下」渲染夹具文章（首条标题含「系统」二字，供后续 AC-005 作用域校验）
    await expect(page.locator('#writing')).toContainText(primaryPost.title)
  })

  test('/works 200 且渲染夹具作品（stub + SSG）', async ({ page }) => {
    test.skip(!primaryProduct, '夹具 products.json 为空，无法验证 SSG 作品页')
    const publishedCount = products.filter((product) => (product as { _status?: string })._status !== 'draft').length
    const response = await page.goto('/works')
    expect(response?.status()).toBe(200)
    await expect(page.locator('main#main.works-page')).toHaveCount(1)
    await expect(page.locator('.work-grid > article.work-card')).toHaveCount(publishedCount)
    await expect(page.locator('.work-grid')).toContainText(primaryProduct.name)
  })

  test('首页加载过程无未捕获脚本错误', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const response = await page.goto('/', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    // waitUntil: 'load' 后 defer 的 /assets/site.js 已执行完毕，pageerror 已收集
    expect(pageErrors).toEqual([])
  })

  test('现状基线：header 基础结构（品牌 / 桌面导航 / 搜索入口 / 移动面板）渲染', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.site-header .brand')).toHaveCount(1)
    await expect(page.locator('.desktop-nav a')).toHaveCount(4)
    await expect(page.locator('.header-actions [data-search-open]')).toHaveCount(1)
    await expect(page.locator('[data-mobile-nav]')).toHaveCount(1)
    // 备注：原「主题组 3 枚文字按钮」现状基线断言已按 T-002 范围改写为非主题类断言
    // （主题控件改太阳/月亮两态后原断言失效）；主题控件结构/行为断言见
    // tests/e2e/theme.spec.ts（T-01~T-05 等）与 tests/e2e/cross-page.spec.ts（T-06）。
  })
})
