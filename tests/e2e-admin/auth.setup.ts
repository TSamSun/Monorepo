import { expect, request as apiRequest, test as setup } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

// FEAT-003 T-001 后台 E2E setup 项目：种子测试管理员 + 真实 UI 登录 + 保存 storageState。
// 账号仅存在于 tests/.output/pgdata 测试库（不是真实凭据），可通过环境变量覆盖。
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2eTest123456!'
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
// A-1 验证结论（T-001 实测）：Payload 3.93 首个管理员 REST 路径为 POST /api/users/first-register
//（`/api/users/create-first-user` 返回 404；`@payloadcms/next` CreateFirstUser 表单 action 同为此路径）。
const FIRST_REGISTER_PATH = '/api/users/first-register'
const LOGIN_PATH = '/api/users/login'

setup('种子管理员并保存登录态 storageState', async ({ page }) => {
  // 使用独立 APIRequestContext 种子，避免把注册返回的 Set-Cookie 带进浏览器上下文
  //（否则浏览器已登录，/admin/login 会直接重定向到 /admin，无法验证登录表单）。
  const api = await apiRequest.newContext({ baseURL: BASE_URL })
  try {
    const register = await api.post(FIRST_REGISTER_PATH, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      timeout: 120_000,
    })

    if (register.status() !== 200) {
      // 重复运行（持久化数据目录已有该用户）或注册端点不可用：用同一凭据登录验证账号可用。
      const login = await api.post(LOGIN_PATH, {
        data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      })
      if (login.status() !== 200) {
        const registerBody = (await register.text()).slice(0, 300)
        const loginBody = (await login.text()).slice(0, 300)
        throw new Error(
          `[admin-e2e] 无法准备测试管理员 ${ADMIN_EMAIL}：POST ${FIRST_REGISTER_PATH} -> HTTP ${register.status()} ${registerBody}；POST ${LOGIN_PATH} -> HTTP ${login.status()} ${loginBody}`,
        )
      }
    }
  } finally {
    await api.dispose()
  }

  // 真实 UI 登录：验证登录表单可用，并生成浏览器会话 cookie（payload-token）。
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

  // 保存 storageState 供 admin-desktop / admin-laptop 用例项目复用。
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true })
  await page.context().storageState({ path: AUTH_FILE })
  console.log(`[admin-e2e] 管理员 ${ADMIN_EMAIL} 已登录，登录态写入 ${AUTH_FILE}`)
})
