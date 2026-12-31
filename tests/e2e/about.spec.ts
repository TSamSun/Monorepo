import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// FEAT-006 T-003 AC-005：独立 /about 页（SSR）
// 覆盖：/about 200 + 理念引言/站点简介/关注渠道渲染、导航「关于」高亮、首页无 #about 与相关内容、
// 全站订阅占位仅 /blog 侧栏一处、canonical/title/description、渠道未配置不渲染（E2E_ABOUT_EMPTY=1 独立运行）。

interface SocialChannelFixture {
  id: string
  platform: string
  label?: string
  accountName?: string
  qrCodeUrl?: string
  description?: string
  url?: string
  enabled?: boolean
  placements?: string[]
}

interface SiteSettingsFixture {
  socialChannels: SocialChannelFixture[]
}

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures/cms')
const siteSettings = JSON.parse(
  readFileSync(path.join(FIXTURES_DIR, 'site-settings.json'), 'utf-8'),
) as SiteSettingsFixture
const aboutChannels = siteSettings.socialChannels.filter(
  (channel) => channel.enabled !== false && (channel.placements ?? []).includes('about'),
)
const aboutQr = aboutChannels.filter((channel) => Boolean(channel.qrCodeUrl?.trim()))
const aboutLinks = aboutChannels.filter((channel) => !channel.qrCodeUrl?.trim() && Boolean(channel.url?.trim()))

const NEWSLETTER_BUTTON_TEXT = '订阅即将开放'

async function textOf(page: Page, selector: string): Promise<string> {
  return ((await page.locator(selector).first().textContent()) ?? '').trim()
}

test.describe('独立关于页 /about（AC-005）', () => {
  test('GET /about 返回 200（SSR），title/description/canonical 为关于口径', async ({ page }) => {
    const response = await page.goto('/about')
    expect(response?.status()).toBe(200)
    await expect(page.locator('main#main.about-page')).toHaveCount(1)
    await expect(page.locator('body')).toHaveClass(/page-about/)

    const title = await page.title()
    expect(title, 'title 含「关于」').toContain('关于')
    expect(title, 'title 含 AICOGLAB').toContain('AICOGLAB')

    const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? ''
    expect(description, 'description 非空').toBeTruthy()
    expect(description, 'description 为关于/作品口径').toContain('作品')
    expect(description, 'description 不含产品口径').not.toContain('产品')

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://aicoglab.com/about')

    const topline = await textOf(page, '.page-head .page-topline')
    expect(topline).toContain('ABOUT // AICOGLAB')

    // 无残留空新闻订阅占位
    const mainText = (await page.locator('main#main').textContent()) ?? ''
    for (const word of ['NEWSLETTER', '每月一封', '实验室来信', '订阅即将开放', '订阅功能即将开放']) {
      expect(mainText, `/about 不应含订阅占位文案「${word}」`).not.toContain(word)
    }
  })

  test('理念引言、站点简介（作品构建 + 四条原则）渲染', async ({ page }) => {
    await page.goto('/about')

    const statement = page.locator('.about-statement')
    await expect(statement).toHaveCount(1)
    const quote = statement.locator('blockquote')
    await expect(quote).toBeVisible()
    await expect(quote).toContainText('科技能让你造出东西')
    await expect(quote).toContainText('人文精神能确保')
    await expect(quote).toContainText('内核是稳定的')

    const copy = page.locator('.about-copy')
    await expect(copy).toHaveCount(1)
    await expect(copy.locator('.about-lead')).toHaveText('左手人文，右手科技。')

    const paragraphs = copy.locator('> p')
    await expect(paragraphs).toHaveCount(3) // about-lead + 两段正文
    await expect(paragraphs.nth(1)).toContainText('这里是 AICOGLAB 的个人站，记录作品构建、工程实践与设计思考')
    expect((await paragraphs.nth(1).textContent()) ?? '', '简介不含「产品构建」').not.toContain('产品')
    await expect(paragraphs.nth(2)).toContainText('本站坚持本地优先、静态优先，不追踪读者')
    await expect(paragraphs.nth(2)).toContainText('Payload')

    const principles = copy.locator('.about-principles li')
    await expect(principles).toHaveCount(4)
    const principlesText = (await copy.locator('.about-principles').textContent()) ?? ''
    for (const word of ['本地优先', '静态优先', '不追踪', 'Payload']) {
      expect(principlesText, `四条原则含「${word}」`).toContain(word)
    }

    // 页面无旧「站点自述 / dl.about-facts」残留
    const mainText = (await page.locator('main#main').textContent()) ?? ''
    expect(mainText).not.toContain('站点自述')
    await expect(page.locator('main dl.about-facts')).toHaveCount(0)
  })

  test('关注渠道：夹具 wechat 二维码 + GitHub 更多渠道渲染（外链新窗口 rel 保护）', async ({ page }) => {
    test.skip(process.env.E2E_ABOUT_EMPTY === '1', '渠道未配置专用运行')

    expect(aboutQr.length, '夹具至少 1 个 about QR 渠道').toBeGreaterThanOrEqual(1)
    expect(aboutLinks.length, '夹具至少 1 个 about 链接渠道').toBeGreaterThanOrEqual(1)

    await page.goto('/about')
    const channels = page.locator('.about-channels')
    await expect(channels).toHaveCount(1)

    const wechat = aboutQr[0]
    const qr = channels.locator('.about-social-qr-list .qr-thumb img')
    await expect(qr).toHaveCount(aboutQr.length)
    await expect(qr.first()).toHaveAttribute('src', wechat.qrCodeUrl ?? '')
    if (wechat.accountName) {
      await expect(channels).toContainText(wechat.accountName)
    }
    if (wechat.description) {
      await expect(channels).toContainText(wechat.description)
    }

    for (const link of aboutLinks) {
      const anchor = channels.locator(`a.social-link[href="${link.url}"]`)
      await expect(anchor, `更多渠道 ${link.url}`).toHaveCount(1)
      await expect(anchor).toHaveAttribute('target', '_blank')
      const rel = (await anchor.getAttribute('rel')) ?? ''
      expect(rel.split(/\s+/), 'rel 含 noopener').toContain('noopener')
      expect(rel.split(/\s+/), 'rel 含 noreferrer').toContain('noreferrer')
      if (link.label) await expect(anchor).toContainText(link.label)
    }

    // 无「更多渠道」时（仅 QR 配置）也不产生空占位
    await expect(channels.locator('.about-social-links .social-link')).toHaveCount(aboutLinks.length)
  })

  test('导航「关于」在 /about 高亮（桌面 + 移动，aria-current=page）', async ({ page }) => {
    await page.goto('/about')
    for (const scope of ['.desktop-nav', '#mobile-nav nav']) {
      const link = page.locator(`${scope} a[href="/about"]`)
      await expect(link).toHaveClass(/is-active/)
      await expect(link).toHaveAttribute('aria-current', 'page')
      await expect(page.locator(`${scope} a[href="/works"]`)).not.toHaveAttribute('aria-current', 'page')
    }
  })

  test('首页移除 #about：count 0 且无引言/渠道/订阅占位内容', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#about')).toHaveCount(0)
    await expect(page.locator('.about-newsletter')).toHaveCount(0)
    await expect(page.locator('.about-social')).toHaveCount(0)
    await expect(page.locator('.about-channels')).toHaveCount(0)
    const mainText = (await page.locator('main#main').textContent()) ?? ''
    for (const word of ['科技能让你造出东西', '实验室来信', '订阅即将开放', '每月一封', '关注公众号']) {
      expect(mainText, `首页 main 不应含「${word}」`).not.toContain(word)
    }
  })

  test('全站订阅占位仅 /blog 侧栏一处（遍历 /、/about、/works、/blog）', async ({ page }) => {
    const expected = new Map([
      ['/', 0],
      ['/about', 0],
      ['/works', 0],
      ['/blog', 1],
    ])
    for (const [target, count] of expected) {
      const response = await page.goto(target)
      expect(response?.status(), `${target} 状态`).toBe(200)
      const buttons = page.locator(`button:has-text("${NEWSLETTER_BUTTON_TEXT}")`)
      await expect(buttons, `${target} 订阅按钮计数`).toHaveCount(count)
      await expect(page.locator('.aside-sub'), `${target} .aside-sub 计数`).toHaveCount(count)
      if (count === 1) {
        await expect(buttons.first()).toBeDisabled()
        await expect(page.locator('.aside-sub')).toContainText('NEWSLETTER / 每月一封')
      }
    }
  })

  test('/about 加载无 pageerror 且当前视口无横向溢出', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    const response = await page.goto('/about', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    await expect(page.locator('.about-copy')).toBeVisible()

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(overflow.scrollWidth, '无横向溢出').toBeLessThanOrEqual(overflow.innerWidth)
    expect(pageErrors).toEqual([])
  })

  test('渠道未配置时整个关注渠道区块不渲染（E2E_ABOUT_EMPTY=1 独立运行）', async ({ page }) => {
    test.skip(process.env.E2E_ABOUT_EMPTY !== '1', '仅在 E2E_ABOUT_EMPTY=1 运行时执行（stub 返回空 socialChannels）')

    const response = await page.goto('/about')
    expect(response?.status()).toBe(200)
    await expect(page.locator('.about-channels')).toHaveCount(0)
    await expect(page.locator('.about-social')).toHaveCount(0)
    await expect(page.locator('.qr-thumb')).toHaveCount(0)
    await expect(page.locator('a.social-link')).toHaveCount(0)

    // 简介与引言仍渲染
    await expect(page.locator('.about-statement blockquote')).toContainText('科技能让你造出东西')
    await expect(page.locator('.about-copy .about-lead')).toHaveText('左手人文，右手科技。')
  })

  // FEAT-006 T-006 AC-007：暗色主题冒烟（新页面暗色 token + 当前视口无横向溢出）
  test('暗色主题下 /about 正常渲染、body 为暗色 token 且无横向溢出', async ({ page, context }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem('aicoglab-theme', 'dark')
      } catch {
        // 忽略
      }
    })

    const response = await page.goto('/about', { waitUntil: 'load' })
    expect(response?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('.about-copy')).toBeVisible()
    await expect(page.locator('.about-principles li')).toHaveCount(4)

    const state = await page.evaluate(() => {
      const channels = document.querySelector('.about-channels')
      const statement = document.querySelector('.about-statement blockquote')
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        statementColor: statement ? getComputedStyle(statement).color : '',
        channelsBorder: channels ? getComputedStyle(channels).borderTopColor : '',
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }
    })
    // 暗色 --bg #0e1412（theme.spec DARK_BG 同口径）
    expect(state.bodyBg).toBe('rgb(14, 20, 18)')
    expect(state.statementColor, '引言文本可读（非亮色深墨 #141816）').not.toBe('rgb(20, 24, 22)')
    if (state.channelsBorder) {
      // 暗色 --line #2b3934（style-07b-extra.css html[data-theme="dark"]）
      expect(state.channelsBorder, '渠道区块顶边随暗色 token').toBe('rgb(43, 57, 52)')
    }
    expect(state.scrollWidth, '暗色无横向溢出').toBeLessThanOrEqual(state.innerWidth)
    expect(pageErrors, 'pageerror').toEqual([])
  })
})
