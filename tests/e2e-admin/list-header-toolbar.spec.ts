import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-003 CR-001 T-012（AC-014、AC-015；回归 AC-004 / AC-008）：
// 文章/作品列表页头部原型化（左侧标题+说明、右侧品牌主色中文「新建文章/新建作品」CTA）
// 与筛选/搜索工具栏原型化（卡片容器、状态 tab + 搜索框同一行、结果数、列/筛选次级按钮与面板）。
// 视觉基线：prototypes/FEAT-003/styles.css（.page-head/.page-title/.page-desc/.card/.toolbar/.filter-tabs/.search）。
// 测试数据前缀 e2e-t12-<stamp>，beforeAll 经 API 创建、afterAll 经 API 清理（不污染其他用例，尤其 tokens 空态断言）。

const STAMP = `e2e-t12-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// FEAT token（custom.scss ① token 层）
const BRAND_700 = 'rgb(15, 118, 110)' // --brand-700 #0f766e
const BRAND_600 = 'rgb(13, 148, 136)' // --brand-600 #0d9488
const BRAND_100 = 'rgb(204, 251, 241)' // --brand-100 #ccfbf1
const BRAND_50 = 'rgb(240, 253, 250)' // --brand-50 #f0fdfa
const BRAND_200 = 'rgb(153, 246, 228)' // --brand-200 #99f6e4
const GRAY_900 = 'rgb(26, 38, 35)' // --gray-900 #1a2623
const GRAY_700 = 'rgb(63, 79, 75)' // --gray-700 #3f4f4b
const GRAY_600 = 'rgb(86, 104, 99)' // --gray-600 #566863
const GRAY_300 = 'rgb(200, 211, 207)' // --gray-300 #c8d3cf
const GRAY_200 = 'rgb(220, 229, 225)' // --gray-200 #dce5e1
const WHITE = 'rgb(255, 255, 255)'

const POSTS_DESC = '文章支持草稿与发布；发布后无需重建，前台 SSR 页面立即生效。'
// FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合改为「作品」口径（description/标题/CTA 文案）
const PRODUCTS_DESC = '作品信息；作品页在构建时静态生成。'

type Collection = 'posts' | 'products'
type DocRecord = { collection: Collection; id: number | string }

const created: DocRecord[] = []
let api: APIRequestContext

let postPublishedTitle = ''
let postDraftTitle = ''
let productPublishedTitle = ''
let productDraftTitle = ''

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
  const record: DocRecord = { collection, id: doc.id }
  created.push(record)
  return record
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  postPublishedTitle = `${STAMP} 已发布文章`
  postDraftTitle = `${STAMP} 草稿文章`
  productPublishedTitle = `${STAMP} 已发布作品`
  productDraftTitle = `${STAMP} 草稿作品`
  await createEntry('posts', postPublishedTitle, `${STAMP}-post-pub`, 'published')
  await createEntry('posts', postDraftTitle, `${STAMP}-post-draft`, 'draft')
  await createEntry('products', productPublishedTitle, `${STAMP}-prod-pub`, 'published')
  await createEntry('products', productDraftTitle, `${STAMP}-prod-draft`, 'draft')
})

test.afterAll(async () => {
  while (created.length > 0) {
    const doc = created.pop()
    if (!doc || !api) continue
    const res = await api.delete(`/api/${doc.collection}/${doc.id}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[list-header-toolbar.spec] 清理 ${doc.collection}/${doc.id} 失败：HTTP ${res.status()}`)
    }
  }
  await api?.dispose()
})

async function openList(page: Page, slug: Collection) {
  await page.goto(`/admin/collections/${slug}`)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.status-tabs')).toBeVisible({ timeout: 60_000 })
}

async function readStyle(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      color: style.color,
      background: style.backgroundColor,
      borderColor: style.borderColor,
      borderRadius: style.borderRadius,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      boxShadow: style.boxShadow,
      maxWidth: style.maxWidth,
    }
  })
}

async function assertNoPageOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    metrics.scrollWidth,
    `${label} 页面级横向溢出：scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth)
}

test.describe('列表页头部与筛选工具栏原型化（CR-001 T-012：AC-014 / AC-015）', () => {
  test('文章列表头部：标题/说明/右侧品牌主色中文「新建文章」CTA，布局不拥挤且无横向溢出（AC-015）', async ({
    page,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    const header = page.locator('.list-header')
    await expect(header).toBeVisible()

    // 标题：24px / 700 / --gray-900
    const title = page.locator('.list-header__title')
    await expect(title).toHaveText('文章')
    const titleStyle = await readStyle(title)
    expect(titleStyle.fontSize, '标题字号应为 24px').toBe('24px')
    expect(titleStyle.fontWeight, '标题字重应为 700').toBe('700')
    expect(titleStyle.color, '标题颜色应为 --gray-900').toBe(GRAY_900)

    // 说明：来自 admin.description，13px / --gray-600
    const desc = page.locator('.list-page-head__desc')
    await expect(desc).toBeVisible()
    await expect(desc).toHaveText(POSTS_DESC)
    const descStyle = await readStyle(desc)
    expect(descStyle.fontSize, '说明字号应为 13px').toBe('13px')
    expect(descStyle.color, '说明颜色应为 --gray-600').toBe(GRAY_600)
    // max-width: 72ch 经浏览器解析为 px（13px 字体约 560px 左右）
    expect(descStyle.maxWidth.endsWith('px'), '说明应设置最大行宽（72ch）').toBe(true)
    expect(parseFloat(descStyle.maxWidth), '说明最大行宽应约为 72ch').toBeGreaterThan(300)
    expect(parseFloat(descStyle.maxWidth), '说明最大行宽应约为 72ch').toBeLessThan(900)

    // 默认英文/旧 Create New pill 已被隐藏，仅保留中文品牌 CTA
    await expect(page.locator('.list-header__title-actions')).toBeHidden()

    const cta = page.locator('.list-page-head__create')
    await expect(cta).toBeVisible()
    await expect(cta).toHaveText('新建文章')
    await expect(cta).toHaveAttribute('href', '/admin/collections/posts/create')
    const ctaStyle = await readStyle(cta)
    expect(ctaStyle.background, 'CTA 背景应为品牌主色 --brand-700').toBe(BRAND_700)
    expect(ctaStyle.color, 'CTA 文字应为白色').toBe(WHITE)
    expect(ctaStyle.borderRadius, 'CTA 圆角应为 8px').toBe('8px')
    expect(ctaStyle.fontWeight, 'CTA 字重应为 600').toBe('600')
    expect(await cta.locator('svg').count(), 'CTA 应包含加号图标').toBeGreaterThanOrEqual(1)

    // 可访问名称唯一且为中文（隐藏的默认按钮不进入可访问树）
    await expect(page.getByRole('link', { name: '新建文章' })).toHaveCount(1)
    await expect(page.locator('.list-header')).not.toContainText('Create New')

    // 布局：标题/说明在左、CTA 在右，顶部对齐且不重叠/不挤在一起
    const headerBox = await header.boundingBox()
    const titleBox = await title.boundingBox()
    const descBox = await desc.boundingBox()
    const ctaBox = await cta.boundingBox()
    expect(headerBox, 'list-header 应有可见尺寸').not.toBeNull()
    expect(titleBox).not.toBeNull()
    expect(descBox).not.toBeNull()
    expect(ctaBox).not.toBeNull()
    if (!headerBox || !titleBox || !descBox || !ctaBox) return
    expect(headerBox.height, 'list-header 应保留可见盒子').toBeGreaterThan(40)
    expect(ctaBox.x, 'CTA 应位于标题右侧').toBeGreaterThan(titleBox.x)
    // 标题文本右边界到 CTA 左边界应有明显间距（标题元素自身为宽列容器，需按文本 range 量测）
    const titleTextRight = await title.evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().right
    })
    expect(
      ctaBox.x - titleTextRight,
      '标题文本与 CTA 之间应有明显间距（不挤在一起）',
    ).toBeGreaterThanOrEqual(24)
    expect(ctaBox.x, '标题列与 CTA 不应重叠').toBeGreaterThanOrEqual(titleBox.x + titleBox.width - 1)
    expect(Math.abs(ctaBox.y - titleBox.y), 'CTA 顶部应与标题顶部大致对齐').toBeLessThanOrEqual(16)
    expect(descBox.y, '说明应位于标题下方').toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 2)
    expect(descBox.x, '说明应与标题左对齐').toBeCloseTo(titleBox.x, 0)
    expect(ctaBox.x + ctaBox.width, 'CTA 不应超出头部右边界').toBeLessThanOrEqual(
      headerBox.x + headerBox.width + 1,
    )
    expect(descBox.x + descBox.width, '说明不应与 CTA 重叠（水平）').toBeLessThan(ctaBox.x + 1)

    await assertNoPageOverflow(page, '文章列表头部')
  })

  test('作品列表头部同构：标题/说明/中文「新建作品」CTA（AC-015 / FEAT-006 AC-001）', async ({ page }) => {
    test.setTimeout(300_000)
    await openList(page, 'products')

    await expect(page.locator('.list-header__title')).toHaveText('作品')
    const desc = page.locator('.list-page-head__desc')
    await expect(desc).toBeVisible()
    await expect(desc).toHaveText(PRODUCTS_DESC)

    await expect(page.locator('.list-header__title-actions')).toBeHidden()
    const cta = page.locator('.list-page-head__create')
    await expect(cta).toBeVisible()
    await expect(cta).toHaveText('新建作品')
    await expect(cta).toHaveAttribute('href', '/admin/collections/products/create')
    const ctaStyle = await readStyle(cta)
    expect(ctaStyle.background).toBe(BRAND_700)
    expect(ctaStyle.color).toBe(WHITE)
    expect(ctaStyle.borderRadius).toBe('8px')
    await expect(page.getByRole('link', { name: '新建作品' })).toHaveCount(1)

    const titleBox = await page.locator('.list-header__title').boundingBox()
    const ctaBox = await cta.boundingBox()
    expect(titleBox).not.toBeNull()
    expect(ctaBox).not.toBeNull()
    if (titleBox && ctaBox) {
      const titleTextRight = await page.locator('.list-header__title').evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect().right
      })
      expect(ctaBox.x - titleTextRight, '标题文本与 CTA 之间应有明显间距').toBeGreaterThanOrEqual(24)
      expect(ctaBox.x, '标题列与 CTA 不应重叠').toBeGreaterThanOrEqual(
        titleBox.x + titleBox.width - 1,
      )
      expect(Math.abs(ctaBox.y - titleBox.y)).toBeLessThanOrEqual(16)
    }

    await assertNoPageOverflow(page, '作品列表头部')
  })

  test('文章列表工具栏：卡片容器、状态 tab 与搜索框同行、样式、结果数与列/筛选次级按钮（AC-014）', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    // 卡片容器：collection-list__wrap 的 ::before 绘制白底/描边/12px 圆角卡片（覆盖工具栏~分页）
    const wrap = page.locator('.collection-list__wrap')
    await expect(wrap).toBeVisible()
    const card = await wrap.evaluate((el) => {
      const pseudo = getComputedStyle(el, '::before')
      return {
        content: pseudo.content,
        background: pseudo.backgroundColor,
        borderColor: pseudo.borderColor,
        borderRadius: pseudo.borderRadius,
      }
    })
    expect(card.content, '卡片伪元素应存在').not.toBe('none')
    expect(card.background, '卡片背景应为白色').toBe(WHITE)
    expect(card.borderColor, '卡片描边应为 --gray-200').toBe(GRAY_200)
    expect(card.borderRadius, '卡片圆角应为 12px').toBe('12px')

    // 状态 tab 与搜索框位于同一工具栏行（都在卡片内）
    const tabsWrap = page.locator('.status-tabs-wrap')
    const searchBar = page.locator('.search-bar')
    await expect(tabsWrap).toBeVisible()
    await expect(searchBar).toBeVisible()
    const wrapBox = await wrap.boundingBox()
    const tabsBox = await tabsWrap.boundingBox()
    const searchBox = await searchBar.boundingBox()
    expect(wrapBox).not.toBeNull()
    expect(tabsBox).not.toBeNull()
    expect(searchBox).not.toBeNull()
    if (wrapBox && tabsBox && searchBox) {
      expect(tabsBox.y, '状态 tab 应在卡片内').toBeGreaterThanOrEqual(wrapBox.y - 1)
      expect(searchBox.y, '搜索栏应在卡片内').toBeGreaterThanOrEqual(wrapBox.y - 1)
      expect(tabsBox.x, '状态 tab 应在搜索栏左侧').toBeLessThan(searchBox.x)
      expect(
        Math.abs(tabsBox.y - searchBox.y),
        '状态 tab 与搜索栏应在同一行工具栏',
      ).toBeLessThanOrEqual(20)
      const headerBox = await page.locator('.list-header').boundingBox()
      expect(headerBox).not.toBeNull()
      if (headerBox) {
        expect(tabsBox.y, '状态 tab 工具栏应在头部下方（卡片顶部）').toBeGreaterThanOrEqual(
          headerBox.y + headerBox.height - 2,
        )
      }
    }

    // tab 激活态（全部）：品牌主色底 + 白字 + 胶囊圆角；未激活态：白底 + --gray-300 描边 + --gray-700 字
    const activeTab = page.locator('.status-tabs [role="tab"][data-status="all"]')
    await expect(activeTab).toHaveAttribute('aria-selected', 'true')
    const activeStyle = await readStyle(activeTab)
    expect(activeStyle.background, '激活 tab 背景应为品牌主色').toBe(BRAND_700)
    expect(activeStyle.color, '激活 tab 文字应为白色').toBe(WHITE)
    expect(activeStyle.fontWeight, '激活 tab 字重应为 600').toBe('600')
    expect(activeStyle.borderRadius, 'tab 应为胶囊圆角').toBe('999px')
    const inactiveTab = page.locator('.status-tabs [role="tab"][data-status="draft"]')
    const inactiveStyle = await readStyle(inactiveTab)
    expect(inactiveStyle.background, '未激活 tab 背景应为白色').toBe(WHITE)
    expect(inactiveStyle.borderColor, '未激活 tab 描边应为 --gray-300').toBe(GRAY_300)
    expect(inactiveStyle.color, '未激活 tab 文字应为 --gray-700').toBe(GRAY_700)

    // 计数与结果数（结果数与 REST totalDocs 一致）
    await expect(page.locator('.status-tabs__count[data-count="draft"]')).toBeVisible()
    const totalAll = await (async () => {
      const res = await request.get('/api/posts?limit=0&depth=0&draft=true')
      expect(res.ok()).toBeTruthy()
      return ((await res.json()) as { totalDocs: number }).totalDocs
    })()
    const result = page.locator('.status-tabs__result')
    await expect(result).toBeVisible()
    await expect(result).toHaveText(`筛选出 ${totalAll} 条`)

    // 原型搜索框：圆角 8px / 1px --gray-300 / 白底 / 内嵌放大镜；focus-within 品牌环
    const searchFilter = page.locator('.search-bar .search-filter')
    const searchInput = page.locator('#search-filter-input')
    await expect(searchInput).toBeVisible()
    const searchStyle = await readStyle(searchFilter)
    expect(searchStyle.borderRadius, '搜索框圆角应为 8px').toBe('8px')
    expect(searchStyle.borderColor, '搜索框描边应为 --gray-300').toBe(GRAY_300)
    expect(searchStyle.background, '搜索框背景应为白色').toBe(WHITE)
    await expect(page.locator('.search-bar > .icon--search')).toBeVisible()

    await searchInput.focus()
    const focusedStyle = await readStyle(searchFilter)
    expect(focusedStyle.borderColor, 'focus 时描边应为 --brand-600').toBe(BRAND_600)
    expect(focusedStyle.boxShadow, 'focus 时应出现 --brand-100 外环').toContain(BRAND_100)

    // 「列 / 筛选」不再裸露：为描边次级按钮（8px 圆角 / 白底 / --gray-300 描边 / --gray-700 字 / 13px 500）
    const columnsBtn = page.locator('#toggle-list-columns')
    const filtersBtn = page.locator('#toggle-list-filters')
    await expect(columnsBtn).toBeVisible()
    await expect(filtersBtn).toBeVisible()
    await expect(columnsBtn).toHaveText(/列/)
    await expect(filtersBtn).toHaveText(/筛选/)
    for (const [label, btn] of [
      ['列', columnsBtn],
      ['筛选', filtersBtn],
    ] as const) {
      const style = await readStyle(btn)
      expect(style.borderRadius, `「${label}」按钮圆角应为 8px`).toBe('8px')
      expect(style.borderColor, `「${label}」按钮描边应为 --gray-300`).toBe(GRAY_300)
      expect(style.background, `「${label}」按钮背景应为白色`).toBe(WHITE)
      expect(style.color, `「${label}」按钮文字应为 --gray-700`).toBe(GRAY_700)
      expect(style.fontSize, `「${label}」按钮字号应为 13px`).toBe('13px')
      expect(style.fontWeight, `「${label}」按钮字重应为 500`).toBe('500')
    }

    // 筛选面板：点击打开、文案中文化、面板可见
    await filtersBtn.click()
    await expect(filtersBtn).toHaveAttribute('aria-expanded', 'true')
    const wherePanel = page.locator('#list-controls-where')
    await expect(wherePanel).toBeVisible()
    await expect(wherePanel.locator('.where-builder')).toBeVisible()
    await expect(wherePanel).toContainText('未设置筛选条件')
    await expect(wherePanel).toContainText('添加筛选条件')
    await filtersBtn.click()
    await expect(filtersBtn).toHaveAttribute('aria-expanded', 'false')

    // 列面板：点击打开、列选择器可见
    await columnsBtn.click()
    await expect(columnsBtn).toHaveAttribute('aria-expanded', 'true')
    const columnsPanel = page.locator('#list-controls-columns')
    await expect(columnsPanel).toBeVisible()
    await expect(columnsPanel.locator('.pill-selector')).toBeVisible()
    await columnsBtn.click()
    await expect(columnsBtn).toHaveAttribute('aria-expanded', 'false')

    // 批量选择功能保留且重绘为原型 bulkbar（AC-014「批量」）：
    // 未选中行时头部 actions 为空容器，不应渲染空批量条；勾选一行后出现 --brand-50 底 + --brand-200 描边批量条
    const headerActions = page.locator('.list-header__actions')
    await expect(headerActions, '未选中行时不应显示空的批量选择条').toBeHidden()

    const rowCheckbox = page
      .locator('.collection-list__tables tbody .select-row input[type="checkbox"]')
      .first()
    await expect(rowCheckbox).toBeVisible()
    await rowCheckbox.check()
    await expect(headerActions).toBeVisible()
    const selection = headerActions.locator('.list-selection')
    await expect(selection).toBeVisible()
    await expect(selection).toContainText('1')
    const bulkStyle = await readStyle(headerActions)
    expect(bulkStyle.background, '批量条底色应为 --brand-50').toBe(BRAND_50)
    expect(bulkStyle.borderColor, '批量条描边应为 --brand-200').toBe(BRAND_200)
    expect(bulkStyle.borderRadius, '批量条圆角应为 8px').toBe('8px')
    const bulkBox = await headerActions.boundingBox()
    const headerTitleBox = await page.locator('.list-header__title').boundingBox()
    expect(bulkBox, '批量条应有可见边界').not.toBeNull()
    expect(headerTitleBox).not.toBeNull()
    if (bulkBox && headerTitleBox) {
      expect(bulkBox.y, '批量条应位于标题下方（bulk 网格行）').toBeGreaterThanOrEqual(
        headerTitleBox.y + headerTitleBox.height - 1,
      )
    }
    await rowCheckbox.uncheck()
    await expect(headerActions, '取消勾选后批量条应隐藏').toBeHidden()

    await assertNoPageOverflow(page, '文章列表工具栏')
  })

  test('作品列表工具栏同构 + 状态 tab 过滤与搜索组合不回归（AC-014、AC-004）', async ({ page }) => {
    test.setTimeout(300_000)
    await openList(page, 'products')

    const tabsWrap = page.locator('.status-tabs-wrap')
    const searchBar = page.locator('.search-bar')
    const tabsBox = await tabsWrap.boundingBox()
    const searchBox = await searchBar.boundingBox()
    expect(tabsBox).not.toBeNull()
    expect(searchBox).not.toBeNull()
    if (tabsBox && searchBox) {
      expect(tabsBox.x).toBeLessThan(searchBox.x)
      expect(Math.abs(tabsBox.y - searchBox.y)).toBeLessThanOrEqual(20)
    }
    await expect(page.locator('#toggle-list-columns')).toHaveText(/列/)
    await expect(page.locator('#toggle-list-filters')).toHaveText(/筛选/)
    await expect(page.locator('.status-tabs__result')).toBeVisible()

    // 草稿 tab 过滤
    await page.locator('.status-tabs [role="tab"][data-status="draft"]').click()
    await expect(page).toHaveURL(
      (url) =>
        url.pathname.replace(/\/+$/, '') === '/admin/collections/products' &&
        url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 60_000 },
    )
    const table = page.locator('.collection-list__tables table')
    await expect(table).toContainText(productDraftTitle)
    await expect(table).not.toContainText(productPublishedTitle)

    // 搜索组合：search 保留 + 结果数更新
    const search = page.locator('#search-filter-input')
    await search.fill(STAMP)
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('search') === STAMP &&
        url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 60_000 },
    )
    await expect(table).toContainText(productDraftTitle)
    await expect(page.locator('.status-tabs__result')).toHaveText(/筛选出 \d+ 条/)

    await assertNoPageOverflow(page, '作品列表工具栏')
  })
})
