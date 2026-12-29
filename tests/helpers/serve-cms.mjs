#!/usr/bin/env node
// 后台 E2E 的真实 CMS harness（Playwright webServer 入口，FEAT-003 T-001 / ADR-009）。
//
// 职责：
//   1) 启动嵌入式 PostgreSQL（端口 5433，数据目录 tests/.output/pgdata，库名 site_admin_e2e），
//      复用根 devDependency `embedded-postgres`；端口/数据目录与 `pnpm dev`（5432 / .pgdata）隔离。
//   2) 以 `next dev -p 3100`（cwd apps/cms，dev 模式 push:true 自动建 schema）启动真实 Payload CMS，
//      注入测试专用 DATABASE_URL / PAYLOAD_SECRET / SITE_URL / CORS_ORIGINS。
//   3) 将 CMS 子进程输出转发到本进程 stdout/stderr；子进程异常退出时本进程以非零码退出，
//      让 Playwright webServer 快速失败而非空等 URL 超时。
//
// Playwright 配置（tests/playwright.admin.config.ts）等待 http://127.0.0.1:3100/api/health，
// timeout 240s。首次请求会触发 Next 按需编译与 Payload schema push，因此健康检查通过即代表可测。
//
// 清理：收到 SIGINT/SIGTERM 时杀掉 CMS 进程树并停止嵌入式 PG；重复运行复用持久化的
// tests/.output/pgdata（首次初始化较慢，后续启动快）。若 5433 已有残留 PG 在监听（上次被强杀遗留），
// 复用现有实例（此时不负责停止它），避免因端口占用直接失败。
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import EmbeddedPostgres from 'embedded-postgres'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(HERE, '../..')
const OUTPUT_DIR = path.join(REPO_ROOT, 'tests', '.output')
const PG_DATA_DIR = path.join(OUTPUT_DIR, 'pgdata')
const CMS_DIR = path.join(REPO_ROOT, 'apps', 'cms')
const NEXT_BIN = path.join(CMS_DIR, 'node_modules', 'next', 'dist', 'bin', 'next')

const CMS_HOST = process.env.E2E_CMS_HOST || '127.0.0.1'
const CMS_PORT = Number(process.env.E2E_CMS_PORT || 3100)
const PG_HOST = '127.0.0.1'
const PG_PORT = Number(process.env.E2E_PG_PORT || 5433)
const PG_USER = process.env.E2E_PG_USER || 'postgres'
const PG_PASSWORD = process.env.E2E_PG_PASSWORD || 'postgres'
const PG_DATABASE = process.env.E2E_PG_DATABASE || 'site_admin_e2e'
// 仅用于本地/CI 测试库，不得复用到真实环境（不是生产凭据）。
const PAYLOAD_SECRET = process.env.E2E_PAYLOAD_SECRET || 'admin-e2e-test-secret-0123456789abcdef'
const CMS_URL = `http://${CMS_HOST}:${CMS_PORT}`
const DATABASE_URL = `postgres://${PG_USER}:${PG_PASSWORD}@${PG_HOST}:${PG_PORT}/${PG_DATABASE}`

let embeddedPg = null
let ownsPg = false
let cmsChild = null
let shuttingDown = false

function log(message) {
  console.log(`[serve-cms] ${message}`)
}

function isPortInUse(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    const finish = (inUse) => {
      socket.destroy()
      resolve(inUse)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

async function ensureDatabase() {
  if (await isPortInUse(PG_HOST, PG_PORT)) {
    log(`端口 ${PG_PORT} 已有 PostgreSQL 在监听，复用现有实例（跳过启动/停止；数据目录 ${PG_DATA_DIR}）`)
    return
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  embeddedPg = new EmbeddedPostgres({
    databaseDir: PG_DATA_DIR,
    user: PG_USER,
    password: PG_PASSWORD,
    port: PG_PORT,
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: (message) => {
      if (shuttingDown) return
      const text = String(message)
      // 重复运行命中「数据库已存在」时 embedded-postgres 的探测连接会保留到 PG 停止，
      // 停止/强制终止时出现的断开类报错属预期噪声，不输出。
      if (/ECONNRESET|Connection terminated/i.test(text)) return
      if (!text.includes('LOG:')) console.error('[serve-cms][pg]', text)
    },
  })

  const initialised = fs.existsSync(path.join(PG_DATA_DIR, 'PG_VERSION'))
  if (!initialised) {
    log('首次运行，初始化嵌入式 PostgreSQL 数据目录（tests/.output/pgdata）…')
    await embeddedPg.initialise()
  }

  await embeddedPg.start()
  ownsPg = true

  try {
    await embeddedPg.createDatabase(PG_DATABASE)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (!/already exists/i.test(message)) {
      throw error
    }
  }

  log(`嵌入式 PostgreSQL 已就绪（端口 ${PG_PORT}，库 ${PG_DATABASE}）`)
}

function buildCmsEnv() {
  const env = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--no-deprecation'].filter(Boolean).join(' '),
    NEXT_TELEMETRY_DISABLED: '1',
    NODE_ENV: 'development',
    DATABASE_URL,
    PAYLOAD_SECRET,
    SITE_URL: CMS_URL,
    CORS_ORIGINS: CMS_URL,
    CMS_PUBLIC_URL: CMS_URL,
    PUBLIC_CMS_URL: CMS_URL,
    // 测试隔离：强制走本地媒体目录（apps/cms/media，已 gitignore），禁用真实 COS / 外部 AI / 图库凭据。
    COS_SECRET_ID: '',
    COS_SECRET_KEY: '',
    COS_BUCKET: '',
    COS_REGION: '',
    COS_ENDPOINT: '',
    COS_PUBLIC_BASE_URL: '',
    AI_TEXT_PROVIDER: 'mock',
    PEXELS_API_KEY: '',
    UNSPLASH_ACCESS_KEY: '',
    PIXABAY_API_KEY: '',
    NAPKIN_API_KEY: '',
  }
  return env
}

// 等待子进程退出，最多 timeoutMs；返回是否在超时前退出。
function waitForExit(child, timeoutMs) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true)
  return new Promise((resolve) => {
    let settled = false
    const finish = (exited) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(exited)
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    child.once('exit', () => finish(true))
  })
}

function killCmsTree(signal = 'SIGTERM') {
  if (!cmsChild || cmsChild.exitCode !== null || !cmsChild.pid) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(cmsChild.pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  // POSIX：next dev 与 harness 同处一个进程组（未 detached），Playwright 关闭 webServer 时整组都会收到
  // SIGTERM；此处先向 next dev 发送 signal，未及时退出再由 shutdown 用 SIGKILL 兜底。
  try {
    cmsChild.kill(signal)
  } catch {
    // 进程已退出
  }
}

async function stopEmbeddedPg() {
  if (!embeddedPg || !ownsPg) return
  const pgProcess = embeddedPg.process
  const alreadyExited = !pgProcess || pgProcess.exitCode !== null || pgProcess.signalCode !== null
  if (alreadyExited) {
    log('嵌入式 PostgreSQL 已停止')
    return
  }
  // PG 可能已收到同一进程组的 SIGTERM（智能关停）并在客户端断开后自行退出，此时 embedded-postgres 的
  // stop() Promise 不会 resolve；因此同时等待 stop() 或 PG 进程自身退出，避免清理链路无限挂起。
  const stopPromise = embeddedPg.stop().catch((error) => {
    console.error('[serve-cms] 停止嵌入式 PostgreSQL 失败：', error)
  })
  await Promise.race([stopPromise, waitForExit(pgProcess, 5_000)])
  log('嵌入式 PostgreSQL 已停止')
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true

  // 兜底：清理链路任何一步卡住都强制退出，避免 Playwright 等待 webServer 退出时一直挂起。
  const forceExit = setTimeout(() => process.exit(exitCode), 12_000)

  killCmsTree('SIGTERM')
  if (cmsChild && cmsChild.exitCode === null) {
    // 先给 next dev 时间正常退出并断开数据库连接，避免关闭 PG 时刷出连接被终止的报错
    const exited = await waitForExit(cmsChild, 3_000)
    if (!exited) {
      killCmsTree('SIGKILL')
      await waitForExit(cmsChild, 1_000)
    }
  }

  await stopEmbeddedPg()

  clearTimeout(forceExit)
  process.exit(exitCode)
}

function startCms() {
  if (!fs.existsSync(NEXT_BIN)) {
    throw new Error(`未找到 next 可执行文件：${NEXT_BIN}（请先在仓库根执行 pnpm install）`)
  }

  log(`启动真实 CMS：next dev -p ${CMS_PORT}（cwd apps/cms，DATABASE_URL=${DATABASE_URL}）`)
  cmsChild = spawn(
    process.execPath,
    [NEXT_BIN, 'dev', '-p', String(CMS_PORT), '-H', CMS_HOST],
    {
      cwd: CMS_DIR,
      env: buildCmsEnv(),
      stdio: 'inherit',
      // 不脱离进程组：POSIX 下 Playwright 关闭 webServer 时对 harness 进程组发 SIGTERM/SIGKILL，
      // next dev 必须留在同一组内才能被一并终止（detached 会生成新进程组，SIGKILL 杀不到它，
      // 残留的 next 会占住 webServer 的 stdout/stderr 管道，导致 Playwright teardown 挂起）。
      // Windows 清理仍由 taskkill /T /F 处理。
      detached: false,
    },
  )

  cmsChild.on('error', (error) => {
    if (shuttingDown) return
    console.error('[serve-cms] 启动 CMS 失败：', error)
    shutdown(1)
  })

  cmsChild.on('exit', (code, signal) => {
    if (shuttingDown) return
    console.error(`[serve-cms] CMS 进程提前退出（code=${code ?? 'null'}, signal=${signal ?? 'null'}）`)
    shutdown(code && code !== 0 ? code : 1)
  })

  log(`CMS 启动中：${CMS_URL}/admin（健康检查 ${CMS_URL}/api/health）`)
}

process.on('SIGINT', () => {
  shutdown(0)
})
process.on('SIGTERM', () => {
  shutdown(0)
})
process.on('unhandledRejection', (reason) => {
  console.error(`[serve-cms] 未处理的异步错误：${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`)
  shutdown(1)
})

async function main() {
  await ensureDatabase()
  startCms()
}

main().catch(async (error) => {
  console.error('[serve-cms] 启动失败：', error instanceof Error ? error.stack ?? error.message : String(error))
  await shutdown(1)
})
