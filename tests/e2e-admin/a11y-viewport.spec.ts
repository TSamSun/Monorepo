import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'
import { contrastRatio, parseCssColor } from '../helpers/contrast'

// FEAT-003 T-008（AC-008）：双视口可访问性度量与弹层冒烟。
// 覆盖（在 admin-desktop 1440×900 与 admin-laptop 1280×800 两个项目下分别执行）：
// - 9 个关键页面（登录 / 仪表盘 / 文章列表 / 文章编辑 / 媒体库 / AI 供应商 / 图库供应商 / 用户管理 / 站点设置）
//   无页面级横向溢出（documentElement.scrollWidth <= innerWidth；表格容器内横滚允许）；
// - 可见文本对比度：常规文本 ≥ 4.5:1、大号文本（≥24px 或 ≥18.66px 加粗）≥ 3:1（WCAG 2.1），
//   复用 tests/helpers/contrast.ts；禁用态 / 占位符（非文本节点）/ aria-hidden / sr-only 与
//   渐变背景上的文字（无法静态计算背景）跳过并记录；
// - 键盘 Tab 可达侧边导航（≤1440px 先经 Tab 到 nav-toggler 并按 Enter 展开）与主内容主要操作（Dashboard「写文章」），
//   且焦点轮廓可见（:focus-visible + computed outline/box-shadow）；
// - 登录页无横向溢出、对比度达标、键盘可达邮箱/密码/提交按钮；
// - 弹层冒烟：Markdown 导入弹窗与媒体选择器打开时无页面横向溢出、对话框位于视口内、可关闭。
// 数据：beforeAll 经 API 创建 e2e-t8-a11y- 前缀的草稿文章 / 素材 / AI 供应商以保证列表有真实行，afterAll 彻底清理。

const STAMP = `e2e-t8-a11y-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// 16×16 纯色 PNG（与 visual-pages.spec 相同，可通过 validateRasterImage）
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

const MIN_BODY_CONTRAST = 4.5
const MIN_LARGE_CONTRAST = 3

type CreatedIds = { postId: string; mediaId: string; providerId: string }
let createdIds: CreatedIds | null = null
let api: APIRequestContext | null = null

type PageTarget = { name: string; path: string; ready: string[] }

function adminPages(ids: CreatedIds): PageTarget[] {
  return [
    {
      name: '仪表盘',
      path: '/admin',
      ready: ['.dash-view', '.dash-stat[data-stat="posts"] .stat__num'],
    },
    {
      name: '文章列表',
      path: '/admin/collections/posts',
      ready: ['.list-header', '.status-tabs'],
    },
    {
      name: '文章编辑（沉浸写作）',
      path: `/admin/collections/posts/${ids.postId}`,
      ready: ['.immersive-overlay', '.immersive-title-input'],
    },
    {
      name: '媒体库',
      path: '/admin/collections/media',
      ready: ['.list-header', '.collection-list__tables table'],
    },
    {
      name: 'AI 供应商',
      path: '/admin/collections/ai-providers',
      ready: ['.provider-list', '.provider-list__row'],
    },
    {
      name: '图库供应商',
      path: '/admin/collections/stock-providers',
      ready: ['.provider-list'],
    },
    {
      name: '用户管理',
      path: '/admin/collections/users',
      ready: ['.list-header', '.collection-list__tables table'],
    },
    {
      name: '站点设置',
      path: '/admin/globals/site-settings',
      ready: ['.doc-header'],
    },
  ]
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  const postRes = await api.post('/api/posts?draft=true', {
    data: {
      title: `${STAMP} 可访问性度量`,
      slug: `${STAMP}-a11y`,
      contentFormat: 'markdown',
      contentMarkdown: `# ${STAMP}\n\n可访问性度量用草稿正文。`,
      _status: 'draft',
    },
  })
  const postText = await postRes.text()
  expect(postRes.status(), `创建度量用文章失败：${postText.slice(0, 300)}`).toBe(201)
  const postId = String((JSON.parse(postText) as { doc: { id: number | string } }).doc.id)

  const mediaRes = await api.post('/api/media-tools/upload', {
    multipart: {
      file: {
        name: `${STAMP}-a11y.png`,
        mimeType: 'image/png',
        buffer: TEST_PNG,
      },
      alt: `${STAMP} 度量素材`,
    },
  })
  const mediaText = await mediaRes.text()
  expect(mediaRes.status(), `上传度量用素材失败：${mediaText.slice(0, 300)}`).toBe(201)
  const mediaId = String(
    (JSON.parse(mediaText) as { media: { id: number | string } }).media.id,
  )

  const providerRes = await api.post('/api/ai-providers', {
    data: {
      name: `${STAMP} AI 度量`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'e2e-t8-a11y-model',
      capabilities: ['text'],
      enabled: true,
      defaultText: false,
      sortOrder: 60,
      apiKeyInput: 'sk-e2e-t8-a11y-1234',
    },
  })
  const providerText = await providerRes.text()
  expect(providerRes.status(), `创建度量用 AI 供应商失败：${providerText.slice(0, 300)}`).toBe(201)
  const providerId = String(
    (JSON.parse(providerText) as { doc: { id: number | string } }).doc.id,
  )

  createdIds = { postId, mediaId, providerId }
})

test.afterAll(async ({ playwright }) => {
  const ids = createdIds
  const cleanup = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  try {
    if (ids) {
      const delPost = await cleanup.delete(`/api/posts/${encodeURIComponent(ids.postId)}?draft=true`)
      if (!delPost.ok() && delPost.status() !== 404) {
        console.warn(`[a11y-viewport.spec] 清理 posts/${ids.postId} 失败：HTTP ${delPost.status()}`)
      }
      const delMedia = await cleanup.delete(`/api/media/${encodeURIComponent(ids.mediaId)}`)
      if (!delMedia.ok() && delMedia.status() !== 404) {
        console.warn(`[a11y-viewport.spec] 清理 media/${ids.mediaId} 失败：HTTP ${delMedia.status()}`)
      }
      const delProvider = await cleanup.delete(
        `/api/ai-providers/${encodeURIComponent(ids.providerId)}`,
      )
      if (!delProvider.ok() && delProvider.status() !== 404) {
        console.warn(
          `[a11y-viewport.spec] 清理 ai-providers/${ids.providerId} 失败：HTTP ${delProvider.status()}`,
        )
      }
    }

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
        const res = await cleanup.get(sweep.query)
        if (!res.ok()) continue
        const docs = ((await res.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
        for (const doc of docs) {
          const del = await cleanup.delete(
            `/api/${sweep.collection}/${encodeURIComponent(String(doc.id))}${sweep.extra ?? ''}`,
          )
          if (!del.ok() && del.status() !== 404) {
            console.warn(
              `[a11y-viewport.spec] 兜底清理 ${sweep.collection}/${doc.id} 失败：HTTP ${del.status()}`,
            )
          }
        }
      } catch (err) {
        console.warn(`[a11y-viewport.spec] 兜底清理 ${sweep.collection} 失败：${String(err)}`)
      }
    }
  } finally {
    await cleanup.dispose()
    await api?.dispose()
  }
})

async function waitForTarget(page: Page, pathname: string, ready: string[]) {
  await page.goto(pathname)
  for (const selector of ready) {
    await expect(page.locator(selector).first(), `${pathname} 应渲染 ${selector}`).toBeVisible({
      timeout: 120_000,
    })
  }
  // 等待客户端水合/统计与列表数据渲染稳定，避免读到大骨架或未完成布局
  await page.waitForLoadState('domcontentloaded')
}

async function assertNoPageOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    metrics.scrollWidth,
    `${label} 页面级横向溢出：scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth)
}

type TextSample = {
  tag: string
  cls: string
  text: string
  color: string
  background: string
  fontSize: number
  fontWeight: number
  hasImage: boolean
}

async function collectVisibleTextSamples(page: Page): Promise<TextSample[]> {
  return page.evaluate(() => {
    const SKIP_TAGS = new Set([
      'SCRIPT',
      'STYLE',
      'NOSCRIPT',
      'SVG',
      'PATH',
      'OPTION',
      'TEMPLATE',
      'META',
      'LINK',
      'BR',
      'IMG',
      'VIDEO',
      'CANVAS',
    ])
    type RGBA = { r: number; g: number; b: number; a: number }
    const parse = (value: string): RGBA | null => {
      const match = value.match(/rgba?\(([^)]+)\)/)
      if (!match) return null
      const parts = match[1]
        .split(/[,\s/]+/)
        .filter(Boolean)
        .map(Number)
      if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length >= 4 ? parts[3] : 1 }
    }
    const composite = (top: RGBA, bottom: RGBA): RGBA => {
      const alpha = top.a + bottom.a * (1 - top.a)
      if (alpha <= 0) return { r: 255, g: 255, b: 255, a: 1 }
      return {
        r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / alpha,
        g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / alpha,
        b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / alpha,
        a: 1,
      }
    }
    const toCss = (c: RGBA) => `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`
    // 豁免：禁用态 / aria-disabled / aria-hidden / inert / sr-only（details §6 AC-008 口径）
    const isExempt = (el: Element): boolean => {
      let node: Element | null = el
      while (node) {
        if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return true
        if (node.hasAttribute('disabled')) return true
        if (node.getAttribute('aria-disabled') === 'true') return true
        if (node.getAttribute('aria-hidden') === 'true') return true
        const cls =
          typeof (node as HTMLElement).className === 'string' ? (node as HTMLElement).className : ''
        if (/(^|\s)(sr-only|visually-hidden)(\s|$)/.test(cls)) return true
        if (/(^|\s)(is-)?disabled(\s|$)|--disabled(\s|$)|__disabled(\s|$)/.test(cls)) return true
        node = node.parentElement
      }
      return false
    }
    const resolveBackground = (el: Element): { background: string; hasImage: boolean } => {
      const layers: RGBA[] = []
      let hasImage = false
      let node: Element | null = el
      while (node) {
        const style = getComputedStyle(node)
        if (style.backgroundImage && style.backgroundImage !== 'none') hasImage = true
        const bg = parse(style.backgroundColor)
        if (bg && bg.a > 0) layers.push(bg)
        node = node.parentElement
      }
      let result: RGBA = { r: 255, g: 255, b: 255, a: 1 }
      for (let i = layers.length - 1; i >= 0; i -= 1) result = composite(layers[i], result)
      return { background: toCss(result), hasImage }
    }

    type Sample = {
      tag: string
      cls: string
      text: string
      color: string
      background: string
      fontSize: number
      fontWeight: number
      hasImage: boolean
    }
    const samples: Sample[] = []
    let requiredMarkers = 0
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      if (samples.length >= 800) break
      if (SKIP_TAGS.has(el.tagName)) continue
      let directText = ''
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) directText += child.textContent ?? ''
      }
      directText = directText.replace(/\s+/g, ' ').trim()
      if (!directText) continue
      // 必填标记（Payload 默认红色 * 符号，--theme-error-500，保留默认 error ramp 的设计口径）：
      // 属于单字符符号标记而非正文/辅助/按钮/链接文本，不计入对比度样本（观测值见报告）
      if (el.matches('.required') && /^[*＊]+$/.test(directText)) {
        requiredMarkers += 1
        continue
      }
      if (isExempt(el)) continue
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') continue
      if (style.color === 'transparent' || style.webkitTextFillColor === 'transparent') continue
      const rect = el.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) continue
      const check = (el as unknown as { checkVisibility?: (opts?: Record<string, boolean>) => boolean })
        .checkVisibility
      if (
        typeof check === 'function' &&
        !check.call(el, { checkVisibilityCSS: true, checkOpacity: true })
      ) {
        continue
      }
      let opacity = 1
      let cursor: Element | null = el
      let invisible = false
      while (cursor) {
        const value = Number(getComputedStyle(cursor).opacity)
        if (Number.isFinite(value)) opacity *= value
        if (opacity < 0.05) {
          invisible = true
          break
        }
        cursor = cursor.parentElement
      }
      if (invisible) continue
      const { background, hasImage } = resolveBackground(el)
      samples.push({
        tag: el.tagName.toLowerCase(),
        cls:
          typeof (el as HTMLElement).className === 'string'
            ? (el as HTMLElement).className.slice(0, 80)
            : '',
        text: directText.slice(0, 40),
        color: style.color,
        background,
        fontSize: parseFloat(style.fontSize) || 16,
        fontWeight: Number(style.fontWeight) || 400,
        hasImage,
      })
    }
    return { samples, requiredMarkers }
  })
}

async function assertTextContrast(
  page: Page,
  label: string,
): Promise<{ checked: number; skippedGradient: number; requiredMarkers: number }> {
  const { samples, requiredMarkers } = await collectVisibleTextSamples(page)
  expect(samples.length, `${label} 应至少采集到可见文本`).toBeGreaterThan(0)

  const failures: string[] = []
  let checked = 0
  let skippedGradient = 0
  for (const sample of samples) {
    if (sample.hasImage) {
      skippedGradient += 1
      continue
    }
    const fg = parseCssColor(sample.color)
    const bg = parseCssColor(sample.background)
    if (!fg || !bg) continue
    const ratio = contrastRatio(fg, bg)
    const isLarge =
      sample.fontSize >= 24 || (sample.fontSize >= 18.66 && sample.fontWeight >= 700)
    const min = isLarge ? MIN_LARGE_CONTRAST : MIN_BODY_CONTRAST
    checked += 1
    if (ratio < min) {
      failures.push(
        `${sample.tag}.${sample.cls} 「${sample.text}」 前景 ${sample.color} / 背景 ${sample.background} = ${ratio.toFixed(2)}:1（要求 ≥ ${min}:1）`,
      )
    }
  }

  expect(checked, `${label} 应有可计算对比度的文本样本`).toBeGreaterThan(0)
  expect(
    failures.slice(0, 10),
    `${label} 可见文本对比度不足 ${failures.length} 处：\n${failures.slice(0, 10).join('\n')}`,
  ).toEqual([])
  return { checked, skippedGradient, requiredMarkers }
}

type FocusInfo = {
  tag: string
  id: string
  cls: string
  text: string
  ariaLabel: string
  inputName: string
  inputType: string
  href: string
  outlineStyle: string
  outlineWidth: string
  outlineColor: string
  boxShadow: string
  borderTopColor: string
  textDecorationLine: string
  focusVisible: boolean
  inNav: boolean
  navToggler: boolean
  isDashCta: boolean
}

async function activeFocusInfo(page: Page): Promise<FocusInfo> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) {
      return {
        tag: el ? el.tagName.toLowerCase() : 'none',
        id: '',
        cls: '',
        text: '',
        ariaLabel: '',
        inputName: '',
        inputType: '',
        href: '',
        outlineStyle: 'none',
        outlineWidth: '0px',
        outlineColor: '',
        boxShadow: 'none',
        borderTopColor: '',
        textDecorationLine: 'none',
        focusVisible: false,
        inNav: false,
        navToggler: false,
        isDashCta: false,
      }
    }
    const style = getComputedStyle(el)
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      cls: typeof el.className === 'string' ? el.className : '',
      text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50),
      ariaLabel: el.getAttribute('aria-label') || '',
      inputName: el.getAttribute('name') || '',
      inputType: el.getAttribute('type') || '',
      href: el.getAttribute('href') || '',
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
      borderTopColor: style.borderTopColor,
      textDecorationLine: style.textDecorationLine,
      focusVisible: el.matches(':focus-visible'),
      inNav: Boolean(el.closest('aside.nav')),
      navToggler:
        el.matches('button.nav-toggler') ||
        Boolean(el.closest('.template-default__nav-toggler-wrapper')),
      isDashCta: el.matches('.dash-hello a.btn--style-primary'),
    }
  })
}

function hasOutlineOrShadow(info: FocusInfo): boolean {
  const width = parseFloat(info.outlineWidth || '0')
  const outline =
    info.outlineStyle !== 'none' &&
    width >= 1 &&
    !/rgba?\([^)]*,\s*0\s*\)$/.test(info.outlineColor)
  const shadow = Boolean(info.boxShadow) && info.boxShadow !== 'none'
  return info.focusVisible && (outline || shadow)
}

function focusIndicatorVisible(info: FocusInfo): boolean {
  return hasOutlineOrShadow(info)
}

/** 链接（含侧边导航项）允许以 computed text-decoration underline 作为焦点可见指示（Payload 默认链接焦点样式）。 */
function linkFocusIndicatorVisible(info: FocusInfo): boolean {
  const underline = info.textDecorationLine.includes('underline')
  return info.focusVisible && (hasOutlineOrShadow(info) || underline)
}

function describeFocus(info: FocusInfo): string {
  const label = info.ariaLabel || info.text || info.inputName || info.inputType || info.id
  return `${info.tag}${info.cls ? `.${info.cls.split(/\s+/)[0]}` : ''}(${label})`
}

async function assertDialogWithinViewport(page: Page, selector: string, label: string) {
  const viewport = page.viewportSize()
  expect(viewport, '视口应有尺寸').not.toBeNull()
  const box = await page.locator(selector).first().boundingBox()
  expect(box, `${label} 应有可见边界`).not.toBeNull()
  const { width, height } = viewport as { width: number; height: number }
  const b = box as { x: number; y: number; width: number; height: number }
  expect(b.x, `${label} 左侧超出视口（x=${b.x}）`).toBeGreaterThanOrEqual(-1)
  expect(b.y, `${label} 顶部超出视口（y=${b.y}）`).toBeGreaterThanOrEqual(-1)
  expect(b.x + b.width, `${label} 右侧超出视口（right=${b.x + b.width}, viewport=${width}）`).toBeLessThanOrEqual(
    width + 1,
  )
  expect(
    b.y + b.height,
    `${label} 底部超出视口（bottom=${b.y + b.height}, viewport=${height}）`,
  ).toBeLessThanOrEqual(height + 1)
}

test.describe('登录页可访问性（未登录上下文，AC-008）', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('登录页无横向溢出、文本对比度达标、键盘可达表单与提交按钮', async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto('/admin/login')
    await expect(page.locator('form.login__form')).toBeVisible({ timeout: 120_000 })

    await assertNoPageOverflow(page, '登录页')
    await assertTextContrast(page, '登录页')

    // 输入框焦点态在 Payload 默认样式下表现为描边色变化（outline: 0），先记录未聚焦描边色用于对比
    const baselineEmailBorder = await page
      .locator('input[name="email"]')
      .evaluate((el) => getComputedStyle(el).borderTopColor)
    const baselinePasswordBorder = await page
      .locator('input[name="password"]')
      .evaluate((el) => getComputedStyle(el).borderTopColor)

    // 键盘 Tab 遍历：邮箱 → 密码 → 提交按钮均可达，且获得可见焦点态
    const seen: FocusInfo[] = []
    for (let i = 0; i < 20; i += 1) {
      await page.keyboard.press('Tab')
      seen.push(await activeFocusInfo(page))
    }
    const email = seen.find((info) => info.tag === 'input' && info.inputName === 'email')
    const password = seen.find((info) => info.tag === 'input' && info.inputName === 'password')
    const submit = seen.find((info) => info.tag === 'button' && info.inputType === 'submit')
    expect(email, `Tab 应可达邮箱输入框；实际轨迹：${seen.map(describeFocus).join(' → ')}`).toBeTruthy()
    expect(password, 'Tab 应可达密码输入框').toBeTruthy()
    expect(submit, 'Tab 应可达登录提交按钮').toBeTruthy()
    const emailFocus = email as FocusInfo
    const passwordFocus = password as FocusInfo
    expect(
      emailFocus.focusVisible &&
        (hasOutlineOrShadow(emailFocus) || emailFocus.borderTopColor !== baselineEmailBorder),
      `邮箱输入框焦点应可见：focus-visible=${emailFocus.focusVisible} border=${emailFocus.borderTopColor}（基线 ${baselineEmailBorder}）`,
    ).toBe(true)
    expect(
      passwordFocus.focusVisible &&
        (hasOutlineOrShadow(passwordFocus) || passwordFocus.borderTopColor !== baselinePasswordBorder),
      `密码输入框焦点应可见：focus-visible=${passwordFocus.focusVisible} border=${passwordFocus.borderTopColor}（基线 ${baselinePasswordBorder}）`,
    ).toBe(true)
    expect(
      focusIndicatorVisible(submit as FocusInfo),
      `登录提交按钮焦点轮廓应可见：outline=${(submit as FocusInfo).outlineStyle} ${(submit as FocusInfo).outlineWidth}`,
    ).toBe(true)
  })
})

test.describe('后台关键页可访问性度量（复用 admin-setup 登录态，AC-008）', () => {
  test('8 个关键后台页面无横向溢出且可见文本对比度达标（双视口）', async ({ page }, testInfo) => {
    test.setTimeout(600_000)
    expect(createdIds, 'beforeAll 应已创建度量数据').not.toBeNull()
    const targets = adminPages(createdIds as CreatedIds)
    const viewport = testInfo.project.use.viewport
    const suffix = viewport ? `${viewport.width}×${viewport.height}` : ''

    for (const target of targets) {
      await waitForTarget(page, target.path, target.ready)
      await assertNoPageOverflow(page, `${target.name}（${suffix}）`)
      const result = await assertTextContrast(page, `${target.name}（${suffix}）`)
      testInfo.annotations.push({
        type: 'contrast-samples',
        description: `${target.name}（${suffix}）：检查 ${result.checked} 条文本，跳过渐变背景 ${result.skippedGradient} 条、必填标记 ${result.requiredMarkers} 个`,
      })
    }
  })

  test('键盘 Tab 可达侧边导航与 Dashboard 主要操作，焦点轮廓可见（AC-008）', async ({ page }) => {
    test.setTimeout(300_000)
    await page.goto('/admin')
    await expect(page.locator('.dash-view')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.dash-stat[data-stat="posts"] .stat__num')).toBeVisible({
      timeout: 60_000,
    })
    const nav = page.locator('aside.nav')
    await expect(nav).toHaveClass(/nav--nav-hydrated/, { timeout: 60_000 })

    let foundToggler = false
    let foundNavLink = false
    let foundCta = false
    const trail: string[] = []

    for (let i = 0; i < 120 && !(foundNavLink && foundCta); i += 1) {
      await page.keyboard.press('Tab')
      const info = await activeFocusInfo(page)
      if (!trail.length || trail[trail.length - 1] !== describeFocus(info)) {
        trail.push(describeFocus(info))
      }

      // 1) 侧栏折叠视口（≤1440px）：Tab 先到达 nav-toggler，Enter 展开导航
      if (!foundToggler && info.navToggler) {
        foundToggler = true
        expect(
          focusIndicatorVisible(info),
          `侧栏展开按钮应显示可见焦点：outline=${info.outlineStyle} ${info.outlineWidth} / shadow=${info.boxShadow}`,
        ).toBe(true)
        await page.keyboard.press('Enter')
        await expect(nav).toHaveClass(/nav--nav-open/, { timeout: 30_000 })
        await expect(nav).not.toHaveAttribute('inert', '')
        continue
      }

      // 2) 展开后 Tab 进入侧边导航链接（aside.nav 内 <a>）
      if (foundToggler && !foundNavLink && info.inNav && info.tag === 'a') {
        foundNavLink = true
        expect(
          linkFocusIndicatorVisible(info),
          `侧边导航项「${info.text}」焦点应可见：outline=${info.outlineStyle} ${info.outlineWidth} / shadow=${info.boxShadow} / text-decoration=${info.textDecorationLine}`,
        ).toBe(true)
        expect(info.href, '侧边导航项应带有效 href').toMatch(/^\/admin/)
        continue
      }

      // 3) 主内容主要操作：Dashboard「写文章」主按钮
      if (!foundCta && info.isDashCta) {
        foundCta = true
        expect(
          focusIndicatorVisible(info),
          `Dashboard 主操作「写文章」焦点轮廓应可见：outline=${info.outlineStyle} ${info.outlineWidth} / shadow=${info.boxShadow}`,
        ).toBe(true)
        expect(info.href).toBe('/admin/collections/posts/create')
      }
    }

    const trailText = trail.join(' → ')
    expect(foundToggler, `Tab 应可达侧栏展开按钮；实际轨迹：${trailText}`).toBe(true)
    expect(foundNavLink, `Tab 应可达侧边导航项；实际轨迹：${trailText}`).toBe(true)
    expect(foundCta, `Tab 应可达 Dashboard 主操作「写文章」；实际轨迹：${trailText}`).toBe(true)
  })

  test('弹层冒烟：Markdown 导入弹窗与媒体选择器无页面溢出、位于视口内且可关闭（AC-008）', async ({
    page,
  }) => {
    test.setTimeout(360_000)
    const ids = createdIds as CreatedIds
    await page.goto(`/admin/collections/posts/${ids.postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.immersive-title-input')).toBeVisible({ timeout: 60_000 })

    // ---- 1) Markdown 导入弹窗（沉浸写作 Markdown 工具栏「插入 → 导入 Markdown」） ----
    await page.locator('select[aria-label="正文格式"]').selectOption('markdown')
    await expect(page.locator('.immersive-milkdown-root .ProseMirror')).toBeVisible({
      timeout: 90_000,
    })
    // 沉浸写作同时挂载 Lexical 与 Markdown 两套工具栏（未激活的一套隐藏），只操作可见的 Markdown 工具栏
    await page.locator('button[aria-label="插入"]:visible').click()
    await expect(page.locator('.editor-toolbar__menu[role="menu"]:visible')).toBeVisible({
      timeout: 15_000,
    })
    await page.locator('.editor-toolbar__menu-item:visible', { hasText: '导入 Markdown' }).click()
    const importOverlay = page.locator('.markdown-import-overlay')
    await expect(importOverlay).toBeVisible({ timeout: 30_000 })
    await expect(importOverlay.locator('.markdown-import-dialog')).toBeVisible()
    // 弹窗处于最上层：命中测试中心点为弹窗内元素（未被其他元素遮挡）
    const importBox = await page.locator('.markdown-import-dialog').boundingBox()
    expect(importBox).not.toBeNull()
    const importTopmost = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y)
      return Boolean(el?.closest('.markdown-import-dialog'))
    }, { x: (importBox as { x: number; width: number }).x + (importBox as { width: number }).width / 2, y: (importBox as { y: number; height: number }).y + 10 })
    expect(importTopmost, 'Markdown 导入弹窗应位于最上层无遮挡').toBe(true)
    await assertNoPageOverflow(page, 'Markdown 导入弹窗打开时')
    await assertDialogWithinViewport(page, '.markdown-import-dialog', 'Markdown 导入弹窗')
    await page.locator('.markdown-import-close').click()
    await expect(importOverlay).toBeHidden({ timeout: 15_000 })

    // ---- 2) 媒体选择器（沉浸写作元数据抽屉「从媒体库选择」） ----
    await page.locator('.immersive-btn.is-drawer-toggle').click()
    await expect(page.locator('.immersive-drawer.is-open')).toBeVisible({ timeout: 30_000 })
    await page.locator('.immersive-cover-actions button', { hasText: '从媒体库选择' }).click()
    const picker = page.locator('.media-picker-overlay')
    await expect(picker).toBeVisible({ timeout: 60_000 })
    const pickerDialog = page.locator('.media-picker')
    await expect(pickerDialog).toBeVisible()
    const pickerBox = await pickerDialog.boundingBox()
    expect(pickerBox).not.toBeNull()
    const pickerTopmost = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y)
      return Boolean(el?.closest('.media-picker'))
    }, { x: (pickerBox as { x: number; width: number }).x + 24, y: (pickerBox as { y: number; height: number }).y + 24 })
    expect(pickerTopmost, '媒体选择器弹窗应位于最上层无遮挡').toBe(true)
    await expect(page.locator('.media-picker-close')).toBeVisible()
    await expect(page.locator('.media-picker-close')).toBeEnabled()
    await assertNoPageOverflow(page, '媒体选择器打开时')
    await assertDialogWithinViewport(page, '.media-picker', '媒体选择器')
    await page.locator('.media-picker-close').click()
    await expect(picker).toBeHidden({ timeout: 15_000 })
  })
})
