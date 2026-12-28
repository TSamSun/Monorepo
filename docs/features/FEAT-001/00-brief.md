# FEAT-001 页面元素标注与改动备注（Astro Web 功能迭代）

- 创建日期：2026-12-28
- 来源：用户原始请求

## 原始请求（尽量保留用户原话）

> 内置浏览器打开网站首页，有些细节地方，我需要标注元素并且备注改动页面

### 用户澄清与修正（2026-12-28）

- 目标形态：**立项新功能**，走 `/feature` 流程。
- 首页地址：本地 dev `http://localhost:4321`。
- 用户修正：
  > 标注结果利用内置浏览器的选中元素功能即可，我主要是想要对AstroWeb进行功能迭代，你给出的待确认问题没必要
- 解读（按用户原话）：
  - 标注方式：直接使用 OpenCode 内置浏览器的元素选中/定位能力（snapshot、evaluate 等），不新建独立的标注工具或页面功能。
  - 主要目的：对 Astro Web（`apps/web`）进行功能迭代——在内置浏览器中定位首页元素、写改动备注，据此推进 Astro Web 的改动。
  - brief 阶段不再列出待确认问题。

## 背景与已知上下文

- 仓库现状：`docs/features/` 此前不存在，FEAT-001 是第一个功能工作区。
- 前端：`apps/web`（Astro 7.5.2 + React 19 + Tailwind CSS 4），本地由 `pnpm dev`（`scripts/dev.mjs`）启动，Astro Web 地址 `http://localhost:4321`，Payload CMS 地址 `http://localhost:3000`。
- 线上域名：`https://aicoglab.com`（见 `PROGRESS.md`）；首页源文件：`apps/web/src/pages/index.astro`。
- 当前仓库无测试框架与 `pnpm test` 脚本（见 `AGENTS.md` 第 6 节），需在阶段 3 `test-strategy.md` 确定。

## 目标与约束

- 目标：在内置浏览器中打开本地首页 `http://localhost:4321`，用内置浏览器的选中元素能力定位用户关心的元素，并按元素记录改动备注，作为 Astro Web 功能迭代的输入；最终交付 Astro Web 的功能迭代改动（具体迭代点由用户在内置浏览器中指出并备注）。
- 约束：
  - 首页入口：本地 dev `http://localhost:4321`。
  - 标注复用内置浏览器能力，不自建标注 UI 或新工具。
  - 遵循仓库现有技术栈与交付流程（见 `AGENTS.md`）。

## 明确不在本期

- 未提及。

## 待确认问题

- 无（用户 2026-12-28 明确：brief 阶段提出问题没必要）。

## 对 G1 之前的说明

本文件只记录已知事实，不代替 `01-requirements/`；需求调研由 `/req` 启动 analyst 完成。
