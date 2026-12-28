// Playwright webServer 入口：单进程承载「stub CMS → web 构建 → web 构建产物服务」。
//
// 单进程原因（test-strategy.md §3.4 / R-003）：Playwright 在 Windows 上无优雅关闭（直接终止进程树），
// 若 stub / web 是额外常驻子进程，会遗留孤儿进程占用 4399/3199。因此：
//   1) 进程内起 stub CMS（127.0.0.1:3199，node:http）
//   2) 子进程执行 `pnpm --filter @site/web build`（env 带 CMS_INTERNAL_URL），等待退出并检查退出码
//      （构建失败必须非零退出，不得静默降级）
//   3) 设置 HOST/PORT/CMS_INTERNAL_URL 后进程内 `await import()` apps/web/dist/server/entry.mjs
//      （standalone 入口 import 即监听 HOST/PORT）
// 全程只有 serve.mjs 一个常驻进程，Playwright 杀掉它即全部清空。
//
// 端口：web 4399、stub 3199，避开 `pnpm dev` 的 4321/3000。
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { startCmsStub } from './cms-stub.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(HERE, '../..')

const WEB_HOST = '127.0.0.1'
const WEB_PORT = 4399
const CMS_HOST = '127.0.0.1'
const CMS_PORT = 3199
const CMS_URL = `http://${CMS_HOST}:${CMS_PORT}`
const WEB_ENTRY = path.resolve(REPO_ROOT, 'apps/web/dist/server/entry.mjs')

function fail(message, code = 1) {
  console.error(`[serve] ${message}`)
  process.exit(code)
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

function runBuild(env) {
  return new Promise((resolve, reject) => {
    // Windows 下 spawn 无法直接执行 .cmd，经 shell（cmd.exe）解析到 pnpm.cmd；POSIX 下由 sh 解析 pnpm。
    const command = 'pnpm --filter @site/web build'
    const child = spawn(command, {
      cwd: REPO_ROOT,
      env,
      stdio: 'inherit',
      shell: true,
    })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (signal) reject(new Error(`构建进程被信号中断：${signal}`))
      else resolve(code ?? 1)
    })
  })
}

async function main() {
  // 与 webServer 的 cwd 保持一致，确保 lib/cms.ts readSnapshot() 的 process.cwd() 候选路径可命中仓库根。
  process.chdir(REPO_ROOT)

  let stub
  try {
    stub = await startCmsStub({ host: CMS_HOST, port: CMS_PORT })
  } catch (error) {
    fail(`${error.message}（是否有残留进程占用 ${CMS_PORT}？可用 netstat -ano | findstr :${CMS_PORT} 排查）`)
  }
  console.log(`[serve] stub CMS 已启动：${CMS_URL}`)

  const exitWithCleanup = async (message, code = 1) => {
    await stub.close().catch(() => {})
    fail(message, code)
  }

  // E2E_SKIP_BUILD=1 逃生门：跳过 web 构建、复用既有 apps/web/dist。
  // 仅用于「未改动任何源码/配置」的重复运行；改动 apps/**、packages/** 或根 .env 后必须禁用（否则复用 stale 产物，R-010）。
  if (process.env.E2E_SKIP_BUILD === '1') {
    console.warn('[serve] E2E_SKIP_BUILD=1：跳过 web 构建，复用 apps/web/dist（改动源码后禁用）')
    if (!existsSync(WEB_ENTRY)) {
      await exitWithCleanup(`未找到 ${WEB_ENTRY}，无法在 E2E_SKIP_BUILD=1 下启动；请先取消该变量完成一次完整构建`)
    }
  } else {
    console.log(`[serve] 开始构建 @site/web（CMS_INTERNAL_URL=${CMS_URL}）…`)
    let code
    try {
      code = await runBuild({ ...process.env, CMS_INTERNAL_URL: CMS_URL })
    } catch (error) {
      await exitWithCleanup(`web 构建失败：${error instanceof Error ? error.message : String(error)}`)
    }
    if (code !== 0) {
      await exitWithCleanup(`web 构建失败，退出码 ${code}`)
    }
    if (!existsSync(WEB_ENTRY)) {
      await exitWithCleanup(`构建完成但未找到入口产物 ${WEB_ENTRY}`)
    }
    console.log('[serve] web 构建完成')
  }

  if (await isPortInUse(WEB_HOST, WEB_PORT)) {
    await exitWithCleanup(
      `端口 ${WEB_HOST}:${WEB_PORT} 已被占用（是否有残留进程？可用 netstat -ano | findstr :${WEB_PORT} 排查）`,
    )
  }

  process.env.HOST = WEB_HOST
  process.env.PORT = String(WEB_PORT)
  process.env.CMS_INTERNAL_URL = CMS_URL
  // 确保 standalone 入口 import 即自动监听（若外部环境意外设置了该变量，会静默不监听）。
  delete process.env.ASTRO_NODE_AUTOSTART

  // 进程内加载入口：stub 与 web 同进程，Playwright 杀本进程即全清。
  await import(pathToFileURL(WEB_ENTRY).href)
  console.log(`[serve] web 入口已加载：http://${WEB_HOST}:${WEB_PORT}（CMS_INTERNAL_URL=${CMS_URL}）`)
}

process.on('unhandledRejection', (reason) => {
  fail(`未处理的异步错误：${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`)
})

main().catch((error) => fail(error instanceof Error ? error.stack ?? error.message : String(error)))
