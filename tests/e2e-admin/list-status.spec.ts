import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import path from 'node:path'

// FEAT-003 T-005（AC-004）：文章/产品列表状态筛选与徽标。
// 覆盖：
// - beforeList 状态 tab（全部/草稿/已发布）可见、aria-selected、点击过滤与全部恢复、tab 计数与 REST 一致；
// - _status 自定义 Cell 徽标文案「草稿/已发布」与 FEAT 状态 token 计算色值；
// - 搜索命中、无结果中文空态文案（i18n.translations.en 局部覆盖）；
// - 筛选 + 搜索组合（保留 search 条件）；分页翻页（默认 10 条/页）与分页中文文案；
// - tab 计数请求失败时隐藏计数、筛选仍可用（负面）；
// - Products 列表同构（tab 过滤 + 徽标 + 空态文案）；
// - 键盘操作（tablist 左右方向键切换）。
// 测试数据前缀 e2e-list-<stamp>，beforeAll 经 API 创建、afterAll 经 API 清理。

const STAMP = `e2e-list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// FEAT 状态 token（custom.scss ① token 层）
const DRAFT_COLOR = 'rgb(86, 104, 99)' // --neutral = --gray-600 #566863
const DRAFT_BG = 'rgb(235, 241, 238)' // --neutral-bg = --gray-100 #ebf1ee
const DRAFT_BORDER = 'rgb(220, 229, 225)' // --neutral-border = --gray-200 #dce5e1
const PUBLISHED_COLOR = 'rgb(21, 128, 61)' // --success #15803d
const PUBLISHED_BG = 'rgb(240, 253, 244)' // --success-bg #f0fdf4
const PUBLISHED_BORDER = 'rgb(187, 247, 208)' // --success-border #bbf7d0

// i18n.translations.en 局部中文覆盖（payload.config.ts）
const EMPTY_TITLE = '未找到结果'
const EMPTY_DESC = '请调整筛选条件或搜索关键词后重试。'

type Collection = 'posts' | 'products'
type DocRecord = {
  collection: Collection
  id: number | string
  title: string
  status: 'draft' | 'published'
}

const created: DocRecord[] = []
const postPublishedTitles: string[] = []
const postDraftTitles: string[] = []
const productPublishedTitles: string[] = []
const productDraftTitles: string[] = []

let api: APIRequestContext

async function createEntry(
  collection: Collection,
  title: string,
  slug: string,
  status: 'draft' | 'published',
): Promise<DocRecord> {
  const isDraft = status === 'draft'
  const data =
    collection === 'posts'
      ? {
          title,
          slug,
          contentFormat: 'markdown',
          contentMarkdown: `# ${title}\n\n${STAMP} body`,
          ...(isDraft ? {} : { _status: 'published' }),
        }
      : {
          name: title,
          slug,
          summary: `${STAMP} summary`,
          // FEAT-006 T-001：linkUrl 必填后，所有建 products 数据必须携带合法 http(s) 链接
          linkUrl: `https://example.invalid/${slug}`,
          ...(isDraft ? {} : { _status: 'published' }),
        }
  const res = await api.post(`/api/${collection}${isDraft ? '?draft=true' : ''}`, { data })
  const text = await res.text()
  expect(res.status(), `创建 ${collection} 失败（${slug}）：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  const record: DocRecord = { collection, id: doc.id, title, status }
  created.push(record)
  return record
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  // 先创建已发布、再创建草稿：列表默认按 -createdAt 排序，首屏同时含草稿与已发布行。
  for (let i = 1; i <= 11; i += 1) {
    const num = String(i).padStart(2, '0')
    const title = `${STAMP} 已发布文章 ${num}`
    await createEntry('posts', title, `${STAMP}-pub-${num}`, 'published')
    postPublishedTitles.push(title)
  }
  for (const suffix of ['A', 'B']) {
    const title = `${STAMP} 草稿文章 ${suffix}`
    await createEntry('posts', title, `${STAMP}-draft-${suffix.toLowerCase()}`, 'draft')
    postDraftTitles.push(title)
  }
  for (const suffix of ['A', 'B']) {
    const title = `${STAMP} 已发布作品 ${suffix}`
    await createEntry('products', title, `${STAMP}-prod-${suffix.toLowerCase()}`, 'published')
    productPublishedTitles.push(title)
  }
  for (const suffix of ['A', 'B']) {
    const title = `${STAMP} 草稿作品 ${suffix}`
    await createEntry('products', title, `${STAMP}-prod-draft-${suffix.toLowerCase()}`, 'draft')
    productDraftTitles.push(title)
  }
})

test.afterAll(async () => {
  while (created.length > 0) {
    const doc = created.pop()
    if (!doc || !api) continue
    const res = await api.delete(`/api/${doc.collection}/${doc.id}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[list-status.spec] 清理 ${doc.collection}/${doc.id} 失败：HTTP ${res.status()}`)
    }
  }
  await api?.dispose()
})

async function fetchTotal(
  request: APIRequestContext,
  collection: Collection,
  query = '',
): Promise<number> {
  const res = await request.get(`/api/${collection}?limit=0&depth=0${query}`)
  expect(res.ok(), `GET /api/${collection}${query} 应成功`).toBeTruthy()
  const body = (await res.json()) as { totalDocs: number }
  return body.totalDocs
}

async function openList(page: Page, slug: Collection) {
  await page.goto(`/admin/collections/${slug}`)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.status-tabs')).toBeVisible({ timeout: 60_000 })
}

function listTable(page: Page) {
  return page.locator('.collection-list__tables table')
}

function tabLocator(page: Page, status: 'all' | 'draft' | 'published') {
  return page.locator(`.status-tabs [role="tab"][data-status="${status}"]`)
}

async function selectTab(page: Page, status: 'all' | 'draft' | 'published') {
  await tabLocator(page, status).click()
}

async function expectUrlWhere(page: Page, expected: 'draft' | 'published' | null, slug: Collection = 'posts') {
  await expect(
    page,
    `URL 应指向 /admin/collections/${slug} 且 where[_status][equals] = ${expected}`,
  ).toHaveURL(
    (url) =>
      url.pathname.replace(/\/+$/, '') === `/admin/collections/${slug}` &&
      url.searchParams.get('where[_status][equals]') === expected,
    { timeout: 60_000 },
  )
}

async function readBadgeStyle(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      color: style.color,
      background: style.backgroundColor,
      border: style.borderColor,
    }
  })
}

test.describe('文章/产品列表状态筛选与徽标（AC-004）', () => {
  test('文章列表：状态 tab 过滤（全部/草稿/已发布）、REST 计数一致、徽标文案与 token 色值、键盘切换', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    const tabs = page.locator('.status-tabs [role="tab"]')
    await expect(tabs).toHaveCount(3)
    await expect(tabLocator(page, 'all')).toContainText('全部')
    await expect(tabLocator(page, 'draft')).toContainText('草稿')
    await expect(tabLocator(page, 'published')).toContainText('已发布')
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'true')
    await expect(tabLocator(page, 'draft')).toHaveAttribute('aria-selected', 'false')
    await expect(tabLocator(page, 'published')).toHaveAttribute('aria-selected', 'false')

    // tab 计数 = REST totalDocs（必须 draft=true 口径，与列表行数一致）
    const totalAll = await fetchTotal(request, 'posts', '&draft=true')
    const totalDraft = await fetchTotal(request, 'posts', '&draft=true&where[_status][equals]=draft')
    const totalPublished = await fetchTotal(
      request,
      'posts',
      '&draft=true&where[_status][equals]=published',
    )
    expect(totalPublished).toBeGreaterThanOrEqual(11)
    expect(totalDraft).toBeGreaterThanOrEqual(2)
    await expect(page.locator('.status-tabs__count[data-count="all"]')).toHaveText(String(totalAll))
    await expect(page.locator('.status-tabs__count[data-count="draft"]')).toHaveText(
      String(totalDraft),
    )
    await expect(page.locator('.status-tabs__count[data-count="published"]')).toHaveText(
      String(totalPublished),
    )

    // 全部首屏（-createdAt 排序）同时含草稿与已发布徽标
    const table = listTable(page)
    await expect(table).toContainText(postDraftTitles[0])
    await expect(table).toContainText(postPublishedTitles[postPublishedTitles.length - 1])

    const draftBadge = table.locator('.status-badge.is-draft').first()
    await expect(draftBadge).toBeVisible()
    await expect(draftBadge).toHaveText('草稿')
    const draftStyle = await readBadgeStyle(draftBadge)
    expect(draftStyle.color, '草稿徽标文字色应为 --neutral #566863').toBe(DRAFT_COLOR)
    expect(draftStyle.background, '草稿徽标底色应为 --neutral-bg #ebf1ee').toBe(DRAFT_BG)
    expect(draftStyle.border, '草稿徽标描边应为 --neutral-border #dce5e1').toBe(DRAFT_BORDER)

    const publishedBadge = table.locator('.status-badge.is-published').first()
    await expect(publishedBadge).toBeVisible()
    await expect(publishedBadge).toHaveText('已发布')
    const publishedStyle = await readBadgeStyle(publishedBadge)
    expect(publishedStyle.color, '已发布徽标文字色应为 --success #15803d').toBe(PUBLISHED_COLOR)
    expect(publishedStyle.background, '已发布徽标底色应为 --success-bg #f0fdf4').toBe(
      PUBLISHED_BG,
    )
    expect(publishedStyle.border, '已发布徽标描边应为 --success-border #bbf7d0').toBe(
      PUBLISHED_BORDER,
    )

    // 草稿 tab：仅草稿行可见
    await selectTab(page, 'draft')
    await expectUrlWhere(page, 'draft')
    await expect(tabLocator(page, 'draft')).toHaveAttribute('aria-selected', 'true')
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'false')
    await expect(table).toContainText(postDraftTitles[0])
    await expect(table).toContainText(postDraftTitles[1])
    await expect(table).not.toContainText(postPublishedTitles[postPublishedTitles.length - 1])
    await expect(table.locator('.status-badge:not(.is-draft)')).toHaveCount(0)
    const filteredDraftBadges = table.locator('.status-badge.is-draft')
    expect(await filteredDraftBadges.count()).toBeGreaterThanOrEqual(2)
    for (const text of await filteredDraftBadges.allTextContents()) {
      expect(text.trim()).toBe('草稿')
    }

    // 已发布 tab：仅已发布行可见（默认 10 条/页）
    await selectTab(page, 'published')
    await expectUrlWhere(page, 'published')
    await expect(tabLocator(page, 'published')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(postPublishedTitles[postPublishedTitles.length - 1])
    await expect(table).not.toContainText(postDraftTitles[0])
    await expect(table.locator('.status-badge:not(.is-published)')).toHaveCount(0)
    const filteredPublishedBadges = table.locator('.status-badge.is-published')
    expect(await filteredPublishedBadges.count()).toBeGreaterThanOrEqual(1)
    for (const text of await filteredPublishedBadges.allTextContents()) {
      expect(text.trim()).toBe('已发布')
    }

    // 全部 tab：清除 _status 条件并恢复全部行（首屏含草稿 + 最新已发布）
    await selectTab(page, 'all')
    await expectUrlWhere(page, null)
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(postDraftTitles[0])
    await expect(table).toContainText(postPublishedTitles[postPublishedTitles.length - 1])
    await expect(table.locator('.status-badge.is-draft').first()).toBeVisible()
    await expect(table.locator('.status-badge.is-published').first()).toBeVisible()

    // 键盘：聚焦当前 tab 后用方向键切换（role=tablist 标准交互）
    await tabLocator(page, 'all').focus()
    await page.keyboard.press('ArrowRight')
    await expectUrlWhere(page, 'draft')
    await expect(tabLocator(page, 'draft')).toHaveAttribute('aria-selected', 'true')
    await expect(tabLocator(page, 'draft')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expectUrlWhere(page, null)
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'true')
  })

  test('文章列表：搜索命中、无结果中文空态、筛选+搜索组合；计数请求失败时隐藏计数且筛选仍可用', async ({
    page,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    const search = page.locator('#search-filter-input')
    const table = listTable(page)

    // 搜索命中：按标题精确命中 1 条已发布文章
    await search.fill(postPublishedTitles[0])
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('search') === postPublishedTitles[0],
      { timeout: 60_000 },
    )
    await expect(table).toContainText(postPublishedTitles[0])
    await expect(table).not.toContainText(postDraftTitles[0])

    // 搜索无结果：中文空态文案（i18n.translations.en 局部覆盖）
    await search.fill(`no-match-${STAMP}`)
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('search') === `no-match-${STAMP}`,
      { timeout: 60_000 },
    )
    const empty = page.locator('.no-results')
    await expect(empty).toBeVisible({ timeout: 60_000 })
    await expect(empty.locator('h3')).toHaveText(EMPTY_TITLE)
    await expect(empty.locator('p')).toHaveText(EMPTY_DESC)
    await expect(page.locator('.collection-list__tables')).toHaveCount(0)

    // 筛选 + 搜索组合：search=STAMP 命中全部测试数据，再切草稿 → 仅草稿行且 search 条件保留
    await search.fill(STAMP)
    await expect(page).toHaveURL((url) => url.searchParams.get('search') === STAMP, {
      timeout: 60_000,
    })
    await selectTab(page, 'draft')
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('search') === STAMP &&
        url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 60_000 },
    )
    await expect(table).toContainText(postDraftTitles[0])
    await expect(table).not.toContainText(postPublishedTitles[postPublishedTitles.length - 1])
    await expect(table.locator('.status-badge:not(.is-draft)')).toHaveCount(0)
    // tab 计数不受搜索条件影响，仍然展示
    await expect(page.locator('.status-tabs__count[data-count="all"]')).toBeVisible()

    // 计数请求失败（500）：隐藏计数、不阻塞筛选
    const isCountRequest = (url: URL) =>
      url.pathname === '/api/posts' && url.searchParams.get('limit') === '0'
    const honorFailure = (route: Route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'count failed' }),
      })
    await page.route(isCountRequest, honorFailure)
    try {
      await openList(page, 'posts')
      await expect(page.locator('.status-tabs__count')).toHaveCount(0)
      await selectTab(page, 'published')
      await expectUrlWhere(page, 'published')
      await expect(listTable(page)).toContainText(postPublishedTitles[postPublishedTitles.length - 1])
      await expect(listTable(page).locator('.status-badge:not(.is-published)')).toHaveCount(0)
    } finally {
      await page.unroute(isCountRequest, honorFailure)
    }
  })

  test('文章列表：分页翻页（已发布筛选 >10 条）、分页与每页中文文案', async ({ page, request }) => {
    test.setTimeout(300_000)
    const totalPublished = await fetchTotal(
      request,
      'posts',
      '&draft=true&where[_status][equals]=published',
    )
    expect(totalPublished, '需要 >10 条已发布文章才能触发分页').toBeGreaterThan(10)

    await openList(page, 'posts')
    await selectTab(page, 'published')
    await expectUrlWhere(page, 'published')

    const table = listTable(page)
    await expect(table).toContainText(postPublishedTitles[postPublishedTitles.length - 1])
    await expect(table.locator('tbody tr')).toHaveCount(10)

    const pageInfo = page.locator('.page-controls__page-info')
    await expect(pageInfo).toContainText(`共 ${totalPublished}`)
    await expect(page.locator('.per-page')).toContainText('每页 10 条')
    await expect(page.locator('.paginator')).toBeVisible()

    // 翻到第 2 页
    await page.locator('.paginator__page', { hasText: /^2$/ }).click()
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('page') === '2' &&
        url.searchParams.get('where[_status][equals]') === 'published',
      { timeout: 60_000 },
    )
    await expect(page.locator('.paginator__page--is-current')).toHaveText('2')
    await expect(table.locator('tbody tr')).toHaveCount(Math.min(10, totalPublished - 10))
    await expect(pageInfo).toContainText(`共 ${totalPublished}`)
    // 第 2 页可见最旧的一条已发布测试文章（第 1 页不可见的 01）
    await expect(table).toContainText(postPublishedTitles[0])
  })

  test('作品列表：状态 tab 过滤、徽标文案/色值与空态中文文案（同构）', async ({ page }) => {
    test.setTimeout(300_000)
    await openList(page, 'products')

    const tabs = page.locator('.status-tabs [role="tab"]')
    await expect(tabs).toHaveCount(3)
    await expect(tabLocator(page, 'all')).toContainText('全部')
    await expect(tabLocator(page, 'draft')).toContainText('草稿')
    await expect(tabLocator(page, 'published')).toContainText('已发布')
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'true')

    const table = listTable(page)
    // 4 条作品 < 每页 10 条：首屏同时含已发布与草稿
    await expect(table).toContainText(productPublishedTitles[0])
    await expect(table).toContainText(productDraftTitles[0])
    await expect(table.locator('.status-badge.is-published').first()).toHaveText('已发布')
    await expect(table.locator('.status-badge.is-draft').first()).toHaveText('草稿')

    // 草稿 tab
    await selectTab(page, 'draft')
    await expectUrlWhere(page, 'draft', 'products')
    await expect(tabLocator(page, 'draft')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(productDraftTitles[0])
    await expect(table).toContainText(productDraftTitles[1])
    await expect(table).not.toContainText(productPublishedTitles[0])
    await expect(table.locator('.status-badge:not(.is-draft)')).toHaveCount(0)
    const productDraftBadge = table.locator('.status-badge.is-draft').first()
    await expect(productDraftBadge).toHaveText('草稿')
    const productDraftStyle = await readBadgeStyle(productDraftBadge)
    expect(productDraftStyle.color).toBe(DRAFT_COLOR)
    expect(productDraftStyle.background).toBe(DRAFT_BG)
    expect(productDraftStyle.border).toBe(DRAFT_BORDER)

    // 已发布 tab
    await selectTab(page, 'published')
    await expectUrlWhere(page, 'published', 'products')
    await expect(tabLocator(page, 'published')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(productPublishedTitles[0])
    await expect(table).toContainText(productPublishedTitles[1])
    await expect(table).not.toContainText(productDraftTitles[0])
    await expect(table.locator('.status-badge:not(.is-published)')).toHaveCount(0)
    const productPublishedBadge = table.locator('.status-badge.is-published').first()
    await expect(productPublishedBadge).toHaveText('已发布')
    const productPublishedStyle = await readBadgeStyle(productPublishedBadge)
    expect(productPublishedStyle.color).toBe(PUBLISHED_COLOR)
    expect(productPublishedStyle.background).toBe(PUBLISHED_BG)
    expect(productPublishedStyle.border).toBe(PUBLISHED_BORDER)

    // 全部恢复
    await selectTab(page, 'all')
    await expectUrlWhere(page, null, 'products')
    await expect(tabLocator(page, 'all')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(productDraftTitles[0])
    await expect(table).toContainText(productPublishedTitles[0])

    // 作品列表无结果空态同样为中文文案
    await page.locator('#search-filter-input').fill(`no-match-${STAMP}`)
    const empty = page.locator('.no-results')
    await expect(empty).toBeVisible({ timeout: 60_000 })
    await expect(empty.locator('h3')).toHaveText(EMPTY_TITLE)
    await expect(empty.locator('p')).toHaveText(EMPTY_DESC)
  })
})
