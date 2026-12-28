# 待决问题 — FEAT-001 阶段 3 技术方案

- 日期：2026-12-28
- 维护：architect；G3 评审时由用户/delivery-lead 回写结论
- 结论先行：**无阻塞性问题**。OI-1/OI-3 为 G3 需用户拍板的决策项（已给建议方案），其余为假设/依赖声明。全部问题不阻碍技术方案成立，但 OI-1 须在 **G4 排任务前**落实执行人。

| ID | 问题 | 影响 | 是否阻塞 | 建议方案 / 需谁决策 | 状态 |
|---|---|---|---|---|---|
| OI-1 | **CI 与 AGENTS.md 更新超出子代理可写范围**：test-strategy §8.2 要求 `.github/workflows/ci.yml` 新增 e2e job；AGENTS.md §6 需补测试框架与 `pnpm test` 描述。AGENTS 规定 implementer 禁改 `.github`/`AGENTS.md`，delivery-lead 可写范围亦不含两者 | 自动化测试无法进 CI 门禁；AGENTS 技术栈描述与实际不符 | **否**（G3 决策项，G4 前须落实） | 建议默认：**由用户手工执行**——G3 通过后按 test-strategy §8.2 的 YAML 规格添加 e2e job、更新 AGENTS.md §6；或用户明确豁免并记录 STATUS.md（豁免人/日期/原因）后一次性授权某代理执行。G4 排任务时把「CI/AGENTS 更新」单列为独立任务并标注执行人，避免 implementer 越权 | open（待 G3） |
| OI-2 | **根 `.env` 的 `PUBLIC_CMS_URL` 假设**：设计假设根 .env 可能定义 `PUBLIC_CMS_URL`（未读取 .env，遵守 AGENTS 确认门槛）。测试环境用 `CMS_INTERNAL_URL` 指向 stub，依据 `getCmsBaseUrl()` 运行时优先级（lib/cms.ts L53–62：CMS_INTERNAL_URL > PUBLIC_CMS_URL > 默认 3000）覆盖之 | 若优先级与假设不符，stub 环境失效（测试构建回退空数据，详情页 404） | 否 | 实现首个测试任务时由 implementer 以运行时行为验证（构建日志/页面数据即可证实，无需读 .env）；若失效，改用 webServer env 显式注入并复查 getCmsBaseUrl，不改生产代码。假设已按源码核实，风险低 | open（实现期验证） |
| OI-3 | **`data-theme-mode` 未显式选择时的取值口径**：本方案沿用现状 `system`（内部默认态，零迁移）；G2 原型 after 版将同一状态标为 `default`（原型 L746）。两者**行为完全一致**（按系统解析、跟随、显式后固定），仅属性字面量不同 | 若用户期望与原型字面量一致，需改 head 脚本/getMode/mql 门槛三处（ADR-001 备选 B'），改动面扩大且无功能收益 | 否（G3 确认项） | 建议按本方案口径：生产沿用 `system`，语义文档化为「未显式选择」（api-contract §3、data-model §2.2）；原型 `default` 视为演示标签。测试断言行为而非该字面量。请用户 G3 一并确认 | open（待 G3） |
| OI-4 | **Playwright 浏览器二进制下载依赖网络**：chromium 需从 Microsoft CDN 下载（数百 MB；Windows 缓存 `%USERPROFILE%\AppData\Local\ms-playwright`）。本机/CI 网络受限时安装失败 | 自动化测试无法运行 | 否 | 缓解：CI ubuntu 网络通常可达；本机可用 `PLAYWRIGHT_DOWNLOAD_HOST` 镜像或复用已装缓存（来源：playwright.dev/docs/browsers，2026-12-28）。若确实受阻：按 AC 允许的人工验证步骤兜底（test-strategy §7），并在 QA 报告如实记录「自动化未执行原因」，不伪称通过；同时报告 delivery-lead 协调网络 | open（依赖声明） |
| OI-5 | **文档编号笔误（已就地勘误）**：architecture.md §4.4 将「非法存储值」负面用例引为 T-12，与 §11 对照表（T-12=AC-012）冲突 | 仅文档引用歧义，不影响设计/测试实质 | 否 | 已在 test-strategy §5 末尾加勘误声明：该负面用例以 **T-N1** 为准，AC↔T 映射以 architecture §11 为准。遵守「不改已完成上游文件」约束，未回改 architecture.md；如用户要求字面一致，可在 G3 后由 delivery-lead 协调一次性订正 | resolved（勘误已记录） |

## 说明

- 本表不含需求/原型层面的冲突：阶段 3 未发现与 G1/G2 已批准口径相矛盾之处（Q-001~Q-006、A-09 撤回均按批准口径落地）。
- OI-1/OI-3 已同步列入 architecture.md §14「G3 需确认的决策点」；用户确认后由 delivery-lead 回写本表状态并更新 STATUS.md。
