import { expect, test, type Page } from '@playwright/test'

// FEAT-003 CR-001 T-010（AC-011，回归 AC-002 / AC-008）：侧边导航按首版原型重做。
// 视觉基线：prototypes/FEAT-003/styles.css 111–170（.sidebar / .brand / .nav*）与 app.js shell()。
// 覆盖：
// - 侧栏 272px 白底 + 右侧 1px 分隔线；
// - 顶部品牌块（36px 渐变「AC」方块 + AICOGLAB + 内容管理后台），位于导航分组之前，无外部图片；
// - 5 分组标签（概览 / 内容 / 素材 / 配置 / 系统）顺序与 12px/600/0.08em 样式；
// - 8 个导航项图标（::before 18px 内联 SVG mask，离线无外链）+ 文案、14px/500；
// - 激活态（brand-50 底 + 左侧 3px brand-700 inset 色条 + brand-800 600 字重）、悬浮态；
// - 本期不显示计数徽标（用户确认 Q-004：无 .nav__count）；
// - 分组折叠保留可用；≤1440px 折叠/展开（nav-toggler）与导航项键盘焦点可见仍正常。

const WHITE = 'rgb(255, 255, 255)'
const BRAND_50 = 'rgb(240, 253, 250)'
const BRAND_700 = 'rgb(15, 118, 110)'
const BRAND_800 = 'rgb(17, 94, 89)'
const GRAY_100 = 'rgb(235, 241, 238)'
const GRAY_200 = 'rgb(220, 229, 225)'
const GRAY_700 = 'rgb(63, 79, 75)'
const GRAY_900 = 'rgb(26, 38, 35)'
// 分组标签/辅助文字：--theme-elevation-500 / --gray-600 #566863（白底 5.91:1 ≥ 4.5）
const TEXT_MUTED = 'rgb(86, 104, 99)'

const NAV_GROUP_LABELS = ['概览', '内容', '素材', '配置', '系统']

const NAV_LINKS: Array<{ id: string; name: string }> = [
  { id: 'nav-dashboard', name: '仪表盘' },
  { id: 'nav-posts', name: '文章' },
  { id: 'nav-products', name: '作品' },
  { id: 'nav-media', name: '媒体库' },
  { id: 'nav-ai-providers', name: 'AI 供应商' },
  { id: 'nav-stock-providers', name: '图库供应商' },
  { id: 'nav-global-site-settings', name: '站点设置' },
  { id: 'nav-users', name: '用户管理' },
]

/**
 * 打开后台页并确保侧边导航可交互。
 * Payload 3.93 在 ≤1440px（admin-desktop 1440×900 / admin-laptop 1280×800 均命中 max-width:1440）
 * 默认折叠且 `inert`，需先点击 `button.nav-toggler` 展开。返回是否由本函数点击展开。
 */
async function ensureNavOpen(page: Page, path: string, readySelector: string): Promise<boolean> {
  await page.goto(path)
  await expect(page.locator(readySelector)).toBeVisible({ timeout: 90_000 })
  const nav = page.locator('aside.nav')
  await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 60_000 })

  const isOpen = await nav.evaluate((el) => el.classList.contains('nav--nav-open'))
  if (!isOpen) {
    await page.locator('.template-default__nav-toggler-wrapper button.nav-toggler').click()
    await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
    return true
  }
  return false
}

test.describe('侧边导航原型化（AC-011）', () => {
  test('侧栏容器 272px 白底分隔线与顶部品牌块对齐首版原型（AC-011）', async ({ page }) => {
    await ensureNavOpen(page, '/admin', '.dash-view')

    const nav = page.locator('aside.nav')
    const box = await nav.boundingBox()
    expect(box, '侧边栏应有可见边界').not.toBeNull()
    const width = (box as { width: number }).width
    expect(width, `侧边栏宽度应约 272px（实际 ${width}）`).toBeGreaterThanOrEqual(271.5)
    expect(width, `侧边栏宽度应约 272px（实际 ${width}）`).toBeLessThanOrEqual(272.5)

    const navStyle = await nav.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        background: style.backgroundColor,
        borderRightColor: style.borderRightColor,
        borderRightWidth: style.borderRightWidth,
      }
    })
    expect(navStyle.background).toBe(WHITE)
    expect(navStyle.borderRightWidth).toBe('1px')
    expect(navStyle.borderRightColor).toBe(GRAY_200)

    // 顶部品牌块（beforeNav 注入）
    const brand = page.locator('aside.nav .sidebar-brand')
    await expect(brand).toBeVisible()
    await expect(brand.locator('img')).toHaveCount(0)

    const mark = brand.locator('.brand__mark')
    await expect(mark).toBeVisible()
    await expect(mark).toHaveText('AC')
    const markStyle = await mark.evaluate((el) => {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      return {
        backgroundImage: style.backgroundImage,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        borderRadius: style.borderRadius,
        color: style.color,
      }
    })
    expect(markStyle.backgroundImage).toContain('linear-gradient')
    expect(markStyle.width).toBe(36)
    expect(markStyle.height).toBe(36)
    expect(markStyle.borderRadius).toBe('8px')
    expect(markStyle.color).toBe(WHITE)

    await expect(brand.locator('.brand__name')).toHaveText('AICOGLAB')
    await expect(brand.locator('.brand__sub')).toHaveText('内容管理后台')

    const brandStyle = await brand.evaluate((el) => {
      const style = getComputedStyle(el)
      const name = getComputedStyle(el.querySelector('.brand__name') as Element)
      const sub = getComputedStyle(el.querySelector('.brand__sub') as Element)
      return {
        paddingTop: style.paddingTop,
        paddingLeft: style.paddingLeft,
        borderBottomWidth: style.borderBottomWidth,
        borderBottomColor: style.borderBottomColor,
        nameSize: name.fontSize,
        nameWeight: name.fontWeight,
        nameColor: name.color,
        subSize: sub.fontSize,
        subColor: sub.color,
      }
    })
    expect(brandStyle.paddingTop).toBe('16px')
    expect(brandStyle.paddingLeft).toBe('16px')
    expect(brandStyle.borderBottomWidth).toBe('1px')
    expect(brandStyle.borderBottomColor).toBe(GRAY_100)
    expect(brandStyle.nameSize).toBe('16px')
    expect(brandStyle.nameWeight).toBe('700')
    expect(brandStyle.nameColor).toBe(GRAY_900)
    expect(brandStyle.subSize).toBe('12px')
    expect(brandStyle.subColor).toBe(TEXT_MUTED)

    // 品牌块位于导航分组之上（侧栏顶部）
    const brandBeforeGroups = await nav.evaluate((el) => {
      const brandEl = el.querySelector('.sidebar-brand')
      const groupEl = el.querySelector('.nav-group')
      if (!brandEl || !groupEl) return false
      return Boolean(brandEl.compareDocumentPosition(groupEl) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(brandBeforeGroups, '品牌块应位于导航分组之前').toBe(true)
  })

  test('分组标签样式与 5 分组顺序（AC-011 / AC-002）', async ({ page }) => {
    await ensureNavOpen(page, '/admin', '.dash-view')

    const labels = page.locator('aside.nav .nav-group__label')
    await expect(labels).toHaveCount(NAV_GROUP_LABELS.length)
    const texts = (await labels.allTextContents()).map((text) => text.trim())
    expect(texts).toEqual(NAV_GROUP_LABELS)

    const labelStyles = await labels.evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el)
        return {
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          letterSpacing: style.letterSpacing,
          color: style.color,
          paddingTop: style.paddingTop,
          paddingLeft: style.paddingLeft,
        }
      }),
    )
    for (const [index, style] of labelStyles.entries()) {
      const label = NAV_GROUP_LABELS[index]
      expect(style.fontSize, `分组「${label}」标签字号`).toBe('12px')
      expect(style.fontWeight, `分组「${label}」标签字重`).toBe('600')
      expect(
        parseFloat(style.letterSpacing),
        `分组「${label}」标签字距应约 0.08em（0.96px，实际 ${style.letterSpacing}）`,
      ).toBeGreaterThanOrEqual(0.9)
      expect(parseFloat(style.letterSpacing)).toBeLessThanOrEqual(1.05)
      expect(style.color, `分组「${label}」标签颜色`).toBe(TEXT_MUTED)
      expect(style.paddingLeft).toBe('12px')
      expect(style.paddingTop).toBe('4px')
    }

    const groupMargins = await page
      .locator('aside.nav .nav-group')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).marginBottom))
    for (const margin of groupMargins) {
      expect(margin).toBe('16px')
    }
  })

  test('导航项图标、文案、激活态、悬浮态与无计数徽标（AC-011）', async ({ page }) => {
    await ensureNavOpen(page, '/admin', '.dash-view')

    // 图标 + 文案 + 基础尺寸/间距/圆角/字号
    for (const { id, name } of NAV_LINKS) {
      const link = page.locator(`aside.nav .nav__link#${id}`)
      await expect(link, `导航项 #${id} 应存在`).toHaveCount(1)
      await expect(link.locator('.nav__link-label')).toHaveText(name)

      const style = await link.evaluate((el) => {
        const computed = getComputedStyle(el)
        const before = getComputedStyle(el, '::before')
        const maskRaw = before.maskImage && before.maskImage !== 'none' ? before.maskImage : before.webkitMaskImage
        return {
          mask: maskRaw || 'none',
          beforeWidth: before.width,
          beforeHeight: before.height,
          padding: `${computed.paddingTop} ${computed.paddingRight} ${computed.paddingBottom} ${computed.paddingLeft}`,
          borderRadius: computed.borderRadius,
          fontSize: computed.fontSize,
        }
      })
      expect(style.mask, `#${id} 应通过 ::before 绑定内联 SVG 图标 mask`).toContain('data:image/svg+xml')
      expect(style.beforeWidth, `#${id} 图标宽度`).toBe('18px')
      expect(style.beforeHeight, `#${id} 图标高度`).toBe('18px')
      expect(style.padding, `#${id} 内边距`).toBe('8px 12px 8px 12px')
      expect(style.borderRadius, `#${id} 圆角`).toBe('8px')
      expect(style.fontSize, `#${id} 字号`).toBe('14px')
    }

    // 激活态：/admin 下「仪表盘」为当前项
    const active = page.locator('aside.nav .nav__link#nav-dashboard')
    await expect(active).toHaveAttribute('aria-current', 'page')
    const activeStyle = await active.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        background: style.backgroundColor,
        color: style.color,
        fontWeight: style.fontWeight,
        boxShadow: style.boxShadow,
      }
    })
    expect(activeStyle.background).toBe(BRAND_50)
    expect(activeStyle.color).toBe(BRAND_800)
    expect(activeStyle.fontWeight).toBe('600')
    expect(activeStyle.boxShadow, '激活项应有左侧 3px 品牌色 inset 色条').toContain('inset')
    expect(activeStyle.boxShadow).toContain(BRAND_700)
    expect(activeStyle.boxShadow).toContain('3px')

    // 非激活项默认样式
    const products = page.locator('aside.nav .nav__link#nav-products')
    const idleStyle = await products.evaluate((el) => {
      const style = getComputedStyle(el)
      return { color: style.color, fontWeight: style.fontWeight, background: style.backgroundColor }
    })
    expect(idleStyle.color).toBe(GRAY_700)
    expect(idleStyle.fontWeight).toBe('500')

    // 悬浮态：--gray-100 底 + --gray-900 字
    await products.hover()
    await expect
      .poll(async () => products.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe(GRAY_100)
    const hoverColor = await products.evaluate((el) => getComputedStyle(el).color)
    expect(hoverColor).toBe(GRAY_900)

    // 本期不显示计数徽标（用户确认 Q-004）
    await expect(page.locator('aside.nav .nav__count')).toHaveCount(0)

    // 进入文章列表：当前页链接（div.nav__link）呈现激活态；仪表盘不再激活
    await ensureNavOpen(page, '/admin/collections/posts', '.list-header')
    const postsActive = page.locator('aside.nav .nav__link#nav-posts')
    const postsActiveStyle = await postsActive.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        tag: el.tagName,
        background: style.backgroundColor,
        color: style.color,
        fontWeight: style.fontWeight,
        boxShadow: style.boxShadow,
      }
    })
    expect(postsActiveStyle.tag).toBe('DIV')
    expect(postsActiveStyle.background).toBe(BRAND_50)
    expect(postsActiveStyle.color).toBe(BRAND_800)
    expect(postsActiveStyle.fontWeight).toBe('600')
    expect(postsActiveStyle.boxShadow).toContain('inset')
    expect(postsActiveStyle.boxShadow).toContain(BRAND_700)

    const dashboardAfter = await page
      .locator('aside.nav .nav__link#nav-dashboard')
      .evaluate((el) => {
        const style = getComputedStyle(el)
        return { background: style.backgroundColor, ariaCurrent: el.getAttribute('aria-current') }
      })
    expect(dashboardAfter.ariaCurrent).toBeNull()
    expect(dashboardAfter.background).not.toBe(BRAND_50)
  })

  test('分组折叠保留、≤1440px 展开与导航项键盘焦点可见（AC-011 / AC-008）', async ({ page }) => {
    await ensureNavOpen(page, '/admin', '.dash-view')

    // 键盘焦点：继续 Tab，命中侧边导航项 <a> 且焦点轮廓可见
    type FocusInfo = {
      tag: string
      id: string
      inNav: boolean
      focusVisible: boolean
      outlineStyle: string
      outlineWidth: string
      outlineColor: string
      boxShadow: string
    }
    let focused: FocusInfo | null = null
    for (let i = 0; i < 30 && !focused; i += 1) {
      await page.keyboard.press('Tab')
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el) return null
        const style = getComputedStyle(el)
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          inNav: Boolean(el.closest('aside.nav')),
          focusVisible: el.matches(':focus-visible'),
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          outlineColor: style.outlineColor,
          boxShadow: style.boxShadow,
        }
      })
      if (info && info.inNav && info.tag === 'a') focused = info
    }
    expect(focused, 'Tab 应可达侧边导航项链接').not.toBeNull()
    const target = focused as FocusInfo
    expect(target.focusVisible, '导航项应处于 :focus-visible').toBe(true)
    const outlineOk =
      target.outlineStyle !== 'none' &&
      parseFloat(target.outlineWidth || '0') >= 1 &&
      !/rgba?\([^)]*,\s*0\s*\)$/.test(target.outlineColor)
    const shadowOk = Boolean(target.boxShadow) && target.boxShadow !== 'none'
    expect(
      outlineOk || shadowOk,
      `导航项焦点应可见：outline=${target.outlineStyle} ${target.outlineWidth} / shadow=${target.boxShadow}`,
    ).toBe(true)

    // 分组折叠仍可用：点击「内容」分组标题折叠 → 导航项隐藏；再点击恢复
    const contentGroup = page.locator('aside.nav #nav-group-内容')
    const toggle = contentGroup.locator('.nav-group__toggle')
    await expect(contentGroup.locator('.nav__link')).toHaveCount(2)
    await toggle.click()
    await expect(contentGroup).toHaveClass(/nav-group--collapsed/)
    await expect(contentGroup.locator('.nav__link').first()).toBeHidden({ timeout: 10_000 })
    await toggle.click()
    await expect(contentGroup).not.toHaveClass(/nav-group--collapsed/)
    await expect(contentGroup.locator('.nav__link').first()).toBeVisible({ timeout: 10_000 })
  })
})

// 移动端行为（AC-011）：≤768px 模板内置 nav-toggler 隐藏，由顶栏移动端菜单按钮展开侧栏，
// 侧栏宽 84vw（≤480px 断点），顶部关闭按钮可收起（收起后 aside 重新 inert）。
test.describe('侧边导航移动端行为（AC-011）', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('窄屏（390×844）：移动端菜单按钮展开侧栏（约 84vw）、显示品牌块，关闭按钮可收起', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.goto('/admin')
    await expect(page.locator('.dash-view')).toBeVisible({ timeout: 90_000 })
    const nav = page.locator('aside.nav')
    await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 60_000 })

    const wasOpen = await nav.evaluate((el) => el.classList.contains('nav--nav-open'))
    if (!wasOpen) {
      const mobileToggler = page.locator('.app-header__mobile-nav-toggler')
      await expect(mobileToggler, '窄屏应显示顶栏移动端菜单按钮').toBeVisible()
      await mobileToggler.click()
      await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
      await expect(nav).not.toHaveAttribute('inert', '')
    }

    // 窄屏侧栏宽度 84vw（390 × 0.84 ≈ 327.6px），品牌块与导航项可见
    const box = await nav.boundingBox()
    expect(box, '展开后的移动端侧栏应有可见边界').not.toBeNull()
    if (box) {
      expect(box.width, `移动端侧栏宽度应约 84vw（实际 ${box.width}）`).toBeGreaterThanOrEqual(325)
      expect(box.width, `移动端侧栏宽度应约 84vw（实际 ${box.width}）`).toBeLessThanOrEqual(330)
    }
    await expect(page.locator('aside.nav .sidebar-brand .brand__mark')).toBeVisible()
    await expect(page.locator('aside.nav .nav__link#nav-dashboard .nav__link-label')).toHaveText(
      '仪表盘',
    )

    // 侧栏顶部移动端关闭按钮可收起
    const close = page.locator('aside.nav .nav__mobile-close')
    await expect(close, '展开的移动端侧栏应显示关闭按钮').toBeVisible()
    await close.click()
    await expect(nav).not.toHaveClass(/nav--nav-open/, { timeout: 15_000 })
    await expect(nav).toHaveAttribute('inert', '')
  })
})
