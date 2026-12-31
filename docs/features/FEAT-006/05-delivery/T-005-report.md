# T-005 交付报告：旧路径重定向 + 部署对齐

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-005（规模 M，依赖 T-002 / T-003 已完成）
- 覆盖 AC：**AC-004（旧路径兼容：`/products` 与 `/products/<slug>` 均重定向到 `/works`，不出现 404）**
- 日期：2026-12-31
- 依据：`03-design/plan.md` §2（ADR-1 选型）/§4 T-005/§5 R-3、`03-design/details.md` §1.2/§3.7/§4.3/§5 AC-004/§6 ADR-1/§9、`00-intake/intake-sheet.md` AC-004

---

## 1. 实现摘要

### 1.1 Astro 重定向 stub（dev / E2E entry.mjs / node 运行时真 301）
- `apps/web/src/pages/products/index.astro`：整页替换为 stub —— frontmatter `export const prerender = false` + 顶层 `return Astro.redirect('/works', 301)`；不再导入 `fetchPublishedProducts` / `SiteFooter` / `formatDateCompact`，模板无任何旧渲染。
- `apps/web/src/pages/products/[slug].astro`：同样整页替换为 `prerender = false` + `return Astro.redirect('/works', 301)`；**不设 `getStaticPaths`**，任意 slug（含已删除/未知 slug）均命中 SSR stub。原详情渲染/「查看全部产品」等旧内容全部移除。
- 行为核实：E2E（`tests/helpers/serve.mjs` → `dist/server/entry.mjs`）下 `Astro.redirect('/works', 301)` 返回真实 HTTP 301 + `Location: /works`（见 §3.2 绿测）；构建产物 `dist` 不再预渲染 `/products/index.html`（原 SSG 页面已消除）。

### 1.2 清理无消费方函数（`apps/web/src/lib/cms.ts`）
- 删除 `fetchProductForBuild`（全仓 grep 此前仅 `pages/products/[slug].astro` 曾引用，本任务替换后已无消费方）。
- 删除 `fetchPublishedProducts` 兼容别名（替换两个 products 页后全仓 `apps/` 已无消费方；`git grep` 仅剩 cms.ts 注释中的沿革说明）。
- `fetchPublishedWorks` / `compareWorks` / 快照回退（`content.snapshot.json` 的 `products` 键）未动。

### 1.3 Nginx（`deploy/nginx/nginx.conf`）
在 HTTPS 主站 server 内、`location = /index.html` 之后新增：
```nginx
# FEAT-006 AC-004：旧产品路径（含任意 slug）永久重定向到作品页
location ~ ^/products(/|$) {
  return 301 /works;
}
```
- 保留 T-003 已加的 SSR 正则（`^/(blog|posts|search|preview|about)(/|$)`）。
- 正则 location 优先于前缀 `location /`（try_files）；与 SSR 正则无交集（脚本复核见 §3.3）。

### 1.4 `deploy/deploy.sh`
- 健康检查：`wait_for "/products" "PRODUCTS" "产品静态页"` → `wait_for "/works" "WORKS" "作品静态页"`（`/works` 命中 nginx 静态 try_files → `works/index.html`，页面含 `WORKS`）；按 details 建议新增 `wait_for "/about" "ABOUT" "关于页"`（`/about` 经 SSR 正则代理至 web 上游，页面含 `ABOUT // AICOGLAB`）。
- 快照日志文案「产品 SSG…」→「作品 SSG…」。
- 快照生成查询（`/api/products` 等）与结构（`products` 键、`generatedAt`/`posts`/`siteSettings`）**未改**（ADR-5）。

---

## 2. 变更文件清单

| 类型 | 文件 |
|---|---|
| 修改 | `apps/web/src/pages/products/index.astro`（→ 301 stub） |
| 修改 | `apps/web/src/pages/products/[slug].astro`（→ 301 stub，无 getStaticPaths） |
| 修改 | `apps/web/src/lib/cms.ts`（删除 `fetchProductForBuild` 与 `fetchPublishedProducts` 别名） |
| 修改 | `deploy/nginx/nginx.conf`（新增 `/products*` 301 location） |
| 修改 | `deploy/deploy.sh`（健康检查 `/works` + `/about`；快照日志文案） |
| 新增（测试） | `tests/e2e/redirects.spec.ts`（AC-004，4 用例 × desktop + mobile 双 project） |
| 新增 | `docs/features/FEAT-006/05-delivery/T-005-report.md`（本报告） |

- 既有前台 spec 核查：`grep` 全部 `tests/` 的 `/products` 引用后确认 **T-003 已把仍依赖 `/products` 页面的断言全部迁移**（`cross-page.spec.ts` T-14b 遍历 `['/','/works','/blog','/404','/about']`、T-15/T-16/T-22 均为 `/works`；`harness.spec.ts` 为「/works 200 且渲染夹具作品」；`theme.spec.ts` 跨页目标 `/works`；`home-removal.spec.ts` 为 `#products` count 0；`site-copy.spec.ts` 的 `/products` 引用均为负向断言 `a[href="/products"]` count 0）。本任务无需再改写既有前台 spec，只新增 `redirects.spec.ts` 并对其跑回归（见 §3.2）。
- 未改动：`.opencode/**`、`.github/**`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`、`apps/cms/**`、`packages/shared/**`、既定 CSS 契约、夹具/`content.snapshot.json`；未暂存既有无关改动（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005|007` 等未跟踪内容）与 `.output`/`.pgdata`/`.env`。未新增依赖/端点/权限模型；未做 T-006 全量回归。

---

## 3. TDD 红 → 绿与自查证据

### 3.1 红（先写测试，实现前运行）
命令：
```
pnpm exec playwright test --config tests/playwright.config.ts redirects.spec.ts --project=desktop --reporter=line --workers=1
```
结果：**3 failed / 1 passed（21.5s）**，失败原因符合预期（旧实现仍为 SSG 页面，无重定向）：
- `GET /products 状态码`：Expected 301，Received **200**（`/products/` 同样）；
- `GET /products/inknote 状态码`：Expected 301，Received **200**（旧 `[slug]` SSG 页仍存在）；
- 页面访问 `/products`：`最终路径` Expected `/works`，Received **`/products`**；
- 唯一通过项为夹具前提断言（4 用例中 1 条纯数据前提）。

### 3.2 绿（实现后）
| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.config.ts redirects.spec.ts --reporter=line --workers=2` | **8 passed（22.8s）**（desktop + mobile 双 project，4 用例 × 2；含 `astro build` 重建后 entry.mjs） |
| `pnpm exec playwright test --config tests/playwright.config.ts redirects.spec.ts harness.spec.ts cross-page.spec.ts theme.spec.ts works.spec.ts site-copy.spec.ts about.spec.ts blog-dedup.spec.ts home-removal.spec.ts home-ticker.spec.ts source-contract.spec.ts --reporter=line --workers=2` | **139 passed / 3 skipped（2.3m）**，0 failed（3 skipped：2 条 `E2E_ABOUT_EMPTY=1` 专用用例 + 1 条 T-06 桌面视口条件 skip） |
| `pnpm typecheck` | **通过（exit 0）**：`@site/web` 0 errors / 0 warnings / 4 hints（均为既有 `site.js` 提示；原 `products/[slug].astro` 的 hint 随页面替换消失）；`packages/shared`、`@site/cms` Done |
| `pnpm build` | **成功（exit 0）**：web `prerendering static routes` 仅 `/404.html`、`/works/index.html`（`/products*` 静态页已消除，符合 stub 化预期）；Next 构建成功 |

`redirects.spec.ts` 覆盖要点（AC-004）：
- `request.get('/products', { maxRedirects: 0 })` 与 `/products/` → **301** + `Location: /works`；
- `/products/<已知 slug>`（夹具已发布首条，当前为 `inknote`）、`/products/navalism`（历史/已删除 slug，夹具中不存在）、`/products/no-such-work-for-ac004`（未知 slug）→ 均 **301** + `Location: /works`（SSR stub 无 getStaticPaths 限制，不 404）；
- `page.goto('/products')`、`/products/<已知 slug>`、`/products/navalism` 跟随重定向：最终响应 200、最终 pathname `/works`、`main#main.works-page` 命中、`.work-grid > article.work-card` 首卡可见、无 `.empty-panel`（非 404/空态）、0 pageerror。

### 3.3 部署配置静态复核（无 docker / nginx 本机环境）
- 本机无 `docker`（`docker` 命令不可用），也未安装 `nginx`/`bash`，无法执行 `nginx -t` 或 `compose config`；按既有做法做书面复核 + 正则脚本校验，`compose config` 校验随 CI（若 GitHub 计费恢复）。
- 正则复核（Node 脚本）：
  - `^/products(/|$)` 命中 `/products`、`/products/`、`/products/navalism`、`/products/inknote`；不命中 `/productsfoo`、`/about`、`/works`、`/api/products`（不误伤 Payload API 路径）；
  - 与 SSR 正则 `^/(blog|posts|search|preview|about)(/|$)` 无交集（`/products` 不命中 SSR 正则，`/about` 仍命中）。
- 配置结构复核：新增 `location ~` 位于 HTTPS 主站 server（`aicoglab.com`）内、`location = /index.html` 之后、SSR 正则之前；nginx 正则 location 按出现顺序匹配且优先于前缀 `location /`；`Location` 为相对路径 `/works`，与既有 `location = /index.html { return 301 /; }` 风格一致。
- `deploy/deploy.sh` 复核：`diff` 确认只改 3 处（快照日志文案、`/products` 健康检查→`/works`、新增 `/about` 健康检查），未触碰快照生成 node 脚本与结构；`/works` 期望串 `WORKS` 见于 `works/index.astro`（`WORKS // nn` 与 readout），`/about` 期望串 `ABOUT` 见于 `about.astro`（`ABOUT // AICOGLAB`）。

---

## 4. 偏差、范围与未覆盖项

- **偏差**：无（实现严格按 details §3.7 / plan T-005）。
  - 细节说明：测试中「已知 slug」取夹具已发布首条（`inknote`）；任务说明提到的 `/products/navalism` 在 E2E 夹具中不存在，因此作为「历史/已删除 slug」的未知 slug 用例覆盖（同样断言 301 → `/works` 与页面跳转）；生产真实 `navalism` 路径列验收人工步骤。
  - 额外覆盖：`/products/`（带尾斜杠）与 `/products/no-such-work-for-ac004` 未知 slug 一并断言。
- **是否超出方案范围**：**无**（未改 `apps/cms`、CSS 契约、`.github`、`.opencode`、分析/方案/原型；未做 T-006 全量回归与 `test:admin`）。
- **未覆盖 / 人工验证步骤**：
  1. **生产 Nginx 301 实测**（本机无 docker/nginx）：部署后 `curl -I https://aicoglab.com/products` 与 `curl -I https://aicoglab.com/products/navalism` 断言 `301` 且 `Location: /works`；`curl -I https://aicoglab.com/products/unknown` 同样 301；确认 `/api/products` 不受影响（仍 200）；列入验收清单。
  2. **部署健康检查**：`/works`（`WORKS`）与 `/about`（`ABOUT`）经 nginx 实际探测通过；`deploy.sh` 仅书面复核，未在服务器执行。
  3. **`compose config` / nginx 语法**：随 CI 校验（若 GitHub Actions 计费仍阻塞则需部署前在服务器 `nginx -t`）；建议部署前在服务器 `docker compose config` 与 `nginx -t` 复核。
  4. **已知限制（ADR-1 R-3，如实记录）**：若仅以纯静态文件服务 `dist`（既无 nginx 也无 node），`/products*` 的 SSR stub 不存在于静态产物，会 404；本项目部署链路恒有 nginx + web 容器，不覆盖该假想形态。
  5. **未运行全量回归与 admin E2E**：按测试纪律只跑受影响前台 spec 与 `typecheck`/`build`；全量 `pnpm test` + `pnpm test:admin` 留 T-006 一次。

---

## 5. 提交、推送与 CI

- 代码/测试/部署配置提交：`8f92432`（`feat(FEAT-006): redirect legacy /products paths to /works and align deploy config [T-005]`，6 文件：`apps/web/src/pages/products/index.astro`、`apps/web/src/pages/products/[slug].astro`、`apps/web/src/lib/cms.ts`、`deploy/nginx/nginx.conf`、`deploy/deploy.sh`、`tests/e2e/redirects.spec.ts`）。
- 报告提交：`docs(FEAT-006): add T-005 delivery report [T-005]`（本文件所在提交，短哈希见 `git log`）。
- 推送状态：**已推送 `main`**（`b7bedc9..8f92432  main -> main`；报告提交同样推送）。
- CI 状态（代码提交推送后单次 `gh run list --branch main --limit 3`，**未轮询**）：
  - `CI` run `52937405371`（T-004 回填提交）：`completed / failure`（8s）→ https://github.com/TSamSun/Monorepo/actions/runs/52937405371
  - `CI` run `52937344393`（T-004 报告提交）：`completed / failure`（9s）→ https://github.com/TSamSun/Monorepo/actions/runs/52937344393
  - `Build & Deploy` run `52937244885`（T-004 代码提交）：`completed / failure`（9s）→ https://github.com/TSamSun/Monorepo/actions/runs/52937244885
  - 本次 `8f92432` 的 run 在单次查询时**尚未出现在列表**（列表最新为 T-004 相关 run）；既有 run 失败与 STATUS 记录一致，为 GitHub Actions 计费/额度阻塞（job 未启动），**非本次代码/测试失败**。本地已真实执行并通过 `pnpm typecheck`、`pnpm build`、`redirects.spec.ts`（双 project 8 passed）与受影响前台 spec 139 passed / 3 skipped。待 GitHub 计费恢复后由 lead/T-006 复核 CI 并回填。

---

## 6. 已知限制与后续建议

- T-006 收尾全量回归时纳入 `redirects.spec.ts`（双 project）并复核 CI；生产验收补 `curl -I` 301 检查与 `nginx -t`。
- 生产部署时确认 nginx 重启加载新配置（`deploy.sh` 既有 bind mount + restart 流程）后 `/products*` 由 nginx 301 直接响应、`/works` 走静态产物、`/about` 走 SSR 代理。
- 外部收录/分享的旧 `/products/<slug>` 链接经 301 收敛到 `/works`（Q-002 已确认无旧详情页内容）；如需保留旧 slug 定位可另立 `/bug` 或内容侧方案，不在本期范围。
