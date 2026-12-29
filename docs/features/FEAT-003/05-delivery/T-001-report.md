# FEAT-003 T-001 交付报告

- 任务：T-001 后台 E2E 测试基建与登录冒烟（规模 L，无依赖）
- 覆盖 AC：AC-010（基建部分：新增后台 E2E 用例通过；本地真实运行 `pnpm test:admin` / `pnpm typecheck` / `pnpm build` / `pnpm test`）
- 日期：2026-12-29
- 分支：`main`（单人模式）
- 代码/测试提交：`b9fba28` `test(FEAT-003): add admin E2E harness and login smoke [T-001]`
- 本报告首次提交：`f90d138` `docs(FEAT-003): add T-001 delivery report [T-001]`
- CI 收尾提交：`e6233cf`（权限调整，由 lead/用户授权）、`22556f2`（`ci.yml` 新增 `admin-e2e` job）、`8b11bc9`（修复 Linux CI 下 harness teardown 挂起）

## 1. 实现摘要

- **真实 CMS harness**（`tests/helpers/serve-cms.mjs`）：嵌入式 PostgreSQL（端口 5433，数据目录 `tests/.output/pgdata`，库 `site_admin_e2e`，复用根 devDependency `embedded-postgres`）+ `next dev -p 3100 -H 127.0.0.1`（cwd `apps/cms`，dev 模式 `push:true` 自动建 schema）；注入测试专用 `DATABASE_URL`/`PAYLOAD_SECRET`/`SITE_URL`/`CORS_ORIGINS`/`CMS_PUBLIC_URL`/`PUBLIC_CMS_URL`，并强制关闭 `COS_*`（本地落盘 `apps/cms/media/`）与外部 AI/图库 Key、`AI_TEXT_PROVIDER=mock` 做测试隔离；支持 SIGINT/SIGTERM 清理（Windows `taskkill /T /F`、POSIX 进程组 `SIGTERM`），CMS 子进程异常退出时 harness 以非零码退出让 Playwright 快速失败。
- **独立 Playwright 配置**（`tests/playwright.admin.config.ts`）：testDir `tests/e2e-admin/`，baseURL `http://127.0.0.1:3100`，`workers: 1`（共享同一 CMS/测试库），`webServer` 等待 `http://127.0.0.1:3100/api/health`（timeout 240s，`reuseExistingServer: !process.env.CI` → CI 下 `false`）；项目：`admin-setup`（setup，1440×900）+ `admin-desktop`（1440×900）+ `admin-laptop`（1280×800），后两者依赖 setup 并复用 `tests/.output/admin-auth.json`。
- **种子管理员与登录态**（`tests/e2e-admin/auth.setup.ts`）：独立 `APIRequestContext` 调 `POST /api/users/first-register`（幂等：失败时用同凭据 `POST /api/users/login` 校验）创建 `admin@e2e.local` / `E2eTest123456!`（仅测试库、非真实凭据，环境变量可覆盖）→ 浏览器真实 UI 登录 `/admin/login` → 保存 `storageState`。
- **登录冒烟**（`tests/e2e-admin/login.spec.ts`）：未登录访问 `/admin` 重定向 `/admin/login` 并显示登录表单；表单提交正确凭据进入 `/admin` 后台模板；复用 `storageState` 直接访问 `/admin` 不跳转登录页，且 `/api/users/me` 返回该管理员；在 `admin-desktop` 与 `admin-laptop` 两个视口项目各跑一遍。
- **根脚本**（`package.json`）：仅新增 `"test:admin": "playwright test --config tests/playwright.admin.config.ts"`，现有脚本未改。
- **文档**（`tests/e2e-admin/README.md`）：运行方式、架构、端口/隔离/复用、A-1 结论、后续任务约定、CI 说明、常见问题。
- `tests/.gitignore` 未改：现有 `.output/` 已覆盖 `pgdata/`、`admin-auth.json`、`admin-test-results/`、`admin-html-report/`。

## 2. 文件清单

| 文件 | 类型 | 说明 |
|---|---|---|
| `tests/playwright.admin.config.ts` | 新增 | 后台 E2E 独立配置（setup + 双视口项目 + webServer） |
| `tests/helpers/serve-cms.mjs` | 新增 | 真实 CMS harness（嵌入式 PG 5433 + next dev 3100） |
| `tests/e2e-admin/auth.setup.ts` | 新增 | setup 项目：种子管理员 + UI 登录 + storageState（见 §8 偏差说明） |
| `tests/e2e-admin/login.spec.ts` | 新增 | 登录冒烟用例（3 个用例 × 2 视口项目） |
| `tests/e2e-admin/README.md` | 新增/更新 | 运维/约定文档（CI 收尾时补充 teardown 与首跑说明） |
| `package.json` | 修改 | 仅新增 `test:admin` script |
| `.github/workflows/ci.yml` | 修改 | 追加 `admin-e2e` job（`verify` 未改，提交 `22556f2`） |
| `tests/playwright.admin.config.ts` | 修改 | 增加 `webServer.gracefulShutdown`（提交 `8b11bc9`） |
| `tests/helpers/serve-cms.mjs` | 修改 | POSIX 不 detached + 优雅 shutdown（提交 `8b11bc9`） |
| `.opencode/agents/fullstack-dev.md` | 修改（lead 授权调整，本代理提交） | 新增 `.github/workflows/ci.yml` edit allow（提交 `e6233cf`） |
| `docs/features/FEAT-003/05-delivery/T-001-report.md` | 新增 | 本报告 |

未改：`apps/**`（生产代码）、`prototypes/**`、`AGENTS.md`、`opencode.jsonc`、分析/方案/原型文档、`tests/playwright.config.ts`、现有 `tests/e2e/**`、`verify` job。

## 3. A-1 验证结论（首个管理员 REST 路径）

- 方案假设的 `POST /api/users/create-first-user` **不可用**：实测返回 `404 {"message":"Route not found \"/api/users/create-first-user\""}`。
- **实际可用路径为 `POST /api/users/first-register`**，请求体 `{ "email": "...", "password": "..." }`，成功返回 `200`（含 `user`/`token` 与 `Set-Cookie`）。旁证：`@payloadcms/next/dist/views/CreateFirstUser/index.client.js` 的 Form `action` 同样指向 `/api/users/first-register`；`payload/dist/auth/endpoints/index.js` 注册 `{ method: 'post', path: '/first-register', handler: registerFirstUserHandler }`。
- harness 采用 `/api/users/first-register` 为种子主路径（无需回退 UI `/admin/create-first-user` 流程）；重复运行时命中「用户已存在」则用 `/api/users/login` 验证同凭据可用。
- 结论已同步写入 `tests/e2e-admin/auth.setup.ts` 注释与 `tests/e2e-admin/README.md`。

## 4. 红 → 绿证据（TDD）

| 阶段 | 命令 | 结果 | 关键输出 |
|---|---|---|---|
| 红 | `pnpm test:admin`（`auth.setup.ts` 初始使用方案假设路径 `/api/users/create-first-user`） | 失败（符合预期） | harness 正常拉起真实 CMS；setup 报错：`POST /api/users/create-first-user -> HTTP 404 {"message":"Route not found \"/api/users/create-first-user\""}；POST /api/users/login -> HTTP 401`；`1 failed, 6 did not run`。日志：`tests/.output/admin-red-1.log`（gitignored） |
| 绿（1） | 修正为 `/api/users/first-register` 后 `pnpm test:admin` | 通过 | `7 passed (1.7m)`（setup 28.3s，含重启后首次按需编译；日志 `tests/.output/admin-green-1.log`） |
| 绿（2） | 过滤重复运行 createDatabase 的预期断开噪声后再次 `pnpm test:admin` | 通过 | `7 passed (1.4m)`，实测墙钟 84.9s；setup 11.8s；日志无 PG 报错（`tests/.output/admin-green-2.log`） |

注：红测真实暴露了 A-1 假设错误（非人为构造失败），同时验证了 harness 启动、webServer 健康检查与 setup 失败快速报错链路。

## 5. 自查命令与真实结果

| 命令 | 结果 | 摘要 |
|---|---|---|
| `pnpm test:admin`（绿 2） | 通过（exit 0） | 7 passed（admin-setup 1 + login.spec 3 × admin-desktop/admin-laptop 2），1.4m / 墙钟 84.9s |
| `pnpm typecheck` | 通过（exit 0） | workspace 全部通过；`apps/web typecheck: 0 errors, 0 warnings, 5 hints`（既有 hints，未新增） |
| `pnpm build` | 通过（exit 0） | `@site/web` + `@site/cms`（Next 16.3.3 Turbopack）构建成功，路由 `/admin/[[...segments]]`、`/api/[...slug]` 正常 |
| `pnpm test`（前台既有套件） | 通过（exit 0） | `82 passed, 2 skipped (1.6m)`（2 skipped 为既有跳过，未改动前台配置/用例） |

- 本地 `pnpm test:admin` 运行后 `apps/cms/next-env.d.ts` 会被 `next dev` 自动改写（`.next/types` → `.next/dev/types`）；已在提交前 `git restore` 还原，未进入提交；README 已记录该噪声与处理方式。

## 6. 启动耗时与复用策略

- 端口隔离：CMS `3100`、PG `5433`（避开 `pnpm dev` 的 `3000/4321/5432`）。
- 数据目录持久化：`tests/.output/pgdata`；首次 initdb 较慢，后续复用（重复运行时数据库已存在，createDatabase 忽略 already exists）。
- 实测耗时（Windows 本机）：
  - 冷/次冷启动（重建 .next dev 缓存，PG 已初始化）：`pnpm test:admin` 总墙钟约 1.7 分钟（setup 28.3s）。
  - 热启动（next dev 缓存命中）：总墙钟 84.9s（setup 11.8s，单个用例 2.5–15s）。
- 复用策略：`reuseExistingServer: !process.env.CI`（本地复用 3100 上已有 harness；CI 为 `false`）；harness 启动时若 5433 已有 PG 监听则复用该实例（不负责停止它）。
- 清理验证：两次运行结束后均无残留监听 3100/5433 与 postgres 进程；`tests/.output/pgdata` 保留供下次快速启动，删除该目录即可重置测试库。

## 7. CI 集成（admin-e2e job）——已落地并首跑通过

- **状态**：`.github/workflows/ci.yml` 已在 `verify` job 之后追加独立 `admin-e2e` job（提交 `22556f2`），与 `details.md §6.1` 规格一致；既有 `verify` job 与 `pull_request` 触发未改动。用户就 D-1 授权后，lead 调整 `.opencode/agents/fullstack-dev.md` 权限（新增 `.github/workflows/ci.yml` 的 edit allow，提交 `e6233cf`，由本代理按用户/lead 指示如实提交）。
- **首次运行（run [52466233437](https://github.com/TSamSun/Monorepo/actions/runs/52466233437)，commit `22556f2`）**：
  - `verify`（Typecheck & Build）：**success**（2m01s）。
  - `admin-e2e`（Admin E2E (Playwright)）：**cancelled** —— 7 个用例约 1.2 分钟即全部跑完且无失败，但测试结束后的 teardown 挂起，直到 `timeout-minutes: 25` 被取消（起止 06:40:19Z → 07:05:34Z）。
  - 日志定位：Playwright 未配置 `webServer.gracefulShutdown` 时，POSIX 下直接对 webServer 进程组 `SIGKILL`；harness 以 `detached: true` 启动的 `next dev` 不在该进程组内而存活，且继承了 webServer 的 stdout/stderr 管道 → 子进程 `close` 事件不触发、Playwright 等待清理卡死；同时 PG 被强杀，next 日志出现 `terminating connection due to unexpected postmaster exit`（`code 57P01`）。
- **CI 修复（提交 `8b11bc9`）**：不弱化 job、不跳过/不改断言，仅修 harness/config teardown：
  - `tests/playwright.admin.config.ts`：`webServer` 增加 `gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 }`（先向进程组发 SIGTERM，超时再回退 SIGKILL 整组）。
  - `tests/helpers/serve-cms.mjs`：POSIX 下 `next dev` 不再 `detached`（与 harness/Playwright webServer 同进程组，整组信号可一并终止）；`shutdown()` 改为 `SIGTERM` → 等 `next dev` 退出（3s）→ 必要时 `SIGKILL`（1s）→ 停嵌入式 PG（同时处理 PG 已自行退出的竞态，`stop()` 与进程退出竞速 5s）→ 退出，并设 12s 强制退出兜底定时器；Windows 仍 `taskkill /T /F`。
  - `tests/e2e-admin/README.md`：同步清理/CI 说明与首跑记录。
  - 本地回归：`pnpm test:admin` 7 passed (1.6m)、`pnpm typecheck` exit 0。
- **复跑（run [52470592691](https://github.com/TSamSun/Monorepo/actions/runs/52470592691)，commit `8b11bc9`）**：`verify` **success**（2m04s，07:11:30Z → 07:13:34Z）；`admin-e2e` **success**（2m16s，07:11:29Z → 07:13:45Z），日志 `7 passed (1.0m)`（07:12:43Z → 07:13:36Z），teardown 正常结束、无残留孤儿进程；CI 上 Playwright Chromium 缓存命中（安装步骤约 30s）、嵌入式 PG 初始化/启动约 1.4s、next dev 冷编译与健康检查约 8s。
- 首跑失败的 job 链接：job [162306803766](https://github.com/TSamSun/Monorepo/actions/runs/52466233437/job/162306803766)；复跑通过 job：verify [162321045823](https://github.com/TSamSun/Monorepo/actions/runs/52470592691/job/162321045823)、admin-e2e [162321046301](https://github.com/TSamSun/Monorepo/actions/runs/52470592691/job/162321046301)。
- 最终落地在 `ci.yml` 的 job 定义（供参考，与 `details.md §6.1` 一致）：

```yaml
  admin-e2e:
    name: Admin E2E (Playwright)
    runs-on: ubuntu-latest
    # 后台 E2E 首跑较慢：Playwright 浏览器安装 + 嵌入式 PostgreSQL 初始化 + next dev 按需编译
    timeout-minutes: 25
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 10.12.4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22.23.4
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Resolve Playwright version
        id: playwright-version
        run: echo "version=$(node -p "require('@playwright/test/package.json').version")" >> "$GITHUB_OUTPUT"

      - name: Cache Playwright browsers
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: ${{ runner.os }}-playwright-${{ steps.playwright-version.outputs.version }}

      - name: Install Playwright Chromium
        run: pnpm exec playwright install --with-deps chromium

      - name: Run admin E2E
        run: pnpm test:admin
```

- 说明：不新增 npm 依赖；无需预构建 `@site/shared`（exports 直指 TS 源码）；harness 自行注入测试 env，job 无需预置 `PAYLOAD_SECRET`/`DATABASE_URL`；嵌入式 PG 的 Linux 平台包（`@embedded-postgres/linux-x64`，已在 `pnpm-lock.yaml` optionalDependencies）实测在 ubuntu 可用（`autoRehydrateSymlinks: true` 生效，无需改 `onlyBuiltDependencies` 白名单）；ubuntu runner 为非 root 用户，满足 PostgreSQL 不以 root 运行的要求。首跑与复跑结果见上。

## 8. 偏差与超范围说明

- **偏差**：
  1. T-001 范围文件清单未列出 `tests/e2e-admin/auth.setup.ts`，但 `admin-setup` 项目必须由 Playwright 测试文件承载「种子 + UI 登录 + 保存 storageState」，故新增该文件（位于约定的 `tests/e2e-admin/` 内）。等效职责未变，未扩大 AC。
  2. A-1：方案写「优先验证 `POST /api/users/create-first-user`，不可用则回退 UI `/admin/create-first-user`」；实测该路径 404，而实际 REST 路径 `POST /api/users/first-register` 可用（Payload 3.93 源码与运行时均证实），因此直接使用 `/api/users/first-register`，无需 UI 回退（已完成 plan 要求的「验证 + 记录」）。
  3. 本地运行 `pnpm test:admin` 会令 `apps/cms/next-env.d.ts` 被 `next dev` 改写；已还原且未提交/未改 `apps/` 生产代码，README 已记录。
  4. 本地清理了一处 2026-12-28 遗留的挂起 `next dev`（端口 3000，`/api/health` 超时、占用 `apps/cms/.next/dev/lock` 且无 5432 数据库监听），以解除与后台 E2E dev 构建目录的锁冲突；不影响仓库文件。
- **超出方案范围**：无。CI 收尾（`ci.yml` 新增 `admin-e2e` job、Linux teardown 修复、`.opencode` 权限调整提交）均在用户 D-1 授权与 T-001 范围内；未新增依赖/改 `apps/`。

## 9. 提交、推送与 CI 状态

- 提交（均在 `main`，已推送 `origin/main`）：
  - `b9fba28` `test(FEAT-003): add admin E2E harness and login smoke [T-001]`（已推送）
  - `f90d138` `docs(FEAT-003): add T-001 delivery report [T-001]`（已推送）
  - `e6233cf` `chore(FEAT-003): allow fullstack-dev to edit ci workflow [T-001]`（lead/用户授权调整，原样提交；推送 `f90d138..22556f2`）
  - `22556f2` `ci(FEAT-003): add admin-e2e workflow job [T-001]`（同上推送）
  - `8b11bc9` `fix(FEAT-003): graceful teardown of admin E2E webServer on Linux CI [T-001]`（推送 `22556f2..8b11bc9`）
- 推送：`git push origin main` 均成功；未 force push、未切分支/建 PR。
- CI 状态（`gh run list --branch main --limit 3` / `gh run view`）：
  - run [52466233437](https://github.com/TSamSun/Monorepo/actions/runs/52466233437)（`22556f2`）：`verify` success；`admin-e2e` cancelled（首跑 teardown 挂起至 25 分钟超时，原因与修复见 §7）。
  - run [52470592691](https://github.com/TSamSun/Monorepo/actions/runs/52470592691)（`8b11bc9`）：整体 **success**；`verify`（Typecheck & Build）success 2m04s；`admin-e2e`（Admin E2E (Playwright)）success 2m16s（`7 passed (1.0m)`）。
  - 另有 `Build & Deploy` 工作流随 push 触发（非本任务范围；`22556f2` 对应 run 52466233338 已 success）。
- 本报告更新提交：`docs(FEAT-003): update T-001 report with CI results [T-001]`（见 `git log`）；推送后会再触发 `CI`，因仅改报告不涉及代码，按同一 workflow 预期仍为成功，最新结果以 `gh run list --branch main --limit 3` 为准。

## 10. 已知限制与后续建议

- **CI admin-e2e 已验证**：ubuntu 首跑/复跑均 7 passed（复跑 job 2m16s），`@embedded-postgres/linux-x64` 与 `autoRehydrateSymlinks` 正常。注意：Playwright 浏览器缓存步骤命中时安装约 30s；若缓存失效（Playwright 升级），chromium 安装会额外增加约 1–2 分钟，仍远低于 25 分钟 job 超时。
- **teardown 行为**：POSIX 下 harness 依赖 Playwright 的 `webServer.gracefulShutdown`（SIGTERM → 10s 级优雅退出，超时回退 SIGKILL 整组）与本进程的强制退出兜底；如后续调整 webServer 启动方式（例如再给 `next dev` 加 `detached`）需保持同进程组，否则会复现 teardown 挂起。
- 本地 `reuseExistingServer: !CI` 复用 3100 旧 harness：改动 `apps/cms` 后若残留旧进程会复用旧代码，应先结束残留 `serve-cms.mjs`（与前台 `tests/playwright.config.ts` 的 R-010 同性质；README 已注明）。
- `workers: 1` 串行：后续 T-004～T-008 用例增多后总时长上升；如需并行需先评估共享测试库写入隔离（当前约定 `e2e-<stamp>` 前缀 + afterAll 清理）。
- 测试库持久化在 `tests/.output/pgdata`：本地多次运行会积累历史数据；需要纯净基线时删除该目录（README 已注明）。CI 每次全新。
- 启动耗时记录基于 Windows 本机（热 ~85s、次冷 ~1.7min）；CI ubuntu 首跑耗时待实测回填。
