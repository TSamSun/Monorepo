import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-008（AC-004 离开拦截）：编辑页未保存离开拦截（站内导航锚点点击捕获 + beforeunload + 版本恢复 reload 协调）。
// 覆盖：
// - 作品标准编辑页（beforeDocumentControls 注册 UnsavedLeaveGuard）：
//   clean 状态点击站内导航不弹窗；修改字段后点击侧栏链接弹出中文未保存弹窗（继续编辑 / 保存草稿并离开 / 放弃更改并离开），
//   初始焦点在「继续编辑」；「继续编辑」留在原页且内容保留；「放弃更改并离开」跳转且未保存修改不落库；
//   「保存草稿并离开」复用 Payload 表单校验与保存草稿流程，成功跳转并落库；校验失败（清空必填名称）留在编辑页、
//   展示错误且不落库；保存成功后再次导航不弹窗；
//   锚点排除条件：外部链接 / target=_blank / Ctrl 修饰键 / download / 同页 hash 不拦截；
// - beforeunload 与版本恢复协调：dirty 时 beforeunload 被拦截（事件 defaultPrevented）、clean 不拦截；
//   未保存状态下从版本历史恢复旧版本，恢复成功后 reload 不被 beforeunload 阻断并显示恢复后的内容；
// - 文章编辑页（沉浸写作覆盖层）：修改标题后点击沉浸写作「返回」触发同一守卫弹窗（继续编辑 / 放弃更改不落库 /
//   保存草稿并离开复用沉浸写作既有保存草稿逻辑并跳转文章列表）；
// - 双视口（admin-desktop / admin-laptop）；数据前缀 e2e-t8-，afterAll 经 API 清理 posts/products（版本随父文档删除）。
//
// DOM 约定（实现见 apps/cms/src/components/UnsavedLeaveGuard.tsx / UnsavedLeaveDialog.tsx / leave-guard-bus.ts，README 同步）：
// - 弹窗 `[data-leave-guard][role="dialog"][aria-modal="true"]`（aria-label「有未保存的更改」）：
//   按钮 `[data-leave-action="continue"]`「继续编辑」/ `[data-leave-action="save"]`「保存草稿并离开」/
//   `[data-leave-action="discard"]`「放弃更改并离开」；错误 `[data-leave-error][role="alert"]`；
// - 沉浸写作「返回」为既有 `button.immersive-btn.is-ghost`。

const PREFIX = `e2e-t8-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

type Collection = 'posts' | 'products'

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
  linkUrl: string
  summary: string
}): Promise<string> {
  const res = await api.post('/api/products?draft=true', {
    data: {
      name: input.name,
      slug: input.slug,
      summary: input.summary,
      linkUrl: input.linkUrl,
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
}): Promise<string> {
  const res = await api.post('/api/posts?draft=true', {
    data: {
      title: input.title,
      slug: input.slug,
      excerpt: input.excerpt,
      contentFormat: 'markdown',
      contentMarkdown: input.contentMarkdown,
      _status: 'draft',
    },
  })
  const text = await res.text()
  expect(res.status(), `创建测试文章失败：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: { id: number | string } }).doc
  record('posts', doc.id)
  return String(doc.id)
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
      console.warn(`[leave-guard.spec] 清理 ${item.collection}/${item.id} 失败：HTTP ${res.status()}`)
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

function guardDialog(page: Page) {
  return page.locator('[data-leave-guard][role="dialog"]')
}

async function ensureNavOpen(page: Page) {
  const nav = page.locator('aside.nav')
  await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 120_000 })
  const isOpen = await nav.evaluate((el) => el.classList.contains('nav--nav-open'))
  if (!isOpen) {
    await page.locator('.template-default__nav-toggler-wrapper button.nav-toggler').click()
    await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
  }
}

function navLinkTo(page: Page, slug: 'posts' | 'products') {
  return page.locator(`aside.nav a#nav-${slug}`)
}

async function patchPostDraft(id: string, patch: Record<string, unknown>): Promise<void> {
  const res = await api.patch(`/api/posts/${id}?draft=true`, { data: patch })
  const text = await res.text()
  expect(res.status(), `更新测试文章失败：${text.slice(0, 400)}`).toBe(200)
}

test.describe('作品编辑页：未保存离开拦截（AC-004）', () => {
  test('站内导航弹窗：继续编辑 / 放弃更改并离开 / 保存草稿并离开 / 校验失败留页 / clean 不拦截', async ({
    page,
  }) => {
    test.setTimeout(360_000)
    const slug = `${PREFIX}-product`
    const originalName = `${PREFIX} 作品原名称`
    const productId = await createProductDraft({
      name: originalName,
      slug,
      linkUrl: `https://example.invalid/${slug}`,
      summary: '未保存离开拦截测试作品',
    })

    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(originalName, { timeout: 120_000 })
    await ensureNavOpen(page)
    const postsLink = navLinkTo(page, 'posts')
    await expect(postsLink).toBeVisible()

    // clean：未修改时点击站内导航不弹窗，直接跳转
    await expect(guardDialog(page)).toHaveCount(0)
    await postsLink.click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    await expect(guardDialog(page)).toHaveCount(0)

    // 修改字段（dirty）
    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(originalName, { timeout: 120_000 })
    await ensureNavOpen(page)
    const dirtyName1 = `${PREFIX} 未保存修改一`
    await page.locator('#field-name').fill(dirtyName1)

    // 锚点排除条件：外部 / 新标签 / 修饰键 / download / 同页 hash 不拦截；站内 admin 链接拦截并弹窗
    const probe = await page.evaluate(() => {
      const results: Record<string, boolean> = {}
      const run = (name: string, attrs: Record<string, string>, init: MouseEventInit = {}) => {
        const anchor = document.createElement('a')
        for (const [key, value] of Object.entries(attrs)) anchor.setAttribute(key, value)
        anchor.textContent = 'probe'
        anchor.style.cssText = 'position:fixed;left:-9999px;top:0'
        document.body.appendChild(anchor)
        let tempRan = false
        let preventedAtTemp: boolean | null = null
        const temp = (event: MouseEvent) => {
          tempRan = true
          preventedAtTemp = event.defaultPrevented
          // 兜底阻止探测锚点真实跳转（守卫未拦截的排除条件）
          event.preventDefault()
        }
        window.addEventListener('click', temp, true)
        const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init })
        anchor.dispatchEvent(ev)
        window.removeEventListener('click', temp, true)
        anchor.remove()
        // 被守卫拦截时其在 window capture 调用 stopImmediatePropagation，temp 不会执行
        results[name] = tempRan ? Boolean(preventedAtTemp) : true
      }
      const currentPath = window.location.pathname
      run('external', { href: 'https://example.com/outside' })
      run('newTab', { href: '/admin/collections/posts', target: '_blank' })
      run('modifier', { href: '/admin/collections/posts' }, { ctrlKey: true })
      run('download', { href: '/admin/collections/posts', download: '' })
      run('hash', { href: `${currentPath}#section` })
      run('internal', { href: '/admin/collections/posts' })
      return results
    })
    expect(probe.external, '外部链接不应被拦截').toBe(false)
    expect(probe.newTab, 'target=_blank 不应被拦截').toBe(false)
    expect(probe.modifier, '带修饰键的点击不应被拦截').toBe(false)
    expect(probe.download, '下载链接不应被拦截').toBe(false)
    expect(probe.hash, '同页 hash 不应被拦截').toBe(false)
    expect(probe.internal, '站内 admin 链接在 dirty 时应被拦截').toBe(true)

    const dialog = guardDialog(page)
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog.locator('h2')).toContainText('未保存')
    await expect(dialog.locator('[data-leave-action="continue"]')).toHaveText('继续编辑')
    await expect(dialog.locator('[data-leave-action="save"]')).toHaveText('保存草稿并离开')
    await expect(dialog.locator('[data-leave-action="discard"]')).toHaveText('放弃更改并离开')
    await expect(dialog.locator('[data-leave-action="continue"]')).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`/admin/collections/products/${productId}$`))

    // 继续编辑：关闭弹窗，留在当前页，已填内容保留
    await dialog.locator('[data-leave-action="continue"]').click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`/admin/collections/products/${productId}$`))
    await expect(page.locator('#field-name')).toHaveValue(dirtyName1)

    // 再次点击站内导航 → 放弃更改并离开：跳转列表，未保存修改不落库
    await postsLink.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.locator('[data-leave-action="discard"]').click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    await expect(guardDialog(page)).toHaveCount(0)
    const afterDiscard = await getDoc('products', productId, '?draft=true&depth=0')
    expect(afterDiscard.name, '放弃更改后未保存修改不应落库').toBe(originalName)

    // 再次修改 → 保存草稿并离开：保存成功、跳转列表、新值落库
    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(originalName, { timeout: 120_000 })
    await ensureNavOpen(page)
    const dirtyName2 = `${PREFIX} 保存草稿并离开`
    await page.locator('#field-name').fill(dirtyName2)
    await postsLink.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.locator('[data-leave-action="save"]').click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    const afterSave = await getDoc('products', productId, '?draft=true&depth=0')
    expect(afterSave.name, '保存草稿并离开应落库新值').toBe(dirtyName2)
    expect(afterSave._status).toBe('draft')

    // 保存成功后再次导航（clean）：不弹窗
    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(dirtyName2, { timeout: 120_000 })
    await ensureNavOpen(page)
    await postsLink.click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    await expect(guardDialog(page)).toHaveCount(0)

    // 校验失败分支：清空必填名称 + 保存端点返回 400 字段错误（Payload 草稿保存默认跳过服务端校验，
    // 此处通过路由拦截模拟服务端校验失败）→ 保存草稿并离开失败：留在编辑页、展示错误、不落库
    const saveMatcher = `**/api/products/${productId}?*`
    const failingSave = async (route: Route) => {
      if (route.request().method() !== 'PATCH') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          errors: [
            {
              message: '校验失败',
              data: {
                errors: [{ path: 'name', message: '作品名称不能为空' }],
              },
            },
          ],
        }),
      })
    }
    await page.route(saveMatcher, failingSave)

    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(dirtyName2, { timeout: 120_000 })
    await ensureNavOpen(page)
    await page.locator('#field-name').fill('')
    await postsLink.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.locator('[data-leave-action="save"]').click()
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await expect(dialog.locator('[data-leave-error]')).toBeVisible({ timeout: 30_000 })
    await expect(dialog.locator('[data-leave-error]')).toHaveAttribute('role', 'alert')
    await expect(page).toHaveURL(new RegExp(`/admin/collections/products/${productId}$`))
    await expect(page.locator('.payload-toast-item').first()).toBeVisible({ timeout: 30_000 })
    const afterInvalid = await getDoc('products', productId, '?draft=true&depth=0')
    expect(afterInvalid.name, '校验失败不应落库').toBe(dirtyName2)

    // 继续编辑：关闭弹窗，清空后的内容仍保留在当前页
    await dialog.locator('[data-leave-action="continue"]').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('#field-name')).toHaveValue('')
    await expect(page).toHaveURL(new RegExp(`/admin/collections/products/${productId}$`))
    await page.unroute(saveMatcher, failingSave)
  })

  test('beforeunload 守卫与版本恢复 reload 协调（dirty 恢复不被阻断）', async ({ page }) => {
    test.setTimeout(300_000)
    const slug = `${PREFIX}-restore`
    const nameV1 = `${PREFIX} 恢复版本一`
    const nameV2 = `${PREFIX} 恢复版本二`
    const productId = await createProductDraft({
      name: nameV1,
      slug,
      linkUrl: `https://example.invalid/${slug}`,
      summary: '恢复协调 V1',
    })
    await patchProductDraft(productId, { name: nameV2, summary: '恢复协调 V2' })

    await page.goto(`/admin/collections/products/${productId}`)
    await expect(page.locator('#field-name')).toHaveValue(nameV2, { timeout: 120_000 })

    const beforeUnloadPrevented = () =>
      page.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(event)
        return event.defaultPrevented
      })

    // clean：不拦截 beforeunload
    expect(await beforeUnloadPrevented(), 'clean 表单不应拦截 beforeunload').toBe(false)

    // dirty：beforeunload handler 生效（原生确认弹窗由浏览器展示，此处断言事件被 preventDefault）
    const dirtyName = `${PREFIX} 恢复前未保存更改`
    await page.locator('#field-name').fill(dirtyName)
    await expect.poll(beforeUnloadPrevented, { timeout: 15_000 }).toBe(true)

    // 未保存状态下恢复最旧版本：恢复成功 reload 不被 beforeunload 阻断，编辑页显示恢复后的内容
    const entry = page.locator('[data-vh-entry="doc-controls"]:visible')
    await expect(entry).toHaveCount(1, { timeout: 60_000 })
    await entry.click()
    const drawer = page.locator('.vh-overlay--drawer[role="dialog"][aria-label="版本历史"]')
    await expect(drawer).toBeVisible({ timeout: 60_000 })
    await expect(drawer.locator('.vh-list .vh-item').first()).toBeVisible({ timeout: 60_000 })
    const oldestItem = drawer.locator('.vh-list .vh-item').last()
    await oldestItem.locator('[data-vh-action="restore"]').click()
    const confirm = page.locator('.vh-overlay--confirm[role="dialog"][aria-label="确认恢复版本"]')
    await expect(confirm).toBeVisible({ timeout: 30_000 })
    await confirm.locator('[data-vh-confirm-ok]').click()
    await expect(page.locator('#field-name')).toHaveValue(nameV1, { timeout: 120_000 })
    await expect(page.locator('.vh-toast[role="status"]')).toContainText('已恢复', {
      timeout: 30_000,
    })
    const restored = await getDoc('products', productId, '?draft=true&depth=0')
    expect(restored.name).toBe(nameV1)
  })
})

test.describe('文章编辑页（沉浸写作）：未保存离开拦截（AC-004）', () => {
  test('返回触发弹窗：继续编辑 / 放弃更改不落库 / 保存草稿并离开复用既有保存逻辑', async ({
    page,
  }) => {
    test.setTimeout(360_000)
    const slug = `${PREFIX}-post`
    const originalTitle = `${PREFIX} 文章原标题`
    const postId = await createPostDraft({
      title: originalTitle,
      slug,
      excerpt: '原摘要',
      contentMarkdown: `# ${originalTitle}\n\n正文内容`,
    })
    // 确保存在第二版本以便后续验证（不影响本用例离开拦截断言）
    await patchPostDraft(postId, { excerpt: '第二版摘要' })

    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    const titleInput = page.locator('.immersive-title-input')
    await expect(titleInput).toHaveValue(originalTitle, { timeout: 60_000 })
    const backButton = page.locator('.immersive-btn.is-ghost')
    await expect(backButton).toContainText('返回')
    const dialog = guardDialog(page)

    // 修改标题（dirty，自动保存前）→ 点击返回 → 弹窗
    const dirtyTitle1 = `${PREFIX} 沉浸未保存一`
    await titleInput.fill(dirtyTitle1)
    await backButton.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await expect(dialog.locator('[data-leave-action="continue"]')).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`/admin/collections/posts/${postId}$`))

    // 继续编辑：留在原页，内容保留
    await dialog.locator('[data-leave-action="continue"]').click()
    await expect(dialog).toHaveCount(0)
    await expect(titleInput).toHaveValue(dirtyTitle1)

    // 再次修改（重置自动保存计时）→ 返回 → 放弃更改并离开：跳转文章列表，未保存修改不落库
    const dirtyTitle2 = `${PREFIX} 沉浸未保存二`
    await titleInput.fill(dirtyTitle2)
    await backButton.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.locator('[data-leave-action="discard"]').click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    await expect(guardDialog(page)).toHaveCount(0)
    const afterDiscard = await getDoc('posts', postId, '?draft=true&depth=0')
    expect(afterDiscard.title, '放弃更改后未保存修改不应落库').toBe(originalTitle)

    // 再次打开编辑页：修改标题 → 返回 → 保存草稿并离开：复用既有保存逻辑，落库并跳转列表
    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(titleInput).toHaveValue(originalTitle, { timeout: 60_000 })
    const dirtyTitle3 = `${PREFIX} 沉浸保存并离开`
    await titleInput.fill(dirtyTitle3)
    await backButton.click()
    await expect(dialog).toBeVisible({ timeout: 10_000 })
    await dialog.locator('[data-leave-action="save"]').click()
    await expect(page).toHaveURL(/\/admin\/collections\/posts(\?.*)?$/, { timeout: 60_000 })
    const afterSave = await getDoc('posts', postId, '?draft=true&depth=0')
    expect(afterSave.title, '保存草稿并离开应落库新标题').toBe(dirtyTitle3)
    expect(afterSave._status).toBe('draft')
  })
})
