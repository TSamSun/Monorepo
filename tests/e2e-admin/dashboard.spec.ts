import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

// FEAT-003 T-004（AC-003、AC-002 快捷入口）：Dashboard 统计端点与首页视图。
// 覆盖：/api/dashboard-stats 鉴权（未登录 401 / no-store / 精简结构）；
// /admin 首页渲染自定义 Dashboard，统计数字与 REST 真实计数一致（禁止静态占位）；
// API 新建草稿后刷新首页 总数与草稿数 +1、待处理草稿数同步、最近更新包含新草稿；
// 待处理深链落到已筛选列表（草稿 where[_status][equals]=draft）；
// 快捷入口 1 击达新建页 / 供应商页 / 设置页，Dashboad 到任一功能页 ≤2 击（含折叠菜单展开）；
// 加载骨架、错误重试（mock 500）与空数据（mock 全 0）渲染不崩。

const STAMP = `e2e-dash-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local'

type CreatedDoc = { collection: string; id: number | string }

async function createPost(
  request: APIRequestContext,
  input: { slug: string; title: string; status: 'draft' | 'published' },
): Promise<{ id: number | string; title: string; slug: string }> {
  const isDraft = input.status === 'draft'
  const res = await request.post(`/api/posts${isDraft ? '?draft=true' : ''}`, {
    data: {
      title: input.title,
      slug: input.slug,
      contentFormat: 'markdown',
      contentMarkdown: `# ${input.title}\n\n${STAMP} body`,
      ...(isDraft ? {} : { _status: 'published' }),
    },
  })
  const text = await res.text()
  expect(res.status(), `创建文章失败（${input.slug}）：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  return { id: doc.id, title: input.title, slug: input.slug }
}

async function fetchTotal(
  request: APIRequestContext,
  collection: string,
  query = '',
): Promise<number> {
  const res = await request.get(`/api/${collection}?limit=0&depth=0${query}`)
  expect(res.ok(), `GET /api/${collection}${query} 应成功`).toBeTruthy()
  const body = (await res.json()) as { totalDocs: number }
  return body.totalDocs
}

async function fetchStats(request: APIRequestContext) {
  const res = await request.get('/api/dashboard-stats')
  expect(res.status(), await res.text()).toBe(200)
  expect(res.headers()['cache-control'] ?? '').toContain('no-store')
  return (await res.json()) as {
    posts: { total: number; published: number; draft: number }
    products: { total: number; published: number; draft: number }
    media: { total: number; missingAlt: number }
    aiProviders: { total: number; enabled: number; missingKey: number }
    stockProviders: { total: number; enabled: number; missingKey: number }
    recentPosts: Array<{
      id: number | string
      title: string
      slug: string
      _status: string
      updatedAt: string
    }>
  }
}

async function waitDashboardReady(page: Page) {
  await expect(page.locator('.dash-view')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.dash-hello h1')).toHaveText('仪表盘')
  await expect(page.locator('.dash-stat[data-stat="posts"] .stat__num')).toBeVisible({
    timeout: 60_000,
  })
}

/** 打开后台首页并确保侧边导航可交互，返回展开菜单消耗的点击次数（≤1440px 导航默认折叠）。 */
async function openDashboardForNav(page: Page): Promise<number> {
  await page.goto('/admin')
  await waitDashboardReady(page)
  const nav = page.locator('aside.nav')
  await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 60_000 })
  let clicks = 0
  const isOpen = await nav.evaluate((el) => el.classList.contains('nav--nav-open'))
  if (!isOpen) {
    await page.locator('.template-default__nav-toggler-wrapper button.nav-toggler').click()
    await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
    clicks += 1
  }
  return clicks
}

const NAV_TARGETS: Array<{ group: string; name: string; path: string; ready: string }> = [
  { group: '内容', name: '文章', path: '/admin/collections/posts', ready: '.list-header' },
  { group: '内容', name: '产品', path: '/admin/collections/products', ready: '.list-header' },
  { group: '素材', name: '媒体库', path: '/admin/collections/media', ready: '.list-header' },
  { group: '配置', name: 'AI 供应商', path: '/admin/collections/ai-providers', ready: '.provider-list' },
  {
    group: '配置',
    name: '图库供应商',
    path: '/admin/collections/stock-providers',
    ready: '.provider-list',
  },
  { group: '配置', name: '站点设置', path: '/admin/globals/site-settings', ready: '.doc-header' },
  { group: '系统', name: '用户管理', path: '/admin/collections/users', ready: '.list-header' },
]

test.describe('Dashboard 统计端点（未登录 / 无会话上下文）', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('未登录 GET /api/dashboard-stats 返回 401 且不泄露数据（AC-003）', async ({
    playwright,
    baseURL,
  }) => {
    const api = await playwright.request.newContext({ baseURL })
    try {
      const res = await api.get('/api/dashboard-stats')
      expect(res.status()).toBe(401)
      expect(res.headers()['cache-control'] ?? '').toContain('no-store')
      expect(await res.json()).toEqual({ error: 'Unauthorized' })
    } finally {
      await api.dispose()
    }
  })
})

test.describe('Dashboard 首页视图（复用 admin-setup 登录态）', () => {
  const created: CreatedDoc[] = []

  test.afterEach(async ({ request }) => {
    while (created.length > 0) {
      const doc = created.pop()
      if (!doc) continue
      // 清理失败（例如已被删除）不阻断其他用例，仅记录
      const res = await request.delete(`/api/${doc.collection}/${doc.id}`)
      if (!res.ok() && res.status() !== 404) {
        console.warn(`[dashboard.spec] 清理 ${doc.collection}/${doc.id} 失败：HTTP ${res.status()}`)
      }
    }
  })

  test('登录后 /admin 展示自定义 Dashboard，统计数字与 REST 真实计数一致（AC-003）', async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000)

    const draft = await createPost(request, {
      slug: `${STAMP}-consistency-draft`,
      title: `${STAMP} 一致性草稿`,
      status: 'draft',
    })
    created.push({ collection: 'posts', id: draft.id })
    const published = await createPost(request, {
      slug: `${STAMP}-consistency-published`,
      title: `${STAMP} 一致性已发布`,
      status: 'published',
    })
    created.push({ collection: 'posts', id: published.id })

    const stats = await fetchStats(request)

    // 端点与 REST 实际计数一致（draft:true 语义 = 最新版本状态）
    expect(stats.posts.total).toBe(await fetchTotal(request, 'posts', '&draft=true'))
    expect(stats.posts.published).toBe(
      await fetchTotal(request, 'posts', '&draft=true&where[_status][equals]=published'),
    )
    expect(stats.posts.draft).toBe(
      await fetchTotal(request, 'posts', '&draft=true&where[_status][equals]=draft'),
    )
    expect(stats.products.total).toBe(await fetchTotal(request, 'products', '&draft=true'))
    expect(stats.products.published).toBe(
      await fetchTotal(request, 'products', '&draft=true&where[_status][equals]=published'),
    )
    expect(stats.products.draft).toBe(
      await fetchTotal(request, 'products', '&draft=true&where[_status][equals]=draft'),
    )
    expect(stats.media.total).toBe(await fetchTotal(request, 'media'))
    expect(stats.aiProviders.total).toBe(await fetchTotal(request, 'ai-providers'))
    expect(stats.stockProviders.total).toBe(await fetchTotal(request, 'stock-providers'))
    expect(stats.posts.total).toBe(stats.posts.published + stats.posts.draft)

    // recentPosts：最多 5 条，按 updatedAt 降序，字段精简且含草稿
    expect(stats.recentPosts.length).toBeLessThanOrEqual(5)
    for (const post of stats.recentPosts) {
      expect(Object.keys(post).sort()).toEqual(['_status', 'id', 'slug', 'title', 'updatedAt'])
    }
    const times = stats.recentPosts.map((p) => Date.parse(p.updatedAt))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
    expect(stats.recentPosts.some((p) => p.id === draft.id)).toBeTruthy()
    expect(
      stats.recentPosts.find((p) => p.id === draft.id)?._status,
      '最近更新应包含草稿状态',
    ).toBe('draft')

    // 页面：标题 / CTA / 4 统计卡 / 待处理 / 快捷入口 / 最近更新
    await page.goto('/admin')
    await waitDashboardReady(page)

    await expect(page.locator('.dash-hello')).toContainText(ADMIN_EMAIL)
    await expect(page.locator('.dash-hello a.btn--style-primary')).toHaveAttribute(
      'href',
      '/admin/collections/posts/create',
    )

    const expectedCards: Array<[string, number, string, string]> = [
      ['posts', stats.posts.total, '文章总数', '/admin/collections/posts'],
      ['products', stats.products.total, '产品总数', '/admin/collections/products'],
      ['media', stats.media.total, '媒体素材', '/admin/collections/media'],
      [
        'providers',
        stats.aiProviders.total + stats.stockProviders.total,
        '供应商',
        '/admin/collections/ai-providers',
      ],
    ]
    for (const [key, count, label, href] of expectedCards) {
      const card = page.locator(`.dash-stat[data-stat="${key}"]`)
      await expect(card).toBeVisible()
      await expect(card).toHaveAttribute('href', href)
      await expect(card.locator('.stat__num')).toHaveText(String(count))
      await expect(card.locator('.stat__label')).toHaveText(label)
    }

    // 待处理事项计数与端点一致
    await expect(
      page.locator('.dash-todo [data-todo="drafts"] strong'),
    ).toHaveText(`${stats.posts.draft} 篇草稿尚未发布`)
    await expect(
      page.locator('.dash-todo [data-todo="media-alt"] strong'),
    ).toHaveText(`${stats.media.missingAlt} 个素材缺少 alt 文本`)
    await expect(
      page.locator('.dash-todo [data-todo="ai-keys"] strong'),
    ).toHaveText(
      `${stats.aiProviders.missingKey + stats.stockProviders.missingKey} 个供应商未配置 API Key`,
    )

    // 最近更新显示本次创建的草稿
    await expect(page.locator('.dash-recent')).toContainText(draft.title)
    // 快捷入口 4 项齐全
    await expect(page.locator('.dash-quick .quick-link')).toHaveCount(4)
  })

  test('API 新建草稿后刷新 Dashboard：总数与草稿数 +1、待处理同步、最近更新含新草稿（AC-003）', async ({
    page,
    request,
  }) => {
    const before = await fetchStats(request)

    const draft = await createPost(request, {
      slug: `${STAMP}-increment-draft`,
      title: `${STAMP} 增量草稿`,
      status: 'draft',
    })
    created.push({ collection: 'posts', id: draft.id })

    const after = await fetchStats(request)
    expect(after.posts.total).toBe(before.posts.total + 1)
    expect(after.posts.draft).toBe(before.posts.draft + 1)
    expect(after.posts.published).toBe(before.posts.published)
    expect(after.recentPosts[0]?.id).toBe(draft.id)

    await page.goto('/admin')
    await waitDashboardReady(page)
    await expect(
      page.locator('.dash-stat[data-stat="posts"] .stat__num'),
    ).toHaveText(String(after.posts.total))
    await expect(page.locator('.dash-stat[data-stat="posts"] .stat__meta')).toContainText(
      `草稿 ${after.posts.draft}`,
    )
    await expect(page.locator('.dash-todo [data-todo="drafts"] strong')).toHaveText(
      `${after.posts.draft} 篇草稿尚未发布`,
    )
    await expect(page.locator('.dash-recent .recent-item').first()).toContainText(draft.title)
  })

  test('待处理深链：草稿 → 已筛选文章列表；缺 alt / 未配 Key 指向对应列表页（AC-003）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    const draft = await createPost(request, {
      slug: `${STAMP}-deeplink-draft`,
      title: `${STAMP} 深链草稿`,
      status: 'draft',
    })
    created.push({ collection: 'posts', id: draft.id })
    const published = await createPost(request, {
      slug: `${STAMP}-deeplink-published`,
      title: `${STAMP} 深链已发布`,
      status: 'published',
    })
    created.push({ collection: 'posts', id: published.id })

    await page.goto('/admin')
    await waitDashboardReady(page)

    // 缺 alt / 未配 Key 深链目标
    await expect(page.locator('.dash-todo [data-todo="media-alt"] a')).toHaveAttribute(
      'href',
      /\/admin\/collections\/media\?where\[or\]/,
    )
    await expect(page.locator('.dash-todo [data-todo="ai-keys"] a')).toHaveAttribute(
      'href',
      '/admin/collections/ai-providers',
    )

    // 点击草稿「去处理」→ 带 where[_status][equals]=draft 的文章列表
    await page.locator('.dash-todo [data-todo="drafts"] a').click()
    await page.waitForURL(
      (url) =>
        url.pathname.replace(/\/+$/, '') === '/admin/collections/posts' &&
        url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 120_000 },
    )
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })

    // 列表已按草稿过滤：草稿可见，已发布不可见
    const table = page.locator('.collection-list__tables table')
    await expect(table).toBeVisible({ timeout: 120_000 })
    await expect(table).toContainText(draft.title)
    await expect(table).not.toContainText(published.title)

    // 缺 alt 深链可落到媒体列表（仅校验落点不崩，筛选口径由 URL 传递）
    await page.goto('/admin')
    await waitDashboardReady(page)
    await page.locator('.dash-todo [data-todo="media-alt"] a').click()
    await page.waitForURL(
      (url) =>
        url.pathname.replace(/\/+$/, '') === '/admin/collections/media' &&
        url.searchParams.has('where[or][0][alt][equals]'),
      { timeout: 120_000 },
    )
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  })

  test('快捷入口 1 击直达；从 Dashboard 经侧边导航到任一功能页 ≤2 击（AC-002）', async ({
    page,
  }) => {
    test.setTimeout(300_000)

    const quickTargets: Array<{ quick: string; path: string; ready: string }> = [
      {
        quick: 'new-post',
        path: '/admin/collections/posts/create',
        // 文章新建页自动进入沉浸写作（见 README），底层 .doc-header 被隐藏，因此等待可见的沉浸层
        ready: '.immersive-overlay',
      },
      {
        quick: 'upload-media',
        path: '/admin/collections/media/create',
        ready: '.doc-header',
      },
      {
        quick: 'site-settings',
        path: '/admin/globals/site-settings',
        ready: '.doc-header',
      },
      {
        quick: 'ai-providers',
        path: '/admin/collections/ai-providers',
        ready: '.provider-list',
      },
    ]

    for (const target of quickTargets) {
      await page.goto('/admin')
      await waitDashboardReady(page)
      const link = page.locator(`.dash-quick .quick-link[data-quick="${target.quick}"]`)
      await expect(link, `快捷入口 ${target.quick} 应存在`).toHaveCount(1)
      const href = await link.getAttribute('href')
      expect(href, `快捷入口 ${target.quick} 链接目标`).toBe(target.path)

      await link.click() // 1 击直达
      await expect(page).toHaveURL(
        (url) => url.pathname.replace(/\/+$/, '') === target.path,
        { timeout: 120_000 },
      )
      await expect(page.locator(target.ready).first()).toBeVisible({ timeout: 120_000 })
    }

    // 从 Dashboard 出发经侧边导航到 7 个功能页（折叠视口：展开菜单 1 击 + 导航项 1 击 ≤2）
    for (const target of NAV_TARGETS) {
      let clicks = await openDashboardForNav(page)
      const link = page.locator(
        `aside.nav [id="nav-group-${target.group}"] .nav__link`,
        { hasText: target.name },
      )
      await expect(link, `分组「${target.group}」应有唯一「${target.name}」链接`).toHaveCount(1)
      await link.click()
      clicks += 1
      expect(clicks, `Dashboard → ${target.name} 点击次数应 ≤2（实际 ${clicks}）`).toBeLessThanOrEqual(
        2,
      )
      await expect(page).toHaveURL(
        (url) => url.pathname.replace(/\/+$/, '') === target.path,
        { timeout: 120_000 },
      )
      await expect(page.locator(target.ready).first()).toBeVisible({ timeout: 120_000 })
    }
  })

  test('加载骨架 / 错误重试（mock 500）/ 空数据渲染不崩（AC-003 边界）', async ({ page }) => {
    const EMPTY_STATS = {
      posts: { total: 0, published: 0, draft: 0 },
      products: { total: 0, published: 0, draft: 0 },
      media: { total: 0, missingAlt: 0 },
      aiProviders: { total: 0, enabled: 0, missingKey: 0 },
      stockProviders: { total: 0, enabled: 0, missingKey: 0 },
      recentPosts: [],
    }

    // 1) 挂起请求直到断言完骨架再返回 500：先看到加载骨架，再看到错误态与重试按钮
    let releaseStatsRequest: (() => void) | null = null
    const statsGate = new Promise<void>((resolve) => {
      releaseStatsRequest = resolve
    })
    await page.route('**/api/dashboard-stats', async (route) => {
      await statsGate
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Internal server error' }),
      })
    })
    await page.goto('/admin')
    await expect(page.locator('.dash-skeleton')).toBeVisible({ timeout: 60_000 })
    releaseStatsRequest?.()
    await expect(page.locator('.dash-error')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.dash-error')).toContainText('统计数据加载失败')
    const retry = page.locator('.dash-error .dash-retry')
    await expect(retry).toBeVisible()
    await expect(retry).toHaveText('重试')

    // 2) 移除 mock 后点击重试：恢复真实数据
    await page.unroute('**/api/dashboard-stats')
    await retry.click()
    await waitDashboardReady(page)
    await expect(page.locator('.dash-error')).toHaveCount(0)

    // 3) 空数据（全 0 + 无最近文章）正常渲染空态，不崩溃
    await page.route('**/api/dashboard-stats', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(EMPTY_STATS),
      }),
    )
    await page.goto('/admin')
    await waitDashboardReady(page)
    for (const key of ['posts', 'products', 'media', 'providers']) {
      await expect(page.locator(`.dash-stat[data-stat="${key}"] .stat__num`)).toHaveText('0')
    }
    await expect(page.locator('.dash-todo [data-todo="drafts"] strong')).toHaveText(
      '0 篇草稿尚未发布',
    )
    await expect(page.locator('.dash-todo [data-todo="media-alt"] strong')).toHaveText(
      '0 个素材缺少 alt 文本',
    )
    await expect(page.locator('.dash-todo [data-todo="ai-keys"] strong')).toHaveText(
      '0 个供应商未配置 API Key',
    )
    await expect(page.locator('.dash-recent')).toContainText('暂无最近更新的文章')
    await page.unroute('**/api/dashboard-stats')
  })
})
