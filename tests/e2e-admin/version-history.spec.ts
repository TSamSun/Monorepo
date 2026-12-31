import { expect, test, type APIRequestContext, type Locator, type Page, type Route } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-007（AC-004 版本历史）：文章/作品编辑页版本历史抽屉（列表/查看差异/恢复）。
// FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合改为「作品」口径（差异字段标签「作品名称/作品截图/作品链接/排序」），
// 建数据补 linkUrl 必填值，linkUrl/sortOrder 进差异表并随恢复回填。
// 覆盖：
// - 作品编辑页：版本历史入口（beforeDocumentControls）可见可点；抽屉列出当前编辑内容 + 历史版本
//   （版本号 vN / 时间 / 草稿|已发布状态 / 最多保留 20 个版本提示）；查看差异（字段级差异 + 正文快照提示）；
//   取消恢复不改内容；确认恢复 → POST /api/products/versions/:id → 生成新版本、历史保留、编辑页字段变为该版本值；
//   恢复后提示 Toast；
// - 加载失败显示错误态并可重试；新建未保存文档显示无版本历史提示（不发起错误请求）；
// - 文章编辑页（沉浸写作覆盖层）：版本历史入口在沉浸写作 topbar 可见可点；抽屉列出历史版本；
//   查看差异（字段级差异 + Markdown 正文快照）；恢复后沉浸写作重新加载显示恢复后的标题/正文；历史保留；
// - 未登录访问版本列表/恢复接口被拒绝（401/403），文档不被修改；
// - 双视口（admin-desktop / admin-laptop）下抽屉与差异弹窗打开时无页面级横向溢出、Esc 关闭归还焦点；
// - 数据前缀 e2e-t7-，afterAll 经 API 清理 posts/products（版本随父文档删除）。
//
// DOM 约定（实现见 apps/cms/src/components/VersionHistoryEntry.tsx / VersionHistoryDrawer.tsx /
// VersionDiffModal.tsx，README.md 同步）：
// - 入口按钮 `button[data-vh-entry="doc-controls"|"immersive"]`（文案「版本历史」）；
// - 抽屉 `.vh-overlay--drawer[role="dialog"][aria-label="版本历史"]` > `.vh-drawer`：
//   提示 `.vh-drawer__hint`；当前编辑内容 `.vh-current`（`[data-vh-current-title]` / `[data-vh-current-status]`）；
//   状态 `[data-vh-state="loading"|"error"|"empty"]`（错误含 `[data-vh-action="retry"]`）；
//   列表 `.vh-list > .vh-item[data-vh-version-id="<id>"][data-vh-version-index="vN"]`
//   （`.vh-item__mark` / `.vh-item__title` / `.vh-item__time` / `.vh-status`，操作
//   `[data-vh-action="diff"]` / `[data-vh-action="restore"]`）；关闭 `[data-vh-close]`；
// - 差异弹窗 `.vh-overlay--diff[role="dialog"][aria-label="查看版本差异"]`：
//   加载 `[data-vh-diff-state="loading"]`；错误 `[data-vh-diff-state="error"]` + `[data-vh-action="diff-retry"]`；
//   字段差异 `.vh-diff__row[data-diff-field="<field>"][data-diff-changed="true|false"]`
//   （`[data-diff-current]` / `[data-diff-version]`）；正文快照 `[data-vh-snapshot]` 或 `[data-vh-snapshot-empty]`；
//   关闭 `[data-vh-diff-close]`；恢复 `[data-vh-diff-restore]`；
// - 恢复确认弹窗 `.vh-overlay--confirm[role="dialog"][aria-label="确认恢复版本"]`：
//   `[data-vh-confirm-cancel]` / `[data-vh-confirm-ok]` / `[data-vh-confirm-error]`；
// - 恢复成功 Toast `.vh-toast[role="status"]`（reload 后出现）。

const PREFIX = `e2e-t7-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

type Collection = 'posts' | 'products'
type VersionRecord = {
  id: number | string
  version?: Record<string, unknown> | null
  createdAt?: string
  updatedAt?: string
}

const created: Array<{ collection: Collection; id: number | string }> = []
let api: APIRequestContext

function record(collection: Collection, id: number | string) {
  if (!created.some((item) => item.collection === collection && String(item.id) === String(id))) {
    created.push({ collection, id })
  }
}

async function createProductDraft(input: {
  name: string
  slug: string
  summary: string
  downloadUrl: string
  tags: string[]
  /** FEAT-006 T-001：linkUrl 必填（作品链接，仅 http/https 合法 URL） */
  linkUrl: string
  /** FEAT-006 T-001：排序（可空、数字，值小者优先） */
  sortOrder?: number | null
}): Promise<string> {
  const res = await api.post('/api/products?draft=true', {
    data: {
      name: input.name,
      slug: input.slug,
      summary: input.summary,
      linkUrl: input.linkUrl,
      ...(typeof input.sortOrder === 'number' ? { sortOrder: input.sortOrder } : {}),
      downloadUrl: input.downloadUrl,
      tags: input.tags,
      _status: 'draft',
    },
  })
  const text = await res.text()
  expect(res.status(), `创建测试作品失败：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  record('products', doc.id)
  return String(doc.id)
}

async function patchProductDraft(id: string, patch: Record<string, unknown>): Promise<void> {
  const res = await api.patch(`/api/products/${id}?draft=true`, { data: patch })
  const text = await res.text()
  expect(res.status(), `更新测试作品失败：${text.slice(0, 400)}`).toBe(200)
}

async function createPostDraft(input: {
  title: string
  slug: string
  excerpt: string
  contentMarkdown: string
  tags: string[]
}): Promise<string> {
  const res = await api.post('/api/posts?draft=true', {
    data: {
      title: input.title,
      slug: input.slug,
      excerpt: input.excerpt,
      contentFormat: 'markdown',
      contentMarkdown: input.contentMarkdown,
      tags: input.tags,
      _status: 'draft',
    },
  })
  const text = await res.text()
  expect(res.status(), `创建测试文章失败：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  record('posts', doc.id)
  return String(doc.id)
}

async function patchPostDraft(id: string, patch: Record<string, unknown>): Promise<void> {
  const res = await api.patch(`/api/posts/${id}?draft=true`, { data: patch })
  const text = await res.text()
  expect(res.status(), `更新测试文章失败：${text.slice(0, 400)}`).toBe(200)
}

/** 经登录态 API 读取版本列表（与服务端同口径：updatedAt 倒序、最多 20 条），并做客户端稳定排序。 */
async function listVersions(
  collection: Collection,
  docId: string,
  request: APIRequestContext = api,
): Promise<VersionRecord[]> {
  const res = await request.get(
    `/api/${collection}/versions?where[parent][equals]=${encodeURIComponent(docId)}&sort=-updatedAt&limit=20&depth=0`,
  )
  const text = await res.text()
  expect(res.status(), `读取 ${collection} 版本列表失败：${text.slice(0, 400)}`).toBe(200)
  const body = JSON.parse(text) as { docs?: VersionRecord[] }
  const docs = Array.isArray(body.docs) ? body.docs : []
  return [...docs].sort((a, b) => {
    const diff = new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime()
    if (diff !== 0) return diff
    return Number(b.id) - Number(a.id)
  })
}

async function getDoc(
  collection: Collection,
  id: string,
  query: string,
  request: APIRequestContext = api,
): Promise<Record<string, unknown>> {
  const res = await request.get(`/api/${collection}/${id}${query}`)
  const text = await res.text()
  expect(res.ok(), `GET /api/${collection}/${id}${query} 失败：HTTP ${res.status()} ${text.slice(0, 300)}`).toBeTruthy()
  return JSON.parse(text) as Record<string, unknown>
}

async function cleanup() {
  if (!api) return
  for (const collection of ['posts', 'products'] as const) {
    const res = await api
      .get(`/api/${collection}?where[slug][like]=${encodeURIComponent(PREFIX)}&draft=true&depth=0&limit=100`)
      .catch(() => null)
    if (res && res.ok()) {
      const body = (await res.json()) as { docs?: Array<{ id: number | string }> }
      for (const doc of body.docs ?? []) record(collection, doc.id)
    }
  }
  while (created.length > 0) {
    const item = created.pop()
    if (!item) continue
    const res = await api.delete(`/api/${item.collection}/${item.id}?draft=true`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[version-history.spec] 清理 ${item.collection}/${item.id} 失败：HTTP ${res.status()}`)
    }
  }
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
})

test.afterAll(async () => {
  await cleanup()
  await api?.dispose()
})

function drawer(page: Page) {
  return page.locator('.vh-overlay--drawer[role="dialog"][aria-label="版本历史"]')
}

function diffModal(page: Page) {
  return page.locator('.vh-overlay--diff[role="dialog"][aria-label="查看版本差异"]')
}

function confirmModal(page: Page) {
  return page.locator('.vh-overlay--confirm[role="dialog"][aria-label="确认恢复版本"]')
}

function versionItem(page: Page, id: number | string) {
  return drawer(page).locator(`.vh-item[data-vh-version-id="${id}"]`)
}

async function expectNoPageOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow, `${label} 不应出现页面级横向溢出`).toBeLessThanOrEqual(1)
}

async function openDrawer(page: Page, entry: Locator) {
  await expect(entry).toBeVisible({ timeout: 120_000 })
  await entry.click()
  await expect(drawer(page)).toBeVisible({ timeout: 60_000 })
}

const TIME_RE = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/

test.describe('作品编辑页：版本历史（AC-004 / FEAT-006 AC-001）', () => {
  test('列表 / 查看差异 / 取消恢复不改内容 / 确认恢复生成新版本且历史保留', async ({
    page,
  }) => {
    test.setTimeout(300_000)
    const tag = `${PREFIX} 作品`
    const slug = `${PREFIX}-product`
    const nameV1 = `${tag} V1`
    const nameV2 = `${tag} V2`
    const nameV3 = `${tag} V3`
    // FEAT-006 T-001：新增字段 linkUrl / sortOrder 随版本快照保存并在差异表可见
    const linkV1 = 'https://example.invalid/t7-link-v1'
    const linkV2 = 'https://example.invalid/t7-link-v2'
    const linkV3 = 'https://example.invalid/t7-link-v3'
    const productId = await createProductDraft({
      name: nameV1,
      slug,
      summary: 'V1 摘要：第一版摘要内容',
      linkUrl: linkV1,
      downloadUrl: 'https://example.com/download-v1',
      tags: ['t7-v1'],
    })
    await patchProductDraft(productId, {
      name: nameV2,
      summary: 'V2 摘要：第二版摘要内容',
      linkUrl: linkV2,
      sortOrder: 20,
      downloadUrl: 'https://example.com/download-v2',
      tags: ['t7-v2'],
    })
    await patchProductDraft(productId, {
      name: nameV3,
      summary: 'V3 摘要：第三版摘要内容',
      linkUrl: linkV3,
      downloadUrl: 'https://example.com/download-v3',
      tags: ['t7-v3'],
    })
    const versions = await listVersions('products', productId)
    expect(versions.length, '三个保存点应生成 3 个版本').toBeGreaterThanOrEqual(3)
    const oldest = versions[versions.length - 1]
    const oldestSnapshot = oldest.version ?? {}
    expect(String(oldestSnapshot.name ?? '')).toBe(nameV1)

    await page.goto(`/admin/collections/products/${productId}`)
    const entry = page.locator('[data-vh-entry="doc-controls"]:visible')
    await expect(entry).toHaveCount(1, { timeout: 120_000 })
    await expect(entry).toHaveText('版本历史')
    await expect(page.locator('#field-name')).toHaveValue(nameV3, { timeout: 60_000 })

    await openDrawer(page, entry)
    await expectNoPageOverflow(page, '作品编辑页版本历史抽屉')
    await expect(drawer(page).locator('.vh-drawer__hint')).toContainText('最多保留 20 个版本记录')
    await expect(drawer(page).locator('.vh-drawer__hint')).toContainText('历史记录不会丢失')
    await expect(drawer(page).locator('.vh-current [data-vh-current-title]')).toHaveText(nameV3)
    await expect(drawer(page).locator('.vh-current [data-vh-current-status]')).toHaveText('草稿')
    await expect(drawer(page).locator('.vh-list .vh-item')).toHaveCount(versions.length, {
      timeout: 60_000,
    })
    // 最新在前：最新版本为 v3（index 为文档版本总数），最旧版本 v1
    const newest = versions[0]
    const newestItem = versionItem(page, newest.id)
    await expect(newestItem).toBeVisible()
    await expect(newestItem.locator('.vh-item__mark')).toHaveText(`v${versions.length}`)
    await expect(newestItem.locator('.vh-item__title')).toContainText(String(newest.version?.name ?? ''))
    await expect(newestItem.locator('.vh-status')).toHaveText('草稿')
    await expect(newestItem.locator('.vh-item__time')).toHaveText(TIME_RE)
    const oldestItem = versionItem(page, oldest.id)
    await expect(oldestItem).toBeVisible()
    await expect(oldestItem.locator('.vh-item__mark')).toHaveText(`v1`)
    await expect(oldestItem.locator('.vh-item__title')).toContainText(nameV1)

    // 查看差异：当前编辑内容 V3（左） vs 最旧版本 V1（右）
    await oldestItem.locator('[data-vh-action="diff"]').click()
    await expect(diffModal(page)).toBeVisible({ timeout: 60_000 })
    await expect(diffModal(page).locator('[data-diff-field="name"]')).toHaveAttribute(
      'data-diff-changed',
      'true',
      { timeout: 60_000 },
    )
    const nameRow = diffModal(page).locator('.vh-diff__row[data-diff-field="name"]')
    // FEAT-006 T-001（AC-001、AC-003 后台部分）：差异字段标签改为「作品」口径
    await expect(nameRow.locator('.vh-diff__label')).toHaveText('作品名称')
    await expect(nameRow.locator('[data-diff-current]')).toHaveText(nameV3)
    await expect(nameRow.locator('[data-diff-version]')).toHaveText(nameV1)
    const summaryRow = diffModal(page).locator('.vh-diff__row[data-diff-field="summary"]')
    await expect(summaryRow).toHaveAttribute('data-diff-changed', 'true')
    await expect(summaryRow.locator('[data-diff-current]')).toContainText('第三版摘要内容')
    await expect(summaryRow.locator('[data-diff-version]')).toContainText('第一版摘要内容')
    // FEAT-006 T-001：新增字段进差异表（作品链接 + 排序）
    const linkUrlRow = diffModal(page).locator('.vh-diff__row[data-diff-field="linkUrl"]')
    await expect(linkUrlRow.locator('.vh-diff__label')).toHaveText('作品链接')
    await expect(linkUrlRow).toHaveAttribute('data-diff-changed', 'true')
    await expect(linkUrlRow.locator('[data-diff-current]')).toHaveText(linkV3)
    await expect(linkUrlRow.locator('[data-diff-version]')).toHaveText(linkV1)
    const sortOrderRow = diffModal(page).locator('.vh-diff__row[data-diff-field="sortOrder"]')
    await expect(sortOrderRow.locator('.vh-diff__label')).toHaveText('排序')
    await expect(sortOrderRow).toHaveAttribute('data-diff-changed', 'true')
    await expect(sortOrderRow.locator('[data-diff-current]')).toHaveText('20')
    await expect(sortOrderRow.locator('[data-diff-version]')).toHaveText('（空）')
    const screenshotsRow = diffModal(page).locator('.vh-diff__row[data-diff-field="screenshots"]')
    await expect(screenshotsRow.locator('.vh-diff__label')).toHaveText('作品截图')
    await expect(screenshotsRow).toBeVisible()
    const downloadRow = diffModal(page).locator('.vh-diff__row[data-diff-field="downloadUrl"]')
    await expect(downloadRow).toHaveAttribute('data-diff-changed', 'true')
    await expect(downloadRow.locator('[data-diff-current]')).toHaveText('https://example.com/download-v3')
    await expect(downloadRow.locator('[data-diff-version]')).toHaveText('https://example.com/download-v1')
    const tagsRow = diffModal(page).locator('.vh-diff__row[data-diff-field="tags"]')
    await expect(tagsRow).toHaveAttribute('data-diff-changed', 'true')
    // slug 未变 → 标注无差异
    const slugRow = diffModal(page).locator('.vh-diff__row[data-diff-field="slug"]')
    await expect(slugRow).toHaveAttribute('data-diff-changed', 'false')
    // 作品无详细介绍 → 正文快照给出友好空提示
    await expect(diffModal(page).locator('[data-vh-snapshot-empty]')).toContainText('没有详细介绍')
    await expectNoPageOverflow(page, '作品编辑页版本差异弹窗')

    // 关闭差异 → 回到抽屉（抽屉仍可见）
    await diffModal(page).locator('[data-vh-diff-close]').click()
    await expect(diffModal(page)).toBeHidden({ timeout: 30_000 })
    await expect(drawer(page)).toBeVisible()

    // 取消恢复：不改内容
    await oldestItem.locator('[data-vh-action="restore"]').click()
    await expect(confirmModal(page)).toBeVisible({ timeout: 30_000 })
    await expect(confirmModal(page).locator('.vh-confirm__text')).toContainText('新的版本记录')
    await expect(confirmModal(page).locator('.vh-confirm__text')).toContainText('历史版本不会丢失')
    await expect(confirmModal(page).locator('.vh-confirm__text')).toContainText('覆盖')
    await confirmModal(page).locator('[data-vh-confirm-cancel]').click()
    await expect(confirmModal(page)).toBeHidden({ timeout: 30_000 })
    await expect(drawer(page)).toBeVisible()
    const stillV3 = await getDoc('products', productId, '?draft=true&depth=0')
    expect(stillV3.name).toBe(nameV3)

    // 确认恢复 → reload → 编辑页显示 V1 内容
    await oldestItem.locator('[data-vh-action="restore"]').click()
    await expect(confirmModal(page)).toBeVisible({ timeout: 30_000 })
    await confirmModal(page).locator('[data-vh-confirm-ok]').click()
    await expect(page.locator('#field-name')).toHaveValue(nameV1, { timeout: 120_000 })
    await expect(page.locator('.vh-toast[role="status"]')).toContainText('已恢复', {
      timeout: 30_000,
    })
    const restored = await getDoc('products', productId, '?draft=true&depth=0')
    expect(restored.name).toBe(nameV1)
    expect(restored.summary).toBe('V1 摘要：第一版摘要内容')
    expect(restored.linkUrl, '恢复后作品链接应回到 V1 快照值').toBe(linkV1)
    expect(restored.sortOrder ?? null, 'V1 快照无排序值，恢复后应为空').toBeNull()
    expect(restored.downloadUrl).toBe('https://example.com/download-v1')
    expect(restored._status).toBe('draft')

    // 版本列表：恢复生成新版本（+1），原历史全部保留
    const afterRestore = await listVersions('products', productId)
    expect(afterRestore.length).toBe(versions.length + 1)
    const afterIds = afterRestore.map((item) => String(item.id))
    for (const version of versions) {
      expect(afterIds, `恢复后历史版本 ${version.id} 应保留`).toContain(String(version.id))
    }
    expect(String(afterRestore[0].version?.name ?? '')).toBe(nameV1)

    // 重新打开抽屉：列表刷新为 4 条，最新为恢复生成的新版本，最旧仍在
    await openDrawer(page, entry)
    await expect(drawer(page).locator('.vh-list .vh-item')).toHaveCount(afterRestore.length, {
      timeout: 60_000,
    })
    await expect(versionItem(page, afterRestore[0].id).locator('.vh-item__mark')).toHaveText(
      `v${afterRestore.length}`,
    )
    await expect(versionItem(page, afterRestore[0].id).locator('.vh-item__title')).toContainText(
      nameV1,
    )
    await expect(versionItem(page, oldest.id)).toBeVisible()

    // Esc 关闭抽屉并归还焦点到入口按钮
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden({ timeout: 30_000 })
    const activeEntry = await page.evaluate(
      () => document.activeElement?.getAttribute('data-vh-entry') ?? '',
    )
    expect(activeEntry).toBe('doc-controls')
  })

  test('版本列表加载失败显示错误可重试；新建文档显示无版本历史提示', async ({ page }) => {
    test.setTimeout(240_000)
    const productId = await createProductDraft({
      name: `${PREFIX} 重试作品`,
      slug: `${PREFIX}-retry`,
      summary: '重试测试摘要',
      linkUrl: `https://example.invalid/${PREFIX}-retry`,
      downloadUrl: 'https://example.com/retry',
      tags: ['t7-retry'],
    })

    // 列表请求持续 mock 500（兼容 Next dev React StrictMode 的双次 effect）→ 错误态；关闭 mock 后点重试恢复
    const versionListMatcher = '**/api/products/versions*'
    let failList = true
    const mockListFailure = async (route: Route) => {
      if (!failList) {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'mock version list failure' }),
      })
    }
    await page.route(versionListMatcher, mockListFailure)

    await page.goto(`/admin/collections/products/${productId}`)
    const entry = page.locator('[data-vh-entry="doc-controls"]:visible')
    await openDrawer(page, entry)
    const errorState = drawer(page).locator('[data-vh-state="error"]')
    await expect(errorState).toBeVisible({ timeout: 60_000 })
    await expect(errorState).toHaveAttribute('role', 'alert')
    await expect(errorState).toContainText('版本列表加载失败')
    await expect(errorState).not.toContainText('mock version list failure')
    failList = false
    await drawer(page).locator('[data-vh-action="retry"]').click()
    await expect(drawer(page).locator('.vh-list .vh-item').first()).toBeVisible({ timeout: 60_000 })
    await expect(errorState).toBeHidden()
    await drawer(page).locator('[data-vh-close]').click()
    await expect(drawer(page)).toBeHidden({ timeout: 30_000 })

    // 新建未保存文档：显示无版本历史提示，不请求版本列表
    await page.unroute(versionListMatcher, mockListFailure)
    let createListRequested = false
    const observeCreateList = async (route: Route) => {
      createListRequested = true
      await route.continue()
    }
    await page.route(versionListMatcher, observeCreateList)
    await page.goto('/admin/collections/products/create')
    const createEntry = page.locator('[data-vh-entry="doc-controls"]:visible')
    await openDrawer(page, createEntry)
    const emptyState = drawer(page).locator('[data-vh-state="empty"]')
    await expect(emptyState).toBeVisible({ timeout: 60_000 })
    await expect(emptyState).toContainText('新建文档保存后才会生成版本记录')
    await expect(drawer(page).locator('[data-vh-state="error"]')).toHaveCount(0)
    expect(createListRequested, '新建文档不应请求版本列表接口').toBe(false)
    await page.unroute(versionListMatcher, observeCreateList)
  })
})

test.describe('文章编辑页（沉浸写作）：版本历史（AC-004）', () => {
  test('沉浸写作入口可见、列表/差异/Markdown 正文快照、恢复后标题与正文回填且历史保留', async ({
    page,
  }) => {
    test.setTimeout(300_000)
    const tag = `${PREFIX} 文章`
    const slug = `${PREFIX}-post`
    const titleV1 = `${tag} V1`
    const titleV2 = `${tag} V2`
    const titleV3 = `${tag} V3`
    const bodyV1 = `# ${titleV1}\n\n${PREFIX} V1 正文内容`
    const bodyV3 = `# ${titleV3}\n\n${PREFIX} V3 正文内容`
    const postId = await createPostDraft({
      title: titleV1,
      slug,
      excerpt: 'V1 文章摘要',
      contentMarkdown: bodyV1,
      tags: ['p1'],
    })
    await patchPostDraft(postId, {
      title: titleV2,
      excerpt: 'V2 文章摘要',
      contentMarkdown: `# ${titleV2}\n\n${PREFIX} V2 正文内容`,
      tags: ['p2'],
    })
    await patchPostDraft(postId, {
      title: titleV3,
      excerpt: 'V3 文章摘要',
      contentMarkdown: bodyV3,
      tags: ['p3'],
    })
    const versions = await listVersions('posts', postId)
    expect(versions.length, '三个保存点应生成 3 个版本').toBeGreaterThanOrEqual(3)
    const oldest = versions[versions.length - 1]
    expect(String(oldest.version?.title ?? '')).toBe(titleV1)

    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.immersive-title-input')).toHaveValue(titleV3, { timeout: 60_000 })
    const entry = page.locator('[data-vh-entry="immersive"]:visible')
    await openDrawer(page, entry)
    await expectNoPageOverflow(page, '文章编辑页沉浸写作版本历史抽屉')
    await expect(drawer(page).locator('.vh-current [data-vh-current-title]')).toHaveText(titleV3)
    await expect(drawer(page).locator('.vh-list .vh-item')).toHaveCount(versions.length, {
      timeout: 60_000,
    })
    const oldestItem = versionItem(page, oldest.id)
    await expect(oldestItem.locator('.vh-item__mark')).toHaveText('v1')

    // 查看差异：字段级差异 + Markdown 正文快照
    await oldestItem.locator('[data-vh-action="diff"]').click()
    await expect(diffModal(page)).toBeVisible({ timeout: 60_000 })
    const titleRow = diffModal(page).locator('.vh-diff__row[data-diff-field="title"]')
    await expect(titleRow).toHaveAttribute('data-diff-changed', 'true', { timeout: 60_000 })
    await expect(titleRow.locator('[data-diff-current]')).toHaveText(titleV3)
    await expect(titleRow.locator('[data-diff-version]')).toHaveText(titleV1)
    const excerptRow = diffModal(page).locator('.vh-diff__row[data-diff-field="excerpt"]')
    await expect(excerptRow).toHaveAttribute('data-diff-changed', 'true')
    await expect(excerptRow.locator('[data-diff-current]')).toHaveText('V3 文章摘要')
    await expect(excerptRow.locator('[data-diff-version]')).toHaveText('V1 文章摘要')
    const bodyElement = diffModal(page).locator('[data-vh-snapshot]')
    await expect(bodyElement).toBeVisible()
    await expect(bodyElement).toContainText(`${PREFIX} V1 正文内容`)
    await expect(bodyElement).toContainText('#')
    await expect(diffModal(page).locator('.vh-diff__row[data-diff-field="slug"]')).toHaveAttribute(
      'data-diff-changed',
      'false',
    )
    await expectNoPageOverflow(page, '文章编辑页版本差异弹窗')

    // 关闭差异回到抽屉，再从抽屉恢复
    await diffModal(page).locator('[data-vh-diff-close]').click()
    await expect(diffModal(page)).toBeHidden({ timeout: 30_000 })
    await expect(drawer(page)).toBeVisible()
    await oldestItem.locator('[data-vh-action="restore"]').click()
    await expect(confirmModal(page)).toBeVisible({ timeout: 30_000 })
    await confirmModal(page).locator('[data-vh-confirm-ok]').click()

    // 恢复后 reload → 沉浸写作重新打开并显示恢复后的标题/正文
    await expect(page.locator('.immersive-title-input')).toHaveValue(titleV1, {
      timeout: 120_000,
    })
    const restoredDoc = await getDoc('posts', postId, '?draft=true&depth=0')
    expect(restoredDoc.title).toBe(titleV1)
    expect(restoredDoc.excerpt).toBe('V1 文章摘要')
    expect(String(restoredDoc.contentMarkdown ?? '')).toContain(`${PREFIX} V1 正文内容`)
    expect(restoredDoc._status).toBe('draft')

    const afterRestore = await listVersions('posts', postId)
    expect(afterRestore.length).toBe(versions.length + 1)
    const afterIds = afterRestore.map((item) => String(item.id))
    for (const version of versions) {
      expect(afterIds, `恢复后历史版本 ${version.id} 应保留`).toContain(String(version.id))
    }
    expect(String(afterRestore[0].version?.title ?? '')).toBe(titleV1)

    // 重新打开沉浸写作中的版本历史抽屉：4 条版本，历史保留
    await openDrawer(page, entry)
    await expect(drawer(page).locator('.vh-list .vh-item')).toHaveCount(afterRestore.length, {
      timeout: 60_000,
    })
    await expect(versionItem(page, oldest.id)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden({ timeout: 30_000 })
  })

  test('沉浸写作新建文章无历史提示；未登录读取/恢复版本被拒绝且文档不变', async ({
    page,
    playwright,
  }) => {
    test.setTimeout(240_000)

    // 新建文章（未保存）：沉浸写作中打开版本历史 → 无历史提示
    await page.goto('/admin/collections/posts/create')
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    const entry = page.locator('[data-vh-entry="immersive"]:visible')
    await openDrawer(page, entry)
    const emptyState = drawer(page).locator('[data-vh-state="empty"]')
    await expect(emptyState).toBeVisible({ timeout: 60_000 })
    await expect(emptyState).toContainText('新建文档保存后才会生成版本记录')
    await drawer(page).locator('[data-vh-close]').click()
    await expect(drawer(page)).toBeHidden({ timeout: 30_000 })

    // 未登录读取版本列表 / 恢复版本：401 或 403，且文档不被修改
    const postId = await createPostDraft({
      title: `${PREFIX} 权限文章 V1`,
      slug: `${PREFIX}-perm`,
      excerpt: '权限 V1',
      contentMarkdown: `# ${PREFIX} 权限 V1\n\n正文`,
      tags: ['perm'],
    })
    await patchPostDraft(postId, { title: `${PREFIX} 权限文章 V2` })
    const versions = await listVersions('posts', postId)
    expect(versions.length).toBeGreaterThanOrEqual(2)
    const oldest = versions[versions.length - 1]

    const anonymous = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const listRes = await anonymous.get(
        `/api/posts/versions?where[parent][equals]=${postId}&limit=20&depth=0`,
      )
      expect([401, 403], `未登录读取版本列表应被拒绝，实际 ${listRes.status()}`).toContain(
        listRes.status(),
      )
      const restoreRes = await anonymous.post(
        `/api/posts/versions/${oldest.id}?draft=false&depth=0`,
      )
      expect([401, 403], `未登录恢复版本应被拒绝，实际 ${restoreRes.status()}`).toContain(
        restoreRes.status(),
      )
    } finally {
      await anonymous.dispose()
    }
    const unchanged = await getDoc('posts', postId, '?draft=true&depth=0')
    expect(unchanged.title).toBe(`${PREFIX} 权限文章 V2`)
  })
})
