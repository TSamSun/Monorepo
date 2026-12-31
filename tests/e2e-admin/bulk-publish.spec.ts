import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-006（AC-003 批量增强）：保留原生 PublishMany（不自定义弹窗），通过 i18n 中文覆盖实现
// 批量发布确认交互与结果反馈（Q-007 用户拍板：原生 PublishMany + 中文文案）。
// 覆盖：
// - 文章列表批量条出现原生「批量发布」按钮（中文 aria-label/文案），批量删除按钮仍存在可用（未弱化）；
// - 确认弹窗中文标题/说明/「取消」「确认」「发布中…」，说明含：已发布自动跳过、未填写发布时间自动补当前时间、
//   文章发布后前台即时生效、作品页为构建时生成需下次构建后生效；无未翻译英文关键文案；
// - 确认后：草稿变为已发布且 publishedAt 自动补齐；已发布项被原生 `_status not_equals published` 跳过（publishedAt/updatedAt 不变）；
//   计数 Toast 中文（`已成功更新 N 个文章/作品`）；成功后批量条隐藏；
// - 取消确认不发布（仍为草稿、publishedAt 为空）；
// - 作品列表同构：确认弹窗中文且含作品页构建时生成/需下次构建提示；草稿发布成功补 publishedAt，已发布跳过。
// FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合改为「作品」口径（弹窗/Toast 文案），建数据补 linkUrl 必填值。
// 数据前缀 e2e-t6-，beforeAll 建数据、afterAll 按 id + 前缀兜底清理并断言无残留。

const PREFIX = `e2e-t6-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

type Collection = 'posts' | 'products'
type CreatedDoc = { collection: Collection; id: number | string; title: string }

const created: CreatedDoc[] = []
let api: APIRequestContext

let postPublishedTitle = ''
let postPublishedId: number | string = ''
let postPublishedAt = ''
let postPublishedUpdatedAt = ''
let postDraftTitles: string[] = []
let postDraftIds: Array<number | string> = []
let postCancelTitle = ''
let postCancelId: number | string = ''
let productPublishedTitle = ''
let productPublishedId: number | string = ''
let productPublishedAt = ''
let productPublishedUpdatedAt = ''
let productDraftTitle = ''
let productDraftId: number | string = ''

async function createEntry(
  collection: Collection,
  title: string,
  slug: string,
  status: 'draft' | 'published',
): Promise<Record<string, unknown>> {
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
  const doc = (JSON.parse(text) as { doc: Record<string, unknown> }).doc
  created.push({ collection, id: doc.id as number | string, title })
  return doc
}

async function cleanupByPrefix(collection: Collection) {
  const res = await api.get(
    `/api/${collection}?where[slug][like]=${encodeURIComponent(PREFIX)}&draft=true&depth=0&limit=100`,
  )
  if (!res.ok()) {
    console.warn(`[bulk-publish.spec] 按前缀查询 ${collection} 失败：HTTP ${res.status()}`)
    return
  }
  const body = (await res.json()) as { docs?: Array<{ id: number | string; title?: string; name?: string }> }
  for (const doc of body.docs ?? []) {
    const exists = created.some((item) => item.collection === collection && String(item.id) === String(doc.id))
    if (!exists) {
      created.push({
        collection,
        id: doc.id,
        title: String(doc.title ?? doc.name ?? ''),
      })
    }
  }
}

async function countByPrefix(collection: Collection): Promise<number> {
  const res = await api.get(
    `/api/${collection}?where[slug][like]=${encodeURIComponent(PREFIX)}&draft=true&depth=0&limit=0`,
  )
  if (!res.ok()) return -1
  const body = (await res.json()) as { totalDocs?: number }
  return typeof body.totalDocs === 'number' ? body.totalDocs : -1
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })

  // 清理上次异常中断可能残留的 e2e-t6- 内容
  await cleanupByPrefix('posts')
  await cleanupByPrefix('products')

  postPublishedTitle = `${PREFIX} 已发布文章`
  postPublishedAt = ''
  postPublishedUpdatedAt = ''
  const publishedPost = await createEntry('posts', postPublishedTitle, `${PREFIX}-post-pub`, 'published')
  postPublishedId = publishedPost.id as number | string
  postPublishedAt = String(publishedPost.publishedAt ?? '')
  postPublishedUpdatedAt = String(publishedPost.updatedAt ?? '')
  expect(postPublishedAt, '已发布文章应已有 publishedAt').toBeTruthy()

  postDraftTitles = [`${PREFIX} 草稿文章 A`, `${PREFIX} 草稿文章 B`]
  postDraftIds = []
  for (const [index, title] of postDraftTitles.entries()) {
    const doc = await createEntry('posts', title, `${PREFIX}-post-draft-${index}`, 'draft')
    postDraftIds.push(doc.id as number | string)
  }

  postCancelTitle = `${PREFIX} 取消发布草稿`
  const cancelDoc = await createEntry('posts', postCancelTitle, `${PREFIX}-post-cancel`, 'draft')
  postCancelId = cancelDoc.id as number | string

  productPublishedTitle = `${PREFIX} 已发布作品`
  productPublishedAt = ''
  productPublishedUpdatedAt = ''
  const publishedProduct = await createEntry(
    'products',
    productPublishedTitle,
    `${PREFIX}-prod-pub`,
    'published',
  )
  productPublishedId = publishedProduct.id as number | string
  productPublishedAt = String(publishedProduct.publishedAt ?? '')
  productPublishedUpdatedAt = String(publishedProduct.updatedAt ?? '')
  expect(productPublishedAt, '已发布作品应已有 publishedAt').toBeTruthy()

  productDraftTitle = `${PREFIX} 草稿作品`
  const draftProduct = await createEntry('products', productDraftTitle, `${PREFIX}-prod-draft`, 'draft')
  productDraftId = draftProduct.id as number | string
})

test.afterAll(async () => {
  if (!api) return
  await cleanupByPrefix('posts').catch(() => undefined)
  await cleanupByPrefix('products').catch(() => undefined)
  while (created.length > 0) {
    const item = created.pop()
    if (!item) continue
    let res = await api.delete(`/api/${item.collection}/${item.id}`)
    if (!res.ok() && res.status() !== 404) {
      res = await api.delete(`/api/${item.collection}/${item.id}?draft=true`)
    }
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[bulk-publish.spec] 清理 ${item.collection}/${item.id} 失败：HTTP ${res.status()}`)
    }
  }
  expect(await countByPrefix('posts'), '清理后不应残留 e2e-t6- 文章').toBe(0)
  expect(await countByPrefix('products'), '清理后不应残留 e2e-t6- 作品').toBe(0)
  await api.dispose()
})

async function openList(page: Page, slug: Collection) {
  await page.goto(`/admin/collections/${slug}`)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.status-tabs')).toBeVisible({ timeout: 60_000 })
}

function bulkBar(page: Page) {
  return page.locator('.list-header__actions')
}

function selection(page: Page) {
  return bulkBar(page).locator('.list-selection')
}

function publishManyButton(page: Page) {
  return bulkBar(page).locator('button[aria-label="批量发布"]')
}

function confirmDialog(page: Page) {
  return page.locator('dialog.confirmation-modal')
}

async function selectRow(page: Page, title: string) {
  const row = page
    .locator('.collection-list__tables tbody tr')
    .filter({ hasText: title })
    .first()
  await expect(row, `列表应可见测试数据行：${title}`).toBeVisible({ timeout: 60_000 })
  await row.locator('.select-row input[type="checkbox"]').check()
}

async function getDoc(
  request: APIRequestContext,
  collection: Collection,
  id: number | string,
  draft = false,
) {
  const res = await request.get(`/api/${collection}/${id}?depth=0${draft ? '&draft=true' : ''}`)
  const text = await res.text()
  expect(
    res.ok(),
    `GET /api/${collection}/${id} 失败：HTTP ${res.status()} ${text.slice(0, 300)}`,
  ).toBeTruthy()
  return JSON.parse(text) as Record<string, unknown>
}

test.describe('批量发布确认（FEAT-005 T-006：AC-003 批量增强）', () => {
  test('文章列表：原生批量发布按钮与中文确认弹窗，确认后发布草稿并跳过已发布（补 publishedAt + 计数 Toast）', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'posts')

    for (const title of [postDraftTitles[0], postDraftTitles[1], postPublishedTitle]) {
      await selectRow(page, title)
    }

    const bar = bulkBar(page)
    await expect(bar).toBeVisible()
    await expect(selection(page)).toBeVisible()
    await expect(selection(page)).toContainText('已选 3 个')

    // 批量条文案中文化：原生 Publish 按钮应为「批量发布」（红测：未覆盖时为英文 Publish）
    const selectionText = await selection(page).innerText()
    expect(selectionText, '批量条应提供中文「批量发布」按钮（保留原生 PublishMany）').toContain('批量发布')

    // 批量删除能力保留且未弱化
    const deleteButton = bulkBar(page)
      .locator('.list-selection__actions button')
      .filter({ hasText: /Delete|删除/ })
    await expect(deleteButton, '批量删除按钮应保留').toBeVisible()
    await expect(deleteButton).toBeEnabled()

    await expect(publishManyButton(page)).toBeVisible()
    await publishManyButton(page).click()

    const dialog = confirmDialog(page)
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await expect(dialog.locator('h1')).toHaveText('确认批量发布')

    const body = dialog.locator('.confirmation-modal__content p')
    await expect(body).toContainText('即将批量发布所选的文章')
    await expect(body).toContainText('自动跳过')
    await expect(body).toContainText('未填写发布时间的会自动补为当前时间')
    await expect(body).toContainText('文章发布后前台立即生效')
    await expect(body).toContainText('作品页为构建时生成，需下次构建后生效')

    await expect(dialog.locator('#confirm-cancel')).toHaveText('取消')
    await expect(dialog.locator('#confirm-action')).toHaveText('确认')

    const dialogText = await dialog.innerText()
    expect(dialogText, '确认弹窗不应残留英文关键文案').not.toContain('You are about to publish')
    expect(dialogText).not.toContain('Confirm publish')
    expect(dialogText).not.toContain('Cancel')
    expect(dialogText).not.toContain('Confirm')

    await dialog.locator('#confirm-action').click()

    // 计数 Toast 中文：仅 2 篇草稿被发布（已发布项被原生跳过）
    await expect(
      page.locator('.payload-toast-item').filter({ hasText: '已成功更新 2 个文章' }),
      '成功后应出现中文计数 Toast「已成功更新 2 个文章」',
    ).toBeVisible({ timeout: 30_000 })
    await expect(dialog, '确认成功后弹窗应关闭').toBeHidden({ timeout: 30_000 })
    await expect(bar, '发布成功后批量条应隐藏（选择已清空）').toBeHidden({ timeout: 30_000 })

    // 草稿已发布且 publishedAt 自动补齐
    for (const id of postDraftIds) {
      const doc = await getDoc(request, 'posts', id)
      expect(doc._status, `文章 ${id} 应已发布`).toBe('published')
      expect(doc.publishedAt, `文章 ${id} 的 publishedAt 应自动补齐`).toBeTruthy()
      expect(Number.isNaN(new Date(String(doc.publishedAt)).getTime())).toBeFalsy()
    }

    // 已发布文章被跳过：publishedAt 与 updatedAt 均未被改写
    const publishedAfter = await getDoc(request, 'posts', postPublishedId)
    expect(publishedAfter._status).toBe('published')
    expect(publishedAfter.publishedAt, '已发布文章 publishedAt 不应被改写').toBe(postPublishedAt)
    expect(publishedAfter.updatedAt, '已发布文章 updatedAt 不应被改写（跳过）').toBe(
      postPublishedUpdatedAt,
    )
  })

  test('文章列表：取消确认弹窗不发布（草稿保持草稿、publishedAt 为空）', async ({ page, request }) => {
    test.setTimeout(240_000)
    await openList(page, 'posts')
    await selectRow(page, postCancelTitle)
    await expect(selection(page)).toContainText('已选 1 个')

    await publishManyButton(page).click()
    const dialog = confirmDialog(page)
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await expect(dialog.locator('h1')).toHaveText('确认批量发布')
    await dialog.locator('#confirm-cancel').click()
    await expect(dialog).toBeHidden({ timeout: 30_000 })

    const doc = await getDoc(request, 'posts', postCancelId, true)
    expect(doc._status, '取消后草稿应保持草稿状态').toBe('draft')
    expect(doc.publishedAt ?? null, '取消后 publishedAt 应为空').toBeNull()
  })

  test('作品列表：确认弹窗中文含作品页构建时生成提示，草稿发布补 publishedAt 并跳过已发布', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openList(page, 'products')
    await selectRow(page, productDraftTitle)
    await selectRow(page, productPublishedTitle)
    await expect(selection(page)).toContainText('已选 2 个')

    const selectionText = await selection(page).innerText()
    expect(selectionText, '作品批量条应提供中文「批量发布」按钮').toContain('批量发布')

    await publishManyButton(page).click()
    const dialog = confirmDialog(page)
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await expect(dialog.locator('h1')).toHaveText('确认批量发布')

    const body = dialog.locator('.confirmation-modal__content p')
    await expect(body).toContainText('即将批量发布所选的作品')
    await expect(body).toContainText('已发布的作品会自动跳过')
    await expect(body).toContainText('作品页为构建时生成，需下次构建后生效')
    await expect(dialog.locator('#confirm-cancel')).toHaveText('取消')
    await expect(dialog.locator('#confirm-action')).toHaveText('确认')

    await dialog.locator('#confirm-action').click()

    await expect(
      page.locator('.payload-toast-item').filter({ hasText: '已成功更新 1 个作品' }),
      '成功后应出现中文计数 Toast「已成功更新 1 个作品」',
    ).toBeVisible({ timeout: 30_000 })
    await expect(dialog).toBeHidden({ timeout: 30_000 })

    const draftAfter = await getDoc(request, 'products', productDraftId)
    expect(draftAfter._status, '草稿作品应已发布').toBe('published')
    expect(draftAfter.publishedAt, '草稿作品 publishedAt 应自动补齐').toBeTruthy()
    expect(Number.isNaN(new Date(String(draftAfter.publishedAt)).getTime())).toBeFalsy()

    const publishedAfter = await getDoc(request, 'products', productPublishedId)
    expect(publishedAfter._status).toBe('published')
    expect(publishedAfter.publishedAt, '已发布作品 publishedAt 不应被改写').toBe(productPublishedAt)
    expect(publishedAfter.updatedAt, '已发布作品 updatedAt 不应被改写（跳过）').toBe(
      productPublishedUpdatedAt,
    )
  })
})
