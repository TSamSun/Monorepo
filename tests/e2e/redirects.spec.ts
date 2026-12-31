import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-006 T-005 AC-004：旧路径 /products 与 /products/<slug> 永久重定向到 /works
// 覆盖：Astro SSR stub（dev / E2E entry.mjs / node 运行时）返回真 301；根路径、已知 slug、未知/历史 slug 行为一致。
// 生产 Nginx 301（deploy/nginx/nginx.conf）列入验收清单人工步骤（curl -I /products 与 /products/navalism）。

interface FixtureWork {
  slug: string
  _status?: string
}

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')
const allFixtures = JSON.parse(readFileSync(path.join(FIXTURES_DIR, 'products.json'), 'utf-8')) as FixtureWork[]
const publishedFixtures = allFixtures.filter(
  (work) => work._status === 'published' || work._status === undefined,
)
const knownSlug = publishedFixtures[0]?.slug ?? 'inknote'
// 历史/已删除 slug（夹具中不存在）：SSR stub 无 getStaticPaths 限制，任意 slug 同样 301
const historicalSlug = 'navalism'
const unknownSlug = 'no-such-work-for-ac004'

test.describe('旧路径重定向 /products* → /works（AC-004）', () => {
  test('夹具前提：存在已发布作品 slug，且历史/未知 slug 不在夹具中', () => {
    expect(publishedFixtures.length, '夹具至少一条已发布作品').toBeGreaterThan(0)
    expect(publishedFixtures.some((work) => work.slug === knownSlug)).toBe(true)
    expect(allFixtures.some((work) => work.slug === historicalSlug || work.slug === unknownSlug)).toBe(false)
  })

  test('GET /products 与 /products/ 返回 301 且 Location=/works（maxRedirects:0）', async ({ request }) => {
    for (const target of ['/products', '/products/']) {
      const response = await request.get(target, { maxRedirects: 0 })
      expect(response.status(), `${target} 状态码`).toBe(301)
      expect(response.headers()['location'], `${target} Location`).toBe('/works')
    }
  })

  test('GET /products/<已知 slug> 与未知/历史 slug 均 301 → /works（任意 slug 命中，不 404）', async ({
    request,
  }) => {
    for (const slug of [knownSlug, historicalSlug, unknownSlug]) {
      const target = `/products/${slug}`
      const response = await request.get(target, { maxRedirects: 0 })
      expect(response.status(), `${target} 状态码`).toBe(301)
      expect(response.headers()['location'], `${target} Location`).toBe('/works')
    }
  })

  test('页面访问 /products 与 /products/<slug>：跟随重定向最终到 /works，卡片渲染、无 404、0 pageerror', async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    for (const target of ['/products', `/products/${knownSlug}`, `/products/${historicalSlug}`]) {
      const response = await page.goto(target, { waitUntil: 'load' })
      expect(response?.status(), `${target} 最终响应`).toBe(200)
      expect(new URL(page.url()).pathname, `${target} 最终路径`).toBe('/works')
      await expect(page.locator('main#main.works-page'), `${target} 命中 /works 页面`).toHaveCount(1)
      await expect(page.locator('.work-grid > article.work-card').first(), `${target} 作品卡片渲染`).toBeVisible()
      await expect(page.locator('.empty-panel'), `${target} 非 404/空态页`).toHaveCount(0)
    }
    expect(pageErrors, 'pageerror').toEqual([])
  })
})
