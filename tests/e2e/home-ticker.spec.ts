import { expect, test, type Page } from '@playwright/test'

// FEAT-002 T-001 首页国学名句 ticker 在 prefers-reduced-motion: reduce 下仍保持横向滚动
// 来源：docs/features/FEAT-002/07-changes/CR-001.md（方案 A）
// 覆盖 AC：AC-001（默认偏好下桌面端单行横向连续滚动、12 条名句与分隔符、无缝循环、无横向溢出）、
//          AC-002（reduced-motion 下仍滚动：animation-name: ticker / play-state: running / transform 随时间变化，不再静态居中换行）、
//          AC-003（非 ticker 动效的 reduced-motion 降级与首页其余样式不回归）。
// 采样口径：直接读取 getComputedStyle + getBoundingClientRect，不做视觉截图比对。

const QUOTE_COUNT = 12

interface TrackState {
  animationName: string
  animationPlayState: string
  animationDuration: string
  animationIterationCount: string
  animationTimingFunction: string
  display: string
  flexWrap: string
  whiteSpace: string
  transform: string
  translateX: number
  trackWidth: number
  groupWidth: number
  groupHeight: number
  trackLeft: number
}

/** 读取 .ticker-track 的计算样式与几何信息（含当前 transform 的 translateX 像素值）。 */
async function readTrackState(page: Page): Promise<TrackState> {
  return page.locator('.ticker-track').evaluate((el) => {
    const cs = getComputedStyle(el)
    const track = el.getBoundingClientRect()
    const groups = Array.from(el.querySelectorAll<HTMLElement>('.ticker-group'))
    const groupBoxes = groups.map((group) => group.getBoundingClientRect())
    const rawTransform = cs.transform
    let translateX = 0
    const matrix = rawTransform.match(/^matrix\(([^)]+)\)$/)
    if (matrix) {
      const parts = matrix[1].split(',').map((value) => Number(value.trim()))
      if (parts.length === 6) translateX = parts[4]
    }
    return {
      animationName: cs.animationName,
      animationPlayState: cs.animationPlayState,
      animationDuration: cs.animationDuration,
      animationIterationCount: cs.animationIterationCount,
      animationTimingFunction: cs.animationTimingFunction,
      display: cs.display,
      flexWrap: cs.flexWrap,
      whiteSpace: cs.whiteSpace,
      transform: rawTransform,
      translateX,
      trackWidth: track.width,
      groupWidth: groupBoxes[0]?.width ?? 0,
      groupHeight: groupBoxes[0]?.height ?? 0,
      trackLeft: track.left,
    }
  })
}

/** 间隔 ms 两次采样，验证 ticker 位置持续向左变化。 */
async function expectTickerMoving(page: Page, sampleGapMs = 600): Promise<{ first: TrackState; second: TrackState }> {
  const first = await readTrackState(page)
  await page.waitForTimeout(sampleGapMs)
  const second = await readTrackState(page)
  expect(first.animationName, 'animation-name 为 ticker').toBe('ticker')
  expect(first.animationPlayState, 'animation-play-state 为 running').toBe('running')
  expect(first.animationIterationCount, '无限循环').toBe('infinite')
  expect(first.animationTimingFunction, '线性滚动').toBe('linear')
  expect(second.transform, 'transform 随时间变化').not.toBe(first.transform)
  // 向左位移：translateX 变得更小（更负）
  expect(second.translateX, `translateX 持续向左滚动（${first.translateX} → ${second.translateX}）`).toBeLessThan(
    first.translateX - 1,
  )
  return { first, second }
}

test.describe('首页 ticker 默认偏好（home-ticker.spec）', () => {
  test('AC-001 默认偏好：ticker 单行横向连续滚动、12 条名句与分隔符、无缝循环、无横向溢出', async ({
    page,
  }, testInfo) => {
    await page.goto('/')

    // 前置：默认上下文未命中 reduce（Playwright 默认 no-preference）
    const media = await page.evaluate(() => ({
      reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }))
    expect(media.reduce, '默认上下文不命中 prefers-reduced-motion: reduce').toBe(false)

    // 结构：2 组 × 12 条名句（每组 12 个分隔符），第二组 aria-hidden="true"
    const groups = page.locator('.ticker-track > .ticker-group')
    await expect(groups).toHaveCount(2)
    await expect(groups.nth(0).locator('.ticker-entry')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(1).locator('.ticker-entry')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(0).locator('.ticker-quote')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(1).locator('.ticker-quote')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(0).locator('i')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(1).locator('i')).toHaveCount(QUOTE_COUNT)
    await expect(groups.nth(1)).toHaveAttribute('aria-hidden', 'true')
    await expect(groups.nth(0)).not.toHaveAttribute('aria-hidden', /.+/)

    // 第二组（无缝循环的另一份）必须可见，不能被降级隐藏
    await expect(groups.nth(1)).toBeVisible()
    const secondDisplay = await groups.nth(1).evaluate((el) => getComputedStyle(el).display)
    expect(secondDisplay, '第二组未 display:none').not.toBe('none')

    // 滚动：animation-name ticker / running / infinite / linear，位置持续变化
    const { first, second } = await expectTickerMoving(page)
    expect(first.animationDuration, '默认偏好沿用 --ticker-duration (84s)').toBe('84s')
    expect(second.display, 'ticker-track 为 inline-flex 单行轨道').toBe('inline-flex')

    // 单行横向布局（AC-001 桌面端 ≥1024px）：nowrap、组高单行、轨道宽度为两组之和（translateX -50% 无缝）
    if (testInfo.project.name === 'desktop') {
      expect(first.flexWrap, 'track 不换行').toBe('nowrap')
      expect(first.whiteSpace, 'track 不换行（white-space: nowrap）').toBe('nowrap')
      const groupStyle = await groups.nth(0).evaluate((el) => {
        const cs = getComputedStyle(el)
        return { flexWrap: cs.flexWrap, display: cs.display }
      })
      expect(groupStyle.flexWrap, '.ticker-group 单行排列').toBe('nowrap')
      // 作为 inline-flex 轨道的 flex item，inline-flex 会被块化，计算值为 flex
      expect(['flex', 'inline-flex'], '.ticker-group 以 flex 布局单行排列').toContain(groupStyle.display)

      // 单行高度：不超过 2 行（15px × 1.5 = 22.5px 行高；三行换行降级时高度约 70px+）
      expect(first.groupHeight, `单行轨道高度（实际 ${first.groupHeight}px）`).toBeLessThan(50)

      // 无缝循环：两组宽度一致（误差 ≤1px），track 宽度 ≈ 2 × 组宽
      const groupWidths = await groups.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().width),
      )
      expect(Math.abs(groupWidths[0] - groupWidths[1]), '两组宽度一致（无缝循环）').toBeLessThanOrEqual(1)
      expect(Math.abs(first.trackWidth - groupWidths[0] * 2), 'track 宽度约 2 × 组宽').toBeLessThanOrEqual(2)
      // 轨道宽度大于视口，说明在横向滚动而非静态铺满
      const viewportWidth = page.viewportSize()?.width ?? 1440
      expect(first.trackWidth, '轨道内容宽度大于视口').toBeGreaterThan(viewportWidth)

      // 无横向溢出（.ticker overflow:hidden，页面无横向滚动条）
      const tickerOverflow = await page.locator('.ticker').evaluate((el) => getComputedStyle(el).overflowX)
      expect(tickerOverflow).toBe('hidden')
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(overflow.scrollWidth, '页面无横向溢出').toBeLessThanOrEqual(overflow.innerWidth)
    }
  })

  test('AC-003 默认偏好：首页其余样式不回归（hero / 产品区 / 主题控件与过渡正常）', async ({ page }) => {
    await page.goto('/')

    await expect(page.locator('.hero-grid')).toBeVisible()
    await expect(page.locator('#products .section-head h2')).toBeVisible()
    await expect(page.locator('.site-header')).toBeVisible()
    const btnTransition = await page.locator('.hero-actions .btn-green').evaluate((el) => getComputedStyle(el).transitionDuration)
    expect(btnTransition, '默认偏好下过渡未被压缩').toContain('0.24s')
    const htmlScroll = await page.locator('html').evaluate((el) => getComputedStyle(el).scrollBehavior)
    expect(htmlScroll, '默认偏好下 html scroll-behavior: smooth 保留').toBe('smooth')
  })
})

test.describe('首页 ticker 减少动态效果（prefers-reduced-motion: reduce）', () => {
  test.use({ reducedMotion: 'reduce' })

  test('AC-002 reduced-motion：ticker 仍横向滚动（animation-name: ticker / play-state: running / transform 随时间变化），不再静态居中换行', async ({
    page,
  }, testInfo) => {
    await page.goto('/')

    const media = await page.evaluate(() => ({
      reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }))
    expect(media.reduce, '上下文已模拟 prefers-reduced-motion: reduce').toBe(true)

    // 滚动：animation-name ticker / running / infinite / linear，位置持续变化
    const { first, second } = await expectTickerMoving(page)
    expect(first.animationDuration, 'reduced-motion 下沿用 --ticker-duration (84s)，不被压缩为 .01ms').toBe('84s')
    expect(second.display, 'ticker-track 保持 inline-flex（不再 display:block）').toBe('inline-flex')

    // 不再静态居中换行：第二组可见、flex-wrap 恢复 nowrap、项目单行
    const groups = page.locator('.ticker-track > .ticker-group')
    await expect(groups).toHaveCount(2)
    await expect(groups.nth(1)).toBeVisible()
    const reducedStyles = await page.evaluate(() => {
      const track = document.querySelector<HTMLElement>('.ticker-track')
      const group = document.querySelector<HTMLElement>('.ticker-group')
      const entry = document.querySelector<HTMLElement>('.ticker-entry')
      const item = document.querySelector<HTMLElement>('.ticker-item')
      const hiddenGroup = document.querySelector<HTMLElement>('.ticker-group[aria-hidden="true"]')
      const styleOf = (el: HTMLElement | null) => (el ? getComputedStyle(el) : null)
      return {
        track: styleOf(track) && { display: styleOf(track)!.display, width: styleOf(track)!.width, flexWrap: styleOf(track)!.flexWrap, whiteSpace: styleOf(track)!.whiteSpace },
        group: styleOf(group) && { display: styleOf(group)!.display, flexWrap: styleOf(group)!.flexWrap, whiteSpace: styleOf(group)!.whiteSpace, justifyContent: styleOf(group)!.justifyContent },
        entry: styleOf(entry) && { flexWrap: styleOf(entry)!.flexWrap },
        item: styleOf(item) && { flexWrap: styleOf(item)!.flexWrap },
        hiddenGroupDisplay: styleOf(hiddenGroup)?.display ?? null,
      }
    })
    expect(reducedStyles.hiddenGroupDisplay, '第二组未被 display:none 隐藏').not.toBe('none')
    expect(reducedStyles.track?.display, 'track 保持 inline-flex').toBe('inline-flex')
    expect(reducedStyles.track?.flexWrap, 'track 不换行').toBe('nowrap')
    expect(reducedStyles.track?.whiteSpace, 'track 不换行').toBe('nowrap')
    expect(reducedStyles.group?.flexWrap, 'group 不换行').toBe('nowrap')
    expect(reducedStyles.group?.whiteSpace, 'group 不换行').toBe('nowrap')
    expect(reducedStyles.group?.justifyContent, 'group 不再居中').not.toBe('center')
    expect(reducedStyles.entry?.flexWrap, 'entry 不换行').toBe('nowrap')
    expect(reducedStyles.item?.flexWrap, 'item 不换行').toBe('nowrap')

    if (testInfo.project.name === 'desktop') {
      // 单行高度（静态三行换行降级时为 70px+）
      expect(first.groupHeight, `单行轨道高度（实际 ${first.groupHeight}px）`).toBeLessThan(50)
      // 轨道宽度大于视口，无横向溢出
      const viewportWidth = page.viewportSize()?.width ?? 1440
      expect(first.trackWidth, '轨道内容宽度大于视口').toBeGreaterThan(viewportWidth)
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(overflow.scrollWidth, '页面无横向溢出').toBeLessThanOrEqual(overflow.innerWidth)
    }
  })

  test('AC-003 reduced-motion：非 ticker 动效降级仍生效（过渡压缩 + scroll-behavior: auto）', async ({ page }) => {
    await page.goto('/')

    const htmlScroll = await page.locator('html').evaluate((el) => getComputedStyle(el).scrollBehavior)
    expect(htmlScroll, 'html scroll-behavior 降级为 auto').toBe('auto')

    const durations = await page.evaluate(() => {
      const read = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector)
        if (!el) return null
        return getComputedStyle(el).transitionDuration
      }
      return {
        btn: read('.hero-actions .btn-green'),
        header: read('.site-header'),
        card: read('.product-card'),
      }
    })
    for (const [name, value] of Object.entries(durations)) {
      expect(value, `${name} transition-duration 存在`).not.toBeNull()
      const seconds = (value ?? '').split(',').map((part) => parseFloat(part.trim()))
      expect(seconds.length, `${name} 有 transition-duration`).toBeGreaterThan(0)
      for (const sec of seconds) {
        expect(sec, `${name} 过渡时长被压缩为 .01ms（实际 ${value}）`).toBeLessThanOrEqual(0.001)
      }
    }
  })
})
