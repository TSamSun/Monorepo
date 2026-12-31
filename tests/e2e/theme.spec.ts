import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contrastRatio } from '../helpers/contrast'

// FEAT-001 T-002 主题切换改太阳/月亮两态图标并收口 system
// 覆盖测试：T-01~T-05、T-07、T-17、T-18、T-20、T-N1~T-N4（test-strategy.md §5/§6、api-contract.md §2/§3/§5）
// 口径：断言行为（data-theme / aria-pressed / 存储值），不断言 data-theme-mode 字面量（OI-3）。
// 存储种子一律经 context.addInitScript 在页面脚本执行前写入/覆写。

const STORAGE_KEY = 'aicoglab-theme'
const DESKTOP_GROUP = '.header-actions .theme-switch'
const MOBILE_GROUP = '.mobile-theme-switch .theme-switch'
// 与 CSS 变量一致：亮色 --bg #f2f1ec、暗色 --bg #0e1412（style-07b.css :root / style-07b-extra.css html[data-theme="dark"]）
const LIGHT_BG = 'rgb(242, 241, 236)'
const DARK_BG = 'rgb(14, 20, 18)'

type ThemeSet = 'light' | 'dark'

interface ButtonState {
  set: string | null
  pressed: string | null
  active: boolean
  group: 'header' | 'mobile' | 'other'
}

interface ThemeState {
  theme: string | null
  colorScheme: string
  bodyBg: string
  storage: string | null
  buttons: ButtonState[]
}

/** 以 initScript 写入存储种子（null 表示不写；首访场景直接依赖新 context 的空存储）。 */
async function seedTheme(context: BrowserContext, value: 'light' | 'dark' | 'system' | 'banana'): Promise<void> {
  await context.addInitScript(
    ({ key, val }) => {
      try {
        window.localStorage.setItem(key, val)
      } catch {
        // 忽略
      }
    },
    { key: STORAGE_KEY, val: value },
  )
}

/**
 * 记录 html[data-theme] 的变更序列（含首帧首次赋值），用于验证「无先亮后暗跳变」。
 * 仅用于 T-N2；T-20 用同样的 initScript（在最早时机观察 head 脚本结果）。
 */
async function recordThemeHistory(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const w = window as unknown as { __themeHistory?: string[] }
    w.__themeHistory = []
    const record = () => {
      const el = document.documentElement
      const value = el && el.dataset ? el.dataset.theme : undefined
      const list = w.__themeHistory
      if (value && list && list[list.length - 1] !== value) list.push(value)
    }
    new MutationObserver(record).observe(document, {
      attributes: true,
      attributeFilter: ['data-theme'],
      subtree: true,
      childList: true,
    })
  })
}

async function readThemeState(page: Page): Promise<ThemeState> {
  return page.evaluate((key) => {
    const html = document.documentElement
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-set]'))
    return {
      theme: html.dataset.theme ?? null,
      colorScheme: html.style.colorScheme,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      storage: (() => {
        try {
          return window.localStorage.getItem(key)
        } catch {
          return '__unavailable__'
        }
      })(),
      buttons: buttons.map((btn) => ({
        set: btn.getAttribute('data-theme-set'),
        pressed: btn.getAttribute('aria-pressed'),
        active: btn.classList.contains('is-active'),
        group: btn.closest('.header-actions')
          ? ('header' as const)
          : btn.closest('.mobile-theme-switch')
            ? ('mobile' as const)
            : ('other' as const),
      })),
    }
  }, STORAGE_KEY)
}

/** 断言两个切换组（桌面 + 移动，共 4 枚按钮）的 aria-pressed / is-active 均指向 resolved 对应图标。 */
function expectSelected(state: ThemeState, resolved: ThemeSet): void {
  for (const group of ['header', 'mobile'] as const) {
    const groupButtons = state.buttons.filter((btn) => btn.group === group)
    expect(groupButtons, `${group} 按钮数量`).toHaveLength(2)
    for (const btn of groupButtons) {
      const selected = btn.set === resolved
      expect(btn.pressed, `${group} ${btn.set} aria-pressed`).toBe(String(selected))
      expect(btn.active, `${group} ${btn.set} is-active`).toBe(selected)
    }
  }
}

function desktopButton(page: Page, set: ThemeSet): Locator {
  return page.locator(`${DESKTOP_GROUP} button[data-theme-set="${set}"]`)
}

function mobileButton(page: Page, set: ThemeSet): Locator {
  return page.locator(`${MOBILE_GROUP} button[data-theme-set="${set}"]`)
}

test.describe('主题切换（theme.spec）', () => {
  // ---------- T-01 AC-001 ----------
  test('T-01 AC-001 主题切换组恰 2 枚图标按钮、按钮内仅 1 个 SVG 且无文字节点', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(DESKTOP_GROUP)).toBeVisible()

    for (const groupSelector of [DESKTOP_GROUP, MOBILE_GROUP]) {
      const group = page.locator(groupSelector)
      await expect(group.locator('button'), `${groupSelector} 按钮数`).toHaveCount(2)
      await expect(group.locator('[data-theme-set="light"]')).toHaveCount(1)
      await expect(group.locator('[data-theme-set="dark"]')).toHaveCount(1)
      await expect(group.locator('[data-theme-set="system"]')).toHaveCount(0)

      const sets = await group
        .locator('button')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-theme-set')))
      expect([...sets].sort()).toEqual(['dark', 'light'])

      for (const set of ['light', 'dark'] as const) {
        const btn = group.locator(`button[data-theme-set="${set}"]`)
        await expect(btn.locator('svg')).toHaveCount(1)
        const text = (await btn.textContent()) ?? ''
        expect(text.trim(), `${groupSelector} ${set} 无文字节点`).toBe('')
        for (const word of ['亮', '暗', '系统', '跟随系统']) {
          expect(text).not.toContain(word)
        }
        // 按钮内只有 svg 子元素（无 span 等文字载体）
        const childTags = await btn.evaluate((el) => Array.from(el.children).map((c) => c.tagName.toLowerCase()))
        expect(childTags).toEqual(['svg'])
        // SVG 属性契约：aria-hidden + focusable=false + stroke=currentColor（api-contract §2.1 / architecture §5.1）
        const svgAttrs = await btn.locator('svg').evaluate((el) => ({
          ariaHidden: el.getAttribute('aria-hidden'),
          focusable: el.getAttribute('focusable'),
          stroke: el.getAttribute('stroke'),
        }))
        expect(svgAttrs).toEqual({ ariaHidden: 'true', focusable: 'false', stroke: 'currentColor' })
      }
    }
  })

  // ---------- T-02 AC-002 ----------
  test('T-02 AC-002 点击太阳图标按钮 → 亮色主题、太阳选中、4 枚按钮同步', async ({ page }) => {
    await page.goto('/')
    const sun = desktopButton(page, 'light')
    const moon = desktopButton(page, 'dark')
    await expect(sun.locator('svg')).toHaveCount(1)
    await expect(moon.locator('svg')).toHaveCount(1)

    // 先切暗作为前置，保证随后点击太阳是可见变化
    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await sun.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const state = await readThemeState(page)
    expect(state.bodyBg).toBe(LIGHT_BG)
    expect(state.colorScheme).toBe('light')
    expect(state.storage).toBe('light')
    expectSelected(state, 'light')
  })

  // ---------- T-03 AC-003 ----------
  test('T-03 AC-003 点击月亮图标按钮 → 暗色主题、月亮选中；再点太阳回亮色（往返幂等）', async ({ page }) => {
    await page.goto('/')
    const sun = desktopButton(page, 'light')
    const moon = desktopButton(page, 'dark')
    await expect(sun.locator('svg')).toHaveCount(1)
    await expect(moon.locator('svg')).toHaveCount(1)

    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const darkState = await readThemeState(page)
    expect(darkState.bodyBg).toBe(DARK_BG)
    expect(darkState.colorScheme).toBe('dark')
    expect(darkState.storage).toBe('dark')
    expectSelected(darkState, 'dark')

    await sun.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const lightState = await readThemeState(page)
    expect(lightState.bodyBg).toBe(LIGHT_BG)
    expect(lightState.storage).toBe('light')
    expectSelected(lightState, 'light')
  })

  // ---------- T-04 AC-004 ----------
  test('T-04 AC-004 显式选暗后刷新、跨页重访仍保持暗色与月亮选中', async ({ page }) => {
    await page.goto('/')
    const moon = desktopButton(page, 'dark')
    await expect(moon.locator('svg')).toHaveCount(1)
    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)).toBe('dark')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const reloaded = await readThemeState(page)
    expect(reloaded.bodyBg).toBe(DARK_BG)
    expectSelected(reloaded, 'dark')

    // 跨页：/works 再回首页仍保留（FEAT-006 T-003：跨页目标由 /products 迁往 /works）
    const worksResponse = await page.goto('/works')
    expect(worksResponse?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const worksState = await readThemeState(page)
    expectSelected(worksState, 'dark')

    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const homeState = await readThemeState(page)
    expectSelected(homeState, 'dark')
    expect(homeState.storage).toBe('dark')
  })

  // ---------- T-05 AC-005 ----------
  test('T-05 AC-005 全页主题控件收口：4 枚 [data-theme-set] 仅 light/dark、无 system 入口与「系统」文案', async ({
    page,
  }) => {
    await page.goto('/')

    const all = page.locator('[data-theme-set]')
    await expect(all).toHaveCount(4)
    const sets = await all.evaluateAll((els) => els.map((el) => el.getAttribute('data-theme-set')))
    expect(new Set(sets)).toEqual(new Set(['light', 'dark']))
    await expect(page.locator('[data-theme-set="system"]')).toHaveCount(0)

    // 主题控件范围内无「系统 / 跟随系统」文案；`role=group` 主题组内无文字按钮
    const themeGroups = page.locator('[role="group"][aria-label="主题切换"]')
    await expect(themeGroups).toHaveCount(2)
    const groupTexts = await themeGroups.allTextContents()
    for (const text of groupTexts) {
      expect(text).not.toContain('系统')
      expect(text).not.toContain('跟随系统')
    }
    // `.theme-switch` 容器自身（不含移动「主题」行标签）无任何文字节点
    for (const groupSelector of [DESKTOP_GROUP, MOBILE_GROUP]) {
      const text = ((await page.locator(groupSelector).textContent()) ?? '').trim()
      expect(text, `${groupSelector} 无文字节点`).toBe('')
    }

    // 移动面板展开后复查（仅移动视口可展开面板）
    const size = page.viewportSize()
    if (size && size.width <= 960) {
      await page.locator('[data-nav-toggle]').click()
      await expect(page.locator('[data-mobile-nav]')).toBeVisible()
      await expect(all).toHaveCount(4)
      await expect(page.locator('[data-theme-set="system"]')).toHaveCount(0)
      const mobileText = ((await page.locator(MOBILE_GROUP).textContent()) ?? '').trim()
      expect(mobileText).toBe('')
      const panelText = (await page.locator('.mobile-theme-switch').textContent()) ?? ''
      expect(panelText).toContain('主题')
      expect(panelText).not.toContain('系统')
    }
  })

  // ---------- T-07 AC-007 ----------
  test.describe('T-07 AC-007 未显式选择跟随系统、显式选择后固定', () => {
    test.describe('系统偏好深色', () => {
      test.use({ colorScheme: 'dark' })

      test('T-07① 首访（无存储）→ 暗色且月亮选中', async ({ page }) => {
        await page.goto('/')
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
        const state = await readThemeState(page)
        expect(state.bodyBg).toBe(DARK_BG)
        expectSelected(state, 'dark')
        // 加载不产生存储写入（data-model §2）
        expect(state.storage).toBeNull()
      })

      test('T-07① 存量 system 种子 → 同样暗色且月亮选中、存量值不被改写', async ({ page, context }) => {
        await seedTheme(context, 'system')
        await page.goto('/')
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
        const state = await readThemeState(page)
        expect(state.bodyBg).toBe(DARK_BG)
        expectSelected(state, 'dark')
        // 零迁移：加载不改写存量 system 值
        expect(state.storage).toBe('system')
      })
    })

    test('T-07② 显式点选亮色后固定，系统偏好再变暗不自动切换', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' })
      await page.goto('/')
      const sun = desktopButton(page, 'light')
      await expect(sun.locator('svg')).toHaveCount(1)
      await sun.click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)).toBe('light')

      await page.emulateMedia({ colorScheme: 'dark' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      const state = await readThemeState(page)
      expect(state.bodyBg).toBe(LIGHT_BG)
      expectSelected(state, 'light')
      expect(state.storage).toBe('light')
    })

    test('T-07③ 未显式选择时系统偏好变化 → 主题与选中图标跟随，且不写存储', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      expectSelected(await readThemeState(page), 'dark')

      await page.emulateMedia({ colorScheme: 'light' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      const lightState = await readThemeState(page)
      expect(lightState.bodyBg).toBe(LIGHT_BG)
      expectSelected(lightState, 'light')
      expect(lightState.storage).toBeNull()

      await page.emulateMedia({ colorScheme: 'dark' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      expectSelected(await readThemeState(page), 'dark')
      expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)).toBeNull()
    })
  })

  // ---------- T-17 AC-020 ----------
  test('T-17 AC-020 4 枚按钮均有可访问名称、SVG 对辅助技术隐藏、键盘 Tab/Enter/Space 可用', async ({ page }) => {
    await page.goto('/')
    const buttons = page.locator('[data-theme-set]')
    await expect(buttons).toHaveCount(4)

    const meta = await buttons.evaluateAll((els) =>
      els.map((el) => ({
        set: el.getAttribute('data-theme-set'),
        label: el.getAttribute('aria-label'),
        title: el.getAttribute('title'),
        svgCount: el.querySelectorAll('svg').length,
        svgAriaHidden: Array.from(el.querySelectorAll('svg')).map((s) => s.getAttribute('aria-hidden')),
      })),
    )
    for (const item of meta) {
      const expectedLabel = item.set === 'light' ? '亮色主题' : '暗色主题'
      expect(item.label, `${item.set} aria-label`).toBe(expectedLabel)
      expect(item.title, `${item.set} title`).toBe(expectedLabel)
      expect(item.svgCount, `${item.set} svg 数`).toBe(1)
      expect(item.svgAriaHidden).toEqual(['true'])
    }

    // 键盘：Tab 序列可达桌面组两枚按钮（当前视口下 header 主题组均可见）
    const activeSet = () =>
      page.evaluate(() => document.activeElement?.getAttribute('data-theme-set') ?? null)

    let reachedLight = false
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab')
      if ((await activeSet()) === 'light') {
        reachedLight = true
        break
      }
    }
    expect(reachedLight, 'Tab 可达亮色主题按钮').toBe(true)
    expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible') ?? false)).toBe(true)

    // Enter 触发切换（默认亮色；Enter 后仍 light，选中态暴露 aria-pressed）
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expectSelected(await readThemeState(page), 'light')

    // Tab 到暗色按钮（下一枚）
    await page.keyboard.press('Tab')
    expect(await activeSet()).toBe('dark')
    await page.keyboard.press('Space')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expectSelected(await readThemeState(page), 'dark')

    // Shift+Tab 回亮色按钮，Enter 从暗切回亮
    await page.keyboard.press('Shift+Tab')
    expect(await activeSet()).toBe('light')
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expectSelected(await readThemeState(page), 'light')
  })

  // ---------- T-18 AC-021 ----------
  test('T-18 AC-021 亮/暗 × 选中/未选中：图标对比度 ≥3:1 且选中与未选中底色可区分', async ({ page }) => {
    await page.goto('/')
    const sun = desktopButton(page, 'light')
    const moon = desktopButton(page, 'dark')
    await expect(sun.locator('svg')).toHaveCount(1)
    await expect(moon.locator('svg')).toHaveCount(1)
    // 关闭按钮颜色/背景过渡动画，保证取色为终态计算值（避免采到 .18s transition 中间帧）
    await page.addStyleTag({ content: '.theme-switch button { transition: none !important; }' })

    // 视觉状态尺寸契约（api-contract §2.2）：按钮 34×28px、图标 15×15px
    const sizes = await page.locator(`${DESKTOP_GROUP} button`).first().evaluate((el) => {
      const btn = el.getBoundingClientRect()
      const svg = el.querySelector('svg')?.getBoundingClientRect()
      return {
        btnW: Math.round(btn.width),
        btnH: Math.round(btn.height),
        svgW: svg ? Math.round(svg.width) : 0,
        svgH: svg ? Math.round(svg.height) : 0,
      }
    })
    expect(sizes).toEqual({ btnW: 34, btnH: 28, svgW: 15, svgH: 15 })

    interface Sample {
      color: string
      iconColor: string
      bg: string
    }
    const sample = (btn: Locator): Promise<Sample> =>
      btn.evaluate((el) => {
        const cs = getComputedStyle(el)
        const icon = el.querySelector('svg')
        const iconColor = icon ? getComputedStyle(icon).color : cs.color
        const isTransparent = (value: string) =>
          value === 'transparent' || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(value)
        let bg = cs.backgroundColor
        if (isTransparent(bg)) {
          const container = el.closest('.theme-switch')
          bg = container
            ? getComputedStyle(container).backgroundColor
            : getComputedStyle(document.body).backgroundColor
        }
        return { color: cs.color, iconColor, bg }
      })

    // 亮色主题（默认）
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const lightSelected = await sample(sun)
    const lightIdle = await sample(moon)

    // 切暗色主题
    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const darkSelected = await sample(moon)
    const darkIdle = await sample(sun)

    const combos: Array<[string, Sample]> = [
      ['亮色/选中', lightSelected],
      ['亮色/未选中', lightIdle],
      ['暗色/选中', darkSelected],
      ['暗色/未选中', darkIdle],
    ]
    for (const [name, s] of combos) {
      const ratio = contrastRatio(s.iconColor, s.bg)
      expect(ratio, `${name} 对比度（icon ${s.iconColor} on ${s.bg}）`).toBeGreaterThanOrEqual(3)
      // 图标 currentColor 继承按钮色
      expect(s.iconColor, `${name} 图标随 currentColor`).toBe(s.color)
    }

    // 选中/未选中底色不同（可区分）
    expect(lightSelected.bg).not.toBe(lightIdle.bg)
    expect(darkSelected.bg).not.toBe(darkIdle.bg)
    // 亮/暗主题下面板底色随变量切换
    expect(lightSelected.bg).not.toBe(darkSelected.bg)
  })

  // ---------- T-20 AC-023 ----------
  test.describe('T-20 AC-023 首帧按存储主题着色（无闪变）', () => {
    test('T-20 已保存暗色偏好（系统浅色）→ 首帧即 data-theme=dark', async ({ page, context }) => {
      await seedTheme(context, 'dark')
      await recordThemeHistory(context)
      await page.goto('/', { waitUntil: 'commit' })
      // 尽早读取：等待 html 出现 data-theme 的第一时刻
      const handle = await page.waitForFunction(() => {
        const el = document.documentElement
        return el && el.dataset.theme ? el.dataset.theme : false
      })
      expect(await handle.jsonValue()).toBe('dark')
      await page.waitForLoadState('load')
      const history = await page.evaluate(
        () => (window as unknown as { __themeHistory?: string[] }).__themeHistory ?? [],
      )
      expect(history[0], '首帧首次着色即为 dark').toBe('dark')
      expect(history).not.toContain('light')
    })

    test('T-20 静态：服务 HTML 的 head 内联脚本位于 body/样式之前且含存储读取', async ({ request }) => {
      const response = await request.get('/')
      expect(response.status()).toBe(200)
      const html = await response.text()

      const themeIdx = html.indexOf('aicoglab-theme')
      expect(themeIdx, 'HTML 含主题存储键读取脚本').toBeGreaterThan(-1)

      // 该脚本所属 <script> 标签为内联脚本（无 src）
      const scriptStart = html.lastIndexOf('<script', themeIdx)
      const scriptEnd = html.indexOf('</script>', themeIdx)
      expect(scriptStart).toBeGreaterThan(-1)
      expect(scriptEnd).toBeGreaterThan(themeIdx)
      const scriptTag = html.slice(scriptStart, html.indexOf('>', scriptStart) + 1)
      expect(scriptTag).not.toContain('src=')
      const scriptBody = html.slice(scriptStart, scriptEnd)
      expect(scriptBody).toContain('localStorage')
      expect(scriptBody).toContain('matchMedia')
      expect(scriptBody).toContain('prefers-color-scheme')

      const headEnd = html.indexOf('</head>')
      const bodyStart = html.indexOf('<body')
      expect(headEnd).toBeGreaterThan(-1)
      expect(bodyStart).toBeGreaterThan(headEnd)
      // 位于 body 之前、head 内
      expect(themeIdx).toBeLessThan(headEnd)
      expect(themeIdx).toBeLessThan(bodyStart)
      // 位于样式（链接样式表 / 内联 style）之前
      for (const marker of ['<link rel="stylesheet"', '<style']) {
        const styleIdx = html.indexOf(marker)
        if (styleIdx >= 0) expect(themeIdx, `脚本应先于 ${marker}`).toBeLessThan(styleIdx)
      }
    })
  })

  // ---------- T-N1 非法存储值 ----------
  test.describe('T-N1 非法存储值回退内部 system', () => {
    test.use({ colorScheme: 'dark' })

    test('T-N1 存储值 banana → 按 colorScheme 解析为暗色、月亮选中、无控制台错误', async ({ page, context }) => {
      const pageErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      await seedTheme(context, 'banana')
      await page.goto('/')

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      const state = await readThemeState(page)
      expect(state.bodyBg).toBe(DARK_BG)
      expectSelected(state, 'dark')
      expect(pageErrors).toEqual([])
    })
  })

  // ---------- T-N2 localStorage 不可用 ----------
  test.describe('T-N2 localStorage 不可用（隐私模式模拟）', () => {
    test.use({ colorScheme: 'dark' })

    test('T-N2 存储抛出 → 首帧按系统偏好暗色（head 与 site.js 一致无跳变）、点选会话内生效、刷新回系统解析', async ({
      page,
      context,
    }) => {
      const pageErrors: string[] = []
      page.on('pageerror', (error) => pageErrors.push(error.message))

      await context.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() {
            throw new DOMException('localStorage disabled', 'SecurityError')
          },
        })
      })
      await recordThemeHistory(context)

      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      const history = await page.evaluate(
        () => (window as unknown as { __themeHistory?: string[] }).__themeHistory ?? [],
      )
      // 首帧即 dark，不得出现先 light 再 dark 的跳变（guard catch 分支按 mql 解析）
      expect(history).toEqual(['dark'])

      const initial = await readThemeState(page)
      expect(initial.bodyBg).toBe(DARK_BG)
      expectSelected(initial, 'dark')

      // 会话内点选仍即时生效（写入失败被吞错）
      const sun = desktopButton(page, 'light')
      await expect(sun.locator('svg')).toHaveCount(1)
      await sun.click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      expectSelected(await readThemeState(page), 'light')

      // 刷新后无持久化 → 回到系统解析 dark
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      expectSelected(await readThemeState(page), 'dark')
      const reloadedHistory = await page.evaluate(
        () => (window as unknown as { __themeHistory?: string[] }).__themeHistory ?? [],
      )
      expect(reloadedHistory).toEqual(['dark'])
      expect(pageErrors).toEqual([])
    })
  })

  // ---------- T-N3 系统偏好变化跟随 / 显式固定 ----------
  test('T-N3 未显式选择时系统偏好变化跟随；显式点选后固定（与 T-07 互为正反）', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expectSelected(await readThemeState(page), 'dark')

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expectSelected(await readThemeState(page), 'light')

    // 显式点选月亮 → 固定暗色
    const moon = desktopButton(page, 'dark')
    await expect(moon.locator('svg')).toHaveCount(1)
    await moon.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)).toBe('dark')

    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const finalState = await readThemeState(page)
    expectSelected(finalState, 'dark')
    expect(finalState.storage).toBe('dark')
  })

  // ---------- T-N4 连点 / 双击幂等 ----------
  test('T-N4 连点 5 次与双击幂等：终态与单击一致、存储终值正确、无错误', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.goto('/')
    const sun = desktopButton(page, 'light')
    const moon = desktopButton(page, 'dark')
    await expect(sun.locator('svg')).toHaveCount(1)
    await expect(moon.locator('svg')).toHaveCount(1)

    for (let i = 0; i < 5; i += 1) {
      await moon.click()
    }
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const afterMoon = await readThemeState(page)
    expect(afterMoon.storage).toBe('dark')
    expectSelected(afterMoon, 'dark')
    expect(afterMoon.buttons).toHaveLength(4)

    await sun.dblclick()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    const afterSun = await readThemeState(page)
    expect(afterSun.storage).toBe('light')
    expectSelected(afterSun, 'light')
    expect(pageErrors).toEqual([])
  })
})
