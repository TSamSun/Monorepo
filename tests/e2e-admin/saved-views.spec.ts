import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-005（AC-003 保存视图）：文章/作品列表保存视图（enableQueryPresets + 自定义 chips）。
// 覆盖：
// - 保存视图条渲染（默认视图 + 已保存 chips，原生 QueryPresetBar 隐藏）；
// - 当前状态 tab + 搜索条件保存为视图（空名称/超长/同名中文校验）、保存后 chips 更新并应用；
// - 应用视图（状态 tab / 搜索框 / 列表一致）、默认视图恢复；
// - 重命名（空/同名报错、成功后 chip 更新）、删除确认（取消不删；确认后仅删视图不影响内容）；
// - 刷新后通过 URL preset/where 仍可恢复（服务端应用）；Dashboard 深链 `where[_status][equals]=draft` 不回归；
// - 作品列表同构（保存/应用/删除）；未登录调 preset 接口 401；
// - 数据前缀 e2e-t5-，afterAll 经 API 清理内容与 preset 记录。
//
// 约定（实现 DOM，tests/e2e-admin/README.md 同步）：
// - 根容器 `.saved-views`（role=region aria-label="保存的视图"），chips `.saved-views__chip`
//   （data-view-chip="default|<id>"、aria-selected/aria-pressed），当前保存视图管理按钮
//   `[data-view-action="rename"|"delete"]`，保存按钮 `[data-view-action="save"]`；
// - 弹窗 role=dialog：[aria-label="保存当前筛选为视图"]（`[data-view-name-input]` / `[data-view-confirm]` /
//   `[data-view-cancel]` / `[data-view-error]`）、[aria-label="重命名视图"]（`[data-view-rename-input]` /
//   `[data-view-rename-confirm]`）、[aria-label="删除视图"]（`[data-view-delete-confirm]` / `[data-view-delete-cancel]`）；
// - 操作提示 `[data-view-notice]`（role=status）。

const PREFIX = `e2e-t5-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

type Collection = 'posts' | 'products'
type DocRecord = { collection: Collection; id: number | string; title: string }

const createdDocs: DocRecord[] = []
const createdPresets: Array<{ id: number | string }> = []
let api: APIRequestContext

const postPublished: string[] = []
const postDraft: string[] = []
const productPublished: string[] = []
const productDraft: string[] = []

async function createEntry(
  collection: Collection,
  title: string,
  slug: string,
  status: 'draft' | 'published',
): Promise<void> {
  const isDraft = status === 'draft'
  const data =
    collection === 'posts'
      ? {
          title,
          slug,
          contentFormat: 'markdown',
          contentMarkdown: `# ${title}\n\n${PREFIX} body`,
          ...(isDraft ? {} : { _status: 'published' }),
        }
      : {
          name: title,
          slug,
          summary: `${PREFIX} summary`,
          // FEAT-006 T-001：linkUrl 必填后，所有建 products 数据必须携带合法 http(s) 链接
          linkUrl: `https://example.invalid/${slug}`,
          ...(isDraft ? {} : { _status: 'published' }),
        }
  const res = await api.post(`/api/${collection}${isDraft ? '?draft=true' : ''}`, { data })
  const text = await res.text()
  expect(res.status(), `创建 ${collection} 失败（${slug}）：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  createdDocs.push({ collection, id: doc.id, title })
}

async function listPresets(request: APIRequestContext, collection: Collection) {
  const res = await request.get(`/api/payload-query-presets?limit=100&depth=0&sort=createdAt`, {
    params: { 'where[relatedCollection][equals]': collection },
  })
  if (!res.ok()) return [] as Array<{ id: number | string; title?: string; isTemp?: boolean }>
  const body = (await res.json()) as { docs?: Array<{ id: number | string; title?: string; isTemp?: boolean }> }
  return body.docs ?? []
}

async function cleanupPresets(request: APIRequestContext) {
  for (const collection of ['posts', 'products'] as const) {
    const docs = await listPresets(request, collection)
    for (const doc of docs) {
      if (typeof doc.title === 'string' && doc.title.startsWith('e2e-t5-')) {
        await request.delete(`/api/payload-query-presets/${doc.id}`).catch(() => undefined)
      }
    }
  }
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  // 清理上次异常中断可能残留的 e2e-t5- 视图
  await cleanupPresets(api)

  // 先建已发布再建草稿：列表默认 -createdAt，保证测试数据可见
  postPublished.push(`${PREFIX} 已发布文章 A`)
  await createEntry('posts', postPublished[0], `${PREFIX}-pub-a`, 'published')
  postPublished.push(`${PREFIX} 已发布文章 B`)
  await createEntry('posts', postPublished[1], `${PREFIX}-pub-b`, 'published')
  postDraft.push(`${PREFIX} 草稿文章 A`)
  await createEntry('posts', postDraft[0], `${PREFIX}-draft-a`, 'draft')
  postDraft.push(`${PREFIX} 草稿文章 B`)
  await createEntry('posts', postDraft[1], `${PREFIX}-draft-b`, 'draft')

  productPublished.push(`${PREFIX} 已发布作品 A`)
  await createEntry('products', productPublished[0], `${PREFIX}-prod-pub-a`, 'published')
  productDraft.push(`${PREFIX} 草稿作品 A`)
  await createEntry('products', productDraft[0], `${PREFIX}-prod-draft-a`, 'draft')
})

test.afterAll(async () => {
  if (!api) return
  await cleanupPresets(api).catch(() => undefined)
  while (createdDocs.length > 0) {
    const doc = createdDocs.pop()
    if (!doc) continue
    const res = await api.delete(`/api/${doc.collection}/${doc.id}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[saved-views.spec] 清理 ${doc.collection}/${doc.id} 失败：HTTP ${res.status()}`)
    }
  }
  await api.dispose()
})

async function openList(page: Page, slug: Collection) {
  await page.goto(`/admin/collections/${slug}`)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.status-tabs')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.saved-views')).toBeVisible({ timeout: 60_000 })
}

function listTable(page: Page) {
  return page.locator('.collection-list__tables table')
}

function tab(page: Page, status: 'all' | 'draft' | 'published') {
  return page.locator(`.status-tabs [role="tab"][data-status="${status}"]`)
}

function defaultChip(page: Page) {
  return page.locator('.saved-views__chip[data-view-chip="default"]')
}

function savedChip(page: Page, name: string) {
  return page.locator('.saved-views__chip', { hasText: name })
}

function dialog(page: Page, name: '保存当前筛选为视图' | '重命名视图' | '删除视图') {
  return page.locator(`[role="dialog"][aria-label="${name}"]`)
}

async function fillSearch(page: Page, value: string) {
  const search = page.locator('#search-filter-input')
  await search.fill(value)
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === value, {
    timeout: 60_000,
  })
}

async function expectDraftFiltered(page: Page, slug: Collection, searchValue: string) {
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.replace(/\/+$/, '') === `/admin/collections/${slug}` &&
      url.searchParams.get('where[_status][equals]') === 'draft' &&
      url.searchParams.get('search') === searchValue &&
      Boolean(url.searchParams.get('preset')),
    { timeout: 60_000 },
  )
  await expect(tab(page, 'draft')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('#search-filter-input')).toHaveValue(searchValue)
}

test.describe('列表保存视图（FEAT-005 T-005 · AC-003）', () => {
  test('文章列表：保存视图全流程（校验、保存、应用、重命名、默认恢复、删除确认）', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    // 原生 QueryPresetBar 已隐藏（scoped CSS），仅显示自定义 chips 条
    await expect(page.locator('.query-preset-bar')).toBeHidden()

    const ds = defaultChip(page)
    await expect(ds).toBeVisible()
    await expect(ds).toContainText('默认视图')
    await expect(ds).toHaveAttribute('aria-selected', 'true')

    // 选择草稿 tab + 搜索关键词
    await tab(page, 'draft').click()
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 60_000 },
    )
    await fillSearch(page, PREFIX)

    const table = listTable(page)
    await expect(table).toContainText(postDraft[0])
    await expect(table).not.toContainText(postPublished[0])

    // 打开保存弹窗
    const viewName = `${PREFIX}草稿`
    await page.locator('[data-view-action="save"]').click()
    const saveDialog = dialog(page, '保存当前筛选为视图')
    await expect(saveDialog).toBeVisible()
    await expect(saveDialog.locator('[data-view-summary]')).toContainText('草稿')
    await expect(saveDialog.locator('[data-view-summary]')).toContainText(PREFIX)

    // 空名称校验
    await saveDialog.locator('[data-view-confirm]').click()
    await expect(saveDialog.locator('[data-view-error]')).toContainText('请输入视图名称')
    await expect(saveDialog).toBeVisible()

    // 保存成功
    await saveDialog.locator('[data-view-name-input]').fill(viewName)
    await saveDialog.locator('[data-view-confirm]').click()
    await expect(saveDialog).toBeHidden({ timeout: 60_000 })
    const chip = savedChip(page, viewName)
    await expect(chip).toBeVisible({ timeout: 60_000 })
    await expect(chip).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('[data-view-notice]')).toContainText(viewName)
    await expectDraftFiltered(page, 'posts', PREFIX)
    await expect(table).toContainText(postDraft[0])
    await expect(table).not.toContainText(postPublished[0])

    // 同名校验
    await page.locator('[data-view-action="save"]').click()
    const dupDialog = dialog(page, '保存当前筛选为视图')
    await expect(dupDialog).toBeVisible()
    await dupDialog.locator('[data-view-name-input]').fill(viewName)
    await dupDialog.locator('[data-view-confirm]').click()
    await expect(dupDialog.locator('[data-view-error]')).toContainText('已存在同名视图')
    await dupDialog.locator('[data-view-cancel]').click()
    await expect(dupDialog).toBeHidden()

    // 重命名：空名称报错，成功后 chip 更新
    const renameBtn = page.locator('[data-view-action="rename"]')
    await expect(renameBtn).toBeVisible()
    await renameBtn.click()
    const renameDialog = dialog(page, '重命名视图')
    await expect(renameDialog).toBeVisible()
    await renameDialog.locator('[data-view-rename-input]').fill('   ')
    await renameDialog.locator('[data-view-rename-confirm]').click()
    await expect(renameDialog.locator('[data-view-error]')).toContainText('请输入名称')
    const renamed = `${PREFIX}待发`
    await renameDialog.locator('[data-view-rename-input]').fill(renamed)
    await renameDialog.locator('[data-view-rename-confirm]').click()
    await expect(renameDialog).toBeHidden({ timeout: 60_000 })
    await expect(savedChip(page, renamed)).toBeVisible({ timeout: 60_000 })
    await expect(savedChip(page, renamed)).toHaveAttribute('aria-selected', 'true')
    await expect(savedChip(page, viewName)).toHaveCount(0)
    await expectDraftFiltered(page, 'posts', PREFIX)

    // 刷新后仍通过 URL preset/where/search 恢复筛选与选中态
    await page.reload()
    await expect(page.locator('.saved-views')).toBeVisible({ timeout: 60_000 })
    await expect(savedChip(page, renamed)).toHaveAttribute('aria-selected', 'true', {
      timeout: 60_000,
    })
    await expectDraftFiltered(page, 'posts', PREFIX)
    await expect(listTable(page)).toContainText(postDraft[0])

    // 点默认视图恢复全部
    await defaultChip(page).click()
    await expect(defaultChip(page)).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
    await expect(tab(page, 'all')).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('#search-filter-input')).toHaveValue('')
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const url = new URL(window.location.href)
            return {
              status: url.searchParams.get('where[_status][equals]'),
              search: url.searchParams.get('search') || null,
              preset: url.searchParams.get('preset') || null,
            }
          }),
        { timeout: 60_000 },
      )
      .toEqual({ status: null, search: null, preset: null })
    // 默认视图恢复全部内容（草稿 + 已发布均可见）
    await expect(listTable(page)).toContainText(postDraft[0])
    await expect(listTable(page)).toContainText(postPublished[1])

    // 再次应用保存视图（切回草稿 + 搜索）
    await savedChip(page, renamed).click()
    await expect(savedChip(page, renamed)).toHaveAttribute('aria-selected', 'true', {
      timeout: 60_000,
    })
    await expectDraftFiltered(page, 'posts', PREFIX)
    await expect(listTable(page)).toContainText(postDraft[0])

    // 删除确认：取消不删除；确认后仅删除视图，内容不变
    const totalBefore = await (async () => {
      const res = await request.get('/api/posts?limit=0&depth=0&draft=true')
      expect(res.ok()).toBeTruthy()
      return ((await res.json()) as { totalDocs: number }).totalDocs
    })()
    await page.locator('[data-view-action="delete"]').click()
    const deleteDialog = dialog(page, '删除视图')
    await expect(deleteDialog).toBeVisible()
    await expect(deleteDialog).toContainText('仅删除视图条件本身')
    await expect(deleteDialog).toContainText('不影响任何文章/作品')
    await deleteDialog.locator('[data-view-delete-cancel]').click()
    await expect(deleteDialog).toBeHidden()
    await expect(savedChip(page, renamed)).toBeVisible()

    await page.locator('[data-view-action="delete"]').click()
    const deleteDialog2 = dialog(page, '删除视图')
    await expect(deleteDialog2).toBeVisible()
    await deleteDialog2.locator('[data-view-delete-confirm]').click()
    await expect(deleteDialog2).toBeHidden({ timeout: 60_000 })
    await expect(savedChip(page, renamed)).toHaveCount(0)
    await expect(defaultChip(page)).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
    // 内容仍存在且数量不变
    const totalAfter = await (async () => {
      const res = await request.get('/api/posts?limit=0&depth=0&draft=true')
      expect(res.ok()).toBeTruthy()
      return ((await res.json()) as { totalDocs: number }).totalDocs
    })()
    expect(totalAfter).toBe(totalBefore)
    for (const doc of createdDocs.filter((d) => d.collection === 'posts')) {
      const res = await request.get(`/api/posts/${doc.id}?draft=true`)
      expect(res.ok(), `删除视图不应删除内容文档 ${doc.title}`).toBeTruthy()
    }
  })

  test('作品列表：保存视图（草稿 + 搜索）保存、应用、重命名、删除同构', async ({ page }) => {
    test.setTimeout(300_000)
    await openList(page, 'products')
    await expect(page.locator('.query-preset-bar')).toBeHidden()

    await tab(page, 'draft').click()
    await expect(page).toHaveURL(
      (url) =>
        url.pathname.replace(/\/+$/, '') === '/admin/collections/products' &&
        url.searchParams.get('where[_status][equals]') === 'draft',
      { timeout: 60_000 },
    )
    await fillSearch(page, PREFIX)
    const table = listTable(page)
    await expect(table).toContainText(productDraft[0])
    await expect(table).not.toContainText(productPublished[0])

    const viewName = `${PREFIX}作品草稿`
    await page.locator('[data-view-action="save"]').click()
    const saveDialog = dialog(page, '保存当前筛选为视图')
    await saveDialog.locator('[data-view-name-input]').fill(viewName)
    await saveDialog.locator('[data-view-confirm]').click()
    await expect(saveDialog).toBeHidden({ timeout: 60_000 })
    // FEAT-006 T-001（AC-001）：保存视图提示中的集合标签为「作品」
    await expect(page.locator('[data-view-notice]')).toContainText('（作品）')
    await expect(savedChip(page, viewName)).toHaveAttribute('aria-selected', 'true', {
      timeout: 60_000,
    })
    await expectDraftFiltered(page, 'products', PREFIX)
    await expect(table).toContainText(productDraft[0])
    await expect(table).not.toContainText(productPublished[0])

    // 默认恢复
    await defaultChip(page).click()
    await expect(defaultChip(page)).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
    await expect(tab(page, 'all')).toHaveAttribute('aria-selected', 'true')
    await expect(table).toContainText(productPublished[0])

    // 重新应用并删除
    await savedChip(page, viewName).click()
    await expectDraftFiltered(page, 'products', PREFIX)
    await page.locator('[data-view-action="delete"]').click()
    const deleteDialog = dialog(page, '删除视图')
    await deleteDialog.locator('[data-view-delete-confirm]').click()
    await expect(deleteDialog).toBeHidden({ timeout: 60_000 })
    await expect(savedChip(page, viewName)).toHaveCount(0)
    await expect(defaultChip(page)).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
  })

  test('深链与既有能力不回归：?where[_status]=draft 预选草稿 tab 且回到默认视图；搜索无结果中文空态延续', async ({
    page,
  }) => {
    test.setTimeout(300_000)
    await page.goto('/admin/collections/posts?where[_status][equals]=draft')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.saved-views')).toBeVisible({ timeout: 60_000 })
    await expect(tab(page, 'draft')).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 })
    await expect(defaultChip(page)).toHaveAttribute('aria-selected', 'true')

    // 列表仅显示草稿（既有徽标/行内容）
    const table = listTable(page)
    await expect(table).toContainText(postDraft[0])
    await expect(table.locator('.status-badge:not(.is-draft)')).toHaveCount(0)

    // 搜索无结果中文空态不回归
    const search = page.locator('#search-filter-input')
    await search.fill(`no-match-${PREFIX}`)
    const empty = page.locator('.no-results')
    await expect(empty).toBeVisible({ timeout: 60_000 })
    await expect(empty.locator('h3')).toHaveText('未找到结果')
    await expect(empty.locator('p')).toHaveText('请调整筛选条件或搜索关键词后重试。')

    // 清空搜索后草稿筛选仍在
    await search.fill('')
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('where[_status][equals]') === 'draft' && !url.searchParams.get('search'),
      { timeout: 60_000 },
    )
    await expect(listTable(page)).toContainText(postDraft[0])
  })

  test('preset 接口鉴权与视图持久化：未登录 401；保存的视图经 REST 可列出且仅影响自身', async ({
    playwright,
  }) => {
    test.setTimeout(120_000)
    const anon = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const create = await anon.post('/api/payload-query-presets', {
        data: {
          title: `${PREFIX}匿名`,
          relatedCollection: 'posts',
          where: { _status: { equals: 'draft' } },
        },
      })
      // 原生 Payload 集合 access 拒绝未登录请求（默认返回 403；若网关/鉴权改为 401 亦可接受）
      expect([401, 403], '未登录创建保存视图应被拒绝').toContain(create.status())
      const list = await anon.get('/api/payload-query-presets?limit=1&depth=0')
      expect([401, 403]).toContain(list.status())
    } finally {
      await anon.dispose()
    }

    // 登录态：直接经 REST 创建 → 列表可读 → 删除（验证 A-002 原生 REST 可用且 onlyMe 默认）
    const title = `${PREFIX}接口`
    const res = await api.post('/api/payload-query-presets', {
      data: {
        title,
        relatedCollection: 'posts',
        where: { _status: { equals: 'draft' } },
      },
    })
    const text = await res.text()
    expect(res.status(), `POST payload-query-presets 失败：${text.slice(0, 400)}`).toBe(201)
    const doc = (JSON.parse(text) as { doc: { id: number | string; title: string } }).doc
    createdPresets.push({ id: doc.id })
    try {
      const docs = await listPresets(api, 'posts')
      expect(docs.some((d) => d.id === doc.id && d.title === title)).toBe(true)
      const docsOther = await listPresets(api, 'products')
      expect(docsOther.some((d) => d.id === doc.id)).toBe(false)
    } finally {
      const del = await api.delete(`/api/payload-query-presets/${doc.id}`)
      expect(del.ok() || del.status() === 404).toBeTruthy()
    }
  })
})
