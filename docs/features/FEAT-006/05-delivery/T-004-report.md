# T-004 交付报告：`/blog` 标签去重

- 功能：FEAT-006（主站展示改版：作品展示页（产品→作品）、独立关于页、博客标签去重）
- 任务：T-004（规模 S，依赖 T-003 已完成）
- 覆盖 AC：**AC-006**（附带清理 `/blog` meta description 与侧栏 NEWSLETTER 的「产品」文案，属 AC-003 口径一致）
- 日期：2026-12-31
- 依据：`03-design/plan.md` §3.2/§4 T-004、`03-design/details.md` §3.6（`/blog` 标签去重与 site.js）、§4.3、§5 AC-006、`02-prototype/{flow,interaction-spec,design-notes}.md`（§4 `/blog`：左侧筛选唯一入口，右侧仅 STATUS + NEWSLETTER；§6-7 内容口径）、`00-intake/intake-sheet.md` AC-006/AC-003

---

## 1. 实现摘要

### 1.1 `apps/web/src/pages/blog/index.astro`
- **删除**右侧栏第一个 `.aside-block`（`TAGS / 标签` + `.tag-cloud` + `.tag-cloud-btn`/`data-blog-filter-link` 按钮，含「暂无标签」分支）。
- **保留**右侧 `STATUS / 状态`（含「标签数量」统计行，仍由 `tags` 派生）与 `NEWSLETTER / 每月一封`（`aside-sub`，按钮 `disabled` 保留）。
- NEWSLETTER 文案「产品更新、构建日志…」→「作品更新、构建日志…」；meta description「产品构建」→「作品构建」。
- 左侧 `.blog-filters`（`role="group" aria-label="按标签筛选"`、全部 + 各标签计数）、`[data-blog-status]`、`[data-blog-list]` 及数据逻辑**未改**。
- 文件内已无「产品」字样（0 处）。

### 1.2 `apps/web/public/assets/site.js`
- **删除**「侧栏标签点击筛选」段（`[data-blog-filter-link]` 监听，原 :293–307）；该段为独立 `forEach`，无跨段引用（`blogFilterBtns` 仅被主筛选段引用，主筛选段自闭合）。
- **保留**「博客列表按标签筛选」段（`[data-blog-filter]` → 列表过滤 + `is-active`/`aria-pressed` + sr-only 播报），未改其行为。
- 复核：`site.js` 无「产品」字样（0 处；搜索空态「文章列表与作品索引」在 T-003 已改），`data-blog-filter-link` 0 处，无语法/运行期报错（E2E `pageerror`/`console.error` 断言为空）。

### 1.3 测试
- **新增** `tests/e2e/blog-dedup.spec.ts`（5 用例 × 双 project）：
  1. 夹具前提（≥2 标签、存在多篇同标签）；
  2. `/blog` 200，`.tag-cloud`/`.tag-cloud-btn`/`[data-blog-filter-link]` count 0；`.blog-aside .aside-block` count 2、`.aside-label` 恰为 `STATUS / 状态` 与 `NEWSLETTER / 每月一封`；左侧 `.blog-filters` 是唯一标签入口（`role=group`/`aria-label`、`全部 + tags` 按钮数、各标签计数）；STATUS 仍含「文章总数」「标签数量」统计；
  3. `/blog` meta description 含「作品构建」不含「产品」；右侧栏文本含「作品更新」不含「产品」；NEWSLETTER 卡片 label/说明/禁用按钮保留；
  4. 左侧筛选交互：逐标签点击 → 按钮 `is-active` + `aria-pressed="true"`、其余含「全部」取消高亮、可见文章数与 slug 集合与夹具一致、非匹配 `li` 隐藏、`[data-blog-status]` 播报「已显示 N 篇文章。」；点「全部」恢复完整列表与 aria 状态；
  5. 加载与筛选全程 0 `pageerror`、0 `console.error`；当前视口（1440/390 双 project）`scrollWidth ≤ innerWidth` 无横向溢出。
- **更新** `tests/e2e/site-copy.spec.ts`：移除 T-003 为 `/blog` 残留「产品」文案临时加的 `.aside-sub` 排除（现可见文案走查覆盖 `/blog` 侧栏 NEWSLETTER）；保留 `.article-body`/`[data-article-body]`/`.post-item p` 排除（文章正文/摘要属内容，原型 design-notes §6-7 口径）；同步注释与用例标题。
- 既有 spec grep 结果：`cross-page.spec.ts`（`.blog-aside` count 1、T-16 `/works↔/blog` 主题）、`home-removal.spec.ts`（T-13 `/blog .aside-sub` 订阅卡）、`about.spec.ts`（全站订阅占位仅 `/blog` 一处）、`source-contract.spec.ts`（`.blog-filters`/`.aside-block` 暗色 CSS 契约，CSS 未删）均**无需改动**且复跑通过。
- `site.js` 中 `blogFilterBtns` 出现 4 次（均为主筛选段内部引用）；无 `data-blog-filter-link`。

---

## 2. 变更文件清单

| 类型 | 文件 |
|---|---|
| 修改 | `apps/web/src/pages/blog/index.astro` |
| 修改 | `apps/web/public/assets/site.js` |
| 新增（测试） | `tests/e2e/blog-dedup.spec.ts`（AC-006，5 用例 × 双 project） |
| 修改（测试） | `tests/e2e/site-copy.spec.ts`（去掉 `.aside-sub` 排除 + 注释/标题同步） |
| 新增（报告） | `docs/features/FEAT-006/05-delivery/T-004-report.md`（本文件） |

未改动：`.opencode/**`、`.github/**`、`AGENTS.md`、`opencode.jsonc`、`.env*`、`STATUS.md`、`00-intake/`、`02-prototype/`、`03-design/`、`apps/cms/**`、`packages/shared/**`、`deploy/**`、`apps/web/src/styles/**`（CSS 未删，遵守 plan §3.2 不删既有样式）。未暂存工作区既有无关改动（`.opencode`、`AGENTS.md`、`docs/features/FEAT-004|005|007`、`prototypes/FEAT-004|005|006` 等）与构建产物。

---

## 3. TDD 红 → 绿与自查证据

### 3.1 红（实现前）
命令：
```
pnpm exec playwright test --config tests/playwright.config.ts blog-dedup.spec.ts site-copy.spec.ts --project=desktop --reporter=line --workers=1
```
结果：**3 failed / 9 passed（46.6s）**，失败原因符合预期：
- `blog-dedup.spec.ts`「右侧栏无标签云…aside-label 恰为 STATUS + NEWSLETTER」失败：`/blog` 仍渲染 `.tag-cloud` 与 `[data-blog-filter-link]`，`.aside-block`/`.aside-label` 为 3 项（多出 `TAGS / 标签`）；
- `blog-dedup.spec.ts`「meta description 与 NEWSLETTER 文案为作品口径」失败：meta description 仍含「产品构建」、NEWSLETTER 仍含「产品更新」；
- `site-copy.spec.ts`「可见文案不含「产品」…」失败：`/blog` 可见文本含「…NEWSLETTER / 每月一封 实验室来信 产品更新、构建日志…」（去掉 `.aside-sub` 排除后按预期暴露）。
- 已通过的 9 条为：夹具前提、左侧筛选交互（实现前即存在，行为未改）、0 报错/无溢出、以及 `/、/works、/about` 无「产品」等既有用例。

### 3.2 绿（实现后）
| 命令 | 结果 |
|---|---|
| `pnpm exec playwright test --config tests/playwright.config.ts blog-dedup.spec.ts site-copy.spec.ts --reporter=line --workers=2` | **24 passed（40.4s）**（desktop + mobile 双 project，0 failed） |
| `pnpm exec playwright test --config tests/playwright.config.ts cross-page.spec.ts theme.spec.ts works.spec.ts --reporter=line --workers=2` | **57 passed / 1 skipped（1.3m）**（1 skipped 为既有视口条件用例） |
| `pnpm exec playwright test --config tests/playwright.config.ts about.spec.ts home-removal.spec.ts harness.spec.ts home-ticker.spec.ts source-contract.spec.ts --reporter=line --workers=2` | **50 passed / 2 skipped（52.3s）**（2 skipped 为 `E2E_ABOUT_EMPTY=1` 专用用例） |
| `pnpm typecheck` | **exit 0**：`@site/web` 0 errors / 0 warnings / 5 hints（均为既有：site.js×4、products/[slug].astro×1）；`packages/shared`、`@site/cms` Done |
| `pnpm build` | **exit 0**：`@site/web` 构建 + `@site/cms`（Next）构建成功 |

测试执行遵守纪律：仅运行受影响前台 spec，workers ≤2，未长时空等，未轮询 CI；改动源码后首轮由 `serve.mjs` 重新构建最新 `dist`（未复用旧产物）。

---

## 4. 偏差、范围与未覆盖项

- **偏差**：无（实现与 details §3.6 一致）。
- **说明（非偏差）**：被删的 TAGS 块内 `tags.length === 0` 的「暂无标签」`p.blog-empty` 分支随块一并移除；`.blog-empty` CSS 规则未删（plan §3.2：不删既有 CSS，source-contract 契约保留）。
- **是否超出方案范围**：**无**。未做 T-005（`/products` 301 stub、`nginx.conf` `/products` 规则、`deploy.sh`、`redirects.spec`）与 T-006（全量回归）；`/products` 旧页仍在。
- **未覆盖 / 人工验证**：
  1. 原型中的「筛选无结果提示」（行内「该标签下暂无文章」）在生产 `/blog` 当前实现中本就不存在（仅有 sr-only 计数播报与列表隐藏），本任务按 AC-006 保留既有交互、未新增该提示。
  2. 暗色模式视觉走查与全量回归留 T-006 一次执行；本任务已跑受影响 spec 双视口（1440/390）无横向溢出与 0 pageerror。
  3. 本任务未改 `apps/cms/**`，未跑 admin E2E。
  4. `/blog` 生产实际数据（39 标签）由 SSR 实时渲染同构模板，夹具（3 标签）已覆盖结构/交互断言。

---

## 5. 提交、推送与 CI

- 代码/测试提交：`2d33d9c`（`feat(FEAT-006): dedupe /blog tag cloud and clean sidebar filter wiring [T-004]`，4 文件）。
- 报告提交：`docs(FEAT-006): add T-004 delivery report [T-004]`（本文件所在提交，短哈希见 `git log`）。
- 推送状态：**已推送 `main`**（`git push origin main` 输出 `dd59409..2d33d9c  main -> main`；`git status -sb` 显示 `## main...origin/main` 同步，`HEAD`=`origin/main`=`2d33d9c`）。
- CI 状态（push 后单次 `gh run list --branch main --limit 3` 查询，**未轮询/未 watch**）：
  - 代码提交 `2d33d9c` 的 run（报告提交后单次查询已出现）：
    - `CI` run `52937245016`：`completed / failure`（head `2d33d9c`）→ https://github.com/TSamSun/Monorepo/actions/runs/52937245016
    - `Build & Deploy` run `52937244885`：`completed / failure`（head `2d33d9c`）→ https://github.com/TSamSun/Monorepo/actions/runs/52937244885
  - 失败原因核实（`gh run view 52937245016` + check-run annotations）：`Typecheck & Build` 与 `Admin E2E (Playwright)` 两个 job 均未启动，注解为 `The job was not started because recent account payments have failed or your spending limit needs to be increased.`（GitHub Actions 计费/额度阻塞，与 STATUS 既有记录一致；**非本次代码/测试失败**）。
  - 本地已真实执行并通过 `pnpm typecheck`（exit 0）、`pnpm build`（exit 0）与受影响前台 E2E（合计 131 passed / 3 skipped）。待 GitHub 计费恢复后由 lead/T-006 复核 CI。

---

## 6. 已知限制与后续建议

- T-005 仍待做：`pages/products/*` 301 stub、`deploy/nginx/nginx.conf` `/products` 301、`deploy.sh` 健康检查与文案、`redirects.spec.ts`；当前 `/products` 旧页仍可访问（未在本次范围内）。
- T-006 全量回归时纳入 `blog-dedup.spec.ts`、`site-copy.spec.ts`（含 `.aside-sub` 已不再排除）；并复核暗色下 `/blog` 侧栏（STATUS + NEWSLETTER 两块）与 ≤960/≤760 两列/单列布局。
- `style-07b*.css` 中 `.tag-cloud`/`.tag-cloud-btn` 相关规则已无 HTML 消费方（死样式保留，按 plan §3.2 不在本期清理）。
