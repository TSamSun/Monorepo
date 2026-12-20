#!/usr/bin/env node
/**
 * 沉浸写作保存回归用例
 *
 * 覆盖：
 * 1. 新建文章只填标题 + Markdown 正文（contentFormat=markdown，不填 Lexical content）保存草稿
 * 2. 基于该草稿调用 AI 元数据生成并应用，再保存成功
 * 3. 后台 multipart 提交超过 1MB 的 Markdown（回归 Payload busboy fieldSize 413）
 * 4. 条件必填：markdown 只要求 contentMarkdown，lexical 只要求 content，互不阻塞
 *
 * 运行前需启动本地 CMS（默认 http://localhost:3000，AI_TEXT_PROVIDER=mock）：
 *   pnpm dev
 *   node scripts/regression-immersive-save.mjs
 */

const BASE = (process.env.CMS_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '')
const EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com'
const PASSWORD = process.env.ADMIN_PASSWORD || 'LocalTest123456!'

let failures = 0
const createdIds = []

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`PASS ${name}`)
    return
  }
  failures += 1
  console.log(`FAIL ${name}${detail ? ` -> ${detail}` : ''}`)
}

async function request(path, { token, method = 'GET', body, headers = {} } = {}) {
  const finalHeaders = { ...headers }
  if (token) finalHeaders.Cookie = `payload-token=${token}`
  let payload = body
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    finalHeaders['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: finalHeaders,
    body: payload,
  })
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  return { status: response.status, data, text }
}

function errorPaths(data) {
  const errors = data?.errors
  if (!Array.isArray(errors)) return []
  const paths = []
  for (const entry of errors) {
    const nested = entry?.data?.errors
    if (!Array.isArray(nested)) continue
    for (const item of nested) {
      if (item?.path) paths.push(item.path)
    }
  }
  return paths
}

async function cleanup(token, ids) {
  for (const id of ids) {
    const result = await request(`/api/posts/${id}?draft=true`, { token, method: 'DELETE' })
    if (![200, 204, 404].includes(result.status)) {
      console.log(`WARN cleanup post ${id} -> HTTP ${result.status}`)
    }
  }
}

async function main() {
  const login = await request('/api/users/login', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD },
  })
  const token = login.data?.token
  if (!token) throw new Error(`管理员登录失败：HTTP ${login.status} ${login.text.slice(0, 160)}`)

  const stamp = Date.now().toString(36)
  try {
    // 1. 新建文章只填标题 + Markdown 正文，保存草稿
    const draftSlug = `regression-md-only-${stamp}`
    const markdown = '# 回归测试文章\n\n这是只填写标题和 Markdown 正文的回归用例，正文约一百字，用于验证 Markdown 模式下不会要求 Lexical content。'
    const draftCreate = await request('/api/posts?locale=zh&depth=0&fallback-locale=null&draft=true', {
      token,
      method: 'POST',
      body: {
        title: '回归测试：仅标题与 Markdown 正文',
        slug: draftSlug,
        contentFormat: 'markdown',
        contentMarkdown: markdown,
        _status: 'draft',
      },
    })
    check(
      '新建草稿只填标题+Markdown 正文可保存（不要求 Lexical content）',
      draftCreate.status === 201 &&
        draftCreate.data?.doc?.id &&
        draftCreate.data.doc.contentFormat === 'markdown' &&
        (draftCreate.data.doc.content === null || draftCreate.data.doc.content === undefined),
      `HTTP ${draftCreate.status} ${draftCreate.text.slice(0, 200)}`,
    )
    const draftId = draftCreate.data?.doc?.id
    if (draftId) createdIds.push(draftId)

    // 2. AI 生成元数据并应用后保存
    if (draftId) {
      const ai = await request('/api/ai-metadata/generate', {
        token,
        method: 'POST',
        body: {
          format: 'markdown',
          content: markdown,
          title: '回归测试：仅标题与 Markdown 正文',
          postId: draftId,
        },
      })
      const suggestion = ai.data?.suggestion
      check(
        'AI 元数据生成返回建议',
        ai.status === 200 && Boolean(suggestion?.title) && Boolean(suggestion?.slug),
        `HTTP ${ai.status} ${ai.text.slice(0, 200)}`,
      )
      if (suggestion) {
        const aiSlug = `regression-ai-${stamp}`
        const apply = await request(
          `/api/posts/${draftId}?locale=zh&depth=0&fallback-locale=null&draft=true`,
          {
            token,
            method: 'PATCH',
            body: {
              title: suggestion.title,
              slug: aiSlug,
              excerpt: suggestion.excerpt || 'AI 生成摘要',
              tags: Array.isArray(suggestion.tags) ? suggestion.tags : ['回归测试'],
              coverUrl: suggestion.coverUrl || null,
              coverAlt: suggestion.coverAlt || null,
              contentFormat: 'markdown',
              contentMarkdown: markdown,
              seo: {
                metaTitle: suggestion.metaTitle || suggestion.title,
                metaDescription: suggestion.metaDescription || suggestion.excerpt || '',
              },
              _status: 'draft',
            },
          },
        )
        check(
          '应用 AI 元数据后保存草稿成功且字段已写入',
          apply.status === 200 &&
            apply.data?.doc?.title === suggestion.title &&
            apply.data?.doc?.slug === aiSlug &&
            Boolean(apply.data?.doc?.excerpt) &&
            Array.isArray(apply.data?.doc?.tags) &&
            apply.data.doc.tags.length > 0,
          `HTTP ${apply.status} ${apply.text.slice(0, 240)}`,
        )
      }
    }

    // 3. 后台 multipart 提交 >1MB Markdown（Payload 默认 fieldSize 1MB，回归 413）
    const largeForm = new FormData()
    largeForm.append(
      '_payload',
      JSON.stringify({
        title: '大正文回归测试',
        slug: `regression-large-${stamp}`,
        contentFormat: 'markdown',
        contentMarkdown: '长 Markdown 正文。'.repeat(120_000),
        _status: 'draft',
      }),
    )
    const largeSave = await request('/api/posts?draft=true&depth=0', {
      token,
      method: 'POST',
      body: largeForm,
    })
    check(
      'multipart 提交超过 1MB 的 Markdown 保存成功（不再 413 Multipart limit）',
      largeSave.status === 201 && Boolean(largeSave.data?.doc?.id),
      `HTTP ${largeSave.status} ${largeSave.text.slice(0, 200)}`,
    )
    if (largeSave.data?.doc?.id) createdIds.push(largeSave.data.doc.id)

    // 4. 条件必填：markdown 只要求 contentMarkdown；lexical 只要求 content
    const mdOnlyPublish = await request('/api/posts?locale=zh&depth=0', {
      token,
      method: 'POST',
      body: {
        title: '条件必填：仅 Markdown',
        slug: `regression-publish-md-${stamp}`,
        contentFormat: 'markdown',
        contentMarkdown: '# 仅 Markdown\n\n正文',
        _status: 'published',
      },
    })
    check(
      '发布：markdown 模式只填 contentMarkdown 可通过（不被 Lexical content 阻塞）',
      mdOnlyPublish.status === 201 && mdOnlyPublish.data?.doc?._status === 'published',
      `HTTP ${mdOnlyPublish.status} ${mdOnlyPublish.text.slice(0, 200)}`,
    )
    if (mdOnlyPublish.data?.doc?.id) createdIds.push(mdOnlyPublish.data.doc.id)

    const mdEmptyPublish = await request('/api/posts?locale=zh&depth=0', {
      token,
      method: 'POST',
      body: {
        title: '条件必填：空 Markdown',
        slug: `regression-publish-md-empty-${stamp}`,
        contentFormat: 'markdown',
        contentMarkdown: '   ',
        _status: 'published',
      },
    })
    check(
      '发布：markdown 模式 contentMarkdown 为空时报 contentMarkdown 字段错误',
      mdEmptyPublish.status === 400 && errorPaths(mdEmptyPublish.data).includes('contentMarkdown'),
      `HTTP ${mdEmptyPublish.status} ${mdEmptyPublish.text.slice(0, 240)}`,
    )

    const lexEmptyPublish = await request('/api/posts?locale=zh&depth=0', {
      token,
      method: 'POST',
      body: {
        title: '条件必填：空 Lexical',
        slug: `regression-publish-lex-empty-${stamp}`,
        contentFormat: 'lexical',
        content: {
          root: {
            type: 'root',
            children: [{ type: 'paragraph', children: [] }],
            direction: 'ltr',
            format: '',
            indent: 0,
            version: 1,
          },
        },
        contentMarkdown: '有 Markdown 也不应绕过 lexical 校验',
        _status: 'published',
      },
    })
    check(
      '发布：lexical 模式 content 为空时报 content 字段错误（不被 contentMarkdown 阻塞）',
      lexEmptyPublish.status === 400 && errorPaths(lexEmptyPublish.data).includes('content'),
      `HTTP ${lexEmptyPublish.status} ${lexEmptyPublish.text.slice(0, 240)}`,
    )

    const lexOnlyPublish = await request('/api/posts?locale=zh&depth=0', {
      token,
      method: 'POST',
      body: {
        title: '条件必填：仅 Lexical',
        slug: `regression-publish-lex-${stamp}`,
        contentFormat: 'lexical',
        content: {
          root: {
            type: 'root',
            children: [
              {
                type: 'paragraph',
                children: [{ type: 'text', text: '仅 Lexical 正文', version: 1 }],
              },
            ],
            direction: 'ltr',
            format: '',
            indent: 0,
            version: 1,
          },
        },
        _status: 'published',
      },
    })
    check(
      '发布：lexical 模式只填 content 可通过',
      lexOnlyPublish.status === 201 && lexOnlyPublish.data?.doc?._status === 'published',
      `HTTP ${lexOnlyPublish.status} ${lexOnlyPublish.text.slice(0, 200)}`,
    )
    if (lexOnlyPublish.data?.doc?.id) createdIds.push(lexOnlyPublish.data.doc.id)
  } finally {
    await cleanup(token, createdIds)
  }

  console.log(`RESULT failures=${failures}`)
  if (failures > 0) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
