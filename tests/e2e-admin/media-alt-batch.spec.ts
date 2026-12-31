import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-002（AC-001 缺 alt 批量补全治理）：
// - 治理条「批量补全 alt」入口：弹窗列出缺 alt 素材（缩略图 + 文件名 + alt 输入框）
// - 人工逐条填写：仅保存非空值（空白不保存、不强制 alt）；逐条保存与「应用全部有效项」
// - 保存经既有 PATCH /api/media-tools/media（{ id, alt }）；成功后刷新列表/计数/治理条
// - 选中缺 alt 素材后批量条「批量补全 alt」入口；所选无缺 alt 时给出提示且不打开弹窗
// 数据前缀 e2e-t2-alt-<stamp>，afterAll 经 API 按前缀清理。

const STAMP = `e2e-t2-alt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

type MediaRecord = {
  id: string
  originalName: string
  filename: string
  alt: string
  source: string
  url: string
}

let api: APIRequestContext

async function uploadMedia(
  client: APIRequestContext,
  name: string,
  alt?: string,
): Promise<MediaRecord> {
  const res = await client.post('/api/media-tools/upload', {
    multipart: {
      file: { name, mimeType: 'image/png', buffer: TEST_PNG },
      ...(alt ? { alt } : {}),
    },
  })
  const text = await res.text()
  expect(res.status(), `上传素材 ${name} 失败：${text.slice(0, 300)}`).toBe(201)
  return (JSON.parse(text) as { media: MediaRecord }).media
}

async function fetchDoc(client: APIRequestContext, id: string): Promise<Record<string, unknown>> {
  const res = await client.get(`/api/media/${encodeURIComponent(id)}?depth=0`)
  const text = await res.text()
  expect(res.ok(), `读取媒体 ${id} 失败：HTTP ${res.status()} ${text.slice(0, 200)}`).toBeTruthy()
  return JSON.parse(text) as Record<string, unknown>
}

async function fetchMissingAltTotal(client: APIRequestContext): Promise<number> {
  const res = await client.get(
    '/api/media?limit=0&depth=0&where[or][0][alt][equals]=&where[or][1][alt][exists]=false',
  )
  const text = await res.text()
  expect(res.ok(), `查询缺 alt 计数失败：HTTP ${res.status()} ${text.slice(0, 200)}`).toBeTruthy()
  const body = JSON.parse(text) as { totalDocs?: number }
  expect(typeof body.totalDocs).toBe('number')
  return body.totalDocs as number
}

async function listByPrefix(client: APIRequestContext, prefix: string): Promise<MediaRecord[]> {
  const res = await client.get(
    `/api/media?where[originalName][like]=${encodeURIComponent(prefix)}&limit=100&depth=0`,
  )
  const text = await res.text()
  expect(res.ok(), `按前缀查询媒体失败：HTTP ${res.status()} ${text.slice(0, 200)}`).toBeTruthy()
  return ((JSON.parse(text) as { docs?: MediaRecord[] }).docs ?? []) as MediaRecord[]
}

async function deleteByIds(client: APIRequestContext, ids: string[]) {
  for (const id of ids) {
    if (!id) continue
    const res = await client.delete(`/api/media/${encodeURIComponent(id)}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[media-alt-batch.spec] 清理 media/${id} 失败：HTTP ${res.status()}`)
    }
  }
}

async function openWorkbench(page: Page, url = '/admin/collections/media?limit=50') {
  await page.goto(url)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.media-workbench')).toBeVisible({ timeout: 120_000 })
}

test.describe('媒体库缺 alt 批量补全治理（AC-001）', () => {
  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  })

  test.afterAll(async ({ playwright }) => {
    const cleanup = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
    try {
      const docs = await listByPrefix(cleanup, STAMP)
      await deleteByIds(
        cleanup,
        docs.map((doc) => String(doc.id)),
      )
      const leftovers = await listByPrefix(cleanup, STAMP)
      expect(leftovers.length, `afterAll 后仍有 e2e-t2-alt 残留素材`).toBe(0)
    } finally {
      await cleanup.dispose()
      await api?.dispose()
    }
  })

  test('治理条批量补全：弹窗列出缺 alt 素材，逐条/全部仅保存非空值并刷新计数（AC-001）', async ({
    page,
    request,
  }) => {
    const prefix = `${STAMP}-a`
    const name1 = `${prefix}-1.png`
    const name2 = `${prefix}-2.png`
    const media1 = await uploadMedia(request, name1)
    const media2 = await uploadMedia(request, name2)
    expect(media1.alt).toBe('')
    expect(media2.alt).toBe('')

    const before = await fetchMissingAltTotal(request)
    expect(before).toBeGreaterThanOrEqual(2)

    await openWorkbench(page, '/admin/collections/media?miss=alt&limit=50')
    const gov = page.locator('.media-workbench__gov')
    await expect(gov).toBeVisible()
    await expect(gov).toContainText('缺 alt 治理模式')
    const table = page.locator('.collection-list__tables table')
    await expect(table.locator('tbody tr', { hasText: name1 })).toBeVisible({ timeout: 60_000 })
    await expect(table.locator('tbody tr', { hasText: name2 })).toBeVisible()

    const openBtn = gov.locator('[data-gov-action="alt-batch"]')
    await expect(openBtn).toBeVisible({ timeout: 15_000 })
    await expect(openBtn).toBeEnabled()
    await openBtn.click()

    const dialog = page.locator('[role="dialog"][aria-label="批量补全 alt"]')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('非必填')
    const input1 = dialog.locator(`[data-alt-input="${media1.id}"]`)
    const input2 = dialog.locator(`[data-alt-input="${media2.id}"]`)
    await expect(input1).toBeVisible()
    await expect(input2).toBeVisible()
    await expect(input1).toHaveValue('')
    await expect(input2).toHaveValue('')
    const dialogText = await dialog.innerText()
    expect(dialogText).toContain(name1)
    expect(dialogText).toContain(name2)

    // 初始无有效值：应用全部禁用（空值不保存）
    const applyAll = dialog.locator('[data-alt-apply-all]')
    await expect(applyAll).toBeDisabled()

    // 逐条保存：仅非空可保存
    const alt1 = `${STAMP} 素材一 alt`
    const alt2 = `${STAMP} 素材二 alt`
    await input1.fill(alt1)
    const save1 = dialog.locator(`[data-alt-save="${media1.id}"]`)
    await expect(save1).toBeEnabled()
    await save1.click()
    const item1 = dialog.locator(`.media-alt__item[data-alt-id="${media1.id}"]`)
    await expect(item1).toContainText('已保存', { timeout: 30_000 })
    expect((await fetchDoc(request, media1.id)).alt).toBe(alt1)

    // 空白值不保存：应用全部仍禁用
    await input2.fill('   ')
    await expect(applyAll).toBeDisabled()

    // 填入第二条后可「应用全部有效项」（仅剩余有效项）
    await input2.fill(alt2)
    await expect(applyAll).toBeEnabled()
    await expect(applyAll).toContainText('应用全部有效项（1）')
    await applyAll.click()
    const item2 = dialog.locator(`.media-alt__item[data-alt-id="${media2.id}"]`)
    await expect(item2).toContainText('已保存', { timeout: 30_000 })
    expect((await fetchDoc(request, media2.id)).alt).toBe(alt2)

    // 仅非空被保存：缺 alt 全站数量减少 2
    await expect.poll(async () => fetchMissingAltTotal(request), { timeout: 30_000 }).toBe(before - 2)

    // 关闭弹窗：提示已保存 2 个；治理视图刷新后两条不再出现在缺 alt 结果里
    await dialog.locator('[data-dialog-close]').click()
    await expect(dialog).toHaveCount(0)
    const notice = page.locator('[data-workbench-notice]')
    await expect(notice).toContainText('已保存 2 个素材的 alt')
    await expect(table.locator('tbody tr', { hasText: name1 })).toHaveCount(0, { timeout: 60_000 })
    await expect(table.locator('tbody tr', { hasText: name2 })).toHaveCount(0)
    await expect(gov).toContainText(`全站 ${before - 2} 个`, { timeout: 60_000 })

    // 退出治理模式
    await gov.locator('.media-workbench__gov-exit').click()
    await expect(page.locator('.media-workbench__gov')).toHaveCount(0)
    await expect(page.locator('input[data-miss-alt]')).not.toBeChecked()
  })

  test('选中素材批量补全：仅缺 alt 项进入弹窗，空值不保存、alt 仍非必填（AC-001）', async ({
    page,
    request,
  }) => {
    const prefix = `${STAMP}-b`
    const noAltName = `${prefix}-noalt.png`
    const withAltName = `${prefix}-withalt.png`
    const noAlt = await uploadMedia(request, noAltName)
    const withAlt = await uploadMedia(request, withAltName, `${prefix} 已有 alt`)

    await openWorkbench(page)
    const search = page.locator('.media-workbench__search input[type="search"]')
    await search.fill(prefix)
    await search.press('Enter')
    const table = page.locator('.collection-list__tables table')
    await expect(table.locator('tbody tr', { hasText: noAltName })).toBeVisible({ timeout: 30_000 })
    await expect(table.locator('tbody tr', { hasText: withAltName })).toBeVisible()

    // 只选带 alt 的素材：批量补全 alt 提示「没有缺 alt」且不打开弹窗
    const withAltPick = table.locator(`input[data-media-pick="${withAlt.id}"]`)
    await expect(withAltPick).toBeVisible({ timeout: 15_000 })
    await withAltPick.check()
    const bulk = page.locator('.media-workbench__bulkbar')
    await expect(bulk).toBeVisible()
    await expect(bulk).toContainText('已选 1 个素材')
    await bulk.locator('[data-bulk-action="alt"]').click()
    await expect(page.locator('[role="dialog"][aria-label="批量补全 alt"]')).toHaveCount(0)
    await expect(page.locator('[data-workbench-notice]')).toContainText('所选素材没有缺 alt 的素材')

    // 改选缺 alt 素材：弹窗只列缺 alt 项，空值不保存（不强制 alt）
    await withAltPick.uncheck()
    const noAltPick = table.locator(`input[data-media-pick="${noAlt.id}"]`)
    await noAltPick.check()
    await bulk.locator('[data-bulk-action="alt"]').click()
    const dialog = page.locator('[role="dialog"][aria-label="批量补全 alt"]')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.media-alt__item')).toHaveCount(1)
    await expect(dialog.locator('.media-alt__item')).toContainText(noAltName)
    await expect(dialog).not.toContainText(withAltName)

    const applyAll = dialog.locator('[data-alt-apply-all]')
    await expect(applyAll).toBeDisabled()
    const input = dialog.locator(`[data-alt-input="${noAlt.id}"]`)
    await input.fill('')
    await expect(applyAll).toBeDisabled()
    await expect(dialog).toContainText('非必填')

    // 关闭未保存：alt 仍为空（不强制补全），无错误提示
    await dialog.locator('[data-dialog-close]').click()
    await expect(dialog).toHaveCount(0)
    expect((await fetchDoc(request, noAlt.id)).alt).toBe('')
    expect((await fetchDoc(request, withAlt.id)).alt).toBe(`${prefix} 已有 alt`)
    await expect(page.locator('.media-workbench__error')).toHaveCount(0)
  })
})
