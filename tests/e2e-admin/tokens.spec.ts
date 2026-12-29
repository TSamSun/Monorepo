import { expect, test, type Page } from '@playwright/test'
import { contrastRatio, parseCssColor, type Rgb } from '../helpers/contrast'

// FEAT-003 T-002（AC-001、AC-008 对比度基础）：设计 token 层与 Payload 主题覆盖层。
// 断言登录页 / 首页 / 列表页 / 编辑页的关键计算样式：品牌主色 #0f766e、正文 #1a2623、
// 辅助文字 #566863、圆角 4/8/12px、CJK 字体栈，以及正文/辅助文字对比度 ≥ 4.5:1。

const BRAND_700: Rgb = { r: 15, g: 118, b: 110 } // #0f766e
const BRAND_800: Rgb = { r: 17, g: 94, b: 89 } // #115e59
const TEXT_BODY: Rgb = { r: 26, g: 38, b: 35 } // --color-base-800 #1a2623（--theme-text）
const TEXT_MUTED: Rgb = { r: 86, g: 104, b: 99 } // --color-base-500 #566863
const SURFACE_GRAY_50: Rgb = { r: 246, g: 249, b: 247 } // --color-base-50 #f6f9f7
const WHITE: Rgb = { r: 255, g: 255, b: 255 }

const MIN_TEXT_CONTRAST = 4.5

async function readColorVar(page: Page, name: string): Promise<Rgb> {
  const raw = await page.evaluate(
    (n) => getComputedStyle(document.documentElement).getPropertyValue(n),
    name,
  )
  const parsed = parseCssColor(raw)
  expect(parsed, `CSS 变量 ${name} 应为可解析颜色，实际值为 "${raw}"`).not.toBeNull()
  return parsed as Rgb
}

async function readRawVar(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
    name,
  )
}

/** 读取元素的计算样式与其有效背景色（沿祖先查找第一个不透明背景；用于对比度断言）。 */
async function inspectElement(page: Page, selector: string) {
  const locator = page.locator(selector).first()
  await expect(locator).toBeVisible({ timeout: 60_000 })
  return locator.evaluate((el) => {
    const parseAlpha = (bg: string): number => {
      const match = bg.match(/rgba?\(([^)]+)\)/)
      if (!match) return 0
      const parts = match[1].split(/[,\s/]+/).filter(Boolean)
      return parts.length >= 4 ? Number(parts[3]) : 1
    }
    const style = getComputedStyle(el)
    let node: Element | null = el
    let background = 'rgba(0, 0, 0, 0)'
    while (node) {
      const candidate = getComputedStyle(node).backgroundColor
      if (candidate && candidate !== 'transparent' && parseAlpha(candidate) > 0) {
        background = candidate
        break
      }
      node = node.parentElement
    }
    if (background === 'rgba(0, 0, 0, 0)') background = 'rgb(255, 255, 255)'
    return {
      color: style.color,
      background,
      borderRadius: style.borderRadius,
      borderColor: style.borderColor,
      fontFamily: style.fontFamily,
    }
  })
}

function expectColor(actual: string, expected: Rgb, label: string) {
  const parsed = parseCssColor(actual)
  expect(parsed, `${label} 应为可解析颜色，实际为 "${actual}"`).not.toBeNull()
  expect(parsed, `${label} 颜色不符（实际 ${actual}）`).toEqual(expected)
}

function expectContrast(foreground: string, background: string, label: string, min = MIN_TEXT_CONTRAST) {
  const ratio = contrastRatio(foreground, background)
  expect(
    ratio,
    `${label} 对比度不足：前景 ${foreground} / 背景 ${background} = ${ratio.toFixed(2)}:1（要求 ≥ ${min}:1）`,
  ).toBeGreaterThanOrEqual(min)
}

test.describe('登录页（未登录上下文）', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('FEAT token 层与 Payload 变量覆盖生效（AC-001）', async ({ page }) => {
    await page.goto('/admin/login')
    await expect(page.locator('form.login__form')).toBeVisible({ timeout: 60_000 })

    // ① FEAT token 层（值来自首版原型 styles.css :root）
    expect(await readColorVar(page, '--brand-700')).toEqual(BRAND_700)
    expect(await readColorVar(page, '--brand-800')).toEqual(BRAND_800)
    expect(await readColorVar(page, '--gray-900')).toEqual(TEXT_BODY)
    expect(await readColorVar(page, '--gray-600')).toEqual(TEXT_MUTED)
    expect(await readColorVar(page, '--surface')).toEqual(WHITE)

    // ② Payload 变量覆盖层：主色 ramp 锚点 / 中性 ramp 锚点 / 圆角 / CJK 字体栈
    expect(await readColorVar(page, '--color-success-500')).toEqual(BRAND_700)
    expect(await readColorVar(page, '--color-success-50')).toEqual({ r: 240, g: 253, b: 250 })
    expect(await readColorVar(page, '--color-success-950')).toEqual({ r: 6, g: 26, b: 24 })
    expect(await readColorVar(page, '--color-base-800')).toEqual(TEXT_BODY)
    expect(await readColorVar(page, '--color-base-500')).toEqual(TEXT_MUTED)
    expect(await readColorVar(page, '--color-base-0')).toEqual(WHITE)
    expect(await readColorVar(page, '--color-base-1000')).toEqual({ r: 0, g: 0, b: 0 })
    expect(await readRawVar(page, '--style-radius-s')).toBe('4px')
    expect(await readRawVar(page, '--style-radius-m')).toBe('8px')
    expect(await readRawVar(page, '--style-radius-l')).toBe('12px')

    const fontBody = (await readRawVar(page, '--font-body')).toLowerCase()
    expect(fontBody).toContain('pingfang sc')
    expect(fontBody).toContain('hiragino sans gb')
    expect(fontBody).toContain('microsoft yahei')
    expect(fontBody).toContain('noto sans cjk sc')

    // 原生组件（登录页）：正文色、主按钮品牌色、链接品牌色
    const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color)
    expectColor(bodyColor, TEXT_BODY, '登录页正文色（--theme-text）')

    const button = await inspectElement(page, 'form.login__form button[type="submit"]')
    expectColor(button.background, BRAND_700, '登录主按钮背景色')
    expectColor(button.color, WHITE, '登录主按钮文字色')
    expect(button.borderRadius).toBe('4px')
    expectContrast(button.color, button.background, '登录主按钮文字')

    const link = await inspectElement(page, '.login__form a')
    expectColor(link.color, BRAND_700, '登录页「忘记密码」链接色')
  })
})

test.describe('后台页面（复用 admin-setup 登录态）', () => {
  test('首页卡片圆角与列表页主按钮跟随 token（AC-001）', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })

    const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color)
    expectColor(bodyColor, TEXT_BODY, '后台正文字色')

    // 卡片：圆角 12px（--style-radius-l），底色 gray-50
    await expect(page.locator('.card').first()).toBeVisible({ timeout: 60_000 })
    const card = await inspectElement(page, '.card')
    expect(card.borderRadius).toBe('12px')
    expectColor(card.background, SURFACE_GRAY_50, '卡片背景色（--color-base-50）')

    // 列表页主按钮（Create new）：品牌色背景 + 白字 + 4px 圆角，文字对比度 ≥ 4.5
    await page.goto('/admin/collections/posts')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 60_000 })
    const primary = await inspectElement(page, '.btn--style-primary')
    expectColor(primary.background, BRAND_700, '列表页主按钮背景色')
    expectColor(primary.color, WHITE, '列表页主按钮文字色')
    expect(primary.borderRadius).toBe('4px')
    expectContrast(primary.color, primary.background, '列表页主按钮文字')
  })

  test('编辑页正文/辅助文字对比度 ≥ 4.5:1（AC-008）', async ({ page }) => {
    // 文章新建页会自动进入沉浸写作（既有行为）；这里用产品新建页验收标准编辑页表单（Payload 默认编辑布局）。
    await page.goto('/admin/collections/products/create')
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })

    // 正文字段标签：--color-base-800 #1a2623 on 白底（≈15.6:1）
    const label = await inspectElement(page, '.field-label')
    expectColor(label.color, TEXT_BODY, '编辑页字段标签色')
    expectContrast(label.color, label.background, '编辑页字段标签')

    // 辅助说明文字：--color-base-500 #566863（≈5.9:1，要求 ≥ 4.5）
    const description = await inspectElement(page, '.field-description')
    expectColor(description.color, TEXT_MUTED, '编辑页字段说明文字色')
    expectContrast(description.color, description.background, '编辑页字段说明文字')

    // 侧边导航分组标题：辅助文字色，对比度达标
    const navGroup = await inspectElement(page, '.nav-group__toggle')
    expectColor(navGroup.color, TEXT_MUTED, '侧边导航分组标题色')
    expectContrast(navGroup.color, navGroup.background, '侧边导航分组标题')

    // 编辑页输入框圆角跟随 --style-radius-s=4px，描边跟随 base-150
    const input = await inspectElement(page, 'input[type="text"]')
    expect(input.borderRadius).toBe('4px')
    expectColor(input.borderColor, { r: 220, g: 229, b: 225 }, '输入框描边色（--color-base-150）')

    // 发布按钮（Publish changes）背景为品牌主色
    const publishButton = await inspectElement(page, '.doc-controls .btn--style-primary .btn')
    expectColor(publishButton.background, BRAND_700, '编辑页发布按钮背景色')
    expectColor(publishButton.color, WHITE, '编辑页发布按钮文字色')
    expectContrast(publishButton.color, publishButton.background, '编辑页发布按钮文字')
  })

  test('暗色模式冒烟：ramp 覆盖后无白底白字破损（不设计不验收）', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.card').first()).toBeVisible({ timeout: 60_000 })

    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await expect
      .poll(async () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor))
      .not.toBe('rgb(255, 255, 255)')
    // .card 背景有 100ms 过渡，等待过渡结束再读取暗色下的卡片计算样式
    await page.waitForTimeout(300)

    const dark = await page.evaluate(() => {
      const html = getComputedStyle(document.documentElement)
      const body = getComputedStyle(document.body)
      const cardEl = document.querySelector('.card')
      const card = cardEl ? getComputedStyle(cardEl) : null
      return {
        htmlBg: html.backgroundColor,
        bodyColor: body.color,
        cardBg: card?.backgroundColor ?? 'rgba(0, 0, 0, 0)',
        cardColor: card?.color ?? body.color,
      }
    })

    // 暗色下背景为深色、正文为浅色且对比度仍 ≥ 4.5:1
    const bgRatio = contrastRatio(dark.bodyColor, dark.htmlBg)
    expect(bgRatio, `暗色正文对比度 ${bgRatio.toFixed(2)}:1 应 ≥ ${MIN_TEXT_CONTRAST}:1`).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    )
    const cardRatio = contrastRatio(dark.cardColor, dark.cardBg)
    expect(
      cardRatio,
      `暗色卡片文字对比度 ${cardRatio.toFixed(2)}:1 应 ≥ ${MIN_TEXT_CONTRAST}:1`,
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})
