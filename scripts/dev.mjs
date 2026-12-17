#!/usr/bin/env node
/**
 * 本地开发编排脚本（Windows / macOS / Linux 通用，仅依赖 Node + pnpm）
 *
 * - 未提供 DATABASE_URL 时，自动启动嵌入式 PostgreSQL（数据保存在 .pgdata/），
 *   因此无需 Docker 或单独安装 PostgreSQL 即可跑通 Payload。
 * - 若已有 PostgreSQL（Docker 或本机安装），在根目录 .env 中设置 DATABASE_URL 即可跳过嵌入式数据库。
 * - 同时启动 apps/cms（3000）与 apps/web（4321）。
 *
 * 用法：
 *   pnpm dev            # 启动数据库 + CMS + Web
 *   pnpm db:up          # 只启动嵌入式数据库（前台运行）
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'
import EmbeddedPostgres from 'embedded-postgres'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

loadEnv({ path: path.join(rootDir, '.env') })

const dbOnly = process.argv.includes('--db-only')
const pgPort = Number(process.env.PG_PORT || 5432)
const pgDatabase = process.env.PG_DATABASE || 'site'
const pgUser = process.env.PG_USER || 'postgres'
const pgPassword = process.env.PG_PASSWORD || 'postgres'
const dataDir = path.join(rootDir, '.pgdata')

let embeddedPg = null
const children = []
let shuttingDown = false

async function startEmbeddedDatabase() {
  if (process.env.DATABASE_URL) {
    console.log('[dev] 检测到 DATABASE_URL，跳过嵌入式 PostgreSQL')
    return
  }

  console.log('[dev] 未配置 DATABASE_URL，启动嵌入式 PostgreSQL（数据目录 .pgdata/）…')
  embeddedPg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: pgUser,
    password: pgPassword,
    port: pgPort,
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: (message) => {
      if (shuttingDown) return
      const text = String(message)
      if (!text.includes('LOG:')) console.error('[pg]', text)
    },
  })

  const isInitialised = fs.existsSync(path.join(dataDir, 'PG_VERSION'))
  if (!isInitialised) {
    console.log('[dev] 首次运行，初始化 PostgreSQL 数据目录…')
    await embeddedPg.initialise()
  }

  await embeddedPg.start()

  try {
    await embeddedPg.createDatabase(pgDatabase)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (!/already exists/i.test(message)) {
      throw error
    }
  }

  process.env.DATABASE_URL = `postgres://${pgUser}:${pgPassword}@127.0.0.1:${pgPort}/${pgDatabase}`
  console.log(`[dev] 嵌入式 PostgreSQL 已就绪：${process.env.DATABASE_URL}`)
}

function spawnPnpm(args) {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const child = spawn(command, args, {
    cwd: rootDir,
    env: process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`[dev] 子进程退出，退出码 ${code}：pnpm ${args.join(' ')}`)
      shutdown(code ?? 1)
    }
  })
  children.push(child)
  return child
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true

  for (const child of children) {
    if (child.exitCode === null && child.pid) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      } else {
        child.kill('SIGTERM')
      }
    }
  }

  if (children.length > 0) {
    // 等待子进程断开数据库连接，避免关闭时出现连接被终止的报错
    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  if (embeddedPg) {
    try {
      await embeddedPg.stop()
      console.log('[dev] 嵌入式 PostgreSQL 已停止')
    } catch (error) {
      console.error('[dev] 停止嵌入式 PostgreSQL 失败：', error)
    }
  }

  process.exit(exitCode)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

async function main() {
  await startEmbeddedDatabase()

  if (dbOnly) {
    console.log('[dev] 数据库前台运行中，按 Ctrl+C 停止')
    return
  }

  process.env.PAYLOAD_SECRET ||= 'local-dev-secret-change-me-0123456789abcdef'
  process.env.PUBLIC_CMS_URL ||= 'http://localhost:3000'
  process.env.CMS_INTERNAL_URL ||= 'http://localhost:3000'
  process.env.CORS_ORIGINS ||= 'http://localhost:4321'
  process.env.SITE_URL ||= 'http://localhost:4321'

  console.log('[dev] 启动 Payload CMS（http://localhost:3000）与 Astro Web（http://localhost:4321）…')
  console.log('[dev] 后台：http://localhost:3000/admin ｜ 前端：http://localhost:4321')

  spawnPnpm(['--filter', '@site/cms', 'dev'])
  spawnPnpm(['--filter', '@site/web', 'dev'])
}

main().catch(async (error) => {
  console.error('[dev] 启动失败：', error)
  await shutdown(1)
})
