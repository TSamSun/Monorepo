import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-003（AC-001 删除引用检查）：
// - 只读端点 POST /api/media-tools/references：鉴权 401、输入校验 400、Cache-Control: no-store、
//   返回被引用素材的引用位置（posts/products 的 coverUrl / screenshots / contentMarkdown / content / seo.ogImage，含草稿）、
//   未引用返回 referenced:false、缺失 id 标记 missing、调用前后数据不变；
// - 工作台单条/批量删除入口 → 删除前引用检查弹窗（MediaDeleteConfirm）：
//   默认只删未引用素材；被引用素材默认不可删，需显式勾选强制确认后才计入删除；取消不删除；
//   删除走标准 DELETE /api/media/:id；部分失败/404 展示原因；成功后刷新列表/计数/清选择/提示。
// 数据前缀 e2e-t3-<stamp>，afterAll 按前缀清理 posts/products/media 并断言无残留。

const STAMP = `e2e-t3-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// 16×16 纯色 PNG（可过 validateRasterImage 栅格校验）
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

type RefItem = {
  collection: 'posts' | 'products'
  docId: number | string
  title: string
  field: 'coverUrl' | 'screenshots' | 'content' | 'contentMarkdown' | 'seo.ogImage'
  snippet: string
}

type RefResult = {
  id: number | string
  filename: string
  referenced: boolean
  refs: RefItem[]
  missing?: boolean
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

async function createPost(
  client: APIRequestContext,
  slug: string,
  title: string,
  data: Record<string, unknown>,
): Promise<string> {
  const res = await client.post('/api/posts?draft=true', {
    data: {
      title,
      slug,
      contentFormat: 'markdown',
      contentMarkdown: `# ${title}\n\n${STAMP} 正文`,
      _status: 'draft',
      ...data,
    },
  })
  const text = await res.text()
  expect(res.status(), `创建文章 ${slug} 失败：${text.slice(0, 400)}`).toBe(201)
  return String((JSON.parse(text) as { doc: { id: number | string } }).doc.id)
}

async function createProduct(
  client: APIRequestContext,
  slug: string,
  name: string,
  data: Record<string, unknown>,
): Promise<string> {
  const res = await client.post('/api/products?draft=true', {
    data: {
      name,
      slug,
      summary: `${STAMP} 作品摘要`,
      // FEAT-006 T-001：linkUrl 必填后，所有建 products 数据必须携带合法 http(s) 链接
      linkUrl: `https://example.invalid/${slug}`,
      _status: 'draft',
      ...data,
    },
  })
  const text = await res.text()
  expect(res.status(), `创建作品 ${slug} 失败：${text.slice(0, 400)}`).toBe(201)
  return String((JSON.parse(text) as { doc: { id: number | string } }).doc.id)
}

function lexicalWithText(text: string): Record<string, unknown> {
  return {
    root: {
      type: 'root',
      direction: null,
      format: '',
      indent: 0,
      version: 1,
      children: [
        {
          type: 'paragraph',
          version: 1,
          direction: null,
          format: '',
          indent: 0,
          textFormat: 0,
          children: [{ type: 'text', text, version: 1, format: 0, detail: 0, mode: 'normal', style: '' }],
        },
      ],
    },
  }
}

async function listByQuery(
  client: APIRequestContext,
  query: string,
): Promise<Array<{ id: number | string }>> {
  const res = await client.get(query)
  if (!res.ok()) return []
  const body = (await res.json()) as { docs?: Array<{ id: number | string }> }
  return body.docs ?? []
}

 async function deleteQuietly(client: APIRequestContext, url: string) {
  const res = await client.delete(url)
  if (!res.ok() && res.status() !== 404) {
    console.warn(`[media-references.spec] 清理 ${url} 失败：HTTP ${res.status()}`)
  }
}

/** 按前缀清理 posts/products/media，并断言无残留。 */
async function sweepCleanup(client: APIRequestContext) {
  const postDocs = await listByQuery(
    client,
    `/api/posts?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`,
  )
  for (const doc of postDocs) {
    await deleteQuietly(client, `/api/posts/${encodeURIComponent(String(doc.id))}?draft=true`)
  }
  const productDocs = await listByQuery(
    client,
    `/api/products?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`,
  )
  for (const doc of productDocs) {
    await deleteQuietly(client, `/api/products/${encodeURIComponent(String(doc.id))}?draft=true`)
  }
  const mediaDocs = await listByQuery(
    client,
    `/api/media?where[originalName][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
  )
  for (const doc of mediaDocs) {
    await deleteQuietly(client, `/api/media/${encodeURIComponent(String(doc.id))}`)
  }
  const leftovers = await Promise.all([
    listByQuery(
      client,
      `/api/posts?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`,
    ),
    listByQuery(
      client,
      `/api/products?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`,
    ),
    listByQuery(
      client,
      `/api/media?where[originalName][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
    ),
  ])
  expect(leftovers[0].length, 'afterAll 后仍有 e2e-t3 残留文章').toBe(0)
  expect(leftovers[1].length, 'afterAll 后仍有 e2e-t3 残留产品').toBe(0)
  expect(leftovers[2].length, 'afterAll 后仍有 e2e-t3 残留媒体').toBe(0)
}

async function openWorkbench(page: Page, url = '/admin/collections/media?limit=50') {
  await page.goto(url)
  await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.media-workbench')).toBeVisible({ timeout: 120_000 })
}

async function searchPrefix(page: Page, prefix: string) {
  const search = page.locator('.media-workbench__search input[type="search"]')
  await search.fill(prefix)
  await search.press('Enter')
  await expect(page.locator('.collection-list__tables table')).toBeVisible({ timeout: 60_000 })
}

function deleteDialog(page: Page) {
  return page.locator('[role="dialog"][aria-label="删除前引用检查"]')
}

test.describe('媒体删除引用检查（AC-001）', () => {
  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  })

  test.afterAll(async ({ playwright }) => {
    const cleanup = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
    try {
      await sweepCleanup(cleanup)
    } finally {
      await cleanup.dispose()
      await api?.dispose()
    }
  })

  test('引用检查端点：鉴权 401、输入校验 400、引用位置（含草稿/各字段）、只读与 no-store（AC-001）', async ({
    request,
    playwright,
  }) => {
    const refPostMedia = await uploadMedia(api, `${STAMP}-api-post.png`, `${STAMP} 文章引用素材`)
    const refLexMedia = await uploadMedia(api, `${STAMP}-api-lex.png`, `${STAMP} Lexical 引用素材`)
    const refProductMedia = await uploadMedia(api, `${STAMP}-api-prod.png`, `${STAMP} 产品引用素材`)
    const freeMedia = await uploadMedia(api, `${STAMP}-api-free.png`, `${STAMP} 未引用素材`)

    const postTitle = `${STAMP} API 引用文章`
    const postId = await createPost(request, `${STAMP}-api-post`, postTitle, {
      coverUrl: refPostMedia.url,
      contentMarkdown: `正文插图：![图](${refPostMedia.url})`,
    })
    const lexTitle = `${STAMP} API Lexical 文章`
    const lexPostId = await createPost(request, `${STAMP}-api-lex`, lexTitle, {
      contentFormat: 'lexical',
      contentMarkdown: '',
      content: lexicalWithText(`Lexical 插图 ${refLexMedia.url}`),
    })
    const productName = `${STAMP} API 引用产品`
    const productId = await createProduct(request, `${STAMP}-api-prod`, productName, {
      coverUrl: refProductMedia.url,
      screenshots: [{ url: refProductMedia.url, alt: `${STAMP} 截图` }],
      seo: { ogImage: refProductMedia.url },
    })

    // 未登录：401
    const anon = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const unauth = await anon.post('/api/media-tools/references', {
        data: { ids: [freeMedia.id] },
      })
      expect(unauth.status()).toBe(401)
      const unauthBody = (await unauth.json()) as { error?: string }
      expect(unauthBody.error).toBe('Unauthorized')
      expect(unauth.headers()['cache-control'] ?? '').toContain('no-store')
    } finally {
      await anon.dispose()
    }

    // 非法 ids：400 + no-store
    const invalidBodies: unknown[] = [
      {},
      { ids: [] },
      { ids: 'not-array' },
      { ids: [null] },
      { ids: Array.from({ length: 101 }, (_, index) => index + 1) },
    ]
    for (const body of invalidBodies) {
      const res = await request.post('/api/media-tools/references', { data: body })
      expect(res.status(), `非法输入应返回 400：${JSON.stringify(body).slice(0, 80)}`).toBe(400)
      expect(res.headers()['cache-control'] ?? '').toContain('no-store')
    }

    // 只读基线：调用前记录文章更新时间与媒体计数
    const before = await request.get(`/api/posts/${encodeURIComponent(postId)}?draft=true&depth=0`)
    const beforeText = await before.text()
    expect(before.ok(), `读取文章失败：${beforeText.slice(0, 200)}`).toBeTruthy()
    const beforePost = (JSON.parse(beforeText) as { updatedAt?: string }).updatedAt
    const mediaCountBefore = (
      (await (
        await request.get(`/api/media?limit=0&depth=0&where[originalName][like]=${encodeURIComponent(STAMP)}`)
      ).json()) as { totalDocs: number }
    ).totalDocs

    // 合法请求：返回引用位置（草稿文章/产品均纳入）
    const res = await request.post('/api/media-tools/references', {
      data: { ids: [refPostMedia.id, refLexMedia.id, refProductMedia.id, freeMedia.id, '99999999'] },
    })
    const text = await res.text()
    expect(res.status(), `引用检查失败：${text.slice(0, 400)}`).toBe(200)
    expect(res.headers()['cache-control'] ?? '').toContain('no-store')
    const body = JSON.parse(text) as { results: RefResult[] }
    expect(Array.isArray(body.results)).toBe(true)
    expect(body.results).toHaveLength(5)

    const byId = (id: string | number) => body.results.find((item) => String(item.id) === String(id))

    const postResult = byId(refPostMedia.id)
    expect(postResult, '应返回文章引用素材的结果').toBeTruthy()
    expect(postResult?.referenced).toBe(true)
    expect(postResult?.filename).toBe(refPostMedia.filename)
    const postFields = (postResult?.refs ?? [])
      .filter((ref) => ref.collection === 'posts' && String(ref.docId) === postId)
      .map((ref) => ref.field)
    expect(postFields).toEqual(expect.arrayContaining(['coverUrl', 'contentMarkdown']))
    const coverRef = (postResult?.refs ?? []).find(
      (ref) => ref.collection === 'posts' && ref.field === 'coverUrl',
    )
    expect(coverRef?.title).toBe(postTitle)
    expect(typeof coverRef?.snippet).toBe('string')
    expect((coverRef?.snippet ?? '').length).toBeGreaterThan(0)
    expect((coverRef?.snippet ?? '').length).toBeLessThanOrEqual(120)

    const lexResult = byId(refLexMedia.id)
    expect(lexResult?.referenced).toBe(true)
    const lexRef = (lexResult?.refs ?? []).find(
      (ref) => ref.collection === 'posts' && String(ref.docId) === lexPostId,
    )
    expect(lexRef?.field).toBe('content')
    expect(lexRef?.title).toBe(lexTitle)

    const productResult = byId(refProductMedia.id)
    expect(productResult?.referenced).toBe(true)
    const productFields = (productResult?.refs ?? [])
      .filter((ref) => ref.collection === 'products' && String(ref.docId) === productId)
      .map((ref) => ref.field)
    expect(productFields).toEqual(expect.arrayContaining(['coverUrl', 'screenshots', 'seo.ogImage']))
    const productRef = (productResult?.refs ?? []).find((ref) => ref.field === 'screenshots')
    expect(productRef?.title).toBe(productName)

    const freeResult = byId(freeMedia.id)
    expect(freeResult?.referenced).toBe(false)
    expect(freeResult?.refs).toEqual([])

    // 不存在的 id：返回 missing 标记（不整批失败）
    const missingResult = byId('99999999')
    expect(missingResult).toBeTruthy()
    expect(missingResult?.referenced).toBe(false)
    expect(missingResult?.refs).toEqual([])
    expect(missingResult?.missing).toBe(true)

    // 只读：调用后文章未变更、媒体仍在
    const after = await request.get(`/api/posts/${encodeURIComponent(postId)}?draft=true&depth=0`)
    const afterPost = (JSON.parse(await after.text()) as { updatedAt?: string }).updatedAt
    expect(afterPost).toBe(beforePost)
    const mediaCountAfter = (
      (await (
        await request.get(`/api/media?limit=0&depth=0&where[originalName][like]=${encodeURIComponent(STAMP)}`)
      ).json()) as { totalDocs: number }
    ).totalDocs
    expect(mediaCountAfter).toBe(mediaCountBefore)
  })

  test('单条删除：未引用可直接删；被引用列引用位置、默认不可删、需显式勾选强制删除、取消不删除（AC-001）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    const prefix = `${STAMP}-single`
    const free = await uploadMedia(api, `${prefix}-free.png`, `${prefix} 未引用`)
    const ref = await uploadMedia(api, `${prefix}-ref.png`, `${prefix} 被引用`)
    const postTitle = `${prefix} 引用文章`
    const postId = await createPost(request, `${prefix}-post`, postTitle, {
      coverUrl: ref.url,
      contentMarkdown: `正文插图：![图](${ref.url})`,
    })
    // FEAT-006 T-001（AC-001、AC-003 后台部分）：作品引用位置标签为「作品 / 作品截图」
    const productName = `${prefix} 引用作品`
    const productId = await createProduct(request, `${prefix}-prod`, productName, {
      screenshots: [{ url: ref.url, alt: `${prefix} 截图` }],
    })

    await openWorkbench(page)
    await searchPrefix(page, prefix)
    const table = page.locator('.collection-list__tables table')
    const freeRow = table.locator('tbody tr', { hasText: free.originalName })
    const refRow = table.locator('tbody tr', { hasText: ref.originalName })
    await expect(freeRow).toBeVisible({ timeout: 30_000 })
    await expect(refRow).toBeVisible()

    // 未引用素材：单条删除入口 → 弹窗展示检查结果 → 删除 1 个
    await freeRow.locator(`button[data-media-delete="${free.id}"]`).click()
    const dialog = deleteDialog(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('[data-delete-summary]')).toContainText(
      '共选择 1 个素材：其中 0 个被内容引用，1 个未被引用',
    )
    const freeItem = dialog.locator(`.media-delete__item[data-delete-item="${free.id}"]`)
    await expect(freeItem).toHaveAttribute('data-referenced', 'false')
    const freePick = freeItem.locator(`input[data-delete-pick="${free.id}"]`)
    await expect(freePick).toBeChecked()
    await expect(freePick).toBeEnabled()
    const confirmBtn = dialog.locator('[data-delete-confirm]')
    await expect(confirmBtn).toContainText('删除 1 个')
    await expect(confirmBtn).toBeEnabled()
    await confirmBtn.click()
    await expect(dialog.locator('[data-delete-result-summary]')).toContainText(
      '已删除 1 个，失败 0 个',
      { timeout: 30_000 },
    )
    await dialog.locator('[data-delete-done]').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('[data-workbench-notice]')).toContainText('已删除 1 个素材')
    await expect(table.locator('tbody tr', { hasText: free.originalName })).toHaveCount(0, {
      timeout: 60_000,
    })
    expect((await request.get(`/api/media/${free.id}`)).status()).toBe(404)

    // 被引用素材：列出引用位置；默认不可删、确认禁用
    await refRow.locator(`button[data-media-delete="${ref.id}"]`).click()
    await expect(dialog.locator('[data-delete-summary]')).toContainText(
      '共选择 1 个素材：其中 1 个被内容引用，0 个未被引用',
    )
    const refItem = dialog.locator(`.media-delete__item[data-delete-item="${ref.id}"]`)
    await expect(refItem).toHaveAttribute('data-referenced', 'true')
    await expect(refItem).toContainText(postTitle)
    await expect(refItem.locator(`a[href="/admin/collections/posts/${postId}"]`).first()).toBeVisible()
    await expect(refItem.locator('[data-ref-field="coverUrl"]').first()).toContainText('封面图')
    await expect(refItem.locator('[data-ref-field="contentMarkdown"]').first()).toContainText('Markdown')
    // 作品引用位置：集合标签「作品」+ 字段标签「作品截图」
    await expect(refItem).toContainText(productName)
    await expect(
      refItem.locator(`a[href="/admin/collections/products/${productId}"]`).first(),
    ).toBeVisible()
    const productRefField = refItem.locator('[data-ref-collection="products"][data-ref-field="screenshots"]')
    await expect(productRefField).toContainText('作品')
    await expect(productRefField).toContainText('作品截图')
    const refPick = refItem.locator(`input[data-delete-pick="${ref.id}"]`)
    await expect(refPick).toBeDisabled()
    await expect(refPick).not.toBeChecked()
    await expect(confirmBtn).toBeDisabled()
    await expect(dialog.locator('.media-delete__warning')).toContainText('死链')

    // 取消：关闭弹窗且不删除
    await dialog.locator('[data-delete-cancel]').click()
    await expect(dialog).toHaveCount(0)
    expect((await request.get(`/api/media/${ref.id}`)).status()).toBe(200)

    // 重新打开：显式勾选强制确认后可删除（仅确认后计入）
    await refRow.locator(`button[data-media-delete="${ref.id}"]`).click()
    const forceToggle = dialog.locator('input[data-force-toggle]')
    await expect(forceToggle).not.toBeChecked()
    await expect(dialog.locator('[data-delete-confirm]')).toBeDisabled()
    await forceToggle.check()
    await expect(refPick).toBeEnabled()
    await expect(refPick).toBeChecked()
    const forceConfirm = dialog.locator('[data-delete-confirm]')
    await expect(forceConfirm).toContainText('删除 1 个')
    await expect(forceConfirm).toBeEnabled()
    await forceConfirm.click()
    await expect(dialog.locator('[data-delete-result-summary]')).toContainText(
      '已删除 1 个，失败 0 个',
      { timeout: 30_000 },
    )
    await dialog.locator('[data-delete-done]').click()
    await expect(dialog).toHaveCount(0)
    await expect(table.locator('tbody tr', { hasText: ref.originalName })).toHaveCount(0, {
      timeout: 60_000,
    })
    expect((await request.get(`/api/media/${ref.id}`)).status()).toBe(404)
    // 引用文档本身不被修改
    expect(
      (await request.get(`/api/posts/${encodeURIComponent(postId)}?draft=true&depth=0`)).status(),
    ).toBe(200)
  })

  test('批量混合删除：默认只删未引用、可选取消勾选；强制确认后被引用才可一并删除；清选择（AC-001）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    const prefix = `${STAMP}-bulk`
    const free1 = await uploadMedia(api, `${prefix}-free1.png`, `${prefix} 未引用一`)
    const free2 = await uploadMedia(api, `${prefix}-free2.png`, `${prefix} 未引用二`)
    const ref = await uploadMedia(api, `${prefix}-ref.png`, `${prefix} 被引用`)
    const postTitle = `${prefix} 引用文章`
    await createPost(request, `${prefix}-post`, postTitle, { coverUrl: ref.url })

    await openWorkbench(page)
    await searchPrefix(page, prefix)
    const table = page.locator('.collection-list__tables table')
    await expect(table.locator('tbody tr', { hasText: free1.originalName })).toBeVisible({
      timeout: 30_000,
    })
    await expect(table.locator('tbody tr', { hasText: free2.originalName })).toBeVisible()
    await expect(table.locator('tbody tr', { hasText: ref.originalName })).toBeVisible()

    // 列表视图勾选三条素材
    for (const id of [free1.id, free2.id, ref.id]) {
      await table.locator(`input[data-media-pick="${id}"]`).check()
    }
    const bulkbar = page.locator('.media-workbench__bulkbar')
    await expect(bulkbar).toContainText('已选 3 个素材')
    await bulkbar.locator('[data-bulk-action="delete"]').click()

    const dialog = deleteDialog(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('[data-delete-summary]')).toContainText(
      '共选择 3 个素材：其中 1 个被内容引用，2 个未被引用',
    )
    const free1Pick = dialog.locator(`input[data-delete-pick="${free1.id}"]`)
    const free2Pick = dialog.locator(`input[data-delete-pick="${free2.id}"]`)
    const refPick = dialog.locator(`input[data-delete-pick="${ref.id}"]`)
    await expect(free1Pick).toBeChecked()
    await expect(free2Pick).toBeChecked()
    await expect(refPick).toBeDisabled()
    await expect(refPick).not.toBeChecked()
    const confirmBtn = dialog.locator('[data-delete-confirm]')
    await expect(confirmBtn).toContainText('删除 2 个')
    await expect(confirmBtn).toBeEnabled()

    // 取消勾选一个未引用项：确认数量同步减少
    await free2Pick.uncheck()
    await expect(confirmBtn).toContainText('删除 1 个')
    await free2Pick.check()
    await expect(confirmBtn).toContainText('删除 2 个')

    // 默认只删未引用的 2 个；被引用素材保留在列表
    await confirmBtn.click()
    await expect(dialog.locator('[data-delete-result-summary]')).toContainText(
      '已删除 2 个，失败 0 个',
      { timeout: 30_000 },
    )
    await dialog.locator('[data-delete-done]').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('[data-workbench-notice]')).toContainText('已删除 2 个素材')
    await expect(table.locator('tbody tr', { hasText: free1.originalName })).toHaveCount(0, {
      timeout: 60_000,
    })
    await expect(table.locator('tbody tr', { hasText: free2.originalName })).toHaveCount(0)
    await expect(table.locator('tbody tr', { hasText: ref.originalName })).toBeVisible()
    // 删除后清空选择（批量条消失）
    await expect(page.locator('.media-workbench__bulkbar')).toHaveCount(0)
    expect((await request.get(`/api/media/${free1.id}`)).status()).toBe(404)
    expect((await request.get(`/api/media/${free2.id}`)).status()).toBe(404)
    expect((await request.get(`/api/media/${ref.id}`)).status()).toBe(200)
  })

  test('删除失败反馈：素材已被删除时确认删除返回 404 原因且不崩溃（AC-001）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    const prefix = `${STAMP}-fail`
    const gone = await uploadMedia(api, `${prefix}-gone.png`, `${prefix} 即将被外部删除`)

    await openWorkbench(page)
    await searchPrefix(page, prefix)
    const table = page.locator('.collection-list__tables table')
    const row = table.locator('tbody tr', { hasText: gone.originalName })
    await expect(row).toBeVisible({ timeout: 30_000 })

    await row.locator(`button[data-media-delete="${gone.id}"]`).click()
    const dialog = deleteDialog(page)
    await expect(dialog.locator('[data-delete-summary]')).toContainText(
      '共选择 1 个素材：其中 0 个被内容引用，1 个未被引用',
    )

    // 引用检查完成后素材被外部删除：确认删除应返回 404 并在弹窗内展示失败原因
    const externalDelete = await request.delete(`/api/media/${gone.id}`)
    expect(externalDelete.ok()).toBeTruthy()
    await dialog.locator('[data-delete-confirm]').click()
    await expect(dialog.locator('[data-delete-result-summary]')).toContainText(
      '已删除 0 个，失败 1 个',
      { timeout: 30_000 },
    )
    const failedItem = dialog.locator(`.media-delete__item[data-delete-item="${gone.id}"]`)
    await expect(failedItem).toHaveAttribute('data-delete-result', 'failed')
    await expect(failedItem).toContainText('素材不存在或已删除')
    await dialog.locator('[data-delete-done]').click()
    await expect(dialog).toHaveCount(0)
    const notice = page.locator('[data-workbench-notice]')
    await expect(notice).toHaveAttribute('role', 'alert')
    await expect(notice).toContainText('删除失败')
  })
})
