import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-002（AC-001 批量上传）：
// - 工作台页头「批量上传素材」打开批量上传弹窗（多选文件、逐文件状态/进度、总结果摘要）
// - 循环复用既有 POST /api/media-tools/upload：有效 PNG 成功；非栅格（.txt）400、超大文件（>15MB）413
//   均由服务端返回并展开展示原因，单文件失败不阻断其他文件
// - 完成后刷新媒体列表与筛选计数；「去补全缺失的 alt」关闭弹窗并进入「只看缺 alt」治理视图
// 数据前缀 e2e-t2-up-<stamp>，afterAll 经 API 按前缀清理（含失败项不落库断言）。
// 注：Media 既有上限为 MAX_MEDIA_BYTES = 15MB（media-config.ts），UI 校验说明与真实限制一致（原型中 20MB 为示意）。

const STAMP = `e2e-t2-up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// 16×16 纯色 PNG（与 T-001 相同，足够通过 validateRasterImage 的栅格校验）
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

// 与 apps/cms/src/lib/media-config.ts 的 MAX_MEDIA_BYTES 一致（15MB）
const MAX_MEDIA_BYTES = 15 * 1024 * 1024

type MediaRecord = {
  id: string
  originalName: string
  filename: string
  alt: string
  source: string
  url: string
}

let api: APIRequestContext

async function openWorkbench(page: Page, url = '/admin/collections/media?limit=50') {
  await page.goto(url)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.media-workbench')).toBeVisible({ timeout: 120_000 })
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
      console.warn(`[media-bulk-upload.spec] 清理 media/${id} 失败：HTTP ${res.status()}`)
    }
  }
}

async function expectNoPageOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, `${label} 不应出现页面级横向溢出（溢出 ${overflow}px）`).toBeLessThanOrEqual(0)
}

test.describe('媒体库批量上传（AC-001 批量上传）', () => {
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
      expect(
        leftovers.length,
        `afterAll 后仍有 e2e-t2 残留素材：${leftovers.map((doc) => doc.originalName).join(', ')}`,
      ).toBe(0)
    } finally {
      await cleanup.dispose()
      await api?.dispose()
    }
  })

  test('批量上传多文件：有效图片成功、非栅格失败并展示服务端原因，完成后刷新并进入缺 alt 治理（AC-001）', async ({
    page,
  }) => {
    const prefix = `${STAMP}-a`
    const ok1 = `${prefix}-ok-1.png`
    const ok2 = `${prefix}-ok-2.png`
    const bad = `${prefix}-bad.txt`

    await openWorkbench(page)
    const openBtn = page.locator('[data-action="bulk-upload-open"]')
    await expect(openBtn).toBeVisible({ timeout: 15_000 })
    await openBtn.click()

    const dialog = page.locator('[role="dialog"][aria-label="批量上传素材"]')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('仅接受栅格图片')
    const input = dialog.locator('input[type="file"]')
    await expect(input).toHaveAttribute('multiple', '')
    await expect(input).toHaveAttribute('accept', /image\/png/)

    await input.setInputFiles([
      { name: ok1, mimeType: 'image/png', buffer: TEST_PNG },
      { name: ok2, mimeType: 'image/png', buffer: TEST_PNG },
      { name: bad, mimeType: 'text/plain', buffer: Buffer.from('not an image', 'utf8') },
    ])
    await expect(dialog.locator('[data-upload-item]')).toHaveCount(3)
    await expect(dialog.locator('[data-upload-item]', { hasText: ok1 })).toContainText('排队中')
    await expect(dialog.locator('[data-upload-item]', { hasText: ok2 })).toBeVisible()
    await expect(dialog.locator('[data-upload-item]', { hasText: bad })).toBeVisible()

    const start = dialog.locator('[data-upload-start]')
    await expect(start).toBeEnabled()
    await start.click()

    const summary = dialog.locator('[data-upload-summary]')
    await expect(summary).toContainText('上传完成：成功 2 个，失败 1 个', { timeout: 60_000 })

    const okItem = dialog.locator('[data-upload-item]', { hasText: ok1 })
    await expect(okItem).toContainText('已上传')
    const badItem = dialog.locator('[data-upload-item]', { hasText: bad })
    await expect(badItem).toContainText('失败')
    await expect(badItem).toContainText('仅支持 JPEG / PNG / WebP / GIF / AVIF 图片')
    await expect(badItem).toContainText('HTTP 400')
    await expectNoPageOverflow(page, '批量上传弹窗打开时')

    // 服务端结果：2 个新增（来源 upload、alt 为空），失败项未写入
    const created = await listByPrefix(api, prefix)
    expect(created.map((doc) => doc.originalName).sort()).toEqual([ok1, ok2].sort())
    for (const media of created) {
      expect(media.source).toBe('upload')
      expect(media.alt).toBe('')
    }
    const badDocs = await listByPrefix(api, `${prefix}-bad`)
    expect(badDocs.length, '非栅格文件应被服务端拒绝，不写入媒体库').toBe(0)

    // 「去补全缺失的 alt」：关闭弹窗并进入缺 alt 治理视图
    const govBtn = dialog.locator('[data-upload-govern]')
    await expect(govBtn).toBeEnabled()
    await govBtn.click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('input[data-miss-alt]')).toBeChecked()
    const gov = page.locator('.media-workbench__gov')
    await expect(gov).toBeVisible()
    const notice = page.locator('[data-workbench-notice]')
    await expect(notice).toContainText('上传完成：成功 2 个，失败 1 个')

    // 新素材出现在工作台（缺 alt 治理模式下），失败文件不出现
    const table = page.locator('.collection-list__tables table')
    await expect(table.locator('tbody tr', { hasText: ok1 })).toBeVisible({ timeout: 60_000 })
    await expect(table.locator('tbody tr', { hasText: ok2 })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: bad })).toHaveCount(0)
    await expectNoPageOverflow(page, '上传完成后治理视图')
  })

  test('超大文件触发 413 并展示服务端原因，其他有效文件仍成功（AC-001）', async ({ page }) => {
    const prefix = `${STAMP}-b`
    const bigName = `${prefix}-big.png`
    const smallName = `${prefix}-small.png`
    const oversize = Buffer.alloc(MAX_MEDIA_BYTES + 1, 0)

    await openWorkbench(page)
    const openBtn = page.locator('[data-action="bulk-upload-open"]')
    await expect(openBtn).toBeVisible({ timeout: 15_000 })
    await openBtn.click()

    const dialog = page.locator('[role="dialog"][aria-label="批量上传素材"]')
    await expect(dialog).toBeVisible()
    await dialog.locator('input[type="file"]').setInputFiles([
      { name: bigName, mimeType: 'image/png', buffer: oversize },
      { name: smallName, mimeType: 'image/png', buffer: TEST_PNG },
    ])
    await expect(dialog.locator('[data-upload-item]')).toHaveCount(2)
    await dialog.locator('[data-upload-start]').click()

    const summary = dialog.locator('[data-upload-summary]')
    await expect(summary).toContainText('上传完成：成功 1 个，失败 1 个', { timeout: 90_000 })

    const bigItem = dialog.locator('[data-upload-item]', { hasText: bigName })
    await expect(bigItem).toContainText('失败')
    await expect(bigItem).toContainText('超过大小限制')
    await expect(bigItem).toContainText('413')
    await expect(dialog.locator('[data-upload-item]', { hasText: smallName })).toContainText('已上传')

    const created = await listByPrefix(api, prefix)
    expect(created.map((doc) => doc.originalName)).toEqual([smallName])

    await dialog.locator('[data-upload-close]').click()
    await expect(dialog).toHaveCount(0)
  })
})
