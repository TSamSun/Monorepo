import { expect, test, type Page } from '@playwright/test'

// FEAT-003 T-003（AC-002）：导航分组与品牌。
// 覆盖：侧边栏 5 分组标题与顺序（概览/内容/素材/配置/系统）；各分组内实体中文名与归属；
// 「概览 → 仪表盘」入口与当前页标识；从后台首页经侧边导航 1 击直达任一功能（≤2 击）；
// 登录页品牌标识（CSS 渐变方块 + AICOGLAB，无外部图片）与后台顶栏品牌图标。

const NAV_GROUP_LABELS = ['概览', '内容', '素材', '配置', '系统']

const GROUP_ENTITIES: Array<{ group: string; entities: string[] }> = [
  { group: '内容', entities: ['文章', '产品'] },
  { group: '素材', entities: ['媒体库'] },
  { group: '配置', entities: ['AI 供应商', '图库供应商', '站点设置'] },
  { group: '系统', entities: ['用户管理'] },
]

const NAV_TARGETS: Array<{ group: string; name: string; path: string; ready: string }> = [
  { group: '内容', name: '文章', path: '/admin/collections/posts', ready: '.list-header' },
  { group: '内容', name: '产品', path: '/admin/collections/products', ready: '.list-header' },
  { group: '素材', name: '媒体库', path: '/admin/collections/media', ready: '.list-header' },
  { group: '配置', name: 'AI 供应商', path: '/admin/collections/ai-providers', ready: '.provider-list' },
  {
    group: '配置',
    name: '图库供应商',
    path: '/admin/collections/stock-providers',
    ready: '.provider-list',
  },
  { group: '配置', name: '站点设置', path: '/admin/globals/site-settings', ready: '.doc-header' },
  { group: '系统', name: '用户管理', path: '/admin/collections/users', ready: '.list-header' },
]

/**
 * 打开后台首页并确保侧边导航可交互，返回打开导航所消耗的点击次数。
 * 注：Payload 3.93 在视口宽度 ≤1440px（1440×900 / 1280×800 两个项目都命中 max-width:1440）时
 * 侧边导航默认折叠且 `inert`，需先点击「Open Menu」按钮（1 击）再点击导航项（1 击），合计 ≤2 击（AC-002）。
 */
async function openAdminHome(page: Page): Promise<number> {
  await page.goto('/admin')
  await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
  const nav = page.locator('aside.nav')
  // 等待导航 Provider 完成 hydration（导航为避免闪烁初始透明，hydrated 后才显示）
  await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 60_000 })

  let clicks = 0
  const isOpen = await nav.evaluate((el) => el.classList.contains('nav--nav-open'))
  if (!isOpen) {
    await page.locator('.template-default__nav-toggler-wrapper button.nav-toggler').click()
    await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
    clicks += 1
  }
  return clicks
}

test.describe('导航分组与中文命名（复用 admin-setup 登录态）', () => {
  test('侧边栏按顺序渲染 5 个分组标题：概览 / 内容 / 素材 / 配置 / 系统（AC-002）', async ({
    page,
  }) => {
    await openAdminHome(page)

    const groupLabels = await page.locator('aside.nav .nav-group .nav-group__label').allTextContents()
    expect(groupLabels.map((label) => label.trim())).toEqual(NAV_GROUP_LABELS)

    // Users / 全部实体均已归入中文分组，不再出现默认的英文 Collections / Globals 分组
    const navText = await page.locator('aside.nav').innerText()
    expect(navText).not.toContain('Collections')
    expect(navText).not.toContain('Globals')
  })

  test('各分组内实体为中文名且位于正确分组（AC-002）', async ({ page }) => {
    await openAdminHome(page)

    // 概览分组：仪表盘入口
    await expect(page.locator('aside.nav [id="nav-group-概览"] .nav__link-label')).toHaveText([
      '仪表盘',
    ])

    for (const { group, entities } of GROUP_ENTITIES) {
      const labels = await page
        .locator(`aside.nav [id="nav-group-${group}"] .nav__link-label`)
        .allTextContents()
      expect(labels.map((label) => label.trim()), `分组「${group}」内实体`).toEqual(entities)
    }
  })

  test('「概览 → 仪表盘」指向 /admin，并在首页标记当前页（AC-002）', async ({ page }) => {
    await openAdminHome(page)

    const dashboardLink = page.locator('aside.nav [id="nav-group-概览"] a.nav__link')
    await expect(dashboardLink).toBeVisible()
    await expect(dashboardLink).toContainText('仪表盘')
    await expect(dashboardLink).toHaveAttribute('href', '/admin')
    await expect(dashboardLink).toHaveAttribute('aria-current', 'page')

    // 离开首页后不再标记为当前页
    await page.goto('/admin/collections/posts')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 60_000 })
    await expect(
      page.locator('aside.nav [id="nav-group-概览"] a.nav__link'),
    ).not.toHaveAttribute('aria-current', 'page')
  })

  test('从后台首页经侧边导航直达任一功能页面，点击次数 ≤2（AC-002）', async ({ page }) => {
    // dev 模式按需编译 7 个页面，放宽本用例超时
    test.setTimeout(300_000)

    for (const target of NAV_TARGETS) {
      let clicks = await openAdminHome(page)

      const link = page.locator(
        `aside.nav [id="nav-group-${target.group}"] .nav__link`,
        { hasText: target.name },
      )
      await expect(link, `分组「${target.group}」应有唯一「${target.name}」链接`).toHaveCount(1)

      // 导航直达 1 击（视口 ≤1440 时需先点开菜单，合计 ≤2 击）
      await link.click()
      clicks += 1
      expect(clicks, `首页 → ${target.name} 点击次数应 ≤2（实际 ${clicks}）`).toBeLessThanOrEqual(2)

      await expect(page).toHaveURL(
        (url) => url.pathname.replace(/\/+$/, '') === target.path,
        { timeout: 120_000 },
      )
      await expect(page.locator(target.ready).first()).toBeVisible({ timeout: 120_000 })
    }
  })

  test('后台顶栏使用品牌图标（graphics.Icon）', async ({ page }) => {
    await openAdminHome(page)

    const icon = page.locator('.step-nav__home .brand__mark')
    await expect(icon).toBeVisible()
    await expect(icon).toHaveText('AC')
  })
})

test.describe('登录页品牌标识（未登录上下文）', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('登录页显示 AICOGLAB 品牌标识：CSS 渐变方块 + 文字，无外部图片（AC-002）', async ({
    page,
  }) => {
    await page.goto('/admin/login')
    const brand = page.locator('.login__brand .brand')
    await expect(brand).toBeVisible({ timeout: 60_000 })

    const mark = brand.locator('.brand__mark')
    await expect(mark).toBeVisible()
    await expect(mark).toHaveText('AC')
    const markBackground = await mark.evaluate((el) => getComputedStyle(el).backgroundImage)
    expect(markBackground).toContain('linear-gradient')

    await expect(brand.locator('.brand__name')).toHaveText('AICOGLAB')

    // 品牌标识无外部图片 / 远程资源依赖
    await expect(brand.locator('img')).toHaveCount(0)
  })
})
