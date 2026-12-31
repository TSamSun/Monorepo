// 夹具 CMS 替身（stub）：原生 node:http，监听 127.0.0.1:3199，按 tests/fixtures/cms/*.json 应答。
//
// 覆盖 apps/web/src/lib/cms.ts 的三类调用面（test-strategy.md §3.1）：
//   GET /api/products?*              → { docs: ProductDetail[], totalDocs }
//   GET /api/posts?*                 → { docs: PostSummary[], totalDocs }
//   GET /api/globals/site-settings?* → SiteSettings（{ socialChannels: [...] }）
//
// 查询参数（where/sort/limit/locale 等）为全量已发布夹具数据所满足，除 where[slug][equals] 外忽略；
// 响应即时返回（远小于 lib/cms.ts 的 4000/2000ms 超时）。
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FIXTURES_DIR = path.resolve(HERE, '../fixtures/cms')

const FIXTURE_FILES = {
  products: 'products.json',
  posts: 'posts.json',
  siteSettings: 'site-settings.json',
}

function readFixture(name) {
  const file = path.join(FIXTURES_DIR, name)
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf-8'))
    return parsed
  } catch (error) {
    throw new Error(`[cms-stub] 无法读取夹具 ${file}: ${error.message}`)
  }
}

function filterBySlug(docs, url) {
  const slug = url.searchParams.get('where[slug][equals]')
  if (!slug) return docs
  return docs.filter((doc) => doc && doc.slug === slug)
}

/**
 * 启动 stub CMS。
 * @param {{ host?: string, port?: number, verbose?: boolean }} [options]
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export function startCmsStub(options = {}) {
  const host = options.host ?? '127.0.0.1'
  const port = options.port ?? 3199
  const verbose = options.verbose ?? process.env.E2E_STUB_VERBOSE === '1'

  const products = readFixture(FIXTURE_FILES.products)
  const posts = readFixture(FIXTURE_FILES.posts)
  const siteSettings = readFixture(FIXTURE_FILES.siteSettings)
  if (!Array.isArray(products)) throw new Error('[cms-stub] products.json 应为数组')
  if (!Array.isArray(posts)) throw new Error('[cms-stub] posts.json 应为数组')
  if (!siteSettings || typeof siteSettings !== 'object') {
    throw new Error('[cms-stub] site-settings.json 应为对象')
  }
  // FEAT-006 T-003 AC-005 渠道未配置态：E2E_ABOUT_EMPTY=1 时站点设置返回空渠道（仅该独立运行使用）
  const aboutEmpty = process.env.E2E_ABOUT_EMPTY === '1'

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${host}:${port}`)

    const send = (status, payload) => {
      const body = JSON.stringify(payload)
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(body)
      if (verbose || status >= 400) {
        console.error(`[cms-stub] ${req.method} ${url.pathname}${url.search} -> ${status}`)
      }
    }

    if (req.method !== 'GET') {
      send(405, { error: 'method not allowed' })
      return
    }

    if (url.pathname === '/api/products') {
      const docs = filterBySlug(products, url)
      send(200, { docs, totalDocs: docs.length })
      return
    }

    if (url.pathname === '/api/posts') {
      const docs = filterBySlug(posts, url)
      send(200, { docs, totalDocs: docs.length })
      return
    }

    if (url.pathname === '/api/globals/site-settings') {
      send(200, aboutEmpty ? { ...siteSettings, socialChannels: [] } : siteSettings)
      return
    }

    send(404, { error: 'not found', path: url.pathname })
  })

  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      reject(new Error(`[cms-stub] 无法监听 http://${host}:${port}: ${error.message}`))
    })
    server.listen(port, host, () => {
      resolve({
        url: `http://${host}:${port}`,
        close: () => new Promise((done) => server.close(() => done())),
      })
    })
  })
}
