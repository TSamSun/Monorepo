import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'
import { contrastRatio, parseCssColor, type Rgb } from '../helpers/contrast'

// FEAT-003 T-007（AC-001、AC-006/AC-007 一期口径）：用户/媒体/供应商/站点设置视觉统一与不回归。
// 覆盖：
// - AC-001：用户管理 / 媒体库 / 站点设置 / AI 供应商 / 图库供应商页关键元素计算样式（品牌主按钮 #0f766e、
//   正文 #1a2623、辅助文字 #566863、卡片圆角 12px、状态徽标/能力标签/密钥掩码/默认徽标取 token 色），
//   并断言关键页面不出现旧硬编码色（#2563eb / #7a7a86 / #d8d8de / #3b5bdb 等）。
// - AC-006（一期）：媒体库列表渲染；MediaPicker 内上传测试 PNG（e2e- 前缀文件）成功；在媒体选择器中选中
//   并插入文章封面、保存草稿成功；在媒体选择器内编辑元数据（alt/caption/credit）保存成功；非栅格上传 400；
//   媒体库列表显示新素材；afterAll 删除测试媒体与测试文章。
// - AC-007（一期）：AI 供应商列表视觉断言（启用/默认徽标、能力标签、密钥掩码、未配置徽标）；
//   已有 AI 供应商 Key 留空保存后原掩码保持且密钥不回显；AI 默认文本唯一（设新默认自动取消旧默认）；
//   图库供应商默认唯一（快照原种子 → 临时 e2e- 记录 → 恢复原种子）；Napkin 无 Key / 非法能力组合 400 校验反馈。
// - 用户管理：新建用户（Payload 默认校验）并清理；站点设置：添加渠道并保存 → 恢复原值。
// 测试数据统一前缀 e2e-t7-<stamp>，afterAll 按前缀 + 记录 id 清理并恢复站点设置/图库供应商原状。

const STAMP = `e2e-t7-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

// 16×16 纯色 PNG（由 sharp 生成，足够通过 validateRasterImage 的栅格校验）
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWPgL8v7TwlmGDXg/2gY5I2GQdmwCAMAaz7yEPWfpb4AAAAASUVORK5CYII=',
  'base64',
)

const BRAND_700: Rgb = { r: 15, g: 118, b: 110 } // #0f766e
const BRAND_800: Rgb = { r: 17, g: 94, b: 89 } // #115e59
const BRAND_50: Rgb = { r: 240, g: 253, b: 250 } // #f0fdfa
const BRAND_200: Rgb = { r: 153, g: 246, b: 228 } // #99f6e4
const TEXT_BODY: Rgb = { r: 26, g: 38, b: 35 } // --color-base-800 #1a2623
const TEXT_MUTED: Rgb = { r: 86, g: 104, b: 99 } // --color-base-500 #566863
const GRAY_50: Rgb = { r: 246, g: 249, b: 247 } // #f6f9f7
const GRAY_100: Rgb = { r: 235, g: 241, b: 238 } // #ebf1ee
const GRAY_200: Rgb = { r: 220, g: 229, b: 225 } // #dce5e1
const GRAY_700: Rgb = { r: 63, g: 79, b: 75 } // #3f4f4b
const SUCCESS: Rgb = { r: 21, g: 128, b: 61 } // #15803d
const SUCCESS_BG: Rgb = { r: 240, g: 253, b: 244 } // #f0fdf4
const SUCCESS_BORDER: Rgb = { r: 187, g: 247, b: 208 } // #bbf7d0
const DANGER: Rgb = { r: 185, g: 28, b: 28 } // #b91c1c
const DANGER_BG: Rgb = { r: 254, g: 242, b: 242 } // #fef2f2
const DANGER_BORDER: Rgb = { r: 254, g: 202, b: 202 } // #fecaca
const WHITE: Rgb = { r: 255, g: 255, b: 255 }

// T-002 前遗留的旧硬编码色（custom.scss 已收敛/本任务收尾），关键页面计算样式不应再出现
const LEGACY_COLORS: Record<string, string> = {
  '#2563eb': 'rgb(37, 99, 235)',
  '#7a7a86': 'rgb(122, 122, 134)',
  '#d8d8de': 'rgb(216, 216, 222)',
  '#c8c8d0': 'rgb(200, 200, 208)',
  '#c8c8d2': 'rgb(200, 200, 210)',
  '#e6e6ea': 'rgb(230, 230, 234)',
  '#3b5bdb': 'rgb(59, 91, 219)',
  '#1c1c22': 'rgb(28, 28, 34)',
  '#6a6a74': 'rgb(106, 106, 116)',
  '#f2f2f5': 'rgb(242, 242, 245)',
  '#d5d5de': 'rgb(213, 213, 222)',
  '#fffaf0': 'rgb(255, 250, 240)',
  '#f1f4ff': 'rgb(241, 244, 255)',
  '#e8ecff': 'rgb(232, 236, 255)',
  '#fafafc': 'rgb(250, 250, 252)',
  '#ececf2': 'rgb(236, 236, 242)',
  '#bcbcc8': 'rgb(188, 188, 200)',
  '#b42318': 'rgb(180, 35, 24)',
  '#f4f4f7': 'rgb(244, 244, 247)',
  '#2a2a33': 'rgb(42, 42, 51)',
  '#17171c': 'rgb(23, 23, 28)',
  '#f7f7f5': 'rgb(247, 247, 245)',
  '#5f5f6a': 'rgb(95, 95, 106)',
  '#3f3f48': 'rgb(63, 63, 72)',
  '#f4f4f6': 'rgb(244, 244, 246)',
  '#2f7d6d': 'rgb(47, 125, 109)',
  '#0f2e2a': 'rgb(15, 46, 42)',
  '#f5f2ea': 'rgb(245, 242, 234)',
  '#1f5b50': 'rgb(31, 91, 80)',
  '#e4e4eb': 'rgb(228, 228, 235)',
  '#d9c9a3': 'rgb(217, 201, 163)',
  '#f0d9a8': 'rgb(240, 217, 168)',
  '#6b4e16': 'rgb(107, 78, 22)',
  '#4a3a17': 'rgb(74, 58, 23)',
  '#fff1f1': 'rgb(255, 241, 241)',
  '#bfe5cd': 'rgb(191, 229, 205)',
  '#f3fbf6': 'rgb(243, 251, 246)',
  '#5c5c66': 'rgb(92, 92, 102)',
  '#44444f': 'rgb(68, 68, 79)',
  '#33333d': 'rgb(51, 51, 61)',
}

const MIN_CONTRAST = 4.5

const created = {
  posts: new Set<string>(),
  media: new Set<string>(),
  aiProviders: new Set<string>(),
  users: new Set<string>(),
}

let stockSnapshot: Array<{
  provider: string
  name: string
  enabled: boolean
  isDefault: boolean
  sortOrder: number
}> | null = null
let stockTouched = false
let siteSettingsOriginal: unknown[] | null = null

type Inspection = {
  color: string
  backgroundColor: string
  effectiveBackground: string
  borderRadius: string
  borderColor: string
  fontWeight: string
}

async function inspect(page: Page, selector: string): Promise<Inspection> {
  const locator = page.locator(selector).first()
  await expect(locator, `元素 ${selector} 应可见`).toBeVisible({ timeout: 60_000 })
  return locator.evaluate((el) => {
    const parseAlpha = (bg: string): number => {
      const match = bg.match(/rgba?\(([^)]+)\)/)
      if (!match) return 0
      const parts = match[1].split(/[,\s/]+/).filter(Boolean)
      return parts.length >= 4 ? Number(parts[3]) : 1
    }
    const style = getComputedStyle(el)
    let node: Element | null = el
    let effectiveBackground = 'rgba(0, 0, 0, 0)'
    while (node) {
      const candidate = getComputedStyle(node).backgroundColor
      if (candidate && candidate !== 'transparent' && parseAlpha(candidate) > 0) {
        effectiveBackground = candidate
        break
      }
      node = node.parentElement
    }
    if (effectiveBackground === 'rgba(0, 0, 0, 0)') effectiveBackground = 'rgb(255, 255, 255)'
    return {
      color: style.color,
      backgroundColor: style.backgroundColor,
      effectiveBackground,
      borderRadius: style.borderRadius,
      borderColor: style.borderTopColor,
      fontWeight: style.fontWeight,
    }
  })
}

function expectColor(actual: string, expected: Rgb, label: string) {
  const parsed = parseCssColor(actual)
  expect(parsed, `${label} 应为可解析颜色，实际为 "${actual}"`).not.toBeNull()
  expect(parsed, `${label} 颜色不符（实际 ${actual}）`).toEqual(expected)
}

function expectContrast(foreground: string, background: string, label: string, min = MIN_CONTRAST) {
  const ratio = contrastRatio(foreground, background)
  expect(
    ratio,
    `${label} 对比度不足：前景 ${foreground} / 背景 ${background} = ${ratio.toFixed(2)}:1（要求 ≥ ${min}:1）`,
  ).toBeGreaterThanOrEqual(min)
}

async function assertNoLegacyColors(page: Page, label: string, rootSelector = 'body') {
  const found = await page.evaluate(
    ({ legacy, root }) => {
      const legacySet = new Set(Object.values(legacy))
      const normalize = (value: string): string => {
        const match = value.match(/rgba?\(([^)]+)\)/)
        if (!match) return ''
        const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number)
        if (parts.length >= 4 && parts[3] === 0) return ''
        if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return ''
        return `rgb(${Math.round(parts[0])}, ${Math.round(parts[1])}, ${Math.round(parts[2])})`
      }
      const rootEl = document.querySelector(root)
      if (!rootEl) return []
      const props = [
        'color',
        'backgroundColor',
        'borderTopColor',
        'borderRightColor',
        'borderBottomColor',
        'borderLeftColor',
      ] as const
      const offenders: Array<{ tag: string; cls: string; prop: string; value: string }> = []
      for (const el of Array.from(rootEl.querySelectorAll('*'))) {
        const style = getComputedStyle(el)
        for (const prop of props) {
          const normalized = normalize(style[prop])
          if (normalized && legacySet.has(normalized)) {
            offenders.push({
              tag: el.tagName.toLowerCase(),
              cls: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
              prop,
              value: style[prop],
            })
          }
        }
        if (offenders.length >= 8) break
      }
      return offenders
    },
    { legacy: LEGACY_COLORS, root: rootSelector },
  )
  expect(
    found,
    `${label} 不应出现旧硬编码色残留：${JSON.stringify(found)}`,
  ).toEqual([])
}

async function expectBrandPrimary(page: Page, selector: string, label: string) {
  const el = await inspect(page, selector)
  expectColor(el.backgroundColor, BRAND_700, `${label} 背景色`)
  expectColor(el.color, WHITE, `${label} 文字色`)
  expect(el.borderRadius).toBe('4px')
  expectContrast(el.color, el.backgroundColor, `${label} 文字`)
  return el
}

async function fetchJson<T>(res: Awaited<ReturnType<APIRequestContext['get']>>, label: string): Promise<T> {
  const text = await res.text()
  expect(res.ok(), `${label} 失败：HTTP ${res.status()} ${text.slice(0, 300)}`).toBeTruthy()
  return JSON.parse(text) as T
}

function recordAiProvider(id: number | string) {
  created.aiProviders.add(String(id))
}

async function deleteByIds(
  api: APIRequestContext,
  collection: 'media' | 'ai-providers' | 'users',
  ids: Set<string>,
  suffix = '',
) {
  for (const id of ids) {
    if (!id || id === 'undefined' || id === 'null') continue
    const res = await api.delete(`/api/${collection}/${encodeURIComponent(id)}${suffix}`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[visual-pages.spec] 清理 ${collection}/${id} 失败：HTTP ${res.status()}`)
    }
  }
  ids.clear()
}

async function cleanup(api: APIRequestContext) {
  // 站点设置恢复原值（若用例中途失败）
  if (siteSettingsOriginal) {
    try {
      const current = await api.get('/api/globals/site-settings')
      if (current.ok()) {
        const doc = (await current.json()) as { socialChannels?: unknown[] }
        if (JSON.stringify(doc.socialChannels ?? []) !== JSON.stringify(siteSettingsOriginal)) {
          await api.post('/api/globals/site-settings', { data: { socialChannels: siteSettingsOriginal } })
        }
      }
    } catch (err) {
      console.warn(`[visual-pages.spec] 恢复站点设置失败：${String(err)}`)
    }
  }

  // 图库供应商恢复原种子
  if (stockTouched && stockSnapshot) {
    try {
      const res = await api.get('/api/stock-providers?limit=100&depth=0')
      if (res.ok()) {
        const docs = ((await res.json()) as { docs?: Array<Record<string, unknown>> }).docs ?? []
        for (const doc of docs) {
          const name = String(doc.name ?? '')
          if (name.startsWith(STAMP)) {
            const del = await api.delete(`/api/stock-providers/${String(doc.id)}`)
            if (!del.ok() && del.status() !== 404) {
              console.warn(`[visual-pages.spec] 删除临时图库供应商 ${String(doc.id)} 失败：HTTP ${del.status()}`)
            }
          }
        }
        const afterDelete = await api.get('/api/stock-providers?limit=100&depth=0')
        const remaining = ((await afterDelete.json()) as { docs?: Array<Record<string, unknown>> }).docs ?? []
        for (const snap of stockSnapshot) {
          const existing = remaining.find((d) => d.provider === snap.provider)
          if (existing && !String(existing.name ?? '').startsWith(STAMP)) continue
          if (existing) {
            await api.delete(`/api/stock-providers/${String(existing.id)}`)
          }
          const createdRes = await api.post('/api/stock-providers', {
            data: {
              provider: snap.provider,
              name: snap.name,
              enabled: snap.enabled,
              isDefault: snap.isDefault,
              sortOrder: snap.sortOrder,
            },
          })
          if (!createdRes.ok()) {
            console.warn(
              `[visual-pages.spec] 恢复图库供应商 ${snap.provider} 失败：HTTP ${createdRes.status()}`,
            )
          }
        }
      }
    } catch (err) {
      console.warn(`[visual-pages.spec] 恢复图库供应商失败：${String(err)}`)
    }
    stockTouched = false
    stockSnapshot = null
  }

  // 文章（含草稿）→ 媒体 → 用户 → AI 供应商
  for (const id of created.posts) {
    if (!id || id === 'undefined' || id === 'null') continue
    const res = await api.delete(`/api/posts/${encodeURIComponent(id)}?draft=true`)
    if (!res.ok() && res.status() !== 404) {
      console.warn(`[visual-pages.spec] 清理 posts/${id} 失败：HTTP ${res.status()}`)
    }
  }
  created.posts.clear()
  await deleteByIds(api, 'media', created.media)
  await deleteByIds(api, 'users', created.users)
  await deleteByIds(api, 'ai-providers', created.aiProviders)

  // 按前缀兜底清理（防止用例中断前未记录 id）
  const sweeps: Array<{ collection: string; query: string; extra?: string }> = [
    { collection: 'ai-providers', query: `/api/ai-providers?where[name][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0` },
    { collection: 'users', query: `/api/users?where[email][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0` },
    { collection: 'posts', query: `/api/posts?where[slug][like]=${encodeURIComponent(STAMP)}&draft=true&limit=100&depth=0`, extra: '?draft=true' },
    { collection: 'media', query: `/api/media?where[originalName][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0` },
  ]
  for (const sweep of sweeps) {
    try {
      const res = await api.get(sweep.query)
      if (!res.ok()) continue
      const docs = ((await res.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
      for (const doc of docs) {
        const del = await api.delete(
          `/api/${sweep.collection}/${encodeURIComponent(String(doc.id))}${sweep.extra ?? ''}`,
        )
        if (!del.ok() && del.status() !== 404) {
          console.warn(`[visual-pages.spec] 兜底清理 ${sweep.collection}/${doc.id} 失败：HTTP ${del.status()}`)
        }
      }
    } catch (err) {
      console.warn(`[visual-pages.spec] 兜底清理 ${sweep.collection} 失败：${String(err)}`)
    }
  }
}

test.afterAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
  try {
    await cleanup(api)
  } finally {
    await api.dispose()
  }
})

test.describe('AC-001 视觉统一：用户管理 / 媒体库 / 站点设置页', () => {
  test('用户管理、媒体库与站点设置页关键元素跟随 token 且无旧硬编码色', async ({ page }) => {
    test.setTimeout(240_000)

    // 用户管理列表
    await page.goto('/admin/collections/users')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 60_000 })
    const usersBody = await page.evaluate(() => getComputedStyle(document.body).color)
    expectColor(usersBody, TEXT_BODY, '用户管理页正文色')
    await expectBrandPrimary(page, '.list-create-new-doc__create-new-button', '用户管理页「Create New」按钮')

    const usersTh = await inspect(page, '.table thead th')
    expectColor(usersTh.color, TEXT_MUTED, '用户管理列表表头文字色')
    expectContrast(usersTh.color, usersTh.effectiveBackground, '用户管理列表表头文字')
    await assertNoLegacyColors(page, '用户管理列表页')

    // 用户新建页：保存主按钮品牌色 + 字段标签/说明 token 色
    await page.goto('/admin/collections/users/create')
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })
    // 表单初始化完成前 Save 按钮处于 disabled（背景为 base-200），等待初始化完成再断言主按钮品牌色
    await expect(page.locator('#action-save')).toBeEnabled({ timeout: 30_000 })
    await expectBrandPrimary(page, '#action-save', '用户新建页保存按钮')
    const userLabel = await inspect(page, '.field-label')
    expectColor(userLabel.color, TEXT_BODY, '用户新建页字段标签色')
    await assertNoLegacyColors(page, '用户新建页')

    // 媒体库列表
    await page.goto('/admin/collections/media')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 60_000 })
    const mediaBody = await page.evaluate(() => getComputedStyle(document.body).color)
    expectColor(mediaBody, TEXT_BODY, '媒体库页正文色')
    await expectBrandPrimary(page, '.list-create-new-doc__create-new-button', '媒体库页「Create New」按钮')
    await assertNoLegacyColors(page, '媒体库列表页')

    // 站点设置页（基础表单视觉）
    await page.goto('/admin/globals/site-settings')
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })
    const settingsBody = await page.evaluate(() => getComputedStyle(document.body).color)
    expectColor(settingsBody, TEXT_BODY, '站点设置页正文色')
    const settingsDesc = await inspect(page, '.field-description')
    expectColor(settingsDesc.color, TEXT_MUTED, '站点设置页字段说明色')
    expectContrast(settingsDesc.color, settingsDesc.effectiveBackground, '站点设置页字段说明')
    const settingsLabel = await inspect(page, '.field-label')
    expectColor(settingsLabel.color, TEXT_BODY, '站点设置页字段标签色')
    await assertNoLegacyColors(page, '站点设置页')
  })
})

test.describe('AC-001 / AC-007：AI 供应商列表视觉与保存回归', () => {
  test('AI 供应商列表徽标/标签/掩码 token 化；Key 留空保存保持原值且密钥不回显', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    const keyA = 'sk-e2e-t7-abcd'
    const providerA = {
      name: `${STAMP} AI 主`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'e2e-model-a',
      capabilities: ['text', 'figure'],
      enabled: true,
      defaultText: true,
      sortOrder: 10,
      apiKeyInput: keyA,
    }
    const providerB = {
      name: `${STAMP} AI 备用`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'e2e-model-b',
      capabilities: ['text'],
      enabled: true,
      defaultText: false,
      sortOrder: 20,
    }

    const createA = await request.post('/api/ai-providers', { data: providerA })
    const createAText = await createA.text()
    expect(createA.status(), `创建 AI 供应商 A 失败：${createAText.slice(0, 300)}`).toBe(201)
    const docA = (JSON.parse(createAText) as { doc: { id: number | string } }).doc
    recordAiProvider(docA.id)

    const createB = await request.post('/api/ai-providers', { data: providerB })
    const createBText = await createB.text()
    expect(createB.status(), `创建 AI 供应商 B 失败：${createBText.slice(0, 300)}`).toBe(201)
    const docB = (JSON.parse(createBText) as { doc: { id: number | string } }).doc
    recordAiProvider(docB.id)

    // 列表页视觉断言
    await page.goto('/admin/collections/ai-providers')
    await expect(page.locator('.provider-list')).toBeVisible({ timeout: 60_000 })

    const desc = await inspect(page, '.provider-list__desc')
    expectColor(desc.color, TEXT_MUTED, 'AI 供应商页说明文字色')
    await expectBrandPrimary(page, '.provider-list__header .btn--style-primary', 'AI 供应商页「新建」按钮')

    const tableWrap = await inspect(page, '.provider-list__table-wrap')
    expect(tableWrap.borderRadius, 'AI 供应商表格容器圆角应为 12px').toBe('12px')
    expectColor(tableWrap.backgroundColor, WHITE, 'AI 供应商表格容器背景色')

    const rowA = page.locator('.provider-list__row', { hasText: providerA.name })
    await expect(rowA).toBeVisible({ timeout: 30_000 })
    const rowB = page.locator('.provider-list__row', { hasText: providerB.name })
    await expect(rowB).toBeVisible({ timeout: 30_000 })

    // 启用徽标：success token（背景/文字/描边）
    const enabledBadge = await inspect(
      page,
      '.provider-list__row:has-text("' + providerA.name + '") .provider-list__badge.is-on',
    )
    expectColor(enabledBadge.backgroundColor, SUCCESS_BG, '已启用徽标背景色')
    expectColor(enabledBadge.color, SUCCESS, '已启用徽标文字色')
    expectColor(enabledBadge.borderColor, SUCCESS_BORDER, '已启用徽标描边色')
    expectContrast(enabledBadge.color, enabledBadge.backgroundColor, '已启用徽标文字')

    // 能力标签：中性 tag token（gray-100 / gray-700 / gray-200）
    const capTag = await inspect(
      page,
      '.provider-list__row:has-text("' + providerA.name + '") .cell-capabilities .provider-list__tag',
    )
    expectColor(capTag.backgroundColor, GRAY_100, '能力标签背景色')
    expectColor(capTag.color, GRAY_700, '能力标签文字色')
    expectColor(capTag.borderColor, GRAY_200, '能力标签描边色')

    // 默认徽标：brand token（brand-50 / brand-800 / brand-200）
    const defaultTag = await inspect(
      page,
      '.provider-list__row:has-text("' + providerA.name + '") .cell-defaults .provider-list__tag.is-default',
    )
    expectColor(defaultTag.backgroundColor, BRAND_50, '默认徽标背景色')
    expectColor(defaultTag.color, BRAND_800, '默认徽标文字色')
    expectColor(defaultTag.borderColor, BRAND_200, '默认徽标描边色')
    await expect(
      page.locator('.provider-list__row', { hasText: providerA.name }).locator('.cell-defaults .provider-list__tag.is-default'),
    ).toHaveText('文本')

    // 已配置密钥掩码：等宽 + gray-50 底 + gray-200 边，文案 ••••••••abcd
    const maskA = await inspect(
      page,
      '.provider-list__row:has-text("' + providerA.name + '") .provider-list__mask',
    )
    expectColor(maskA.backgroundColor, GRAY_50, '密钥掩码背景色')
    expectColor(maskA.color, GRAY_700, '密钥掩码文字色')
    expectColor(maskA.borderColor, GRAY_200, '密钥掩码描边色')
    expect(maskA.borderRadius).toBe('4px')
    await expect(
      page.locator('.provider-list__row', { hasText: providerA.name }).locator('.provider-list__mask'),
    ).toHaveText('••••••••abcd')

    // 未配置密钥：danger 徽标样式
    const maskB = await inspect(
      page,
      '.provider-list__row:has-text("' + providerB.name + '") .provider-list__mask.is-missing',
    )
    expectColor(maskB.backgroundColor, DANGER_BG, '未配置密钥徽标背景色')
    expectColor(maskB.color, DANGER, '未配置密钥徽标文字色')
    expectColor(maskB.borderColor, DANGER_BORDER, '未配置密钥徽标描边色')
    await expect(
      page.locator('.provider-list__row', { hasText: providerB.name }).locator('.provider-list__mask'),
    ).toHaveText('未配置')

    await assertNoLegacyColors(page, 'AI 供应商列表页')

    // 编辑页保存回归：API Key 输入框留空（永不回显）→ 修改名称保存 → 原 Key 掩码保持
    await page.goto(`/admin/collections/ai-providers/${docA.id}`)
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })
    const keyInput = page.locator('#field-apiKeyInput')
    await expect(keyInput).toBeVisible({ timeout: 30_000 })
    await expect(keyInput).toHaveValue('')
    await expect(page.locator('#field-apiKeyLast4')).toHaveValue('abcd')

    const nextName = `${providerA.name} 改`
    await page.locator('#field-name').fill(nextName)
    await page.locator('#action-save').click()
    await expect(page).toHaveURL(/\/admin\/collections\/ai-providers(\?.*)?$/, { timeout: 60_000 })

    const afterRes = await request.get(`/api/ai-providers/${docA.id}?depth=0`)
    const afterText = await afterRes.text()
    expect(afterRes.ok(), `读取更新后的 AI 供应商失败：${afterText.slice(0, 300)}`).toBeTruthy()
    expect(afterText, '接口响应不应回显明文 API Key').not.toContain(keyA)
    const afterDoc = JSON.parse(afterText) as Record<string, unknown>
    expect(afterDoc.name).toBe(nextName)
    expect(afterDoc.apiKeyLast4, 'Key 留空保存应保留原掩码').toBe('abcd')
    expect(afterDoc.apiKeyInput).toBe('')
    expect(afterDoc.apiKeyEncrypted, '密文字段不应下发给浏览器').toBeUndefined()
  })
})

test.describe('AC-007：供应商默认唯一性与校验反馈', () => {
  test('AI 默认文本唯一、图库供应商默认唯一与种子恢复、Napkin/能力组合校验', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    // ---- AI 供应商：默认文本唯一（设新默认自动取消旧默认） ----
    const aiBase = {
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      capabilities: ['text'],
      enabled: true,
    }
    const createC = await request.post('/api/ai-providers', {
      data: { ...aiBase, name: `${STAMP} AI-C`, model: 'model-c', defaultText: true, sortOrder: 30 },
    })
    const createCText = await createC.text()
    expect(createC.status(), `创建 AI-C 失败：${createCText.slice(0, 300)}`).toBe(201)
    const docC = (JSON.parse(createCText) as { doc: { id: number | string } }).doc
    recordAiProvider(docC.id)

    const createD = await request.post('/api/ai-providers', {
      data: { ...aiBase, name: `${STAMP} AI-D`, model: 'model-d', defaultText: false, sortOrder: 40 },
    })
    const createDText = await createD.text()
    expect(createD.status(), `创建 AI-D 失败：${createDText.slice(0, 300)}`).toBe(201)
    const docD = (JSON.parse(createDText) as { doc: { id: number | string } }).doc
    recordAiProvider(docD.id)

    expect(
      (await fetchJson<Record<string, unknown>>(await request.get(`/api/ai-providers/${docC.id}?depth=0`), '读取 AI-C')).defaultText,
    ).toBe(true)

    const setDefaultD = await request.patch(`/api/ai-providers/${docD.id}`, { data: { defaultText: true } })
    const setDefaultDText = await setDefaultD.text()
    expect(setDefaultD.status(), `设置 AI-D 默认失败：${setDefaultDText.slice(0, 300)}`).toBe(200)
    expect(
      (await fetchJson<Record<string, unknown>>(await request.get(`/api/ai-providers/${docC.id}?depth=0`), '读取 AI-C')).defaultText,
      '设置新默认文本后旧默认应自动取消',
    ).toBe(false)
    expect(
      (await fetchJson<Record<string, unknown>>(await request.get(`/api/ai-providers/${docD.id}?depth=0`), '读取 AI-D')).defaultText,
    ).toBe(true)

    // ---- AI 供应商校验负例：Napkin 无 Key / 非法能力组合 ----
    const napkinRes = await request.post('/api/ai-providers', {
      data: { name: `${STAMP} Napkin 无Key`, type: 'napkin', capabilities: ['figure'], enabled: true },
    })
    const napkinText = await napkinRes.text()
    expect(napkinRes.status(), 'Napkin 未配置 API Key 保存应 400').toBe(400)
    expect(napkinText).toContain('Napkin 供应商需要填写 API Key')

    const badCapRes = await request.post('/api/ai-providers', {
      data: {
        name: `${STAMP} 非法能力`,
        type: 'openai-compatible',
        baseUrl: 'https://example.invalid/v1',
        model: 'bad-model',
        capabilities: ['image'],
        enabled: true,
      },
    })
    const badCapText = await badCapRes.text()
    expect(badCapRes.status(), 'openai-compatible 勾选 image 能力应 400').toBe(400)
    expect(badCapText).toContain('生图（image）能力目前仅支持 openai-images 类型')

    // ---- 图库供应商：快照种子 → 临时 e2e 记录 → 默认唯一 + 负例 → 列表视觉 ----
    const snapDocs = (
      await fetchJson<{ docs: Array<Record<string, unknown>> }>(
        await request.get('/api/stock-providers?limit=100&depth=0'),
        '读取图库供应商快照',
      )
    ).docs
    stockSnapshot = snapDocs.map((doc) => ({
      provider: String(doc.provider),
      name: String(doc.name),
      enabled: doc.enabled !== false,
      isDefault: Boolean(doc.isDefault),
      sortOrder: Number(doc.sortOrder ?? 0),
    }))
    stockTouched = true

    // 测试库种子图库供应商不应携带真实 Key（harness 清空 PEXELS/UNSPLASH/PIXABAY 环境变量）
    for (const provider of ['pexels', 'unsplash']) {
      const record = snapDocs.find((doc) => doc.provider === provider)
      expect(record, `测试库应存在种子图库供应商 ${provider}`).toBeTruthy()
      expect(record?.apiKeyLast4, `种子图库供应商 ${provider} 不应携带 Key`).toBe('')
      const del = await request.delete(`/api/stock-providers/${String(record?.id)}`)
      expect(del.status(), `删除临时占位的种子图库供应商 ${provider}`).toBe(200)
    }

    const createPexels = await request.post('/api/stock-providers', {
      data: {
        provider: 'pexels',
        name: `${STAMP} Pexels`,
        enabled: true,
        isDefault: true,
        sortOrder: 10,
        apiKeyInput: 'e2e-t7-pexels-key-1111',
      },
    })
    const createPexelsText = await createPexels.text()
    expect(createPexels.status(), `创建临时 Pexels 失败：${createPexelsText.slice(0, 300)}`).toBe(201)
    const pexelsDoc = (JSON.parse(createPexelsText) as { doc: Record<string, unknown> }).doc
    expect(pexelsDoc.isDefault).toBe(true)
    expect(pexelsDoc.apiKeyLast4).toBe('1111')
    expect(pexelsDoc.apiKeyEncrypted).toBeUndefined()

    const createUnsplash = await request.post('/api/stock-providers', {
      data: {
        provider: 'unsplash',
        name: `${STAMP} Unsplash`,
        enabled: true,
        isDefault: true,
        sortOrder: 20,
        apiKeyInput: 'e2e-t7-unsplash-key-2222',
      },
    })
    const createUnsplashText = await createUnsplash.text()
    expect(createUnsplash.status(), `创建临时 Unsplash 失败：${createUnsplashText.slice(0, 300)}`).toBe(201)
    const unsplashDoc = (JSON.parse(createUnsplashText) as { doc: Record<string, unknown> }).doc
    expect(unsplashDoc.apiKeyLast4).toBe('2222')

    // 新默认生效后旧默认自动取消
    expect(
      (await fetchJson<Record<string, unknown>>(await request.get(`/api/stock-providers/${String(pexelsDoc.id)}?depth=0`), '读取临时 Pexels')).isDefault,
      '设置新默认图库供应商后旧默认应自动取消',
    ).toBe(false)
    expect(
      (await fetchJson<Record<string, unknown>>(await request.get(`/api/stock-providers/${String(unsplashDoc.id)}?depth=0`), '读取临时 Unsplash')).isDefault,
    ).toBe(true)

    // 默认项必须启用
    const disableDefault = await request.patch(`/api/stock-providers/${String(unsplashDoc.id)}`, {
      data: { isDefault: true, enabled: false },
    })
    const disableDefaultText = await disableDefault.text()
    expect(disableDefault.status(), '默认图库供应商停用应 400').toBe(400)
    expect(disableDefaultText).toContain('默认图库供应商必须启用')

    // 图库供应商列表页视觉断言（临时 Pexels 有 Key/默认 + 种子 Pixabay 未配置）
    await page.goto('/admin/collections/stock-providers')
    await expect(page.locator('.provider-list')).toBeVisible({ timeout: 60_000 })
    const desc = await inspect(page, '.provider-list__desc')
    expectColor(desc.color, TEXT_MUTED, '图库供应商页说明文字色')
    await expectBrandPrimary(page, '.provider-list__header .btn--style-primary', '图库供应商页「新建」按钮')

    const tableWrap = await inspect(page, '.provider-list__table-wrap')
    expect(tableWrap.borderRadius, '图库供应商表格容器圆角应为 12px').toBe('12px')

    const pexelsRowSelector = `.provider-list__row:has-text("${STAMP} Pexels")`
    const providerChip = await inspect(page, `${pexelsRowSelector} .provider-list__provider`)
    expectColor(providerChip.backgroundColor, BRAND_50, '图库供应商标识背景色')
    expectColor(providerChip.color, BRAND_800, '图库供应商标识文字色')
    expectColor(providerChip.borderColor, BRAND_200, '图库供应商标识描边色')

    const enabledBadge = await inspect(page, `${pexelsRowSelector} .provider-list__badge.is-on`)
    expectColor(enabledBadge.backgroundColor, SUCCESS_BG, '图库已启用徽标背景色')
    expectColor(enabledBadge.color, SUCCESS, '图库已启用徽标文字色')
    expectColor(enabledBadge.borderColor, SUCCESS_BORDER, '图库已启用徽标描边色')

    // 默认徽标：新设为默认的 Unsplash 行使用 brand token；原默认 Pexels 行已自动取消为 neutral 徽标
    const unsplashRowSelector = `.provider-list__row:has-text("${STAMP} Unsplash")`
    const defaultBadge = await inspect(page, `${unsplashRowSelector} .provider-list__badge.is-default`)
    expectColor(defaultBadge.backgroundColor, BRAND_50, '图库默认徽标背景色')
    expectColor(defaultBadge.color, BRAND_800, '图库默认徽标文字色')
    expectColor(defaultBadge.borderColor, BRAND_200, '图库默认徽标描边色')
    await expect(page.locator(unsplashRowSelector).locator('.cell-isDefault .provider-list__badge')).toHaveText('默认')
    const clearedDefaultBadge = await inspect(page, `${pexelsRowSelector} .provider-list__badge.is-off`)
    expectColor(clearedDefaultBadge.backgroundColor, GRAY_100, '已取消默认徽标背景色')
    expectColor(clearedDefaultBadge.color, TEXT_MUTED, '已取消默认徽标文字色')
    expectColor(clearedDefaultBadge.borderColor, GRAY_200, '已取消默认徽标描边色')
    await expect(page.locator(pexelsRowSelector).locator('.cell-isDefault .provider-list__badge')).toHaveText('否')

    const mask = await inspect(page, `${pexelsRowSelector} .provider-list__mask`)
    expectColor(mask.backgroundColor, GRAY_50, '图库密钥掩码背景色')
    expectColor(mask.color, GRAY_700, '图库密钥掩码文字色')
    expectColor(mask.borderColor, GRAY_200, '图库密钥掩码描边色')
    expect(mask.borderRadius).toBe('4px')
    await expect(page.locator(pexelsRowSelector).locator('.provider-list__mask')).toHaveText('••••••••1111')

    const pixabayRowSelector = '.provider-list__row:has-text("Pixabay")'
    const missingMask = await inspect(page, `${pixabayRowSelector} .provider-list__mask.is-missing`)
    expectColor(missingMask.backgroundColor, DANGER_BG, '未配置密钥徽标背景色')
    expectColor(missingMask.color, DANGER, '未配置密钥徽标文字色')
    expectColor(missingMask.borderColor, DANGER_BORDER, '未配置密钥徽标描边色')
    await expect(page.locator(pixabayRowSelector).locator('.provider-list__mask')).toHaveText('未配置')

    await assertNoLegacyColors(page, '图库供应商列表页')
  })
})

test.describe('AC-006（一期）：媒体库上传、选择插入与元数据编辑回归', () => {
  test('MediaPicker 上传 PNG → 选中插入文章封面保存 → 元数据编辑保存 → 列表渲染与清理', async ({
    page,
    request,
  }) => {
    test.setTimeout(300_000)

    // 通过 API 创建测试草稿文章（文章编辑页自动进入沉浸写作）
    const postRes = await request.post('/api/posts?draft=true', {
      data: {
        title: `${STAMP} 媒体回归文章`,
        slug: `${STAMP}-media-regression`,
        contentFormat: 'markdown',
        contentMarkdown: `# ${STAMP}\n\n媒体选择器回归正文。`,
        _status: 'draft',
      },
    })
    const postText = await postRes.text()
    expect(postRes.status(), `创建测试文章失败：${postText.slice(0, 300)}`).toBe(201)
    const postId = String((JSON.parse(postText) as { doc: { id: number | string } }).doc.id)
    created.posts.add(postId)

    await page.goto(`/admin/collections/posts/${postId}`)
    await expect(page.locator('.immersive-overlay')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.immersive-title-input')).toBeVisible({ timeout: 60_000 })

    // 打开元数据抽屉 → 「从媒体库选择」打开 MediaPicker
    await page.locator('.immersive-btn.is-drawer-toggle').click()
    await expect(page.locator('.immersive-drawer.is-open')).toBeVisible()
    await page.locator('.immersive-cover-actions button', { hasText: '从媒体库选择' }).click()
    const picker = page.locator('.media-picker-overlay')
    await expect(picker).toBeVisible({ timeout: 60_000 })

    // MediaPicker 视觉 token 断言
    const pickerDialog = await inspect(page, '.media-picker')
    expectColor(pickerDialog.backgroundColor, WHITE, '媒体选择器弹窗背景色')
    expect(pickerDialog.borderRadius, '媒体选择器弹窗圆角应为 12px').toBe('12px')
    const pickerPrimary = await inspect(page, '.media-picker button.is-primary')
    expectColor(pickerPrimary.backgroundColor, BRAND_700, '媒体选择器主按钮背景色')
    expectColor(pickerPrimary.color, WHITE, '媒体选择器主按钮文字色')
    expectContrast(pickerPrimary.color, pickerPrimary.backgroundColor, '媒体选择器主按钮文字')
    await assertNoLegacyColors(page, '媒体选择器弹层', '.media-picker-overlay')

    // 通过 MediaPicker 上传测试 PNG
    await page.locator('.media-picker input[type="file"]').setInputFiles({
      name: `${STAMP}-pixel.png`,
      mimeType: 'image/png',
      buffer: TEST_PNG,
    })
    await expect(page.locator('.media-picker-alert.is-notice')).toContainText('已上传到媒体库', {
      timeout: 90_000,
    })
    await expect(page.locator('.media-picker-selected')).toBeVisible({ timeout: 30_000 })

    // 通过 API 确认上传成功并记录 id/文件名
    const mediaListRes = await request.get(
      `/api/media?where[originalName][equals]=${encodeURIComponent(`${STAMP}-pixel.png`)}&depth=0&limit=5`,
    )
    const mediaDocs = (
      await fetchJson<{ docs: Array<Record<string, unknown>> }>(mediaListRes, '查询上传的测试媒体')
    ).docs
    expect(mediaDocs.length, '上传的测试媒体应出现在媒体集合中').toBeGreaterThan(0)
    const mediaDoc = mediaDocs[0]
    created.media.add(String(mediaDoc.id))
    expect(mediaDoc.source).toBe('upload')
    expect(mediaDoc.width).toBe(16)
    expect(mediaDoc.height).toBe(16)
    expect(String(mediaDoc.filename ?? '').length).toBeGreaterThan(0)

    // 在 MediaPicker 内编辑元数据（alt / caption / credit）并保存
    const alt = `${STAMP} 封面 alt`
    const caption = `${STAMP} 图片说明`
    const credit = `${STAMP} 来源署名`
    const card = page.locator('.media-picker-card', { hasText: String(mediaDoc.filename) })
    await expect(card).toBeVisible({ timeout: 30_000 })
    await card.locator('button', { hasText: '编辑' }).click()
    const editDialog = page.locator('.media-picker-edit')
    await expect(editDialog).toBeVisible({ timeout: 30_000 })
    const editBody = editDialog.locator('.media-picker-edit-body')
    await editBody.locator('label', { hasText: 'alt（替代文本）' }).locator('input').fill(alt)
    await editBody.locator('label', { hasText: 'caption（图片说明）' }).locator('textarea').fill(caption)
    await editBody.locator('label', { hasText: 'credit（来源署名）' }).locator('input').fill(credit)
    await editDialog.locator('button.is-primary').click()
    await expect(editDialog).toBeHidden({ timeout: 60_000 })
    await expect(page.locator('.media-picker-alert.is-notice')).toContainText('媒体元数据已保存', {
      timeout: 30_000,
    })
    const updatedMedia = await fetchJson<Record<string, unknown>>(
      await request.get(`/api/media/${String(mediaDoc.id)}?depth=0`),
      '读取媒体元数据',
    )
    expect(updatedMedia.alt).toBe(alt)
    expect(updatedMedia.caption).toBe(caption)
    expect(updatedMedia.credit).toBe(credit)

    // 选中并插入当前编辑器（文章封面）
    await expect(page.locator('.media-picker-selected')).toBeVisible()
    await page.locator('.media-picker-selected button.is-primary').click()
    await expect(picker).toBeHidden({ timeout: 30_000 })
    const coverUrlInput = page.locator('.immersive-field input[placeholder="封面图 URL"]')
    await expect(coverUrlInput).toHaveValue(/\/api\/media\/file\//, { timeout: 30_000 })

    // 保存草稿：文章 coverUrl/coverAlt 落库
    await page.locator('.immersive-topbar__actions button', { hasText: '保存草稿' }).click()
    await expect(page.locator('.immersive-alert.is-success')).toContainText('草稿已保存', {
      timeout: 60_000,
    })
    await expect
      .poll(
        async () => {
          const res = await request.get(`/api/posts/${postId}?draft=true&depth=0`)
          if (!res.ok()) return ''
          const doc = (await res.json()) as Record<string, unknown>
          return `${String(doc.coverUrl ?? '')}|${String(doc.coverAlt ?? '')}`
        },
        { timeout: 30_000, message: '草稿保存后 coverUrl/coverAlt 应包含所选媒体信息' },
      )
      .toBe(`http://127.0.0.1:3100/api/media/file/${String(mediaDoc.filename)}|${alt}`)

    // 媒体库列表渲染：已上传媒体出现在列表中
    await page.goto('/admin/collections/media')
    await expect(page.locator('.list-header')).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.table tbody tr', { hasText: String(mediaDoc.filename) })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('.table tbody tr', { hasText: alt })).toBeVisible({ timeout: 30_000 })

    // 非栅格上传被拒（既有校验不回归）
    const badUpload = await request.post('/api/media-tools/upload', {
      multipart: {
        file: {
          name: `${STAMP}-bad.txt`,
          mimeType: 'text/plain',
          buffer: Buffer.from('not an image'),
        },
      },
    })
    const badUploadText = await badUpload.text()
    expect(badUpload.status(), '非图片上传应被拒绝').toBe(400)
    expect(badUploadText).toContain('仅支持 JPEG / PNG / WebP / GIF / AVIF 图片')
  })
})

test.describe('AC-001 / 站点设置：渠道路由卡片样式与保存回归', () => {
  test('站点设置添加渠道：卡片 token 样式、保存成功后恢复原值', async ({ page, request }) => {
    test.setTimeout(240_000)

    const original = await fetchJson<{ socialChannels?: unknown[] }>(
      await request.get('/api/globals/site-settings'),
      '读取站点设置原值',
    )
    siteSettingsOriginal = Array.isArray(original.socialChannels) ? original.socialChannels : []

    await page.goto('/admin/globals/site-settings')
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })

    // 添加渠道行
    await page.locator('.array-field__add-row').click()
    await expect(page.locator('#socialChannels-row-0')).toBeVisible({ timeout: 30_000 })
    const labelInput = page.locator('#field-socialChannels__0__label')
    await expect(labelInput).toBeVisible({ timeout: 30_000 })

    // 渠道卡片 token 样式：12px 圆角、白色底、token 描边
    const row = await inspect(page, '#socialChannels-row-0 .array-field__row')
    expect(row.borderRadius, '站点设置渠道卡片圆角应为 12px').toBe('12px')
    expectColor(row.backgroundColor, WHITE, '站点设置渠道卡片背景色')
    expectColor(row.borderColor, GRAY_200, '站点设置渠道卡片描边色')

    // 表单脏后保存按钮为品牌主色
    await expect(page.locator('#action-save')).toBeEnabled({ timeout: 30_000 })
    await expectBrandPrimary(page, '#action-save', '站点设置保存按钮')

    const channelLabel = `${STAMP} 公众号`
    const channelHandle = `${STAMP}-handle`
    await labelInput.fill(channelLabel)
    await page.locator('#field-socialChannels__0__handle').fill(channelHandle)
    await page.locator('#action-save').click()

    await expect
      .poll(
        async () => {
          const res = await request.get('/api/globals/site-settings')
          if (!res.ok()) return ''
          const doc = (await res.json()) as { socialChannels?: Array<Record<string, unknown>> }
          const first = doc.socialChannels?.[0]
          return first ? `${String(first.label ?? '')}|${String(first.handle ?? '')}` : ''
        },
        { timeout: 60_000, message: '站点设置保存后应可从 API 读取新渠道' },
      )
      .toBe(`${channelLabel}|${channelHandle}`)

    // 恢复原值并验证
    const restore = await request.post('/api/globals/site-settings', {
      data: { socialChannels: siteSettingsOriginal },
    })
    const restoreText = await restore.text()
    expect(restore.status(), `恢复站点设置失败：${restoreText.slice(0, 300)}`).toBe(200)
    const restored = await fetchJson<{ socialChannels?: unknown[] }>(
      await request.get('/api/globals/site-settings'),
      '验证站点设置恢复',
    )
    expect(restored.socialChannels ?? []).toEqual(siteSettingsOriginal)
  })
})

test.describe('AC-001 / 用户管理：新建用户回归', () => {
  test('新建测试用户（Payload 默认校验）并 API 验证，afterAll 清理', async ({ page, request }) => {
    test.setTimeout(240_000)

    const email = `${STAMP}-user@e2e.local`
    await page.goto('/admin/collections/users/create')
    await expect(page.locator('.doc-header')).toBeVisible({ timeout: 60_000 })
    await page.locator('#field-email').fill(email)
    await page.locator('#field-password').fill('E2eTest123456!')
    await page.locator('#field-confirm-password').fill('E2eTest123456!')
    await page.locator('#action-save').click()

    const findUser = async (): Promise<string> => {
      const res = await request.get(
        `/api/users?where[email][equals]=${encodeURIComponent(email)}&limit=1&depth=0`,
      )
      if (!res.ok()) return ''
      const docs = ((await res.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
      return docs[0] ? String(docs[0].id) : ''
    }
    await expect
      .poll(findUser, { timeout: 60_000, message: '新建用户保存后应可通过 API 查询到' })
      .not.toBe('')
    const resolvedUserId = await findUser()
    expect(resolvedUserId, '新建用户应返回有效 id').not.toBe('')
    created.users.add(resolvedUserId)

    const doc = await fetchJson<Record<string, unknown>>(
      await request.get(`/api/users/${resolvedUserId}?depth=0`),
      '读取新建用户',
    )
    expect(doc.email).toBe(email)
    // Q-005：仅视觉统一，不新增角色/权限字段；密码永不回显
    expect(doc).not.toHaveProperty('role')
    expect(doc).not.toHaveProperty('password')
  })
})
