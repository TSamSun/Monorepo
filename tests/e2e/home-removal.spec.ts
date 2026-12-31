import { expect, test, type Page } from '@playwright/test'

// FEAT-001 T-003 删除首页 5 处标注元素
// 覆盖测试：T-08、T-09a、T-10（E2E 部分）、T-11、T-12、T-13（test-strategy.md §5、api-contract.md §2.3）
// 说明：T-10 的「CSS 中 `.section-head > p` 规则仍存在」静态断言按 tasks.md T-003 二选一约定
// 移交 T-004 的 tests/e2e/source-contract.spec.ts 承担，本文件不重复实现。
// 断言口径：不在 DOM 中 = locator.count() === 0（禁止 display:none / hidden 空壳）。

async function expectVisibleBox(page: Page, selector: string): Promise<void> {
  const locator = page.locator(selector).first()
  await expect(locator, `${selector} 可见`).toBeVisible()
  const box = await locator.boundingBox()
  expect(box, `${selector} boundingBox 非空`).not.toBeNull()
  if (box) {
    expect(box.width, `${selector} 宽度`).toBeGreaterThan(0)
    expect(box.height, `${selector} 高度`).toBeGreaterThan(0)
  }
}

test.describe('首页元素删除（home-removal.spec）', () => {
  // ---------- T-08 AC-008 ----------
  test('T-08 AC-008 .hero-topline 整体不在 DOM、hero 区无三段装饰文本、.hero-inner 首子元素为 .hero-grid', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(page.locator('.hero-topline')).toHaveCount(0)
    await expect(page.locator('.hero-topline-mid')).toHaveCount(0)
    await expect(page.locator('.hero-topline-right')).toHaveCount(0)
    await expect(page.locator('.hero-topline-right i')).toHaveCount(0)

    // hero 区内 span 文本精确匹配三段装饰文案（避免误伤 hero SVG 内的「INK & CIRCUIT // 2026」标签与 header brand）
    const heroSpanTexts = (await page.locator('.hero span').allTextContents()).map((text) => text.trim())
    for (const text of ['AICOGLAB // 个人站', 'Build. Share. Compound.', 'INK & CIRCUIT']) {
      expect(heroSpanTexts, `hero 区 span 文本不应含「${text}」`).not.toContain(text)
    }
    const heroText = (await page.locator('.hero').textContent()) ?? ''
    expect(heroText).not.toContain('AICOGLAB // 个人站')
    expect(heroText).not.toContain('Build. Share. Compound.')

    // 非隐藏残留：.hero-inner 首元素子节点即为 .hero-grid
    const firstChild = await page.locator('.hero-inner').evaluate((el) => {
      const first = el.firstElementChild
      return first ? { tag: first.tagName.toLowerCase(), classes: Array.from(first.classList) } : null
    })
    expect(firstChild).toEqual({ tag: 'div', classes: ['hero-grid'] })
  })

  // ---------- T-09a AC-009 ----------
  test('T-09a AC-009 无横向滚动、hero 关键元素可见且尺寸非零、hero-grid 顶部 padding 自然保留', async ({ page }) => {
    await page.goto('/')

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(overflow.scrollWidth, '无横向滚动').toBeLessThanOrEqual(overflow.innerWidth)

    for (const selector of ['.hero .eyebrow', '.hero h1', '.hero-lead', '.hero-actions', '.hero-readout']) {
      await expectVisibleBox(page, selector)
    }

    const paddingTop = await page.locator('.hero-grid').evaluate((el) => getComputedStyle(el).paddingTop)
    const width = page.viewportSize()?.width ?? 1440
    // 与 style-07b.css 一致：>960 → 52px；≤960 → 38px；≤760 → 30px（Q-005 自然塌缩，不做补偿）
    const expected = width <= 760 ? '30px' : width <= 960 ? '38px' : '52px'
    expect(paddingTop, 'hero-grid 顶部 padding').toBe(expected)
  })

  // ---------- T-10 AC-010（FEAT-006 T-003：#products 迁移为 #works，kicker 改 WORKS） ----------
  test('T-10 AC-010 #works .section-head 说明段移除，kicker/h2/底部分隔线与下边距保留', async ({ page }) => {
    await page.goto('/')

    await expect(page.locator('#products')).toHaveCount(0)
    const head = page.locator('#works .section-head')
    await expect(head).toHaveCount(1)
    await expect(page.locator('#works .section-head > p')).toHaveCount(0)

    const worksText = (await page.locator('#works').textContent()) ?? ''
    expect(worksText).not.toContain('人文定其方向，技术成其形状。')
    expect(worksText).not.toContain('每一件都本地优先，长期维护。')

    await expect(page.locator('#works .section-head .section-kicker')).toHaveText('01 // WORKS')
    await expect(page.locator('#works .section-head h2')).toHaveText('把想法，做成作品')

    const styles = await head.evaluate((el) => {
      const cs = getComputedStyle(el)
      return {
        borderBottomWidth: cs.borderBottomWidth,
        borderBottomStyle: cs.borderBottomStyle,
        marginBottom: cs.marginBottom,
      }
    })
    expect(styles.borderBottomWidth, 'section-head 底线宽度').toBe('1px')
    expect(styles.borderBottomStyle, 'section-head 底线线型').toBe('solid')
    expect(parseFloat(styles.marginBottom), 'section-head 下边距 > 0').toBeGreaterThan(0)
  })

  // ---------- T-11 AC-011（FEAT-006 T-003：#about 内容迁往独立 /about 页） ----------
  test('T-11 AC-011 .about-by 移除，/about 的 .about-statement 与 blockquote 保留', async ({ page }) => {
    await page.goto('/about')

    await expect(page.locator('.about-by')).toHaveCount(0)
    await expect(page.locator('#about')).toHaveCount(0)

    const statement = page.locator('main .about-statement')
    await expect(statement).toHaveCount(1)
    const text = (await statement.textContent()) ?? ''
    expect(text).not.toContain('— AICOGLAB / 站点自述')
    expect(text).not.toContain('站点自述')

    const quote = statement.locator('blockquote')
    await expect(quote).toBeVisible()
    await expect(quote).toContainText('科技能让你造出东西')
    await expect(quote).toContainText('人文精神能确保')

    // 首页不再保留原 #about 区块（引言已迁出）
    await page.goto('/')
    await expect(page.locator('#about')).toHaveCount(0)
    const homeMainText = (await page.locator('main#main').textContent()) ?? ''
    expect(homeMainText).not.toContain('科技能让你造出东西')
  })

  // ---------- T-12 AC-012（FEAT-006 T-003：#about 内容迁往独立 /about 页） ----------
  test('T-12 AC-012 dl.about-facts 移除，/about 的 .about-copy 两段正文保留', async ({ page }) => {
    await page.goto('/about')

    await expect(page.locator('dl.about-facts')).toHaveCount(0)
    await expect(page.locator('main dl')).toHaveCount(0)
    await expect(page.locator('main dt')).toHaveCount(0)

    const aboutCopy = page.locator('main .about-copy')
    await expect(aboutCopy).toHaveCount(1)
    const text = (await aboutCopy.textContent()) ?? ''
    for (const word of ['FOCUS', 'STACK', 'CONTENT', 'COMMENTS', '本地优先软件、知识工具、长文写作']) {
      expect(text, `.about-copy 不应残留「${word}」`).not.toContain(word)
    }

    const paragraphs = page.locator('main .about-copy > p')
    await expect(paragraphs).toHaveCount(3) // about-lead + 两段正文
    for (let i = 0; i < 3; i += 1) {
      await expect(paragraphs.nth(i)).toBeVisible()
    }
    await expect(paragraphs.nth(0)).toHaveText('左手人文，右手科技。')
    await expect(paragraphs.nth(1)).toContainText('这里是 AICOGLAB 的个人站，记录作品构建、工程实践与设计思考')
    await expect(paragraphs.nth(1)).not.toContainText('记录产品构建')
    await expect(paragraphs.nth(2)).toContainText('本站坚持本地优先、静态优先，不追踪读者')
  })

  // ---------- T-13 AC-013（FEAT-006 T-003：全站订阅占位仅 /blog 侧栏一处） ----------
  test('T-13 AC-013 .newsletter-meta 移除，首页无订阅卡；/blog 侧栏订阅区 eyebrow/h3/说明段/禁用按钮保留', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(page.locator('.newsletter-meta')).toHaveCount(0)
    await expect(page.locator('.about-newsletter')).toHaveCount(0)

    await page.goto('/blog')

    await expect(page.locator('.newsletter-meta')).toHaveCount(0)
    const card = page.locator('.blog-aside .aside-sub')
    await expect(card).toHaveCount(1)
    const text = (await card.textContent()) ?? ''
    for (const word of ['NO SPAM', '1 / MONTH', 'UNSUBSCRIBE ANYTIME']) {
      expect(text, `订阅区不应残留「${word}」`).not.toContain(word)
    }

    await expect(card.locator('.aside-label')).toHaveText('NEWSLETTER / 每月一封')
    await expect(card.locator('h3')).toHaveText('实验室来信')
    const paragraphs = card.locator('> p')
    await expect(paragraphs).toHaveCount(1)
    await expect(paragraphs.nth(0)).toContainText('订阅功能即将开放')
    await expect(paragraphs.nth(0)).toBeVisible()

    const button = card.locator('button')
    await expect(button).toBeVisible()
    await expect(button).toHaveText('订阅即将开放')
    await expect(button).toBeDisabled()

    // 卡片子元素恰为 label / h3 / 说明段 / 按钮 4 个（无被删元素空壳）
    const childTags = await card.evaluate((el) => Array.from(el.children).map((child) => child.tagName.toLowerCase()))
    expect(childTags).toEqual(['span', 'h3', 'p', 'button'])
  })
})
