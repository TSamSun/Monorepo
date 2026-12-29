import { defineConfig } from '@playwright/test'
import path from 'node:path'

// FEAT-003 后台 E2E 独立配置（ADR-009）：真实 Payload CMS + 嵌入式 PostgreSQL，与前台 `tests/playwright.config.ts`
//（stub CMS + Astro dist）互不干扰。
// 配置文件位于 tests/，所有相对路径显式锚定到本目录或仓库根，避免依赖启动 cwd。
const TESTS_DIR = __dirname
const REPO_ROOT = path.resolve(TESTS_DIR, '..')
// 管理员登录态（由 admin-setup 项目写入；tests/.output/ 已被 tests/.gitignore 忽略）
const ADMIN_AUTH_FILE = path.resolve(TESTS_DIR, '.output/admin-auth.json')

export default defineConfig({
  testDir: './e2e-admin',
  // 失败 trace / 截图 / HTML 报告统一落在 tests/.output/（tests/.gitignore 已忽略），与前台套件分目录。
  outputDir: path.resolve(TESTS_DIR, '.output/admin-test-results'),
  // 后台 dev 模式首次编译较慢（Next 按需编译 + Payload schema push），超时放宽；首个用例编译完成后后续很快。
  timeout: 180_000,
  expect: { timeout: 30_000 },
  forbidOnly: !!process.env.CI,
  retries: 0,
  // 后台用例共享同一个 CMS 与测试库；串行执行避免并行写入互相干扰（后续任务数据仍以 e2e-<stamp> 前缀隔离）。
  workers: 1,
  reporter: [
    [process.env.CI ? 'line' : 'list'],
    ['html', { outputFolder: path.resolve(TESTS_DIR, '.output/admin-html-report'), open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    // 默认浅色，避免宿主机系统偏好干扰（后台暗色不在本期设计范围）。
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 30_000,
    navigationTimeout: 120_000,
  },
  projects: [
    {
      // 种子管理员 + 真实 UI 登录，保存 storageState 供用例项目复用（跑一次）
      name: 'admin-setup',
      testMatch: /auth\.setup\.ts$/,
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      // AC-008 双桌面视口：1440×900
      name: 'admin-desktop',
      testMatch: /.*\.spec\.ts$/,
      dependencies: ['admin-setup'],
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
        storageState: ADMIN_AUTH_FILE,
      },
    },
    {
      // AC-008 双桌面视口：1280×800（T-001 仅登录冒烟，后续任务扩展度量用例）
      name: 'admin-laptop',
      testMatch: /.*\.spec\.ts$/,
      dependencies: ['admin-setup'],
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
        storageState: ADMIN_AUTH_FILE,
      },
    },
  ],
  webServer: {
    // 真实 CMS harness：嵌入式 PostgreSQL（5433，tests/.output/pgdata）+ next dev -p 3100（详见 tests/helpers/serve-cms.mjs）
    command: 'node tests/helpers/serve-cms.mjs',
    // webServer.cwd 默认是配置文件所在目录（tests/），显式指定仓库根。
    cwd: REPO_ROOT,
    // 健康检查通过即代表 Next 已编译 /api 路由且 Payload 完成 schema push
    url: 'http://127.0.0.1:3100/api/health',
    timeout: 240_000,
    // 本地复用 3100 上已在运行的 harness（由本脚本启动）；CI 不复用（CI=true 时 false），避免残留状态干扰。
    reuseExistingServer: !process.env.CI,
    // 测试结束后优雅关闭 harness：向 webServer 进程组发 SIGTERM，让 serve-cms 依次停止 next dev 与嵌入式 PG
    // （不配置时 Playwright 默认对 POSIX 进程组直接 SIGKILL，PG 异常退出且 detached 的 next dev 会残留并占住管道，
    //  CI 首跑实测导致 teardown 挂起直到 job 超时）。超时后 Playwright 回退为 SIGKILL 整组兜底。
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
