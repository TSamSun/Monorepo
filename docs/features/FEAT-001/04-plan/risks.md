# 风险与待确认事项 — FEAT-001 阶段 4 实现计划

- 版本：v0.1（2026-12-28）· 状态：待 G4 确认
- 来源：继承 `03-design/architecture.md` §12（RK-1~RK-8）、`test-strategy.md` §10、`open-issues.md`（OI-1~OI-5），并加入计划阶段新识别项（R-008/R-009/R-010/R-011/R-012/R-013）。
- 结论先行：**无阻塞性未决问题**（OI-1 已按 G3 决策落为用户手工任务 T-007；OI-3 按设计口径 `system`）。R-013（git 仓库可见性）为阶段 5 开工前必须核实的环境项，非计划阻塞。

## 风险

| ID | 风险描述（继承来源） | 概率 | 影响 | 缓解措施 | 关联任务 | 触发信号 / 回退方案 | 负责人 |
|---|---|---|---|---|---|---|---|
| R-001 | Playwright chromium 二进制下载依赖网络/体积（本机 Microsoft CDN 慢或被墙；继承 RK-7/OI-4） | 中 | 中 | 仅装 chromium；本地缓存 `%USERPROFILE%\AppData\Local\ms-playwright` 可复用既有安装；必要时 `PLAYWRIGHT_DOWNLOAD_HOST` 镜像；CI 用 `--with-deps`（可 `--only-shell` 减体积）（来源：playwright.dev/docs/browsers，访问 2026-12-28） | T-001 | 触发：`playwright install` 失败/超时。回退：按 AC 允许的人工验证步骤兜底（test-strategy §7）并在 qa 如实记录「自动化未执行原因」，不伪称通过；delivery-lead 协调网络/镜像 | implementer / 用户 |
| R-002 | 根 `.env` `PUBLIC_CMS_URL` 与 `CMS_INTERNAL_URL` 优先级假设不成立（继承 OI-2）→ stub 环境失效、构建回退空数据、夹具详情页 404 | 低 | 中 | T-001 冒烟以「夹具详情页 200 + 渲染夹具产品名」运行时验证（无需读 .env）；失效则改 webServer env 显式注入并复查 `getCmsBaseUrl()`（lib/cms.ts L53–62），不改生产代码 | T-001（影响 T-005/T-006） | 触发：冒烟红。回退：仍未解则升级 delivery-lead；测试环境改走「真实 dev 环境人工走查 + 缩小自动化范围」需用户认可 | implementer |
| R-003 | Windows 下 Playwright 无优雅信号（官方 test-webserver 文档），serve 助手若多进程会遗留孤儿进程占用 4399/3199（继承 RK-8） | 低 | 中 | `serve.mjs` 严格单进程承载（test-strategy §3.4：进程内 stub → 子进程构建等待退出 → 进程内 import entry.mjs）；端口避开 dev；构建失败非零退出 | T-001、T-005 | 触发：webServer 启动超时/EADDRINUSE。回退：`netstat -ano` + `taskkill` 清理后重跑；复核 serve.mjs 是否违反单进程约束 | implementer |
| R-004 | dev（4321，Vite HMR）与构建产物（4399，dist SSR）渲染链路存在差异（CSS 注入顺序、SSG 求值时机），人工走查结论与自动化环境结论不一致（继承 test-strategy §3.2「不用 dev 测」的反向风险） | 中 | 低 | AC 硬判据以**构建产物环境的自动化**为准；人工走查（T-006）注明所用环境，视觉基线用改动前 dev 实拍对照时同步截 dist 实拍；SSG 详情页只在 dist 环境验证 | T-001、T-006 | 触发：同一 AC 在两环境结果不同。回退：以 dist 环境结果为准并在 qa 记录差异；若 dev 独有问题影响验收，升级 delivery-lead | verifier |
| R-005 | 共享样式/分组规则误伤（继承 RK-1）：删 §6.1 时误删 `.section-head > p`/`.theme-switch*` 或摘除 extra L2515–2526 分组时破坏其余选择器；research-notes 已声明「响应式覆写未逐条穷尽检索」 | 低 | 高 | §6.1/§6.2 逐条清单 + 删除前 grep 复核（授权口径 Q-006）；T-004 静态断言双向保护（死规则缺席 + 共享规则在位）；T-15 E2E 详情页断言；按选择器定位不按行号盲删（T-002 已使 extra 行号位移） | T-004（回归体现于 T-005） | 触发：测试 T-10/T-15 红或详情页视觉回归。回退：revert T-004 提交（规则清理独立成提交，可单独回滚，data-model §4） | implementer |
| R-006 | 主题三处代码联动不一致（继承 RK-2）：head 内联脚本与 site.js 对同一存储解析出不同 `data-theme` → 首帧跳变/选中态错位；存量 `system` 值处理遗漏 | 中 | 高 | 严格照 architecture §4.3 收口表实施（正常路径仅 2 行逻辑 + catch 加固，其余零改动）；§4.5 不变式；种子场景全覆盖：测试 T-04（持久化）、T-07（首访/存量/点选后固定）、T-20（earliest evaluate）、T-N1/N2（非法值/存储禁用）；断言行为不断言 `data-theme-mode` 字面量（OI-3） | T-002 | 触发：上述任一测试红。回退：revert T-002；若仅 catch 分支引入问题，单独回退该 hunk 并记录 | implementer |
| R-007 | `.theme-switch`/移动面板在 ≤960/≤520 等断点可能存在未检索到的媒体查询覆写（research-notes「局限与未核实事项」第 3 条残留），图标形态在真实窄屏错位 | 中 | 低 | T-002 开工时全量 grep 两 CSS 的 `theme-switch|mobile-theme`（含媒体块）；mobile project（390）断言 T-06/T-16 + 人工 390 走查 | T-002 | 触发：390 视口截图异常。回退：在 §5.2 契约范围内补适配声明（不扩新类名，不动共享规则） | implementer |
| R-008 | Windows PowerShell / corepack 环境差异：`pnpm test -- --project=mobile` 等参数透传、`node tests/helpers/serve.mjs` 路径写法、pnpm/node 不在 PATH（AGENTS §7 已知项）在 implementer 终端不可用 | 中 | 低 | T-001 在真实 Windows 终端逐条验证命令文本并把**可用形态**写入 impl 报告；必要时提供 `pnpm exec playwright test --project=…` 等价写法；PATH 问题按 AGENTS §7 处置 | T-001（影响 T-002~T-006 验证命令） | 触发：文档命令报参数/路径错误。回退：以 impl 报告记录的等价命令为准 | implementer |
| R-009 | T-14a 基线 SHA 管理缺位：忘记在首个改动任务开工时记录基线 → AC-014 的 git 门禁无参照，或误用中间提交作基线 | 中 | 中 | 计划已规定由 delivery-lead 在 T-002 开工时记录并写入 STATUS.md；T-005/T-006 的 qa 报告必须写明所用基线 SHA；source-contract.spec 若包装 T-14a 则将 SHA 作为常量注明来源 | T-002（记录）、T-005/T-006（执行） | 触发：qa 报告缺基线信息。回退：改用「本期首个改动提交的文件清单 + SiteFooter 不在其中」举证，并由 verifier 以 blob hash 复核 | delivery-lead / verifier |
| R-010 | stale 产物假通过：`E2E_SKIP_BUILD=1` 或 `reuseExistingServer` 复用旧 dist/旧服务，改动未生效仍绿（且本仓库 `apps/web/dist` 已有历史产物，风险放大） | 中 | 中 | 配置注释写明两开关的禁用前提（test-strategy §3.2/§3.3）；改动源码后必须全量重建；CI 不复用（`reuseExistingServer:!process.env.CI`）；T-006 收尾用全新 `pnpm test` 复跑 | T-001（配置）、T-005/T-006 | 触发：本地绿但 CI 红（或目视不符）。回退：删除 dist 后全量重跑；把误用记录进 qa | implementer / verifier |
| R-011 | AC-022 真机矩阵依赖用户设备（Android Chrome / iOS Safari）与时间，可能拖尾 G5 | 中 | 低 | T-006 先行桌面 Chrome/Edge 双 1440 组 + 自动化双视口补充；真机组可与用户约定时点执行；AC-022 为 P1，如 UAT 前仍未集齐，按 P-003 由用户决定延后并记录，不阻塞其余 AC 交付 | T-006 | 触发：用户短期不可用。回退：记录「矩阵 2/4 组 + 自动化补充」现状，交由用户 G4/G5 决策是否接受 | verifier / 用户 |
| R-012 | T-007（CI e2e job + AGENTS.md §6）由用户手工执行，若晚于首次 `/ship` 推送 → CI 暂不含 e2e，回归门禁只剩本地（继承 RK-6/OI-1） | 中 | 中 | 计划将 T-007 排为「T-001 后即可启动、首次 /ship 前必须收口」；delivery-lead 在 /ship 前检查其状态；若用户改期，在 `05-delivery/<T>-delivery.md` 与 STATUS.md 明确记录「e2e 暂不进 CI」的已知缺口 | T-007、G5 流程 | 触发：首次推送时 ci.yml 无 e2e job。回退：照常 /ship（verify 门禁仍在），e2e job 补进后由下一次推送生效 | 用户 / delivery-lead |
| R-013 | **新识别**：当前工作区未检测到 git 仓库（会话环境标注「Is directory a git repo: no」，`.git/HEAD`、`.git/config` 经文件工具不可见）——T-14a 的 `git diff`、每任务 Conventional Commit、/ship 推送与 CI 全部以 git 存在为前提（AGENTS.md 假设本仓库为 git repo：`TSamSun/Monorepo`） | 低 | 高 | 阶段 5 开工前由 delivery-lead 在真实终端执行 `git rev-parse --show-toplevel` 核实（工具不可见≠不存在，可能只是本代理文件工具屏蔽 `.git`）；确无 git 时先恢复仓库（clone/初始化并由用户处置远端）再进入 T-002 | T-002~T-007（流程前提） | 触发：git 命令报「not a git repository」。回退（AC-014 替代口径，需用户认可）：T-001 开工时对 `SiteFooter.astro` 记录 SHA-256 基线快照，后续任务比对哈希代替 `git diff --exit-code`，verifier 在 qa 注明 | delivery-lead / 用户 |

## 需在 G4 确认的决策/问题

| ID | 问题 | 来源 | 阻塞任务 | 建议选项 | 需要谁决定 |
|---|---|---|---|---|---|
| P-001 | git 仓库可见性核实与 T-14a 基线记录：确认工作区 git 状态；确认由 delivery-lead 在 T-002 开工时记录基线 SHA；若确无 git，批准 R-013 的哈希快照替代口径 | 本计划新发现（环境观察） | T-002/T-005（仅前提，不改 AC 文本） | 先核实再定；默认走 git 口径 | 用户（delivery-lead 执行核实） |
| P-002 | T-007 的执行时点：确认由用户手工在首次 `/ship` 推送前完成 `.github/workflows/ci.yml` e2e job 与 `AGENTS.md` §6 更新（或改派豁免授权并记录 STATUS.md） | OI-1（G3 已定口径，此处定排期） | T-007 | 按建议：用户手工，/ship 前收口 | 用户 |
| P-003 | AC-022 真机矩阵（Android Chrome/iOS Safari）的可约时间与第 4 组差异的处理：若 G5 前无法集齐 3 组真机/桌面组合，是否接受「桌面 2 组 + 自动化双视口补充」先行交付、真机组并入 UAT | AC-022（P1）/ test-strategy §7.2 | T-006 | 优先按原文 ≥3 组；确实受限则用户书面认可延至 UAT 并记录 | 用户 |

其余上游未决项状态：Q-001~Q-006 已随 G1/G2 按 [假设] 口径批准（无重开）；OI-1→T-007、OI-2→T-001 运行时验证、OI-3→按设计口径（`system` 沿用）、OI-4→R-001、OI-5→已勘误（本计划引用负面用例一律写 T-N1，AC↔测试映射以 architecture §11 + test-strategy §5 为准）。**无阻塞 G4 的问题。**

## 假设与外部依赖

- 假设：
  - `getCmsBaseUrl()` 运行时优先级 `CMS_INTERNAL_URL > PUBLIC_CMS_URL > 默认`（lib/cms.ts L53–62 源码证据；未读根 `.env`，遵守确认门槛），由 T-001 冒烟运行时证实（OI-2）。
  - Playwright 最新稳定版支持 Node 22.23.4（官方文档口径，ADR-002 §6 来源），`@playwright/test` 安装即含 CLI `playwright test`。
  - Astro standalone 入口 `dist/server/entry.mjs` 进程内 `import()` 即监听 HOST/PORT（deploy/docker-compose.yml L70–71 同用法证据）。
  - G2 原型 SVG（L688–689）与 34×28px 按钮口径可直接移植，无版权/外部资源问题（内联自绘）。
  - 本计划各任务引用的源码行号已于 2026-12-28 只读复核与仓库现状一致；执行时若上游有变更，按选择器/语义定位而非行号。
- 外部依赖：Microsoft CDN（chromium 下载，R-001）、GitHub Actions ubuntu runner 网络（CI e2e job）、用户设备（真机矩阵）、用户手工改 CI/AGENTS.md（T-007）。

## 范围裁剪预案（时间/额度不足时）

- **优先保留（不可裁）**：T-001 → T-002 → T-003 → T-004 → T-005——覆盖全部 P0 AC 的实现与自动化验证；AC-014 git 门禁与 `pnpm test/typecheck/build` 收尾。
- **可后置（需记录）**：T-006 中的 AC-022 真机组（P1，可按 P-003 并入 UAT）、AC-021 人工复核与 §7.6 空态走查（P1/非 AC，可由 UAT 补）；T-007 可后置到首次 /ship 前最后一刻（缺口按 R-012 记录）。
- **不可为省时而做的事**：跳过先红后绿、跳过 `SiteFooter.astro` 零 diff 检查、以 dev 环境结果替代构建产物自动化结果。
