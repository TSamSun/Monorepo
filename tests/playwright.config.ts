import { defineConfig } from '@playwright/test'
import path from 'node:path'

// 配置文件位于 tests/（verifier 可写范围），所有相对路径显式锚定到本目录或仓库根，避免依赖启动 cwd。
const TESTS_DIR = __dirname
const REPO_ROOT = path.resolve(TESTS_DIR, '..')

export default defineConfig({
  testDir: './e2e',
  // 失败 trace / 截图 / HTML 报告统一落在 tests/.output/（tests/.gitignore 已忽略）。
  // HTML 报告目录不能与测试产物目录相同（Playwright 会清理报告目录导致产物丢失），故分设子目录。
  outputDir: path.resolve(TESTS_DIR, '.output/test-results'),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [
    [process.env.CI ? 'line' : 'list'],
    ['html', { outputFolder: path.resolve(TESTS_DIR, '.output/html-report'), open: 'never' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:4399',
    // 默认浅色，避免宿主机系统偏好干扰；深色场景由用例 test.use({ colorScheme: 'dark' }) 或 emulateMedia 覆盖
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    // 单进程 serve：进程内 stub CMS(127.0.0.1:3199) → 子进程构建 → 进程内加载 dist/server/entry.mjs(127.0.0.1:4399)
    // 详见 tests/helpers/serve.mjs；端口避开 `pnpm dev` 的 4321/3000。
    command: 'node tests/helpers/serve.mjs',
    // webServer.cwd 默认是配置文件所在目录（tests/），显式指定仓库根。
    cwd: REPO_ROOT,
    url: 'http://127.0.0.1:4399/healthz',
    timeout: 240_000,
    // 复用前提：4399 上已有服务必须同样由 serve.mjs 启动（stub CMS + 当前 dist 产物）。
    // 本地若残留旧 serve.mjs 进程会复用旧 dist（R-010）——改动源码后先终止残留进程再跑；
    // CI 不复用（CI=true 时 reuseExistingServer=false）。
    reuseExistingServer: !process.env.CI,
  },
})
