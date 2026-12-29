import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-003 T-008（AC-010、AC-006/AC-007 一期口径不回归）：后台全链路回归套件。
// 覆盖：
// - AC-010 全链路：真实 UI 登录 → Dashboard 快捷入口「写文章」进入沉浸写作（填标题/slug/正文）→
//   保存草稿 → 草稿预览（#preview-button 含预览令牌；/api/preview?token= 读取草稿；/api/preview-token 签发；
//   未登录 preview-token 401）→ MediaPicker 上传测试 PNG 并选中插入文章封面 → 保存草稿落库 → 发布 →
//   AI 供应商编辑页 Key 留空保存（保持原掩码、密钥不回显、不调用外部服务）；
// - AC-003/AC-006 复核（T-004 备注）：Dashboard「缺 alt」待处理深链落地媒体列表，列表仅展示缺 alt 素材
//   （用 e2e-t8- 前缀的缺 alt 与带 alt 两条素材对照）；
// - 数据：全部使用 e2e-t8- 前缀，afterAll 按记录 id + 前缀兜底经 API 彻底删除（含草稿版本）。
// 说明：AC-006/AC-007 的既有能力回归另由 visual-pages.spec.ts 覆盖（本套件补齐 AC-010 要求的端到端链路）。

const STAMP = `e2e-t8-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2eTest123456!'

// 16×16 纯色 PNG（与 visual-pages.spec 相同，可通过 validateRasterImage）
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

const created = {
  posts: new Set<string>(),
  media: new Set<string>(),
  aiProviders: new Set<string>(),
}

async function getJson<T>(api: APIRequestContext, pathname: string, label: string): Promise<T> {
  const res = await api.get(pathname)
  const text = await res.text()
  expect(res.ok(), `${label} 失败：HTTP ${res.status()} ${text.slice(0, 300)}`).toBeTruthy()
  return JSON.parse(text) as T
}

function parseIdFromUrl(page: Page, collection: 'posts' | 'ai-providers'): string {
  const match = new URL(page.url()).pathname.match(
    new RegExp(`/admin/collections/${collection}/(\\d+)`),
  )
  expect(match, `URL 应指向 ${collection} 编辑页，实际 ${page.url()}`).not.toBeNull()
  return (match as RegExpMatchArray)[1]
}

async function deleteCollectionByIds(
  api: APIRequestContext,
  collection: 'posts' | 'media' | 'ai-providers',
  ids: Set<string>,
  suffix = '',
) {
  for (const id of ids) {
    if (!id || id === 'undefined' || id === 'null') continue
    const res = await api.delete(`/api/${collection}/${encodeURIComponent(id)}${suffix}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[regression.spec] 清理 ${collection}/${id} 失败：HTTP ${res.status()}`)
    }
  }
  ids.clear()
}

async function cleanupAll(api: APIRequestContext) {
  await deleteCollectionByIds(api, 'posts', created.posts, '?draft=true')
  await deleteCollectionByIds(api, 'media', created.media)
  await deleteCollectionByIds(api, 'ai-providers', created.aiProviders)

  // 前缀兜底清理（防止用例中断前未记录 id）
  const sweeps: Array<{ collection: string; query: string; extra?: string }> = [
    {
      collection: 'posts',
      query: `/api/posts?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`,
      extra: '?draft=true',
    },
    {
      collection: 'media',
      query: `/api/media?where[originalName][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
    },
    {
      collection: 'ai-providers',
      query: `/api/ai-providers?where[name][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
    },
  ]
  for (const sweep of sweeps) {
    try {
      const res = await api.get(sweep.query)
      if (!res.ok()) continue
      const docs = ((await res.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
      for (const doc of docs) {
        const del = await api.delete(
          `/api/${sweep.collection}/${encodeURIComponent(String(doc.id))}${sweep.extra ?? ''}`,
        )
        if (!del.ok() && del.status() !== 404) {
          console.warn(
            `[regression.spec] 兜底清理 ${sweep.collection}/${doc.id} 失败：HTTP ${del.status()}`,
          )
        }
      }
    } catch (err) {
      console.warn(`[regression.spec] 兜底清理 ${sweep.collection} 失败：${String(err)}`)
    }
  }
}

test.afterAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  try {
    await cleanupAll(api)
  } finally {
    await api.dispose()
  }
})

test.describe('AC-010 全链路回归（登录 → 写文章/预览 → 媒体上传与选择 → 供应商保存）', () => {
  // 从匿名上下文开始，先执行真实 UI 登录，形成完整登录 → 后台操作链路
  test.use({ storageState: { cookies: [], origins: [] } })

  test('登录、沉浸写作草稿/预览/发布、媒体上传选择封面、AI 供应商 Key 留空保存', async ({
    page,
    playwright,
  }) => {
    test.setTimeout(480_000)
    // 浏览器上下文共享 cookie：UI 登录后同一 context 的 request 即带后台会话
    const api = page.context().request

    // ---- 1) 真实 UI 登录 ----
    await page.goto('/admin/login')
    const form = page.locator('form.login__form')
    await expect(form).toBeVisible({ timeout: 120_000 })
    await form.locator('input[name="email"]').fill(ADMIN_EMAIL)
    await form.locator('input[name="password"]').fill(ADMIN_PASSWORD)
    await form.locator('button[type="submit"]').click()
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/+$/, '') === '/admin', {
      timeout: 120_000,
    })
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.dash-view')).toBeVisible({ timeout: 60_000 })

    // ---- 2) Dashboard 快捷入口「写文章」→ 沉浸写作新建草稿 ----
    const quickNewPost = page.locator('.dash-quick .quick-link[data-quick="new-post"]')
    await expect(quickNewPost).toBeVisible({ timeout: 60_000 })
    await quickNewPost.click()
    await expect(page).toHaveURL(
      (url) => url.pathname.replace(/\/+$/, '') === '/admin/collections/posts/create',
      { timeout: 120_000 },
    )
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.immersive-title-input')).toBeVisible({ timeout: 60_000 })

    const title = `${STAMP} 全链路文章`
    const slug = `${STAMP}-regression`
    const bodyLine = `全链路回归正文 ${STAMP}`
    await page.locator('.immersive-title-input').fill(title)
    await page.locator('.immersive-btn.is-drawer-toggle').click()
    await expect(page.locator('.immersive-drawer.is-open')).toBeVisible({ timeout: 30_000 })
    await page.locator('#immersive-meta-slug').fill(slug)
    await page.locator('#immersive-meta-slug').blur()
    await expect(page.locator('#immersive-meta-slug')).toHaveValue(slug)

    await page.locator('select[aria-label="正文格式"]').selectOption('markdown')
    const markdownEditor = page.locator('.immersive-milkdown-root .ProseMirror')
    await expect(markdownEditor).toBeVisible({ timeout: 90_000 })
    await markdownEditor.click()
    await page.keyboard.type(`# ${title}\n\n${bodyLine}`)
    await expect
      .poll(async () => (await page.locator('.immersive-word-count').textContent()) ?? '', {
        timeout: 30_000,
      })
      .not.toMatch(/^0 字/)

    // 保存草稿
    await page.locator('.immersive-topbar__actions button', { hasText: '保存草稿' }).click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts\/\d+/, { timeout: 60_000 })
    const postId = parseIdFromUrl(page, 'posts')
    created.posts.add(postId)
    await expect(page.locator('.immersive-alert.is-success')).toContainText('草稿已保存', {
      timeout: 60_000,
    })

    const draftDoc = await getJson<Record<string, unknown>>(
      api,
      `/api/posts/${postId}?draft=true&depth=0`,
      '读取新建草稿',
    )
    expect(draftDoc.title).toBe(title)
    expect(draftDoc.slug).toBe(slug)
    expect(draftDoc._status).toBe('draft')
    expect(draftDoc.contentFormat).toBe('markdown')
    expect(String(draftDoc.contentMarkdown ?? '')).toContain(bodyLine)

    // ---- 3) 草稿预览：#preview-button 令牌 → /api/preview 读取草稿；preview-token 签发与未登录 401 ----
    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    const previewLink = page.locator('#preview-button')
    await expect(previewLink).toBeAttached({ timeout: 60_000 })
    await expect
      .poll(async () => (await previewLink.getAttribute('href')) ?? '', {
        timeout: 30_000,
        message: '#preview-button 应指向带令牌的草稿预览链接',
      })
      .toContain(`/blog/preview/${encodeURIComponent(slug)}?token=`)
    const previewHref = await previewLink.getAttribute('href')
    const tokenMatch = (previewHref ?? '').match(/[?&]token=([^&]+)/)
    expect(tokenMatch, `预览链接应包含 token 参数：${previewHref}`).toBeTruthy()
    const previewTokenFromButton = decodeURIComponent((tokenMatch as RegExpMatchArray)[1])

    const previewRes = await api.get(
      `/api/preview?token=${encodeURIComponent(previewTokenFromButton)}`,
    )
    const previewText = await previewRes.text()
    expect(previewRes.status(), `读取草稿预览失败：${previewText.slice(0, 300)}`).toBe(200)
    const previewBody = JSON.parse(previewText) as { post?: { id?: number | string; slug?: string } }
    expect(String(previewBody.post?.id)).toBe(postId)
    expect(previewBody.post?.slug).toBe(slug)

    const tokenRes = await api.get(`/api/preview-token?slug=${encodeURIComponent(slug)}`)
    const tokenText = await tokenRes.text()
    expect(tokenRes.status(), `签发预览令牌失败：${tokenText.slice(0, 300)}`).toBe(200)
    const tokenBody = JSON.parse(tokenText) as { token?: string; previewUrl?: string }
    expect(tokenBody.token).toBeTruthy()
    expect(tokenBody.previewUrl).toContain(`/blog/preview/${encodeURIComponent(slug)}?token=`)

    const anonymous = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const anonRes = await anonymous.get(`/api/preview-token?slug=${encodeURIComponent(slug)}`)
      expect(anonRes.status(), '未登录请求预览令牌应 401').toBe(401)
    } finally {
      await anonymous.dispose()
    }

    // ---- 4) 媒体上传与媒体选择器选择（沉浸写作元数据抽屉 → 从媒体库选择 → 上传 PNG → 选中插入封面） ----
    await page.locator('.immersive-btn.is-drawer-toggle').click()
    await expect(page.locator('.immersive-drawer.is-open')).toBeVisible({ timeout: 30_000 })
    await page.locator('.immersive-cover-actions button', { hasText: '从媒体库选择' }).click()
    const picker = page.locator('.media-picker-overlay')
    await expect(picker).toBeVisible({ timeout: 60_000 })

    const fileName = `${STAMP}-cover.png`
    await page.locator('.media-picker input[type="file"]').setInputFiles({
      name: fileName,
      mimeType: 'image/png',
      buffer: TEST_PNG,
    })
    await expect(page.locator('.media-picker-alert.is-notice')).toContainText('已上传到媒体库', {
      timeout: 90_000,
    })
    await expect(page.locator('.media-picker-selected')).toBeVisible({ timeout: 30_000 })

    const mediaList = await getJson<{ docs: Array<Record<string, unknown>> }>(
      api,
      `/api/media?where[originalName][equals]=${encodeURIComponent(fileName)}&depth=0&limit=5`,
      '查询上传的测试媒体',
    )
    expect(mediaList.docs.length, '上传的测试媒体应出现在媒体集合中').toBeGreaterThan(0)
    const mediaDoc = mediaList.docs[0]
    created.media.add(String(mediaDoc.id))
    expect(mediaDoc.source).toBe('upload')
    expect(mediaDoc.width).toBe(16)
    const filename = String(mediaDoc.filename ?? '')
    expect(filename.length).toBeGreaterThan(0)

    // 选中并插入当前编辑器（文章封面）
    await page.locator('.media-picker-selected button.is-primary').click()
    await expect(picker).toBeHidden({ timeout: 30_000 })
    await expect(page.locator('.immersive-field input[placeholder="封面图 URL"]')).toHaveValue(
      /\/api\/media\/file\//,
      { timeout: 30_000 },
    )

    // 再次保存草稿：封面落库
    await page.locator('.immersive-topbar__actions button', { hasText: '保存草稿' }).click()
    await expect(page.locator('.immersive-alert.is-success')).toContainText('草稿已保存', {
      timeout: 60_000,
    })
    await expect
      .poll(
        async () => {
          const res = await api.get(`/api/posts/${postId}?draft=true&depth=0`)
          if (!res.ok()) return ''
          const doc = (await res.json()) as Record<string, unknown>
          return String(doc.coverUrl ?? '')
        },
        { timeout: 30_000, message: '草稿保存后 coverUrl 应指向所选媒体文件' },
      )
      .toContain(`/api/media/file/${filename}`)

    // ---- 5) 发布：状态 pill 已发布，publishedAt 自动补齐，封面保留 ----
    await page.locator('.immersive-topbar__actions button', { hasText: '发布' }).click()
    await expect(page.locator('.immersive-status-pill.is-published')).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.locator('.immersive-status-pill.is-published')).toHaveText('已发布')
    const publishedDoc = await getJson<Record<string, unknown>>(
      api,
      `/api/posts/${postId}?depth=0`,
      '读取已发布文章',
    )
    expect(publishedDoc._status).toBe('published')
    expect(publishedDoc.publishedAt, '发布后 publishedAt 应自动填充').toBeTruthy()
    expect(String(publishedDoc.coverUrl ?? '')).toContain(`/api/media/file/${filename}`)

    // ---- 6) AI 供应商保存（Key 留空保持原值，不调用外部服务） ----
    const apiKey = 'sk-e2e-t8-keep-abcd'
    const providerRes = await api.post('/api/ai-providers', {
      data: {
        name: `${STAMP} AI 回归`,
        type: 'openai-compatible',
        baseUrl: 'https://example.invalid/v1',
        model: 'e2e-t8-model',
        capabilities: ['text'],
        enabled: true,
        defaultText: false,
        sortOrder: 50,
        apiKeyInput: apiKey,
      },
    })
    const providerText = await providerRes.text()
    expect(providerRes.status(), `创建测试 AI 供应商失败：${providerText.slice(0, 300)}`).toBe(201)
    const providerDoc = (
      JSON.parse(providerText) as { doc: { id: number | string; apiKeyLast4?: string } }
    ).doc
    expect(providerDoc.apiKeyLast4).toBe('abcd')
    created.aiProviders.add(String(providerDoc.id))

    await page.goto(`/admin/collections/ai-providers/${String(providerDoc.id)}`)
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 120_000 })
    const keyInput = page.locator('#field-apiKeyInput')
    await expect(keyInput).toBeVisible({ timeout: 30_000 })
    await expect(keyInput, 'API Key 输入框永不应回显').toHaveValue('')
    await expect(page.locator('#field-apiKeyLast4')).toHaveValue('abcd')

    const nextName = `${STAMP} AI 回归 改`
    await page.locator('#field-name').fill(nextName)
    await page.locator('#action-save').click()
    await expect(page).toHaveURL(/\/admin\/collections\/ai-providers(\?.*)?$/, { timeout: 60_000 })

    const afterRes = await api.get(`/api/ai-providers/${String(providerDoc.id)}?depth=0`)
    const afterText = await afterRes.text()
    expect(afterRes.ok(), `读取保存后的 AI 供应商失败：${afterText.slice(0, 300)}`).toBeTruthy()
    expect(afterText, '接口响应不应回显明文 API Key').not.toContain(apiKey)
    const afterDoc = JSON.parse(afterText) as Record<string, unknown>
    expect(afterDoc.name).toBe(nextName)
    expect(afterDoc.apiKeyLast4, 'Key 留空保存应保留原掩码').toBe('abcd')
    expect(afterDoc.apiKeyInput).toBe('')
    expect(afterDoc.apiKeyEncrypted, '密文字段不应下发给浏览器').toBeUndefined()
  })
})

test.describe('AC-003/AC-006 复核：Dashboard「缺 alt」待处理深链筛选行（复用登录态）', () => {
  test('缺 alt 深链落地媒体列表，仅展示缺 alt 素材（对照带 alt 素材不可见）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    // 造数据：一条缺 alt + 一条带 alt 的 e2e-t8- 前缀素材（经既有上传端点，不调用外部服务）
    const noAltName = `${STAMP}-noalt.png`
    const withAltName = `${STAMP}-withalt.png`
    const uploadNoAlt = await request.post('/api/media-tools/upload', {
      multipart: {
        file: { name: noAltName, mimeType: 'image/png', buffer: TEST_PNG },
      },
    })
    const uploadNoAltText = await uploadNoAlt.text()
    expect(uploadNoAlt.status(), `上传缺 alt 素材失败：${uploadNoAltText.slice(0, 300)}`).toBe(201)
    const noAltMedia = (
      JSON.parse(uploadNoAltText) as { media: { id: number | string; filename?: string } }
    ).media
    created.media.add(String(noAltMedia.id))

    const uploadWithAlt = await request.post('/api/media-tools/upload', {
      multipart: {
        file: { name: withAltName, mimeType: 'image/png', buffer: TEST_PNG },
        alt: `${STAMP} 有 alt 对照`,
      },
    })
    const uploadWithAltText = await uploadWithAlt.text()
    expect(
      uploadWithAlt.status(),
      `上传带 alt 素材失败：${uploadWithAltText.slice(0, 300)}`,
    ).toBe(201)
    const withAltMedia = (
      JSON.parse(uploadWithAltText) as { media: { id: number | string; filename?: string } }
    ).media
    created.media.add(String(withAltMedia.id))

    const noAltFilename = String(noAltMedia.filename ?? '')
    const withAltFilename = String(withAltMedia.filename ?? '')
    expect(noAltFilename.length, '缺 alt 素材应有 filename').toBeGreaterThan(0)
    expect(withAltFilename.length, '带 alt 素材应有 filename').toBeGreaterThan(0)

    // Dashboard → 待处理「缺 alt」深链
    await page.goto('/admin')
    await expect(page.locator('.dash-view')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.dash-stat[data-stat="posts"] .stat__num')).toBeVisible({
      timeout: 60_000,
    })
    const todoLink = page.locator('.dash-todo [data-todo="media-alt"] a')
    await expect(todoLink).toHaveAttribute(
      'href',
      '/admin/collections/media?where[or][0][alt][equals]=&where[or][1][alt][exists]=false',
    )
    await todoLink.click()
    await page.waitForURL(
      (url) =>
        url.pathname.replace(/\/+$/, '') === '/admin/collections/media' &&
        url.searchParams.has('where[or][0][alt][equals]') &&
        url.searchParams.get('where[or][1][alt][exists]') === 'false',
      { timeout: 120_000 },
    )
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 120_000 })
    const table = page.locator('.collection-list__tables table')
    await expect(table).toBeVisible({ timeout: 120_000 })

    // 筛选结果：缺 alt 素材可见，带 alt 对照素材不出现
    await expect(
      page.locator('.collection-list__tables tbody tr', { hasText: noAltFilename }),
      '缺 alt 深链筛选结果应包含缺 alt 素材',
    ).toBeVisible({ timeout: 30_000 })
    await expect(
      page.locator('.collection-list__tables tbody tr', { hasText: withAltFilename }),
      '缺 alt 深链筛选结果不应包含带 alt 素材',
    ).toHaveCount(0, { timeout: 30_000 })
  })
})
