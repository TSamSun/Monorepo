import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-003 T-006（AC-005）：文章/产品编辑页分区与操作区。
// FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合改为「作品」口径——tabs「作品信息 / 发布 / SEO」、
// 字段标签「作品名称 / 作品链接 / 排序 / 作品截图」、linkUrl 必填 + http/https 协议校验（负面用例）、sortOrder 数字；
// 所有建 products 数据补 linkUrl（必填后无 linkUrl 会被 400 拒绝）。
// 覆盖：
// - 作品新建/编辑页（标准编辑表单）：tabs「作品信息 / 发布 / SEO」存在且可切换；字段标签为「作品」口径；
//   填必填（名称 + slug + 合法作品链接 + 排序）→ 保存草稿成功 → 发布成功（状态 Draft→Published）且 publishedAt 首次发布自动填充；
// - 校验错误：缺必填提交 → 行内错误 + tab 错误计数（集中提示）+ toast，且已填内容不丢失；
//   非法 slug / 非法 linkUrl（空、ftp://、javascript:、无协议、https:// 无主机）→ 行内错误提示（validate 文案）且内容保留；
//   API 层 linkUrl 必填/http(s) 校验与 sortOrder 数字边界；
// - 文章编辑页：tabs「内容 / 发布 / SEO」存在于页面 DOM（沉浸写作自动覆盖底层表单，仅可断言挂载），
//   publishedAt 位于「发布」tab，admin.preview 预览入口链接含令牌（#preview-button）；
// - 沉浸写作回归：文章新建/编辑自动进入沉浸写作，输入标题/元数据/正文 → 保存草稿 → 发布 → 再次编辑保存成功；
// - 草稿预览：preview-token 未登录 401；登录后签发 token 与 previewUrl；/api/preview?token= 可读取草稿；无效 token 403。
// 测试数据前缀 e2e-edit-<stamp>，afterAll 按前缀经 API 彻底清理（含草稿/已发布版本）。

const STAMP = `e2e-edit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

const SLUG_ERROR = 'slug 只能包含小写字母、数字和连字符'
// FEAT-006 T-001（AC-001）：作品链接必填 + 仅 http/https 合法 URL 的中文错误文案（details §2.2 + 原型 §6.2）
const LINK_URL_REQUIRED = '作品链接为必填：前台「访问作品」按钮直接使用该地址。'
const LINK_URL_ERROR = '作品链接需以 http:// 或 https:// 开头，且为合法 URL（不允许 ftp、javascript 等协议）'

type CreatedRecord = { collection: 'posts' | 'products'; id: number | string }

const created: CreatedRecord[] = []

function record(collection: 'posts' | 'products', id: number | string) {
  if (!created.some((item) => item.collection === collection && String(item.id) === String(id))) {
    created.push({ collection, id })
  }
}

async function postCreate(api: APIRequestContext, input: { title: string; slug: string }) {
  const res = await api.post('/api/posts?draft=true', {
    data: {
      title: input.title,
      slug: input.slug,
      contentFormat: 'markdown',
      contentMarkdown: `# ${input.title}\n\n${STAMP} body`,
      _status: 'draft',
    },
  })
  const text = await res.text()
  expect(res.status(), `创建测试文章失败：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  record('posts', doc.id)
  return doc.id
}

async function deleteByPrefix(api: APIRequestContext, collection: 'posts' | 'products') {
  const res = await api.get(
    `/api/${collection}?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&depth=0&limit=100`,
  )
  if (!res.ok()) {
    console.warn(`[edit.spec] 按前缀查询 ${collection} 失败：HTTP ${res.status()}`)
    return
  }
  const body = (await res.json()) as { docs?: Array<{ id: number | string }> }
  for (const doc of body.docs ?? []) {
    record(collection, doc.id)
  }
}

async function cleanup(api: APIRequestContext) {
  for (const collection of ['posts', 'products'] as const) {
    await deleteByPrefix(api, collection)
  }
  while (created.length > 0) {
    const item = created.pop()
    if (!item) continue
    const res = await api.delete(`/api/${item.collection}/${item.id}?draft=true`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[edit.spec] 清理 ${item.collection}/${item.id} 失败：HTTP ${res.status()}`)
    }
  }
}

function parseIdFromUrl(page: Page, collection: 'posts' | 'products'): string {
  const match = new URL(page.url()).pathname.match(
    new RegExp(`/admin/collections/${collection}/(\\d+)`),
  )
  expect(match, `URL 应指向 ${collection} 编辑页，实际 ${page.url()}`).not.toBeNull()
  return (match as RegExpMatchArray)[1]
}

async function openProductCreate(page: Page) {
  await page.goto('/admin/collections/products/create')
  await expect(page.locator('.doc-header')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.tabs-field__tab-button').first()).toBeVisible({ timeout: 60_000 })
}

/**
 * 字段标签定位：Payload 3 中输入框自身 id 为 `#field-<name>`，标签为 `label.field-label[for="field-<name>"]`
 * （必填带 `*`、localized 带 `— 简体中文`，断言用 toContainText）。
 */
function fieldLabel(page: Page, name: string) {
  return page.locator(`label.field-label[for="field-${name}"]`)
}

/** 字段行内错误定位：`.field-error` 与输入框同处父级 `.field-type__wrap` 内（xpath `..`）。 */
function fieldError(page: Page, name: string) {
  return page.locator(`#field-${name}`).locator('xpath=..').locator('.field-error')
}

async function getDoc(
  api: APIRequestContext,
  collection: 'posts' | 'products',
  id: number | string,
  query = '',
): Promise<Record<string, unknown>> {
  const res = await api.get(`/api/${collection}/${id}${query}`)
  const text = await res.text()
  expect(res.ok(), `GET /api/${collection}/${id}${query} 失败：HTTP ${res.status()} ${text.slice(0, 300)}`).toBeTruthy()
  return JSON.parse(text) as Record<string, unknown>
}

test.afterAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  try {
    await cleanup(api)
  } finally {
    await api.dispose()
  }
})

test.describe('作品编辑页：分区 tabs 与操作区（AC-005 / FEAT-006 AC-001）', () => {
  test('tabs「作品信息 / 发布 / SEO」可切换且字段标签为「作品」口径；保存草稿 → 发布成功且 publishedAt 自动填充', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    await openProductCreate(page)

    // tabs 三分区与顺序（T-006 重组：原「产品信息 / SEO」+ 新增「发布」；FEAT-006 T-001 改「作品信息」）
    const tabButtons = page.locator('.tabs-field__tab-button')
    await expect(tabButtons).toHaveText(['作品信息', '发布', 'SEO'])
    await expect(page.locator('.tabs-field__tab-button--active')).toHaveText('作品信息')
    await expect(page.locator('#field-name')).toBeVisible()

    // FEAT-006 T-001（AC-001）：字段标签「作品名称 / 作品链接 / 排序 / 作品截图」（详情标签等旧字段保留）
    await expect(fieldLabel(page, 'name')).toContainText('作品名称')
    await expect(fieldLabel(page, 'linkUrl')).toContainText('作品链接')
    await expect(fieldLabel(page, 'sortOrder')).toHaveText('排序')
    await expect(page.locator('#field-screenshots .field-label')).toContainText('作品截图')

    // 切到「发布」tab：publishedAt 在此，带「首次发布自动填充」说明
    await page.locator('.tabs-field__tab-button', { hasText: '发布' }).click()
    await expect(page.locator('.tabs-field__tab-button--active')).toHaveText('发布')
    await expect(page.locator('#field-publishedAt')).toBeVisible()
    await expect(
      page.locator('.field-description', { hasText: '首次发布自动填充' }),
    ).toBeVisible()

    // 切到「SEO」tab：SEO 字段保持不动
    await page.locator('.tabs-field__tab-button', { hasText: 'SEO' }).click()
    await expect(page.locator('.tabs-field__tab-button--active')).toHaveText('SEO')
    await expect(page.locator('#field-seo__metaTitle')).toBeVisible()
    await expect(page.locator('#field-seo__metaDescription')).toBeVisible()

    // 切回「作品信息」并填写必填（名称 + 合法 slug + 合法作品链接）与排序（数字）
    await page.locator('.tabs-field__tab-button', { hasText: '作品信息' }).click()
    const name = `${STAMP} 作品编辑测试`
    const slug = `${STAMP}-product`
    const linkUrl = `https://example.invalid/${slug}`
    await page.locator('#field-name').fill(name)
    await page.locator('#field-slug').fill(slug)
    await page.locator('#field-linkUrl').fill(linkUrl)
    await page.locator('#field-sortOrder').fill('10')

    // 操作区：保存草稿按钮可用 → 保存成功并进入编辑页
    const saveDraft = page.locator('#action-save-draft')
    await expect(saveDraft).toBeVisible()
    await expect(saveDraft).toBeEnabled()
    await expect(page.locator('#action-save')).toBeVisible()
    await saveDraft.click()
    await expect(page).toHaveURL(/\/admin\/collections\/products\/\d+/, { timeout: 60_000 })
    const productId = parseIdFromUrl(page, 'products')
    record('products', productId)
    await expect(page.locator('.status__value')).toHaveText('Draft', { timeout: 60_000 })

    const draftDoc = await getDoc(request, 'products', productId, '?draft=true&depth=0')
    expect(draftDoc._status).toBe('draft')
    expect(draftDoc.name).toBe(name)
    expect(draftDoc.slug).toBe(slug)
    expect(draftDoc.linkUrl, '作品链接应入库').toBe(linkUrl)
    expect(draftDoc.sortOrder, '排序应按数字入库').toBe(10)
    expect(draftDoc.publishedAt ?? null).toBeNull()

    // 发布：状态变为 Published，publishedAt 由 beforeChange 自动补齐
    await page.locator('#action-save').click()
    await expect(page.locator('.status__value')).toHaveText('Published', { timeout: 60_000 })
    await expect(page.locator('.payload-toast-item').first()).toBeVisible({ timeout: 30_000 })

    const publishedDoc = await getDoc(request, 'products', productId, '?depth=0')
    expect(publishedDoc._status).toBe('published')
    expect(publishedDoc.publishedAt, '发布后 publishedAt 应自动填充').toBeTruthy()
    expect(new Date(String(publishedDoc.publishedAt)).getTime()).not.toBeNaN()
    expect(publishedDoc.linkUrl, '发布后作品链接保留').toBe(linkUrl)
  })

  test('缺必填与非法 slug / 非法作品链接提交：行内错误与 tab 错误计数可见，已填内容不丢失（负面）', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)
    await openProductCreate(page)

    // 直接发布空表单 → 校验失败：行内错误（名称 + slug + 作品链接 3 条）+ 错误 toast + 作品信息 tab 错误计数
    await page.locator('#action-save').click()
    await expect(page).toHaveURL(/\/admin\/collections\/products\/create/)
    const fieldErrors = page.locator('.field-error')
    await expect(fieldErrors).toHaveCount(3, { timeout: 60_000 })
    for (const text of await fieldErrors.allTextContents()) {
      expect(text.trim().length, '行内错误提示不应为空').toBeGreaterThan(0)
    }
    await expect(fieldError(page, 'linkUrl')).toContainText(LINK_URL_REQUIRED)
    await expect(page.locator('.payload-toast-item').first()).toBeVisible({ timeout: 30_000 })
    const groupTab = page.locator('.tabs-field__tab-button', { hasText: '作品信息' })
    await expect(groupTab).toHaveClass(/tabs-field__tab-button--has-error/, { timeout: 30_000 })
    await expect(groupTab.locator('.error-pill')).toBeVisible()

    // 只填名称后再次发布（slug 与作品链接仍缺）：校验仍失败，名称已填内容保留；
    // Payload 默认机制下服务端错误在下次成功保存/刷新前会保留，因此仅断言 slug 错误可见、tab 仍标记错误。
    const name = `${STAMP} 校验保留`
    await page.locator('#field-name').fill(name)
    await page.locator('#action-save').click()
    await expect(page).toHaveURL(/\/admin\/collections\/products\/create/)
    await expect(page.locator('#field-name')).toHaveValue(name)
    await expect(page.locator('.field-error', { hasText: SLUG_ERROR })).toBeVisible({
      timeout: 60_000,
    })
    await expect(groupTab).toHaveClass(/tabs-field__tab-button--has-error/)

    // 非法 slug → 行内错误显示 validate 文案，名称与 slug 输入内容保留
    await page.locator('#field-slug').fill('Bad Slug!')
    await page.locator('#action-save').click()
    await expect(page).toHaveURL(/\/admin\/collections\/products\/create/)
    await expect(page.locator('.field-error', { hasText: SLUG_ERROR })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.locator('#field-name')).toHaveValue(name)
    await expect(page.locator('#field-slug')).toHaveValue('Bad Slug!')

    // 非法作品链接负面用例：空已由必填拦截；ftp:// / javascript: / 无协议 / https:// 无主机 均被拒绝（同一中文协议文案）
    const linkUrlError = fieldError(page, 'linkUrl')
    for (const badLink of ['ftp://example.invalid/x', 'javascript:alert(1)', 'navalism.aicoglab.com', 'https://']) {
      await page.locator('#field-linkUrl').fill(badLink)
      await page.locator('#action-save').click()
      await expect(page).toHaveURL(/\/admin\/collections\/products\/create/)
      await expect(linkUrlError, `作品链接「${badLink}」应被校验拒绝`).toContainText(LINK_URL_ERROR, {
        timeout: 60_000,
      })
      await expect(page.locator('#field-linkUrl')).toHaveValue(badLink, {
        timeout: 30_000,
      })
    }

    // 修正 slug 与作品链接后保存草稿成功：验证校验错误不阻塞恢复保存且已填内容确实入库
    const fixedSlug = `${STAMP}-recovered`
    const fixedLink = `https://example.invalid/${fixedSlug}`
    await page.locator('#field-slug').fill(fixedSlug)
    await page.locator('#field-linkUrl').fill(fixedLink)
    await page.locator('#action-save-draft').click()
    await expect(page).toHaveURL(/\/admin\/collections\/products\/\d+/, { timeout: 60_000 })
    const productId = parseIdFromUrl(page, 'products')
    record('products', productId)
    await expect(page.locator('.status__value')).toHaveText('Draft', { timeout: 60_000 })
    const savedDoc = await getDoc(request, 'products', productId, '?draft=true&depth=0')
    expect(savedDoc.name).toBe(name)
    expect(savedDoc.slug).toBe(fixedSlug)
    expect(savedDoc.linkUrl).toBe(fixedLink)
    expect(savedDoc._status).toBe('draft')
  })

  test('API 校验：linkUrl 必填且仅接受 http/https 合法 URL；sortOrder 数字边界（负面 + 正向）', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const slugBase = `${STAMP}-api`
    // 说明（实现期核实 Payload 3.93）：`?draft=true` 草稿保存默认跳过服务端校验（`versions.drafts.validate` 未开启，
    // 方案要求 versions/drafts 不改），因此服务端校验以非草稿保存（`_status: 'published'`）验证；
    // 后台 UI 另有客户端校验（见前两条用例）。草稿/发布流程仍需携带 linkUrl 才能通过发布校验。
    const postProduct = async (data: Record<string, unknown>, slug: string) => {
      const res = await request.post('/api/products', {
        data: {
          name: `${STAMP} API 作品`,
          slug,
          summary: `${STAMP} 摘要`,
          _status: 'published',
          ...data,
        },
      })
      const text = await res.text()
      if (res.status() === 201) {
        const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
        record('products', doc.id)
      }
      return { status: res.status(), text }
    }

    // 缺 linkUrl → 400 且错误信息含「作品链接」必填文案
    const missing = await postProduct({}, `${slugBase}-missing`)
    expect(missing.status, `缺 linkUrl 应 400：${missing.text.slice(0, 300)}`).toBe(400)
    expect(missing.text).toContain(LINK_URL_REQUIRED)

    // 非 http/https / 无协议 / 无主机 / javascript: → 400 且错误信息含协议文案
    for (const [index, badLink] of [
      'ftp://example.invalid/x',
      'javascript:alert(1)',
      'navalism.aicoglab.com',
      'https://',
    ].entries()) {
      const bad = await postProduct(
        { linkUrl: badLink },
        `${slugBase}-bad-${index}`,
      )
      expect(bad.status, `非法 linkUrl「${badLink}」应 400：${bad.text.slice(0, 300)}`).toBe(400)
      expect(bad.text).toContain(LINK_URL_ERROR)
    }

    // sortOrder 数字字段语义（实现期核实 Payload 3.93）：number 字段在 beforeValidate 对字符串做 parseFloat，
    // 非数字字符串（如 'abc'）变 NaN → 按空值处理（不产生 400）；后台 UI 为 `input[type=number]`（不接受字母）。
    // 这里断言边界值 0 可保存为数字（值小者优先），数值未被误判为空。
    const zeroSortSlug = `${slugBase}-sort-zero`
    const zeroSort = await postProduct(
      { linkUrl: `https://example.invalid/${zeroSortSlug}`, sortOrder: 0 },
      zeroSortSlug,
    )
    expect(zeroSort.status, `sortOrder=0 应可保存：${zeroSort.text.slice(0, 300)}`).toBe(201)
    expect(
      (JSON.parse(zeroSort.text) as { doc: Record<string, unknown> }).doc.sortOrder,
      'sortOrder=0 应保存为数字 0（不被当作空值）',
    ).toBe(0)

    // 正向：http://localhost 允许（本地开发可用）；sortOrder 数字入库；旧字段 downloadUrl 仍可保存
    const ok = await postProduct(
      {
        linkUrl: 'http://localhost:3000/work',
        sortOrder: 20,
        downloadUrl: 'https://example.invalid/legacy-download',
      },
      `${slugBase}-ok`,
    )
    expect(ok.status, `合法 linkUrl 应 201：${ok.text.slice(0, 300)}`).toBe(201)
    const okDoc = (JSON.parse(ok.text) as { doc: Record<string, unknown> }).doc
    expect(okDoc.linkUrl).toBe('http://localhost:3000/work')
    expect(okDoc.sortOrder).toBe(20)
    expect(okDoc.downloadUrl).toBe('https://example.invalid/legacy-download')
  })
})

test.describe('文章编辑页：分区、预览入口与沉浸写作回归（AC-005）', () => {
  test('tabs「内容 / 发布 / SEO」与 publishedAt 归属，admin.preview 预览链接含令牌', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)
    const title = `${STAMP} 文章分区`
    const slug = `${STAMP}-post-tabs`
    const id = await postCreate(request, { title, slug })

    await page.goto(`/admin/collections/posts/${id}`)
    // 文章编辑页既有行为：自动进入沉浸写作覆盖层（底层标准表单被隐藏但保持挂载）
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('body')).toHaveClass(/immersive-writing-open/)

    const tabButtons = page.locator('.tabs-field__tab-button')
    await expect(tabButtons).toHaveCount(3, { timeout: 60_000 })
    await expect(tabButtons).toHaveText(['内容', '发布', 'SEO'])

    // 通过 DOM 触发「发布」tab 切换（底层表单被沉浸写作 display:none 隐藏，不能直接点击）
    await page
      .locator('.tabs-field__tab-button', { hasText: '发布' })
      .evaluate((el) => (el as HTMLElement).click())
    await expect(page.locator('.tabs-field__tab-button--active')).toHaveText('发布')
    await expect(page.locator('#field-publishedAt')).toBeAttached()
    await expect(
      page.locator('.field-description', { hasText: '首次发布自动填充' }),
    ).toBeAttached()

    // 操作区预览入口（admin.preview）：草稿预览链接带一次性令牌
    const previewLink = page.locator('#preview-button')
    await expect(previewLink).toBeAttached({ timeout: 60_000 })
    const href = await previewLink.getAttribute('href')
    expect(href, '预览链接应指向前台草稿预览并携带 token').toContain(
      `/blog/preview/${encodeURIComponent(slug)}?token=`,
    )
  })

  test('沉浸写作自动打开、保存草稿、发布、再次编辑保存；草稿预览令牌签发与读取', async ({
    page,
    request,
    playwright,
  }) => {
    test.setTimeout(300_000)
    const title = `${STAMP} 沉浸回归`
    const slug = `${STAMP}-immersive`
    const markdown = `# ${title}\n\n这是沉浸写作回归正文（${STAMP}）。`

    // 新建文章页自动进入沉浸写作
    await page.goto('/admin/collections/posts/create')
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('body')).toHaveClass(/immersive-writing-open/)
    await expect(page.locator('.immersive-title-input')).toBeVisible({ timeout: 60_000 })

    // 填标题 + 元数据抽屉内 slug
    await page.locator('.immersive-title-input').fill(title)
    await page.locator('.immersive-btn.is-drawer-toggle').click()
    await expect(page.locator('.immersive-drawer.is-open')).toBeVisible()
    await page.locator('#immersive-meta-slug').fill(slug)
    await page.locator('#immersive-meta-slug').blur()
    await expect(page.locator('#immersive-meta-slug')).toHaveValue(slug)

    // 切换 Markdown 正文并输入（Milkdown 编辑器）
    await page.locator('select[aria-label="正文格式"]').selectOption('markdown')
    const markdownEditor = page.locator('.immersive-milkdown-root .ProseMirror')
    await expect(markdownEditor).toBeVisible({ timeout: 90_000 })
    await markdownEditor.click()
    await page.keyboard.type(markdown)
    await expect
      .poll(async () => (await page.locator('.immersive-word-count').textContent()) ?? '', {
        timeout: 30_000,
      })
      .not.toMatch(/^0 字/)

    // 保存草稿：URL 切到编辑页且服务端草稿可读
    await page.locator('.immersive-topbar__actions button', { hasText: '保存草稿' }).click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts\/\d+/, { timeout: 60_000 })
    const postId = parseIdFromUrl(page, 'posts')
    record('posts', postId)
    await expect(page.locator('.immersive-alert.is-success')).toContainText('草稿已保存', {
      timeout: 60_000,
    })

    const draftDoc = await getDoc(request, 'posts', postId, '?draft=true&depth=0')
    expect(draftDoc.title).toBe(title)
    expect(draftDoc.slug).toBe(slug)
    expect(draftDoc.contentFormat).toBe('markdown')
    expect(String(draftDoc.contentMarkdown ?? '')).toContain('沉浸写作回归正文')

    // 沉浸写作内发布：状态 pill 变为已发布，publishedAt 自动补齐
    await page.locator('.immersive-topbar__actions button', { hasText: '发布' }).click()
    await expect(page.locator('.immersive-status-pill.is-published')).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.locator('.immersive-status-pill.is-published')).toHaveText('已发布')
    const publishedDoc = await getDoc(request, 'posts', postId, '?depth=0')
    expect(publishedDoc._status).toBe('published')
    expect(publishedDoc.publishedAt, '发布后 publishedAt 应自动填充').toBeTruthy()

    // 再次进入文章编辑页：自动进入沉浸写作，编辑标题并保存草稿
    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    const titleInput = page.locator('.immersive-title-input')
    await expect(titleInput).toHaveValue(title, { timeout: 60_000 })
    const nextTitle = `${title} 改`
    await titleInput.fill(nextTitle)
    await page.locator('.immersive-topbar__actions button', { hasText: '保存草稿' }).click()
    await expect(page.locator('.immersive-alert.is-success')).toContainText('草稿已保存', {
      timeout: 60_000,
    })
    const updatedDraft = await getDoc(request, 'posts', postId, '?draft=true&depth=0')
    expect(updatedDraft.title).toBe(nextTitle)

    // 草稿预览：未登录 401；已登录签发 token 与 previewUrl；/api/preview 可读取；无效 token 403
    const anonymous = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const unauth = await anonymous.get(`/api/preview-token?slug=${encodeURIComponent(slug)}`)
      expect(unauth.status(), '未登录请求预览令牌应 401').toBe(401)
    } finally {
      await anonymous.dispose()
    }

    const tokenRes = await request.get(`/api/preview-token?slug=${encodeURIComponent(slug)}`)
    const tokenText = await tokenRes.text()
    expect(tokenRes.status(), `签发预览令牌失败：${tokenText.slice(0, 300)}`).toBe(200)
    const tokenBody = JSON.parse(tokenText) as { token?: string; previewUrl?: string }
    expect(tokenBody.token).toBeTruthy()
    expect(tokenBody.previewUrl).toContain(`/blog/preview/${encodeURIComponent(slug)}?token=`)

    const previewRes = await request.get(
      `/api/preview?token=${encodeURIComponent(String(tokenBody.token))}`,
    )
    const previewText = await previewRes.text()
    expect(previewRes.status(), `读取草稿预览失败：${previewText.slice(0, 300)}`).toBe(200)
    const previewBody = JSON.parse(previewText) as { post?: { id: number | string; slug?: string } }
    expect(String(previewBody.post?.id)).toBe(String(postId))
    expect(previewBody.post?.slug).toBe(slug)

    const invalidRes = await request.get('/api/preview?token=invalid.token')
    expect(invalidRes.status(), '无效预览令牌应 403').toBe(403)
  })
})
