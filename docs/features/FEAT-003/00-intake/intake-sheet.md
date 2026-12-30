# FEAT-003 需求分析单

- 日期：2026-12-29
- 提出人：用户
- 类型：功能（后台界面改版与功能规划）

## 需求复述

用户反馈 aicoglab.com/admin 后台页面基本没有经过统一的界面设计，功能按需零散添加，很多功能缺乏设计、只有简单实现。希望先对后台进行整体界面设计与功能规划，再分期开发功能。经对话澄清：

- 推进方式：整体设计后分期开发。
- 优先范围：导航与信息架构、列表页与筛选/批量操作、编辑页与发布流程、媒体库与 AI 配置。
- 最突出的痛点：界面不统一、不好看。

## 现状

以下均依据仓库只读代码核实：

- **后台形态**：Payload 3.93 Admin（`apps/cms/src/payload.config.ts`），集合为 `Posts`、`Products`、`Media`、`Users`、`AiProviders`、`StockProviders`，全局为 `SiteSettings`。
- **导航与信息架构**：
  - `admin.group` 只有两个分组：`内容`（Posts、Products、Media）与 `设置`（SiteSettings、AiProviders、StockProviders）。
  - `Users`（`apps/cms/src/collections/Users.ts`）没有配置分组与中文 label。
  - `payload.config.ts` 的 `admin` 仅配置 `user`、`meta.titleSuffix`、`importMap`，未配置品牌、主题或自定义导航/仪表盘；`apps/cms/src/components/` 中也没有 dashboard/导航类组件。
- **视觉与样式**：
  - 全局样式入口只有 `apps/cms/src/app/(payload)/custom.scss`，文件头注释为「后台视觉定制入口（M1 保持默认，后续按需覆盖 Payload 变量）」，实际内容主要是媒体选择器、供应商列表/保存按钮等局部组件样式（如 `.media-picker-*`）。
  - 没有统一的设计 token（品牌色、字体层级、间距、圆角、状态色），各局部组件各自写样式，导致界面风格割裂。
- **列表页与筛选/批量操作**：
  - Posts、Products、Media 使用 Payload 默认列表 + `defaultColumns`；AI/图库供应商使用自定义卡片列表 `ProviderListView`（`apps/cms/src/components/ProviderListView.tsx`）。
  - `AiProviders`、`StockProviders` 显式 `disableBulkEdit` / `disableBulkDelete`；Media 配置 `bulkUpload: false`、`crop: false`、`focalPoint: false`（`apps/cms/src/collections/Media.ts`）。
  - 列表筛选主要依赖 Payload 默认搜索，未见自定义筛选器、快捷状态视图或批量操作增强。
- **编辑页与发布流程**：
  - Posts 已有沉浸写作入口 `ImmersiveWritingLauncher`、沉浸编辑器组件、草稿与版本（`versions.drafts`、`maxPerDoc: 20`）以及 `admin.preview` 草稿预览（`apps/cms/src/collections/Posts.ts`）。
  - Products 使用默认编辑页；编辑页的信息分区、发布状态引导与校验错误汇总未见统一设计；字段说明多为 `admin.description` 长文本。
- **媒体库**：
  - 具备上传、图库、AI 生图与元数据编辑能力，通过 `MediaPicker`、`MediaPickerFeatureClient`、`ImageEditDialog`、`ImageEditDialog` 等组件与 `endpoints/media-tools.ts` 以弹窗/字段级方式提供。
  - Media 列表默认列为 `filename`、`alt`、`source`、`credit`、`width`、`height`、`updatedAt`，缺少面向素材管理的完整工作台体验（缩略图、来源筛选、空状态等）。
- **AI 与图库配置**：
  - 已有 `ProviderListView`、`ProviderSaveButton`、`AiProviderKeyField`、`StockProviderKeyField`、`AiProviderKeyCell` 等自定义组件，支持卡片列表与密钥掩码展示。
  - 仍以单页面表单为主，缺少统一配置总览（启用/默认/能力/密钥状态）与统一的校验/保存反馈。
- **用户与权限**：`Users` 仅有邮箱与密码（auth），注释说明为 M1 最小集合，没有角色/权限模型。
- **测试**：仓库根 `tests/` 为 Playwright E2E（以 Astro 前台为主），未见针对后台管理界面的自动化测试基线。

## 影响面

- **前端（后台 admin）**：`apps/cms/src/app/(payload)/custom.scss`、`apps/cms/src/components/*`、各集合/全局的 `admin` 配置、`importMap.js`、可能新增的自定义 views/组件；影响 `/admin` 下所有页面。
- **后端/接口/数据**：以 admin 配置与 UI 组件为主；若实现仪表盘统计、批量操作或权限增强，需新增/调整 Payload endpoints、access 规则、数据库迁移与 `payload-types.ts`；不影响 Astro 前台页面渲染。
- **其他**：后台 E2E/冒烟测试（`tests/`）、`docs/features/FEAT-003/**`、`progress/` 看板、部署文档（如新增环境变量）。

## 根因（bug/问题类必需）

不适用（功能与界面改版类）。

## 验收标准（草稿）

- AC-001：后台提供统一的设计 token（品牌色、字号/行高、间距、圆角、阴影、状态色）并通过全局样式生效；`/admin` 登录页、列表页、编辑页、首页/仪表盘视觉一致，不再依赖零散的局部组件样式。
- AC-002：侧边导航按清晰分组展示（如 内容 / 素材 / 配置 / 系统），所有集合与全局设置均有中文名称；从后台首页到文章、产品、媒体、站点设置、AI 供应商、图库供应商、用户任一功能不超过 2 次点击。
- AC-003：提供后台首页（Dashboard）基础概览与快捷入口，展示文章/产品/媒体/供应商等真实数量（或待处理项），数据来自真实接口而非静态示例。
- AC-004：文章与产品列表页支持按发布状态（草稿/已发布）筛选与关键词搜索；状态用统一徽标展示；分页与空状态有明确文案。
- AC-005：文章编辑页具备清晰的信息分区（内容 / 发布 / SEO 等）与统一操作区（保存草稿 / 发布 / 预览）；校验错误集中提示且不丢失已填内容；现有沉浸写作与草稿预览能力不回归。
- AC-006：媒体库具备统一的素材管理视图（缩略图网格/列表主视图、来源筛选、上传入口与空状态）；现有上传、图库、AI 生图与元数据编辑功能不回归。
- AC-007：AI 供应商与图库供应商页面在统一视觉下展示启用状态、默认项、密钥掩码与能力标签，保存与校验反馈一致；现有密钥加密与默认项唯一逻辑不回归。
- AC-008：后台关键页面在 1280×800 与 1440×900 桌面视口下无横向溢出、无元素遮挡，常规正文文本对比度 ≥ 4.5:1；侧边导航与主要操作可通过键盘到达。
- AC-009：产出分期开发路线图，列出后续每期功能范围、优先级与依赖，供逐一立项开发。
- AC-010：回归通过：后台登录、文章新建/保存/草稿预览、媒体上传与选择、供应商配置保存；`pnpm typecheck`、`pnpm build` 与新增后台 E2E 用例通过。

## 是否需要原型

- 结论：是
- 理由：本期为后台界面与交互整体改版，涉及导航、列表、编辑、媒体与配置页面，需先产出可点击 UI 原型确认视觉与信息架构，再拆分为开发任务。

## 待确认问题（已作为选择题写入 intake-sheet.json）

- Q-001：需求复述是否准确？（阻塞：确保理解一致）
- Q-002：本期范围与分期方式？（阻塞：决定 FEAT-003 的交付边界）
- Q-003：视觉风格方向？（阻塞：影响设计 token 与原型）
- Q-004：是否需要可点击 UI 原型？（阻塞：决定是否进入 `/proto`）
- Q-005：用户与权限是否纳入本期？（不阻塞原型，但影响方案范围）
- Q-006：验收标准是否认可？（阻塞：确认门禁）

## 用户确认结果（用户提交确认单后由 lead 填写）

- 提交时间：2026-12-29T02:50:24.036Z（确认方式：确认单页面提交）
- Q-001：准确
- Q-002：方案 A（推荐）——本期先做整体设计（UI 原型 + 设计系统规范 + 分期路线图），并完成第一期开发（统一设计 token、导航分组与 Dashboard、列表/编辑页基础改造）；媒体库与 AI 配置深度改造放入后续期
- Q-003：品牌青绿轻改（推荐）——沿用 Payload 布局结构，统一品牌青绿色、圆角卡片与状态色
- Q-004：需要，可点击 UI 原型先行（推荐）
- Q-005：仅统一用户管理页面视觉，不改权限模型（推荐）
- Q-006：认可（AC-001～AC-010）
- Q-007：（未填）
- 补充说明：无
- 结论：需求确认通过

### 范围口径（依据 Q-002 方案 A 与 Q-005）

- 本期设计覆盖整体后台（导航、列表、编辑、媒体库、AI/图库配置、用户管理页面视觉）并产出分期路线图。
- 第一期开发范围：统一设计 token、导航分组与 Dashboard、列表页与编辑页基础改造、用户管理页面视觉统一（不改权限模型）。
- 媒体库与 AI/图库配置的深度改造按 AC-006、AC-007 的完整目标放入后续期，由分期路线图拆分为独立任务/功能；本期保证其现有能力不回归并在统一视觉下呈现。
