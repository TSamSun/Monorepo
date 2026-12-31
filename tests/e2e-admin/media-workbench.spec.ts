import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-001（AC-001 主视图部分）：媒体库工作台
// - 网格主视图（缩略图卡片，原图 URL + CSS object-fit 缩放 + loading=lazy）↔ 列表视图切换
// - 来源筛选（全部 + Media.source 六选项，带真实计数）与切回全部
// - 只看缺 alt 筛选 + 治理条；`/admin/collections/media?miss=alt` 深链预置；既有 Dashboard `where[or]` 深链兼容
// - 筛选无结果中文空态与「清空筛选」恢复
// - 既有列表入口（.list-header / 新建媒体 CTA）与 `.collection-list__tables table` 结构保留（不破坏既有 spec）
// 数据前缀 e2e-t1-<stamp>，afterAll 经 API 删除（不污染持久化测试库）。

const STAMP = `e2e-t1-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// 16×16 纯色 PNG（由 sharp 生成，足够通过 validateRasterImage 的栅格校验）
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

const BRAND_700 = 'rgb(15, 118, 110)'
const WHITE = 'rgb(255, 255, 255)'

type MediaRecord = {
  id: string
  originalName: string
  filename: string
  alt: string
  source: string
  url: string
}

type Fixtures = {
  uploadAlt: string
  aiAlt: string
  withAlt: MediaRecord
  ai: MediaRecord
  noAlt: MediaRecord
  totals: { all: number; upload: number; ai: number; missingAlt: number }
}

let api: APIRequestContext
let fixtures: Fixtures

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
  const body = JSON.parse(text) as { media: MediaRecord }
  return body.media
}

async function fetchTotal(client: APIRequestContext, query: string): Promise<number> {
  const res = await client.get(`/api/media?limit=0&depth=0${query}`)
  const text = await res.text()
  expect(res.ok(), `查询媒体计数失败（${query}）：HTTP ${res.status()} ${text.slice(0, 200)}`).toBeTruthy()
  const body = JSON.parse(text) as { totalDocs?: number }
  expect(typeof body.totalDocs, `计数响应缺少 totalDocs（${query}）`).toBe('number')
  return body.totalDocs as number
}

async function deleteByIds(client: APIRequestContext, ids: string[]) {
  for (const id of ids) {
    if (!id) continue
    const res = await client.delete(`/api/media/${encodeURIComponent(id)}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[media-workbench.spec] 清理 media/${id} 失败：HTTP ${res.status()}`)
    }
  }
}

/** 等待工作台就绪（.list-header 为既有列表就绪哨兵，.media-workbench 为工作台根节点）。 */
async function openWorkbench(page: Page, url = '/admin/collections/media') {
  await page.goto(url)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.media-workbench')).toBeVisible({ timeout: 120_000 })
}

/** 断言页面无横向溢出（双视口 1440×900 / 1280×800；表格容器内部横滚允许）。 */
async function expectNoPageOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, `${label} 不应出现页面级横向溢出（溢出 ${overflow}px）`).toBeLessThanOrEqual(0)
}

test.describe('媒体库工作台（AC-001 主视图）', () => {
  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })

    const withAlt = await uploadMedia(api, `${STAMP}-upload.png`, `${STAMP} 上传素材 alt`)
    expect(withAlt.source).toBe('upload')
    expect(withAlt.originalName).toBe(`${STAMP}-upload.png`)

    const ai = await uploadMedia(api, `${STAMP}-ai.png`, `${STAMP} AI 素材 alt`)
    const patchRes = await api.patch(`/api/media/${encodeURIComponent(ai.id)}`, {
      data: { source: 'ai' },
    })
    const patchText = await patchRes.text()
    expect(patchRes.ok(), `将素材来源更新为 ai 失败：${patchText.slice(0, 300)}`).toBeTruthy()
    expect((JSON.parse(patchText) as { doc?: { source?: string } }).doc?.source ?? 'ai').toBe('ai')
    ai.source = 'ai'

    const noAlt = await uploadMedia(api, `${STAMP}-noalt.png`)
    expect(noAlt.source).toBe('upload')
    expect(noAlt.alt).toBe('')

    const totals = {
      all: await fetchTotal(api, ''),
      upload: await fetchTotal(api, '&where[source][equals]=upload'),
      ai: await fetchTotal(api, '&where[source][equals]=ai'),
      missingAlt: await fetchTotal(
        api,
        '&where[or][0][alt][equals]=&where[or][1][alt][exists]=false',
      ),
    }

    fixtures = {
      uploadAlt: `${STAMP} 上传素材 alt`,
      aiAlt: `${STAMP} AI 素材 alt`,
      withAlt,
      ai,
      noAlt,
      totals,
    }
  })

  test.afterAll(async ({ playwright }) => {
    const cleanup = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
    try {
      const ids = fixtures
        ? [fixtures.withAlt.id, fixtures.ai.id, fixtures.noAlt.id]
        : []
      await deleteByIds(cleanup, ids)
      // 前缀兜底清理（防止用例中断前未记录 id）
      try {
        const res = await cleanup.get(
          `/api/media?where[originalName][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
        )
        if (res.ok()) {
          const docs =
            ((await res.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
          await deleteByIds(
            cleanup,
            docs.map((doc) => String(doc.id)),
          )
        }
      } catch (err) {
        console.warn(`[media-workbench.spec] 兜底清理失败：${String(err)}`)
      }
    } finally {
      await cleanup.dispose()
      await api?.dispose()
    }
  })

  test('网格主视图默认渲染缩略图卡片（原图 URL + lazy），可切换列表视图并恢复；保留既有入口（AC-001）', async ({
    page,
  }) => {
    await openWorkbench(page)

    // 既有入口保留：列表页就绪哨兵与品牌主色新建 CTA（visual-pages/dashboard 依赖）
    const createBtn = page.locator('.list-create-new-doc__create-new-button')
    await expect(createBtn).toBeVisible()
    await expect(createBtn).toHaveAttribute('href', '/admin/collections/media/create')
    const createStyle = await createBtn.evaluate((el) => {
      const style = getComputedStyle(el)
      return { bg: style.backgroundColor, color: style.color, radius: style.borderRadius }
    })
    expect(createStyle.bg).toBe(BRAND_700)
    expect(createStyle.color).toBe(WHITE)
    expect(createStyle.radius).toBe('4px')

    const root = page.locator('.media-workbench')
    const gridToggle = page.locator('button[data-view-toggle="grid"]')
    const listToggle = page.locator('button[data-view-toggle="list"]')
    await expect(root).toHaveAttribute('data-view', 'grid')
    await expect(gridToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(gridToggle).toHaveAttribute('aria-label', '缩略图网格视图')
    await expect(listToggle).toHaveAttribute('aria-pressed', 'false')
    await expect(listToggle).toHaveAttribute('aria-label', '列表视图')

    // 既有列表断言依赖 `.collection-list__tables table` 与 `.table tbody tr`
    const table = page.locator('.collection-list__tables table')
    await expect(table).toBeVisible()
    await expect(table).toHaveClass(/is-grid/)

    // 网格卡片：缩略图 img（原图公开 URL + loading=lazy）、文件名、存储文件名、alt、来源徽标
    const card = table.locator('tbody tr', { hasText: fixtures.ai.originalName })
    await expect(card).toBeVisible()
    await expect(card).toHaveClass(/media-card/)
    const thumb = card.locator('img')
    await expect(thumb).toBeVisible()
    await expect(thumb).toHaveAttribute('loading', 'lazy')
    const thumbSrc = await thumb.getAttribute('src')
    expect(thumbSrc, '缩略图 src 应指向媒体公开文件 URL').toContain('/api/media/file/')
    await expect(card).toContainText(fixtures.ai.filename)
    await expect(card).toContainText(fixtures.aiAlt)
    await expect(card).toContainText('AI 生图')
    // 卡片圆角 12px（FEAT token --r-lg）且白底
    const cardStyle = await card.evaluate((el) => {
      const style = getComputedStyle(el)
      return { radius: style.borderRadius, bg: style.backgroundColor }
    })
    expect(cardStyle.radius).toBe('12px')
    expect(cardStyle.bg).toBe(WHITE)
    // 卡片内「元数据编辑」入口指向既有编辑页
    await expect(
      card.locator(`a[href="/admin/collections/media/${fixtures.ai.id}"]`),
    ).toBeVisible()
    await expectNoPageOverflow(page, '网格视图')

    // 切换到列表视图：密集信息表格（素材/alt/来源/尺寸/更新时间/操作）
    await listToggle.click()
    await expect(root).toHaveAttribute('data-view', 'list')
    await expect(listToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(gridToggle).toHaveAttribute('aria-pressed', 'false')
    await expect(table).toHaveClass(/is-list/)
    const header = table.locator('thead')
    for (const label of ['素材', 'alt', '来源', '尺寸', '更新时间', '操作']) {
      await expect(header).toContainText(label)
    }
    const row = table.locator('tbody tr', { hasText: fixtures.ai.originalName })
    await expect(row).toBeVisible()
    await expect(row).toHaveClass(/media-row/)
    await expect(row).toContainText(fixtures.aiAlt)
    await expect(row).toContainText(fixtures.ai.filename)
    await expect(row).toContainText('AI 生图')
    await expectNoPageOverflow(page, '列表视图')

    // 切回网格视图
    await gridToggle.click()
    await expect(root).toHaveAttribute('data-view', 'grid')
    await expect(gridToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(table).toHaveClass(/is-grid/)
  })

  test('来源筛选只显示对应来源数据，切回全部恢复；筛选项计数与真实数据一致（AC-001）', async ({
    page,
  }) => {
    await openWorkbench(page)
    const root = page.locator('.media-workbench')
    const table = page.locator('.collection-list__tables table')
    const count = root.locator('.media-workbench__count')

    const group = page.locator('[role="group"][aria-label="按来源筛选"]')
    await expect(group).toBeVisible()
    const allChip = group.locator('button[data-source="all"]')
    const uploadChip = group.locator('button[data-source="upload"]')
    const aiChip = group.locator('button[data-source="ai"]')
    await expect(allChip).toHaveAttribute('aria-pressed', 'true')

    // 计数与 REST 真实统计一致；六个来源选项齐全
    for (const source of ['upload', 'pexels', 'unsplash', 'pixabay', 'ai', 'svg']) {
      await expect(group.locator(`button[data-source="${source}"]`)).toBeVisible()
    }
    await expect(allChip).toContainText(String(fixtures.totals.all))
    await expect(uploadChip).toContainText(String(fixtures.totals.upload))
    await expect(aiChip).toContainText(String(fixtures.totals.ai))
    await expect(count).toContainText(`筛选出 ${fixtures.totals.all} 个素材`)

    // 切到 AI 生图：仅显示 AI 来源，上传来源素材消失；激活态为品牌主色白字
    await aiChip.click()
    await expect(aiChip).toHaveAttribute('aria-pressed', 'true')
    await expect(allChip).toHaveAttribute('aria-pressed', 'false')
    await expect(count).toContainText(`筛选出 ${fixtures.totals.ai} 个素材`)
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.withAlt.originalName })).toHaveCount(0)
    const activeStyle = await aiChip.evaluate((el) => {
      const style = getComputedStyle(el)
      return { bg: style.backgroundColor, color: style.color }
    })
    expect(activeStyle.bg).toBe(BRAND_700)
    expect(activeStyle.color).toBe(WHITE)

    // 切到本地上传：本地上传素材可见，AI 生图素材消失
    await uploadChip.click()
    await expect(uploadChip).toHaveAttribute('aria-pressed', 'true')
    await expect(count).toContainText(`筛选出 ${fixtures.totals.upload} 个素材`)
    await expect(
      table.locator('tbody tr', { hasText: fixtures.withAlt.originalName }),
    ).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toHaveCount(0)

    // 切回全部：两类数据都恢复可见
    await allChip.click()
    await expect(allChip).toHaveAttribute('aria-pressed', 'true')
    await expect(count).toContainText(`筛选出 ${fixtures.totals.all} 个素材`)
    await expect(
      table.locator('tbody tr', { hasText: fixtures.withAlt.originalName }),
    ).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toBeVisible()
  })

  test('只看缺 alt 筛选+治理条；?miss=alt 深链与既有 Dashboard 深链均预置缺 alt 筛选（AC-001）', async ({
    page,
  }) => {
    await openWorkbench(page)
    const root = page.locator('.media-workbench')
    const table = page.locator('.collection-list__tables table')
    const count = root.locator('.media-workbench__count')
    const missToggle = page.locator('input[data-miss-alt]')
    const gov = page.locator('.media-workbench__gov')

    await expect(missToggle).not.toBeChecked()
    await expect(gov).toHaveCount(0)

    // 勾选「只看缺 alt」：结果仅含缺 alt 素材 + 出现治理条
    await missToggle.check()
    await expect(missToggle).toBeChecked()
    await expect(gov).toBeVisible()
    await expect(gov).toHaveAttribute('role', 'status')
    await expect(gov).toContainText('缺 alt 治理模式')
    await expect(count).toContainText(`筛选出 ${fixtures.totals.missingAlt} 个素材`)
    await expect(gov).toContainText(`${fixtures.totals.missingAlt}`)
    await expect(table.locator('tbody tr', { hasText: fixtures.noAlt.originalName })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toHaveCount(0)

    // 退出治理模式：恢复全部素材
    await root.locator('.media-workbench__gov-exit').click()
    await expect(missToggle).not.toBeChecked()
    await expect(gov).toHaveCount(0)
    await expect(count).toContainText(`筛选出 ${fixtures.totals.all} 个素材`)
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toBeVisible()

    // `?miss=alt` 深链（Dashboard 待处理→媒体库治理入口）：进入即预置只看缺 alt
    await openWorkbench(page, '/admin/collections/media?miss=alt')
    await expect(missToggle).toBeChecked()
    await expect(gov).toBeVisible()
    await expect(gov).toContainText('缺 alt 治理模式')
    await expect(count).toContainText(`筛选出 ${fixtures.totals.missingAlt} 个素材`)
    await expect(table.locator('tbody tr', { hasText: fixtures.noAlt.originalName })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toHaveCount(0)

    // 既有 Dashboard 深链 `where[or][0][alt][equals]=&where[or][1][alt][exists]=false` 兼容
    await openWorkbench(
      page,
      '/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false',
    )
    await expect(missToggle).toBeChecked()
    await expect(gov).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.noAlt.originalName })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toHaveCount(0)
  })

  test('搜索无结果时显示中文空态并可「清空筛选」恢复；空态不渲染空表格（AC-001）', async ({
    page,
  }) => {
    await openWorkbench(page)
    const root = page.locator('.media-workbench')
    const table = page.locator('.collection-list__tables table')
    const count = root.locator('.media-workbench__count')
    const empty = root.locator('.media-workbench__empty')
    const search = root.locator('.media-workbench__search input[type="search"]')

    await expect(search).toBeVisible()
    await search.fill(`${STAMP}-no-such-file`)
    await search.press('Enter')

    await expect(empty).toBeVisible({ timeout: 30_000 })
    await expect(empty).toContainText('没有找到符合条件的素材')
    await expect(table).toHaveCount(0)
    await expect(count).toContainText('筛选出 0 个素材')

    // 清空筛选：输入框复位、数据恢复
    await empty.locator('.media-workbench__empty-clear').click()
    await expect(search).toHaveValue('')
    await expect(empty).toHaveCount(0)
    await expect(count).toContainText(`筛选出 ${fixtures.totals.all} 个素材`)
    await expect(table.locator('tbody tr', { hasText: fixtures.ai.originalName })).toBeVisible()
  })
})
