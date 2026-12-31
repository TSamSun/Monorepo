import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import path from 'node:path'

// FEAT-005 T-004（AC-002 供应商配置总览 + 连接测试 + SSRF 加固）：
// - 连接测试端点（复用现有 POST /api/ai-provider/test、/api/stock-provider/test）：
//   未登录 401；SSRF/私网/元数据/非法协议/含凭据 URL 被拒绝且不发起外呼、不回显密钥；
//   本地 Ollama（127.0.0.1:11434）白名单不被 SSRF 前置拒绝；无 Key 分支返回脱敏失败信息；
//   既有能力不回归：密钥留空保持原值、默认项唯一（设新默认自动取消旧默认）、明文不回显。
// - AI/图库供应商列表页：
//   配置总览摘要条（已启用/已停用计数、默认文本/配图/生图、默认图库、未配置 Key 计数，与 REST 数据一致）；
//   单条连接测试（成功/失败/已停用/无 Key 分支，已停用不发请求；按钮有可读 aria-label；不显示密钥明文）；
//   「测试全部已启用连接」逐个串行调用、停用项跳过、失败不阻塞其余项、汇总结果与进度；
//   图库供应商页摘要条 + 单条/全部测试（mock 端点，确定性）。
// 数据前缀 e2e-t4-<stamp>；AI 供应商临时记录 afterAll 删除；既有 AI 默认标记快照恢复；不写库存凭据。

const STAMP = `e2e-t4-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const BASE_URL = process.env.E2E_CMS_BASE_URL ?? 'http://127.0.0.1:3100'
const AUTH_FILE = path.resolve(__dirname, '../.output/admin-auth.json')

type ProviderDoc = Record<string, unknown> & { id: number | string }

type AiDefaultsSnapshot = {
  id: number | string
  defaultText: boolean
  defaultFigure: boolean
  defaultImage: boolean
}

let api: APIRequestContext
let createdAiIds = new Set<string>()
let aiDefaultsSnapshot: AiDefaultsSnapshot[] = []

const SAFETY_MESSAGE = /不允许访问内网|仅支持 http|格式无效|包含用户名|无法解析/

async function listAll(client: APIRequestContext, collection: string): Promise<ProviderDoc[]> {
  const res = await client.get(`/api/${collection}?limit=200&depth=0`)
  const text = await res.text()
  expect(res.ok(), `读取 ${collection} 列表失败：${text.slice(0, 300)}`).toBeTruthy()
  const body = JSON.parse(text) as { docs?: ProviderDoc[] }
  return body.docs ?? []
}

async function createAiProvider(
  client: APIRequestContext,
  data: Record<string, unknown>,
): Promise<ProviderDoc> {
  const res = await client.post('/api/ai-providers', { data })
  const text = await res.text()
  expect(res.status(), `创建 AI 供应商失败：${text.slice(0, 400)}`).toBe(201)
  const doc = (JSON.parse(text) as { doc: ProviderDoc }).doc
  createdAiIds.add(String(doc.id))
  return doc
}

function summaryBadge(page: Page, key: string) {
  return page.locator(`.provider-list__summary [data-summary="${key}"]`)
}

function rowById(page: Page, id: number | string) {
  return page.locator(`.provider-list__row[data-id="${String(id)}"]`)
}

function expectedAiSummary(docs: ProviderDoc[]) {
  const enabledCount = docs.filter((doc) => doc.enabled !== false).length
  const disabledCount = docs.length - enabledCount
  const missingKeyCount = docs.filter((doc) => !String(doc.apiKeyLast4 ?? '').trim()).length
  const defText = docs.find((doc) => doc.defaultText)
  const defFigure = docs.find((doc) => doc.defaultFigure)
  const defImage = docs.find((doc) => doc.defaultImage)
  return { enabledCount, disabledCount, missingKeyCount, defText, defFigure, defImage }
}

function expectedStockSummary(docs: ProviderDoc[]) {
  const enabledCount = docs.filter((doc) => doc.enabled !== false).length
  const disabledCount = docs.length - enabledCount
  const missingKeyCount = docs.filter((doc) => !String(doc.apiKeyLast4 ?? '').trim()).length
  const defStock = docs.find((doc) => doc.isDefault)
  return { enabledCount, disabledCount, missingKeyCount, defStock }
}

test.describe('供应商配置总览与连接测试（AC-002）', () => {
  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
    const existing = await listAll(api, 'ai-providers')
    aiDefaultsSnapshot = existing
      .filter((doc) => !String(doc.name ?? '').startsWith(STAMP))
      .map((doc) => ({
        id: doc.id,
        defaultText: Boolean(doc.defaultText),
        defaultFigure: Boolean(doc.defaultFigure),
        defaultImage: Boolean(doc.defaultImage),
      }))
  })

  test.afterAll(async ({ playwright }) => {
    const cleanup = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH_FILE })
    try {
      for (const id of createdAiIds) {
        const del = await cleanup.delete(`/api/ai-providers/${encodeURIComponent(id)}`)
        if (!del.ok() && del.status() !== 404) {
          console.warn(`[provider-overview.spec] 清理 ai-providers/${id} 失败：HTTP ${del.status()}`)
        }
      }
      createdAiIds.clear()
      const sweep = await cleanup.get(
        `/api/ai-providers?where[name][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
      )
      if (sweep.ok()) {
        const docs = ((await sweep.json()) as { docs?: Array<{ id: number | string }> }).docs ?? []
        for (const doc of docs) {
          const del = await cleanup.delete(`/api/ai-providers/${encodeURIComponent(String(doc.id))}`)
          if (!del.ok() && del.status() !== 404) {
            console.warn(`[provider-overview.spec] 兜底清理 ai-providers/${doc.id} 失败：HTTP ${del.status()}`)
          }
        }
      }
      const leftover = await cleanup.get(
        `/api/ai-providers?where[name][like]=${encodeURIComponent(STAMP)}&limit=100&depth=0`,
      )
      if (leftover.ok()) {
        const docs = ((await leftover.json()) as { docs?: unknown[] }).docs ?? []
        expect(docs.length, 'afterAll 后仍有 e2e-t4 残留 AI 供应商').toBe(0)
      }
      // 恢复既有记录的默认标记（本 spec 创建默认项时 beforeChange 会自动取消其他记录的默认）
      for (const snap of aiDefaultsSnapshot) {
        const res = await cleanup.get(`/api/ai-providers/${encodeURIComponent(String(snap.id))}?depth=0`)
        if (!res.ok()) continue
        const current = (await res.json()) as Record<string, unknown>
        const differs =
          Boolean(current.defaultText) !== snap.defaultText ||
          Boolean(current.defaultFigure) !== snap.defaultFigure ||
          Boolean(current.defaultImage) !== snap.defaultImage
        if (!differs) continue
        const patch = await cleanup.patch(`/api/ai-providers/${encodeURIComponent(String(snap.id))}`, {
          data: {
            defaultText: snap.defaultText,
            defaultFigure: snap.defaultFigure,
            defaultImage: snap.defaultImage,
          },
        })
        if (!patch.ok()) {
          console.warn(
            `[provider-overview.spec] 恢复 ai-providers/${String(snap.id)} 默认标记失败：HTTP ${patch.status()}`,
          )
        }
      }
    } finally {
      await cleanup.dispose()
      await api?.dispose()
    }
  })

  test('连接测试端点：401、SSRF/私网拦截与脱敏、本地 Ollama 白名单、既有密钥/默认能力（AC-002）', async ({
    request,
    playwright,
  }) => {
    test.setTimeout(180_000)

    // ---- 未登录 401 ----
    const anon = await playwright.request.newContext({
      baseURL: BASE_URL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      const anonAi = await anon.post('/api/ai-provider/test', {
        data: { type: 'openai-compatible', baseUrl: 'https://example.invalid/v1', model: 'x' },
      })
      expect(anonAi.status(), '未登录调用 AI 连接测试应 401').toBe(401)
      const anonAiBody = (await anonAi.json()) as { error?: string }
      expect(anonAiBody.error).toBe('Unauthorized')
      expect(anonAi.headers()['cache-control'] ?? '').toContain('no-store')

      const anonStock = await anon.post('/api/stock-provider/test', { data: { provider: 'pexels' } })
      expect(anonStock.status(), '未登录调用图库连接测试应 401').toBe(401)
      expect(((await anonStock.json()) as { error?: string }).error).toBe('Unauthorized')
    } finally {
      await anon.dispose()
    }

    // ---- SSRF/私网/元数据/非法协议拒绝（不发起外呼、不回显密钥）----
    const secretKey = 'sk-e2e-t4-secret-9999'
    const blockedUrls = [
      'http://127.0.0.1:8080/v1',
      'http://10.0.0.1/v1',
      'http://172.16.0.1/v1',
      'http://192.168.1.1/v1',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]:8080/v1',
      'http://localhost:8080/v1',
      'file:///etc/passwd',
      'ftp://example.com/v1',
      'http://user:pass@example.com/v1',
    ]
    for (const baseUrl of blockedUrls) {
      const started = Date.now()
      const res = await request.post('/api/ai-provider/test', {
        data: {
          name: `${STAMP} SSRF`,
          type: 'openai-compatible',
          baseUrl,
          model: 'e2e-model',
          apiKey: secretKey,
        },
      })
      const text = await res.text()
      expect(res.status(), `SSRF 目标 ${baseUrl} 应返回 200 业务失败：${text.slice(0, 300)}`).toBe(200)
      expect(res.headers()['cache-control'] ?? '').toContain('no-store')
      expect(text, `响应不应回显 API Key（${baseUrl}）`).not.toContain(secretKey)
      const body = JSON.parse(text) as { ok?: boolean; message?: string }
      expect(body.ok, `SSRF 目标 ${baseUrl} 应失败`).toBe(false)
      expect(body.message ?? '', `SSRF 目标 ${baseUrl} 应返回可读安全拒绝原因`).toMatch(SAFETY_MESSAGE)
      expect(Date.now() - started, `SSRF 目标 ${baseUrl} 应在发起外呼前快速拒绝`).toBeLessThan(5_000)
    }

    // ---- 域名解析失败：脱敏失败原因（不泄露内部细节/密钥）----
    const dnsRes = await request.post('/api/ai-provider/test', {
      data: {
        name: `${STAMP} DNS`,
        type: 'openai-compatible',
        baseUrl: 'https://e2e-t4-nonexistent.invalid/v1',
        model: 'e2e-model',
        apiKey: secretKey,
      },
    })
    const dnsText = await dnsRes.text()
    expect(dnsRes.status()).toBe(200)
    expect(dnsText).not.toContain(secretKey)
    const dnsBody = JSON.parse(dnsText) as { ok?: boolean; message?: string }
    expect(dnsBody.ok).toBe(false)
    expect(dnsBody.message ?? '').toMatch(/无法解析|无法连接/)

    // ---- 本地 Ollama 白名单：不被 SSRF 前置拒绝（不实际要求本地有 Ollama 服务）----
    const ollamaRes = await request.post('/api/ai-provider/test', {
      data: {
        name: `${STAMP} Ollama`,
        type: 'openai-compatible',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'llama3.1',
      },
    })
    const ollamaText = await ollamaRes.text()
    expect(ollamaRes.status()).toBe(200)
    const ollamaBody = JSON.parse(ollamaText) as { ok?: boolean; message?: string }
    expect(ollamaBody.message ?? '', '本地 Ollama 白名单不应被 SSRF 前置拒绝').not.toMatch(
      /不允许访问内网|仅支持 http|格式无效|包含用户名|无法解析/,
    )

    // ---- 无 Key 分支：真实端点返回脱敏失败原因（不发起外呼）----
    const napkinRes = await request.post('/api/ai-provider/test', {
      data: { name: `${STAMP} Napkin 无 Key`, type: 'napkin', capabilities: ['figure'] },
    })
    const napkinBody = (await napkinRes.json()) as { ok?: boolean; message?: string }
    expect(napkinRes.status()).toBe(200)
    expect(napkinBody.ok).toBe(false)
    expect(napkinBody.message ?? '').toContain('未配置 API Key')

    const stockNoKey = await request.post('/api/stock-provider/test', {
      data: { provider: 'pexels', apiKey: '' },
    })
    const stockNoKeyText = await stockNoKey.text()
    expect(stockNoKey.status()).toBe(200)
    expect(stockNoKey.headers()['cache-control'] ?? '').toContain('no-store')
    const stockNoKeyBody = JSON.parse(stockNoKeyText) as { ok?: boolean; message?: string }
    expect(stockNoKeyBody.ok).toBe(false)
    expect(stockNoKeyBody.message ?? '').toContain('未配置 API Key')

    // ---- 既有能力不回归：密钥留空保持原值、明文不回显、默认项唯一 ----
    const keyA = 'sk-e2e-t4-key-aaaa'
    const keyB = 'sk-e2e-t4-key-bbbb'
    const createA = await request.post('/api/ai-providers', {
      data: {
        name: `${STAMP} 能力回归 A`,
        type: 'openai-compatible',
        baseUrl: 'https://example.invalid/v1',
        model: 'model-a',
        capabilities: ['text', 'figure'],
        enabled: true,
        defaultText: true,
        sortOrder: 11,
        apiKeyInput: keyA,
      },
    })
    const createAText = await createA.text()
    expect(createA.status(), `创建 A 失败：${createAText.slice(0, 300)}`).toBe(201)
    expect(createAText).not.toContain(keyA)
    const docA = (JSON.parse(createAText) as { doc: ProviderDoc }).doc
    createdAiIds.add(String(docA.id))
    expect(docA.apiKeyLast4).toBe('aaaa')
    expect(docA.apiKeyEncrypted).toBeUndefined()
    expect(docA.defaultText).toBe(true)

    const createB = await request.post('/api/ai-providers', {
      data: {
        name: `${STAMP} 能力回归 B`,
        type: 'openai-compatible',
        baseUrl: 'https://example.invalid/v1',
        model: 'model-b',
        capabilities: ['text'],
        enabled: true,
        defaultText: false,
        sortOrder: 12,
        apiKeyInput: keyB,
      },
    })
    const createBText = await createB.text()
    expect(createB.status(), `创建 B 失败：${createBText.slice(0, 300)}`).toBe(201)
    const docB = (JSON.parse(createBText) as { doc: ProviderDoc }).doc
    createdAiIds.add(String(docB.id))

    const setDefaultB = await request.patch(`/api/ai-providers/${encodeURIComponent(String(docB.id))}`, {
      data: { defaultText: true },
    })
    expect(setDefaultB.status(), '设置 B 为默认文本应成功').toBe(200)
    const readA = (await (await request.get(`/api/ai-providers/${encodeURIComponent(String(docA.id))}?depth=0`)).json()) as Record<string, unknown>
    const readB = (await (await request.get(`/api/ai-providers/${encodeURIComponent(String(docB.id))}?depth=0`)).json()) as Record<string, unknown>
    expect(readA.defaultText, '设置新默认文本后旧默认应自动取消').toBe(false)
    expect(readB.defaultText).toBe(true)

    // Key 留空保存保持原值，响应不回显明文
    const keepKey = await request.patch(`/api/ai-providers/${encodeURIComponent(String(docA.id))}`, {
      data: { name: `${STAMP} 能力回归 A 改`, apiKeyInput: '' },
    })
    const keepKeyText = await keepKey.text()
    expect(keepKey.status(), `更新 A 失败：${keepKeyText.slice(0, 300)}`).toBe(200)
    expect(keepKeyText).not.toContain(keyA)
    const keptDoc = JSON.parse(keepKeyText) as { doc: ProviderDoc }
    expect(keptDoc.doc.apiKeyLast4, 'Key 留空保存应保持原掩码').toBe('aaaa')
    expect(keptDoc.doc.apiKeyEncrypted).toBeUndefined()
  })

  test('AI 供应商页：配置总览摘要条 + 单条连接测试分支（成功/失败/停用/无 Key）且不回显密钥（AC-002）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    const key1 = 'sk-e2e-t4-key-1111'
    const key2 = 'sk-e2e-t4-key-2222'
    const key3 = 'sk-e2e-t4-key-3333'
    const p1 = await createAiProvider(request, {
      name: `${STAMP} 测试 P1 成功`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-p1',
      capabilities: ['text', 'figure'],
      enabled: true,
      defaultText: true,
      sortOrder: 101,
      apiKeyInput: key1,
    })
    const p2 = await createAiProvider(request, {
      name: `${STAMP} 测试 P2 失败`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-p2',
      capabilities: ['text', 'figure'],
      enabled: true,
      defaultFigure: true,
      sortOrder: 102,
      apiKeyInput: key2,
    })
    const p3 = await createAiProvider(request, {
      name: `${STAMP} 测试 P3 停用`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-p3',
      capabilities: ['text'],
      enabled: false,
      sortOrder: 103,
      apiKeyInput: key3,
    })
    const p4 = await createAiProvider(request, {
      name: `${STAMP} 测试 P4 无 Key`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-p4',
      capabilities: ['text'],
      enabled: true,
      sortOrder: 104,
    })

    const allAi = await listAll(request, 'ai-providers')
    const expected = expectedAiSummary(allAi)

    const routeCalls: Array<Record<string, unknown>> = []
    const mocked: Record<string, { ok: boolean; message: string; status?: number }> = {
      [String(p1.id)]: {
        ok: true,
        message: '连接成功（零成本 /models 校验），模型 model-p1 可用',
        status: 200,
      },
      [String(p2.id)]: {
        ok: false,
        message: '鉴权失败（HTTP 401），请检查 API Key 是否有效',
        status: 401,
      },
      [String(p4.id)]: {
        ok: false,
        message: '无法连接 AI 服务，请检查 Base URL 与服务器网络',
      },
    }
    await page.route('**/api/ai-provider/test', async (route) => {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
      routeCalls.push(body)
      const entry = mocked[String(body.id ?? '')]
      if (!entry) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, message: '未预期的测试请求' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...entry, provider: { id: body.id, name: `${STAMP} 测试` } }),
      })
    })

    await page.goto('/admin/collections/ai-providers?limit=100')
    await expect(page.locator('.provider-list')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.provider-list__summary')).toBeVisible({ timeout: 30_000 })

    // ---- 摘要条与真实数据一致 ----
    await expect(summaryBadge(page, 'enabled')).toHaveText(`已启用 ${expected.enabledCount}`)
    await expect(summaryBadge(page, 'disabled')).toHaveText(`已停用 ${expected.disabledCount}`)
    if (expected.defText) {
      await expect(summaryBadge(page, 'default-text')).toHaveText(`默认文本：${String(expected.defText.name)}`)
    }
    if (expected.defFigure) {
      await expect(summaryBadge(page, 'default-figure')).toHaveText(`默认配图：${String(expected.defFigure.name)}`)
    }
    if (expected.defImage) {
      await expect(summaryBadge(page, 'default-image')).toHaveText(`默认生图：${String(expected.defImage.name)}`)
    }
    if (expected.missingKeyCount > 0) {
      await expect(summaryBadge(page, 'missing-key')).toHaveText(`${expected.missingKeyCount} 个未配置 Key`)
    } else {
      await expect(summaryBadge(page, 'missing-key')).toHaveText('密钥齐备')
    }
    await expect(page.locator('.provider-list__summary .provider-summary__test-all')).toBeEnabled()

    // 密钥仅掩码展示，不出现明文
    const html = await page.content()
    for (const secret of [key1, key2, key3]) {
      expect(html, '页面不应出现 API Key 明文').not.toContain(secret)
    }
    await expect(rowById(page, p1.id).locator('.provider-list__mask')).toHaveText('••••••••1111')

    // ---- 单条测试：成功 ----
    const btnP1 = rowById(page, p1.id).locator('.provider-list__test')
    await expect(btnP1).toHaveAttribute('aria-label', `测试连接 ${String(p1.name)}`)
    await btnP1.click()
    const resultP1 = rowById(page, p1.id).locator('.provider-list__test-result')
    await expect(resultP1).toHaveClass(/is-ok/, { timeout: 15_000 })
    await expect(resultP1).toContainText('连接成功')
    await expect(resultP1).toHaveAttribute('data-test-status', 'ok')
    expect(routeCalls).toHaveLength(1)
    expect(String(routeCalls[0].id)).toBe(String(p1.id))
    expect(Object.keys(routeCalls[0]), '列表测试请求仅传 id，不下发密钥或覆盖字段').toEqual(['id'])

    // ---- 单条测试：失败（脱敏文案，不回显密钥）----
    await rowById(page, p2.id).locator('.provider-list__test').click()
    const resultP2 = rowById(page, p2.id).locator('.provider-list__test-result')
    await expect(resultP2).toHaveClass(/is-error/, { timeout: 15_000 })
    await expect(resultP2).toContainText('鉴权失败（HTTP 401）')
    await expect(resultP2).toHaveAttribute('data-test-status', 'error')
    expect(routeCalls).toHaveLength(2)

    // ---- 单条测试：已停用 → 不发起请求，明确失败提示 ----
    await rowById(page, p3.id).locator('.provider-list__test').click()
    const resultP3 = rowById(page, p3.id).locator('.provider-list__test-result')
    await expect(resultP3).toHaveClass(/is-error/, { timeout: 15_000 })
    await expect(resultP3).toContainText('已停用')
    expect(routeCalls, '已停用供应商不应发起测试请求').toHaveLength(2)

    // ---- 单条测试：无 Key 分支（端点返回脱敏失败）----
    await rowById(page, p4.id).locator('.provider-list__test').click()
    const resultP4 = rowById(page, p4.id).locator('.provider-list__test-result')
    await expect(resultP4).toHaveClass(/is-error/, { timeout: 15_000 })
    await expect(resultP4).toContainText('无法连接 AI 服务')
    expect(routeCalls).toHaveLength(3)
    expect(String(routeCalls[2].id)).toBe(String(p4.id))

    const htmlAfter = await page.content()
    for (const secret of [key1, key2, key3]) {
      expect(htmlAfter, '测试后页面不应出现 API Key 明文').not.toContain(secret)
    }
  })

  test('AI 供应商页：测试全部已启用逐个串行执行、跳过停用、失败不阻塞并汇总（AC-002）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    const q1 = await createAiProvider(request, {
      name: `${STAMP} 全部 Q1 成功`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-q1',
      capabilities: ['text'],
      enabled: true,
      sortOrder: 201,
      apiKeyInput: 'sk-e2e-t4-key-q1aa',
    })
    const q2 = await createAiProvider(request, {
      name: `${STAMP} 全部 Q2 失败`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-q2',
      capabilities: ['text'],
      enabled: true,
      sortOrder: 202,
      apiKeyInput: 'sk-e2e-t4-key-q2bb',
    })
    const q3 = await createAiProvider(request, {
      name: `${STAMP} 全部 Q3 无 Key`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-q3',
      capabilities: ['text'],
      enabled: true,
      sortOrder: 203,
    })
    const q4 = await createAiProvider(request, {
      name: `${STAMP} 全部 Q4 停用`,
      type: 'openai-compatible',
      baseUrl: 'https://example.invalid/v1',
      model: 'model-q4',
      capabilities: ['text'],
      enabled: false,
      sortOrder: 204,
    })

    const calls: string[] = []
    let active = 0
    let maxActive = 0
    const okIds = new Set([String(q1.id)])
    const mockedIds = new Set([String(q1.id), String(q2.id), String(q3.id)])
    await page.route('**/api/ai-provider/test', async (route) => {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
      const id = String(body.id ?? '')
      active += 1
      maxActive = Math.max(maxActive, active)
      calls.push(id)
      await new Promise((resolve) => setTimeout(resolve, 250))
      active -= 1
      if (!mockedIds.has(id)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, message: '未预期的测试请求' }),
        })
        return
      }
      const ok = okIds.has(id)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok,
          message: ok
            ? '连接成功（零成本 /models 校验）'
            : id === String(q2.id)
              ? '鉴权失败（HTTP 401），请检查 API Key 是否有效'
              : '鉴权失败（HTTP 401），请检查 API Key 是否有效',
          provider: { id: body.id, name: `${STAMP} 全部` },
        }),
      })
    })

    await page.goto('/admin/collections/ai-providers?limit=100')
    await expect(page.locator('.provider-list')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.provider-list__summary')).toBeVisible({ timeout: 30_000 })

    // 本次运行前页面上的已启用供应商（含之前用例临时记录）：按页面数据断言调用集合
    const allAi = await listAll(request, 'ai-providers')
    const enabledIds = allAi.filter((doc) => doc.enabled !== false).map((doc) => String(doc.id))
    // 其他既有/临时已启用记录未在 mock 中时按失败处理（不阻塞）；统一断言本次新增三行均被调用、停用行未调用
    const testAllBtn = page.locator('.provider-list__summary .provider-summary__test-all')
    await testAllBtn.click()

    await expect(testAllBtn).toBeDisabled()
    await expect(testAllBtn).toContainText('测试中', { timeout: 5_000 })

    // 等待汇总（全部已启用记录逐个跑完；每个 250ms，数量少）
    const summaryRes = page.locator('[data-test-summary]')
    await expect(summaryRes).toBeVisible({ timeout: 30_000 })
    await expect(summaryRes).toHaveText(/连接测试完成：\d+ 个已启用供应商中 \d+ 个成功、\d+ 个失败/, {
      timeout: 30_000,
    })
    await expect(testAllBtn).toBeEnabled({ timeout: 30_000 })
    await expect(testAllBtn).toHaveText('测试全部已启用连接', { timeout: 5_000 })

    // 逐个串行：最大并发为 1；停用 Q4 不调用；失败 Q2 不阻塞后续 Q3
    expect(maxActive, '测试全部应逐个串行调用').toBe(1)
    expect(calls).toEqual(enabledIds)
    expect(calls).toContain(String(q1.id))
    expect(calls).toContain(String(q2.id))
    expect(calls).toContain(String(q3.id))
    expect(calls).not.toContain(String(q4.id))
    expect(new Set(calls).size, '每个已启用供应商只调用一次').toBe(calls.length)

    // 行内结果：Q1 成功、Q2/Q3 失败、Q4 无结果
    await expect(rowById(page, q1.id).locator('.provider-list__test-result')).toHaveClass(/is-ok/)
    await expect(rowById(page, q2.id).locator('.provider-list__test-result')).toHaveClass(/is-error/)
    await expect(rowById(page, q3.id).locator('.provider-list__test-result')).toHaveClass(/is-error/)
    await expect(rowById(page, q4.id).locator('.provider-list__test-result')).toHaveCount(0)

    // 汇总计数：成功 = 页面已启用记录中命中的 okIds 数量（只有 Q1 的 mock 返回成功；其他既有记录 mock 返回失败）
    const expectedFailCount = enabledIds.filter((id) => !okIds.has(id)).length
    const expectedSuccessCount = enabledIds.length - expectedFailCount
    await expect(summaryRes).toHaveText(
      `连接测试完成：${enabledIds.length} 个已启用供应商中 ${expectedSuccessCount} 个成功、${expectedFailCount} 个失败（详见行内原因，均已脱敏）`,
    )
  })

  test('图库供应商页：配置总览摘要条 + 单条/测试全部连接测试（mock 端点）（AC-002）', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000)

    const stockDocs = await listAll(request, 'stock-providers')
    expect(stockDocs.length, '测试库应存在图库供应商记录').toBeGreaterThan(0)
    const expected = expectedStockSummary(stockDocs)

    const routeCalls: Array<Record<string, unknown>> = []
    const enabledDocs = stockDocs.filter((doc) => doc.enabled !== false)
    const failDoc = enabledDocs[0]
    const failId = failDoc ? String(failDoc.id) : ''
    const mocked: Record<string, { ok: boolean; message: string; status?: number }> = {}
    for (const doc of stockDocs) {
      const id = String(doc.id)
      const hasKey = Boolean(String(doc.apiKeyLast4 ?? '').trim())
      if (id === failId) {
        mocked[id] = { ok: false, message: '鉴权失败（HTTP 403），请检查 API Key 是否有效', status: 403 }
      } else if (!hasKey) {
        mocked[id] = { ok: false, message: '未配置 API Key，无法测试连接' }
      } else {
        mocked[id] = { ok: true, message: `${String(doc.name)} 连接成功（最小搜索请求）`, status: 200 }
      }
    }

    await page.route('**/api/stock-provider/test', async (route) => {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
      routeCalls.push(body)
      const id = String(body.id ?? '')
      const entry = mocked[id]
      if (!entry) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, message: '未预期的测试请求' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...entry, provider: { id: body.id } }),
      })
    })

    await page.goto('/admin/collections/stock-providers?limit=100')
    await expect(page.locator('.provider-list')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('.provider-list__summary')).toBeVisible({ timeout: 30_000 })

    // ---- 摘要条 ----
    await expect(summaryBadge(page, 'enabled')).toHaveText(`已启用 ${expected.enabledCount}`)
    await expect(summaryBadge(page, 'disabled')).toHaveText(`已停用 ${expected.disabledCount}`)
    if (expected.defStock) {
      await expect(summaryBadge(page, 'default-stock')).toHaveText(`默认图库：${String(expected.defStock.name)}`)
    }
    if (expected.missingKeyCount > 0) {
      await expect(summaryBadge(page, 'missing-key')).toHaveText(`${expected.missingKeyCount} 个未配置 Key`)
    } else {
      await expect(summaryBadge(page, 'missing-key')).toHaveText('密钥齐备')
    }

    // ---- 单条测试（取第一个已启用记录）----
    expect(failDoc, '测试库应存在已启用的图库供应商').toBeTruthy()
    if (!failDoc) return
    const row = rowById(page, failDoc.id)
    const testBtn = row.locator('.provider-list__test')
    await expect(testBtn).toHaveAttribute('aria-label', `测试连接 ${String(failDoc.name)}`)
    await testBtn.click()
    const singleResult = row.locator('.provider-list__test-result')
    await expect(singleResult).toHaveClass(/is-error/, { timeout: 15_000 })
    await expect(singleResult).toContainText('鉴权失败（HTTP 403）')
    expect(routeCalls).toHaveLength(1)
    expect(String(routeCalls[0].id)).toBe(String(failDoc.id))
    expect(Object.keys(routeCalls[0]), '图库列表测试请求仅传 id').toEqual(['id'])

    // ---- 测试全部已启用 ----
    const testAllBtn = page.locator('.provider-list__summary .provider-summary__test-all')
    await testAllBtn.click()
    const summaryRes = page.locator('[data-test-summary]')
    await expect(summaryRes).toBeVisible({ timeout: 30_000 })
    await expect(summaryRes).toHaveText(/连接测试完成：/, { timeout: 30_000 })
    await expect(testAllBtn).toBeEnabled({ timeout: 30_000 })

    const enabledIds = enabledDocs.map((doc) => String(doc.id))
    expect(routeCalls.map((item) => String(item.id))).toEqual([String(failDoc.id), ...enabledIds])
    // 全部已启用逐行有结果
    for (const doc of stockDocs) {
      const count = await rowById(page, doc.id).locator('.provider-list__test-result').count()
      if (doc.enabled !== false) {
        expect(count, `已启用图库供应商 ${String(doc.id)} 应有测试结果`).toBe(1)
      } else {
        expect(count, `已停用图库供应商 ${String(doc.id)} 不应有测试结果`).toBe(0)
      }
    }
    const failCount = enabledIds.filter((id) => mocked[id] && !mocked[id].ok).length
    const successCount = enabledIds.length - failCount
    await expect(summaryRes).toHaveText(
      `连接测试完成：${enabledIds.length} 个已启用供应商中 ${successCount} 个成功、${failCount} 个失败（详见行内原因，均已脱敏）`,
    )
  })
})
