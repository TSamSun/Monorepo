import { expect, test, type Page } from '@playwright/test'

// FEAT-003 CR-001 T-011（AC-012、AC-013；回归 AC-001 / AC-010）：后台账号默认头像与仅中文单语言。
// 视觉基线：prototypes/FEAT-003/styles.css .avatar / .account__btn 与 app.js shell() 账号区。
// 覆盖：
// - AC-012：顶栏账号头像为自定义默认头像（30px 圆形品牌渐变 --brand-500 → --brand-800 + 白色粗体首字母），
//   无 <img class="gravatar-account">、无 gravatar.com 外链请求；账号链接可访问名称正常且仍可进入账号页；
// - AC-013：后台关键页（仪表盘 / 文章列表 / 产品编辑）无可见 Locale 切换控件（.localizer / .app-header__localizer /
//   .localizer-button 均隐藏），顶栏与页面可见文本不含 "Locale:"；服务端下发的客户端配置 localization.localeCodes
//   仅 ['zh']（无 English 可选）；中文内容读写 / 预览接口（显式 locale: 'zh'）正常；
// - 回归：会话与导航底部退出登录控件仍可用。

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local'
const STAMP = `e2e-t11-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

/** 头像首字母规则（与 apps/cms/src/components/UserAvatar.tsx 一致）：邮箱本地部分首个字母/数字大写，缺失回退 AC。 */
function expectedInitial(email: string): string {
  const localPart = email.trim().split('@')[0] ?? ''
  const match = localPart.match(/[A-Za-z0-9]/)
  return match ? match[0].toUpperCase() : 'AC'
}

async function waitForAdminShell(page: Page, path: string, readySelector: string) {
  await page.goto(path)
  await expect(page.locator('.template-default')).toBeVisible({ timeout: 90_000 })
  await expect(page.locator(readySelector).first()).toBeVisible({ timeout: 90_000 })
}

test.describe('账号默认头像与仅中文单语言（AC-012 / AC-013）', () => {
  test('顶栏账号头像为自定义默认头像且不加载 Gravatar（AC-012）', async ({ page }) => {
    const gravatarRequests: string[] = []
    page.on('request', (req) => {
      if (/gravatar\.com/i.test(req.url())) gravatarRequests.push(req.url())
    })

    await waitForAdminShell(page, '/admin', '.dash-view')

    const account = page.locator('.app-header__account')
    await expect(account).toBeVisible()

    // 不再渲染 Gravatar 外链图片（Payload 默认 img.gravatar-account）
    await expect(page.locator('img.gravatar-account')).toHaveCount(0)
    await expect(page.locator('.app-header__account img')).toHaveCount(0)
    await expect(page.locator('img[src*="gravatar"]')).toHaveCount(0)

    // 自定义默认头像：.avatar 30px 圆形品牌渐变 + 白色粗体首字母
    const avatar = account.locator('.avatar')
    await expect(avatar).toBeVisible()
    await expect(avatar).toHaveAttribute('aria-hidden', 'true')
    await expect(avatar).toHaveText(expectedInitial(ADMIN_EMAIL))

    const style = await avatar.evaluate((el) => {
      const computed = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        borderRadius: computed.borderRadius,
        backgroundImage: computed.backgroundImage,
        color: computed.color,
        fontWeight: computed.fontWeight,
      }
    })
    expect(style.width, '头像宽度应为 30px').toBe(30)
    expect(style.height, '头像高度应为 30px').toBe(30)
    const radiusValue = style.borderRadius.includes('%')
      ? parseFloat(style.borderRadius)
      : parseFloat(style.borderRadius)
    expect(
      style.borderRadius.includes('%') ? radiusValue >= 50 : radiusValue >= 15,
      `头像应为圆形（border-radius 实际 ${style.borderRadius}）`,
    ).toBe(true)
    expect(style.backgroundImage).toContain('linear-gradient')
    expect(style.backgroundImage, '渐变起点应为 --brand-500 #14b8a6').toContain('rgb(20, 184, 166)')
    expect(style.backgroundImage, '渐变终点应为 --brand-800 #115e59').toContain('rgb(17, 94, 89)')
    expect(style.color, '头像文字应为白色').toBe('rgb(255, 255, 255)')
    expect(style.fontWeight).toBe('700')

    // 账号链接可访问名称正常（aria-label 非空且角色可定位）
    const ariaLabel = await account.getAttribute('aria-label')
    expect(ariaLabel, '账号链接应有可访问名称').toBeTruthy()
    await expect(page.getByRole('link', { name: ariaLabel as string })).toHaveCount(1)

    // 未产生任何 Gravatar 外链请求
    expect(gravatarRequests, `不应请求 gravatar.com：${gravatarRequests.join(', ')}`).toEqual([])

    // 回归：账号链接仍可进入账号页；侧栏底部退出登录控件仍存在可用
    await account.click()
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/+$/, '') === '/admin/account', {
      timeout: 60_000,
    })
    await expect(page.locator('.template-default')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.app-header__account .avatar')).toBeVisible()

    const logoutLink = page.locator('aside.nav .nav__controls a.nav__log-out')
    await expect(logoutLink).toBeVisible()
    await expect(logoutLink).toHaveAttribute('href', '/admin/logout')
  })

  test('后台关键页无可见 Locale 切换控件与 Locale 文本（AC-013）', async ({ page }) => {
    test.setTimeout(300_000)
    const targets: Array<{ name: string; path: string; ready: string }> = [
      { name: '仪表盘', path: '/admin', ready: '.dash-view' },
      { name: '文章列表', path: '/admin/collections/posts', ready: '.list-header' },
      { name: '产品编辑', path: '/admin/collections/products/create', ready: '.doc-header' },
    ]

    for (const target of targets) {
      await waitForAdminShell(page, target.path, target.ready)

      // 顶栏仍完整渲染（账号头像存在）
      await expect(page.locator('.app-header__account .avatar')).toBeVisible()

      // Localizer 相关节点即便仍在 DOM 中也必须不可见（display/visibility/尺寸均不可见）
      const visibleLocalizers = await page
        .locator('.localizer, .localizer-button, .app-header__localizer, .app-header__localizer-spacing')
        .evaluateAll((els) =>
          els
            .filter((el) => {
              const style = getComputedStyle(el)
              if (style.display === 'none' || style.visibility === 'hidden') return false
              const rect = el.getBoundingClientRect()
              return rect.width > 0 && rect.height > 0
            })
            .map((el) => el.className),
        )
      expect(
        visibleLocalizers,
        `${target.name}：不应存在可见的 Locale 切换控件（实际可见：${visibleLocalizers.join(' | ')}）`,
      ).toEqual([])

      // 顶栏可见文本不含 Locale；页面可见文本（innerText，排除 display:none）不含 "Locale:"
      const headerText = await page.locator('.app-header').innerText()
      expect(headerText, `${target.name}：顶栏不应出现 Locale 文案`).not.toMatch(/locale/i)
      const visibleText = await page.locator('body').innerText()
      expect(visibleText, `${target.name}：页面可见文本不应出现 "Locale:"`).not.toMatch(/Locale\s*[:：]/)

      // 顶栏内无可见的 data-locale 语言项
      const visibleLocaleItems = await page.locator('.app-header [data-locale]').evaluateAll((els) =>
        els
          .filter((el) => {
            const style = getComputedStyle(el)
            if (style.display === 'none' || style.visibility === 'hidden') return false
            const rect = el.getBoundingClientRect()
            return rect.width > 0 && rect.height > 0
          })
          .map((el) => el.getAttribute('data-locale') ?? ''),
      )
      expect(visibleLocaleItems, `${target.name}：顶栏不应存在可见语言项`).toEqual([])

      // 编辑页操作菜单（dots 菜单）中的「复制到其他语言」入口同样隐藏（单语言下无意义，不残留语言入口）
      if (target.path.includes('/create')) {
        const copyLocaleButton = page.locator('#copy-locale-data__button')
        if ((await copyLocaleButton.count()) > 0) {
          const hidden = await copyLocaleButton.evaluate((el) => {
            const style = getComputedStyle(el)
            const rect = el.getBoundingClientRect()
            return style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0
          })
          expect(hidden, `${target.name}：编辑页「复制到其他语言」入口应隐藏`).toBe(true)
        }
      }
    }
  })

  test('仅中文单语言：语言选项仅简体中文，中文内容读写与预览接口正常（AC-013 / AC-010）', async ({
    page,
    request,
  }) => {
    // 1) 语言选项仅简体中文：临时解除隐藏样式，打开顶栏 Localizer 下拉检查实际可选语言（配置层 localization.locales 仅 zh）。
    //    隐藏是 AC-013 的 UI 要求，此处只为读取 Payload 客户端配置下发的语言列表做配置层断言。
    await waitForAdminShell(page, '/admin', '.dash-view')
    await expect(page.locator('.app-header__localizer')).toBeHidden()
    await page.evaluate(() => {
      const style = document.createElement('style')
      style.textContent =
        '.app-header > .app-header__localizer { display: block !important; }\n' +
        '.app-header > .app-header__localizer .localizer-button { display: flex !important; }\n' +
        '.app-header > .app-header__localizer .popup { position: relative; }'
      document.head.appendChild(style)
    })
    const localizerTrigger = page.locator('.app-header__localizer .popup-button')
    await expect(localizerTrigger).toBeVisible()
    await expect(page.locator('.app-header__localizer .localizer-button')).toHaveAttribute(
      'data-locale',
      'zh',
    )
    await localizerTrigger.click()
    // Popup 内容渲染在 portal（body 下 .popup__content）而非顶栏 DOM 内
    const localeOptions = page.locator('.popup__content .popup-button-list__button')
    await expect(localeOptions.first()).toBeVisible({ timeout: 15_000 })
    const optionTexts = (await localeOptions.allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim())
    expect(optionTexts.length, `语言选项应仅 1 个（实际：${optionTexts.join(' | ')}）`).toBe(1)
    expect(optionTexts[0]).toContain('简体中文')
    expect(optionTexts.join(' ')).not.toMatch(/english|\(en\)/i)

    // 2) 中文内容读写：创建一篇已发布中文文章 → 默认 / zh / en（回落 defaultLocale）读取均返回中文
    const slug = `${STAMP}-post`
    const title = `${STAMP} 中文单语言验证`
    const createRes = await request.post('/api/posts', {
      data: {
        title,
        slug,
        contentFormat: 'markdown',
        contentMarkdown: `# ${STAMP}\n\n中文单语言验证正文。`,
        _status: 'published',
      },
    })
    const createText = await createRes.text()
    expect(createRes.status(), `创建中文文章失败：${createText.slice(0, 300)}`).toBe(201)
    const created = JSON.parse(createText) as { doc?: { id?: number | string } }
    const postId = created.doc?.id
    expect(postId, '创建文章应返回 doc.id').toBeTruthy()

    try {
      const query = `limit=1&depth=0&where[slug][equals]=${encodeURIComponent(slug)}`
      for (const [label, localeParam] of [
        ['默认语言', ''],
        ['显式 zh', '&locale=zh'],
        ['en（单语言回落 defaultLocale zh）', '&locale=en'],
      ] as const) {
        const res = await request.get(`/api/posts?${query}${localeParam}`)
        const text = await res.text()
        expect(res.status(), `${label} 读取文章失败：${text.slice(0, 300)}`).toBe(200)
        const body = JSON.parse(text) as { docs?: Array<{ title?: string; slug?: string }> }
        expect(body.docs?.[0]?.slug, `${label} 应命中新建文章`).toBe(slug)
        expect(body.docs?.[0]?.title, `${label} 应返回中文标题`).toBe(title)
      }

      // 3) 预览令牌与预览接口（显式 locale: 'zh'）正常
      const tokenRes = await request.get(`/api/preview-token?slug=${encodeURIComponent(slug)}`)
      const tokenText = await tokenRes.text()
      expect(tokenRes.status(), `签发预览令牌失败：${tokenText.slice(0, 300)}`).toBe(200)
      const tokenBody = JSON.parse(tokenText) as { token?: string; previewUrl?: string }
      expect(tokenBody.token).toBeTruthy()
      expect(tokenBody.previewUrl).toContain(`/blog/preview/${encodeURIComponent(slug)}?token=`)

      const previewRes = await request.get(
        `/api/preview?token=${encodeURIComponent(tokenBody.token as string)}`,
      )
      const previewText = await previewRes.text()
      expect(previewRes.status(), `预览接口失败：${previewText.slice(0, 300)}`).toBe(200)
      const previewBody = JSON.parse(previewText) as { post?: { title?: string; slug?: string } }
      expect(previewBody.post?.title).toBe(title)
      expect(previewBody.post?.slug).toBe(slug)
    } finally {
      const del = await request.delete(`/api/posts/${encodeURIComponent(String(postId))}`)
      if (!del.ok() && del.status() !== 404) {
        console.warn(`[identity.spec] 清理 posts/${postId} 失败：HTTP ${del.status()}`)
      }
    }
  })
})
