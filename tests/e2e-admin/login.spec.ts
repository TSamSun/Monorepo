import { expect, test } from '@playwright/test'

// FEAT-003 T-001（AC-010 基建部分）：后台登录冒烟。
// 覆盖：未登录访问 /admin 重定向登录页；真实登录表单登录成功进入 /admin；
// admin-setup 保存的 storageState 可在用例项目复用。
// 测试管理员仅存在于 tests/.output/pgdata 测试库（非真实凭据）。
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2eTest123456!'

test.describe('未登录访问（清空 storageState）', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('未登录访问 /admin 重定向到 /admin/login 并显示登录表单', async ({ page }) => {
    const response = await page.goto('/admin')
    // 服务端重定向到登录页（可能带 ?redirect=...），最终渲染登录表单
    expect(response?.status() ?? 200).toBeLessThan(400)
    await expect(page).toHaveURL(/\/admin\/login(\?.*)?$/, { timeout: 60_000 })
    const form = page.locator('form.login__form')
    await expect(form).toBeVisible()
    await expect(form.locator('input[name="email"]')).toBeVisible()
    await expect(form.locator('input[name="password"]')).toBeVisible()
    await expect(form.locator('button[type="submit"]')).toBeVisible()
    // 未登录不应渲染后台模板
    await expect(page.locator('.template-default')).toHaveCount(0)
  })

  test('登录表单提交正确凭据后进入 /admin 后台', async ({ page }) => {
    await page.goto('/admin/login')
    const form = page.locator('form.login__form')
    await expect(form).toBeVisible({ timeout: 60_000 })
    await form.locator('input[name="email"]').fill(ADMIN_EMAIL)
    await form.locator('input[name="password"]').fill(ADMIN_PASSWORD)
    await form.locator('button[type="submit"]').click()

    await expect(page).toHaveURL((url) => url.pathname.replace(/\/+$/, '') === '/admin', {
      timeout: 120_000,
    })
    // 进入后台模板（侧边导航容器）而非停留在登录页
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('form.login__form')).toHaveCount(0)
  })
})

test.describe('复用 admin-setup 保存的 storageState', () => {
  test('已登录态直接访问 /admin 不再跳转登录页', async ({ page, request }) => {
    const response = await page.goto('/admin')
    expect(response?.status() ?? 200).toBeLessThan(400)
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/+$/, '') === '/admin')
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('form.login__form')).toHaveCount(0)

    // 会话 cookie 对同一 context 的 API 请求同样有效
    const me = await request.get('/api/users/me')
    expect(me.status()).toBe(200)
    const body = (await me.json()) as { user?: { email?: string } }
    expect(body.user?.email).toBe(ADMIN_EMAIL)
  })
})
