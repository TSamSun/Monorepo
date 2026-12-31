# AICOGLAB 个人站 项目进度

> 在线看板：[monorepo-progress.vercel.app](https://monorepo-progress.vercel.app/)
> 数据最后更新：**2026-12-29T11:10:00+08:00**
> 线上地址：<https://aicoglab.com>
> 交互看板：[progress/index.html](./progress/index.html)（下载后打开）

## 总览

| 指标 | 数值 |
| --- | --- |
| 总条目 | 54 |
| 已完成 | 35（完成率 64.8%） |
| 进行中 | 1 |
| 待办 | 18 |
| 阻塞 | 0 |
| 风险 | 10 |
| 决策总数 | 11 |
| 待决策 | 4（已选型 7） |
| 下一步 | 12 |

## 状态分布

```mermaid
pie showData
    title 工作项状态分布
    "已完成" : 35
    "进行中" : 1
    "待办" : 18
    "阻塞" : 0
```

## 里程碑

| 里程碑 | 状态 | 日期 | 完成/总数 | 摘要 |
| --- | --- | --- | --- | --- |
| M1 Monorepo 骨架与上线链路 | 已完成 | 2026-12-17 | 5/5 | Astro + Payload 3 + PostgreSQL Monorepo 本地跑通；Docker Compose、Nginx、GitHub Actions、域名 HTTPS 全部上线。 |
| M2 内容模型、SSR 文章页与草稿预览 | 已完成 | 2026-12-17 | 8/8 | Posts/Products 模型、Lexical/Markdown 双格式、SSR 文章列表与详情、草稿预览、视觉/品牌/字体/社交渠道/产品页下载字段已交付。 |
| M3 编辑器、媒体、AI 与前端体验 | 进行中 | 2026-12-21 | 20/29 | 已交付媒体库/COS、沉浸写作与 Typora 风格 Markdown/Lexical 编辑器、AI 元数据/配图、多厂商 AI 与图库配置、Markdown 导入、灯箱/暗色模式、图片编辑修复；测试文章已清理并上线 5 篇真实文章；搜索、多语言 UI、表单后端尚未开始。 |
| M4 会员与 License | 待办 | — | 0/3 | 会员账号级内容权益、License 服务端签发与一码一设备激活/校验尚未开始，仓库无相关数据模型或接口。 |
| M5 支付适配层与三渠道 | 待办 | — | 0/4 | 统一 PaymentAdapter、订单幂等与第三方流水号唯一索引、Stripe/微信支付/支付宝及产品购买/下载鉴权尚未开始。 |
| M6 运维补齐：备份、恢复演练与监控 | 进行中 | 2026-12-17 | 0/2 | CI/CD、HTTPS、证书自动续期已上线；定时备份、恢复/迁移演练、监控告警尚未落地。 |
| M7 多产品子站（方案 B） | 待办 | — | 2/3 | 方案已完成但未实施：单 Astro 应用按 Host 渲染产品子域名，泛解析 + 泛域名证书，新增 product-docs/releases 等；当前仓库未找到方案文档。 |

## 当前阶段

当前阶段：**M3 编辑器、媒体、AI 与前端体验**（进行中 1 项）

## 现在最该做

1. **建立定时备份、恢复演练与迁移演练基线** — 当前无自动化备份证据，数据库与 COS 媒体误删风险高；在增加真实内容/会员前先补齐数据安全底线。（负责人：林栈）

## 工作项

### 进行中（1）

| ID | 工作项 | 状态 | 优先级 | 里程碑 | 负责人 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M3-02 | 图库供应商 Unsplash / Pixabay / Pexels 接入 | 进行中 | P1 | M3 | 林栈 | `commit 6d65e7f`<br>`commit aae4ca7` |

### 待办（18）

| ID | 工作项 | 状态 | 优先级 | 里程碑 | 负责人 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M3-14 | 全文搜索（Meilisearch） | 待办 | P1 | M3 | 林栈 | apps/web/public/assets/site.js 搜索弹窗占位（输入框禁用）<br><https://aicoglab.com/search> 返回 404 |
| M3-15 | 多语言 UI 与路由 | 待办 | P1 | M3 | 林栈 | apps/cms/src/collections/Posts.ts 已配置 localization zh/en<br>apps/web 前台当前仅中文，无语言切换与多语言路由 |
| M3-16 | 表单 / 订阅后端 | 待办 | P2 | M3 | 林栈 | apps/web/src/pages/index.astro 订阅按钮 disabled，显示“订阅功能即将开放，当前不收集邮箱”<br>apps/web/src/pages/blog/index.astro 同样为占位 |
| M3-17 | 真实 AI 生图供应商配置与接入 | 待办 | P1 | M3 | 林栈 | apps/cms/src/collections/AiProviders.ts 支持 openai-images 类型<br>生产 ai_providers 无 image 能力供应商（DeepSeek 文本/figure、Napkin figure） |
| M3-18 | Pexels API Key 配置与验证 | 待办 | P1 | M3 | 林栈 | 生产 stock_providers：pexels enabled=true，api_key_last4 为空<br>生产 .env 无 PEXELS Key |
| M3-19 | Napkin 免费版水印/额度评估与供应商策略 | 待办 | P1 | M3 | 苏原 | 生产 ai_providers：Napkin AI enabled，Key 末四位 d451<br>历史验证记录关注免费版水印/额度；具体额度与水印策略未核验 |
| M3-21 | SEO 进阶：sitemap、robots 与结构化数据 | 待办 | P2 | M3 | 林栈 | <https://aicoglab.com/sitemap.xml> 返回 404<br><https://aicoglab.com/robots.txt> 返回 404 |
| M3-22 | 社交渠道扩展（B站/小红书等） | 待办 | P2 | M3 | 苏原 | 生产 site_settings_social_channels 仅 wechat 启用<br>SiteSettings.ts 已支持多渠道配置结构 |
| M4-01 | 会员体系（账号级内容权益） | 待办 | P2 | M4 | 林栈 | 基线文档会员与 License 章节<br>仓库无 members/entitlements 相关集合或接口 |
| M4-02 | License 买断与设备激活 | 待办 | P2 | M4 | 林栈 | 基线文档 License 一码一设备<br>仓库无 license 签发/激活/校验代码 |
| M4-03 | 订单/权益数据模型与第三方流水号唯一索引 | 待办 | P2 | M4 | 林栈 | 基线文档订单与流水号唯一约束<br>仓库无 orders/licenses/members 集合 |
| M5-01 | PaymentAdapter 统一接口与回调幂等 | 待办 | P2 | M5 | 林栈 | 基线文档支付适配层设计<br>仓库无 PaymentAdapter 实现 |
| M5-02 | Stripe 适配器（测试模式优先） | 待办 | P2 | M5 | 林栈 | 基线文档 Stripe 渠道<br>仓库无 Stripe 依赖/端点 |
| M5-03 | 微信支付与支付宝适配器 | 待办 | P2 | M5 | 林栈 | 基线文档微信支付/支付宝渠道<br>仓库无相关适配器 |
| M5-04 | 产品定价、购买与下载鉴权 | 待办 | P2 | M5 | 苏原 | Products 已有 downloadUrl/downloadLabel 字段<br>生产 products=0，/products/ 显示“产品即将上线” |
| M6-01 | 定时备份、恢复演练与迁移演练 | 待办 | P0 | M6 | 林栈 | deploy/README.md 仅含手工 pg_dump 示例<br>仓库未发现自动备份脚本或备份容器 |
| M6-02 | 监控告警与日志巡检 | 待办 | P1 | M6 | 林栈 | 线上 /healthz 与 /api/health 返回 200<br>仓库未见 uptime/告警配置或监控代码 |
| M7-01 | 多产品子站方案 B（单 Astro Host 渲染 + 泛解析/泛域名证书） | 待办 | P2 | M7 | 云舟 | 用户提供的既定结论：方案 B 已完成但未实施（单 Astro 应用按 Host 渲染，泛解析 + 泛域名证书，新增 product-docs/releases 等）<br>仓库检索未找到多产品子站方案文档（本次 grep 泛解析/泛域名/product-docs/方案 B 无匹配） |

### 已完成（35）

<details>
<summary>展开查看已完成工作项（35 条）</summary>

| ID | 工作项 | 状态 | 优先级 | 里程碑 | 负责人 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| M1-01 | Monorepo 骨架与本地开发脚本 | 已完成 | P0 | M1 | 林栈 | `commit 0423226`<br>README.md |
| M1-02 | Docker Compose 与 Nginx 反向代理 | 已完成 | P0 | M1 | 林栈 | `commit 180ae51`<br>deploy/docker-compose.yml |
| M1-03 | GitHub Actions CI 与服务器本地构建部署 | 已完成 | P0 | M1 | 林栈 | `commit b3cdbe0`<br>`commit abc3b4f` |
| M1-04 | 域名解析、HTTPS 与证书自动续期 | 已完成 | P0 | M1 | 林栈 | `commit 33d50a9`<br>`commit 7fa933e` |
| M1-05 | 部署文档、健康检查与回归脚本 | 已完成 | P1 | M1 | 林栈 | `commit 4b029f8`<br>`commit 457cd76` |
| M2-01 | Posts / Products 内容模型与多语言字段预留 | 已完成 | P0 | M2 | 林栈 | `commit 64a3fee`<br>apps/cms/src/collections/Posts.ts |
| M2-02 | 文章列表/详情 SSR 与发布秒级可见 | 已完成 | P0 | M2 | 林栈 | `commit 64a3fee`<br>`commit 2769f29` |
| M2-03 | 草稿预览 Token 与 noindex | 已完成 | P0 | M2 | 林栈 | `commit 64a3fee`<br>README.md 草稿预览章节 |
| M2-04 | Markdown / Lexical 双格式正文与安全渲染 | 已完成 | P0 | M2 | 林栈 | `commit 99f4105`<br>`commit 1349d9d` |
| M2-05 | 07B 视觉体系、品牌 AICOGLAB 与自托管字体 | 已完成 | P1 | M2 | 苏原 | `commit b012076`<br>`commit 81195e5` |
| M2-06 | 社交渠道配置与公众号二维码展示 | 已完成 | P2 | M2 | 苏原 | `commit 8e8c891`<br>apps/cms/src/globals/SiteSettings.ts |
| M2-07 | SEO / OG 基础元信息 | 已完成 | P1 | M2 | 林栈 | apps/web/src/layouts/BaseLayout.astro<br>apps/web/public/assets/og-default.png |
| M2-08 | 产品介绍页与下载字段 | 已完成 | P1 | M2 | 林栈 | `commit b012076`<br>apps/web/src/pages/products/index.astro |
| M3-01 | 媒体库与腾讯 COS 对象存储 | 已完成 | P0 | M3 | 林栈 | `commit 6d65e7f`<br>`commit 3adae41` |
| M3-03 | 沉浸写作全屏编辑器 | 已完成 | P0 | M3 | 林栈 | `commit 11eaa4d`<br>`commit 4ea4f1b` |
| M3-04 | Typora 风格 Markdown 编辑器 | 已完成 | P0 | M3 | 林栈 | `commit 463ee53`<br>apps/cms/src/components/ImmersiveMarkdownEditor.tsx |
| M3-05 | Lexical 紧凑工具栏与媒体选择按钮 | 已完成 | P1 | M3 | 林栈 | `commit 7c21420`<br>apps/cms/src/components/MediaPickerFeatureClient.tsx |
| M3-06 | 媒体库元数据编辑与已插入图片二次编辑/换图 | 已完成 | P0 | M3 | 林栈 | `commit c9d0583`<br>`commit c9e8e8b` |
| M3-07 | AI 文本元数据生成 | 已完成 | P1 | M3 | 林栈 | `commit 11eaa4d`<br>`commit 9564860` |
| M3-08 | AI 配图：DeepSeek SVG→PNG 与 Napkin | 已完成 | P1 | M3 | 林栈 | `commit 3596f28`<br>`commit 4ea4f1b` |
| M3-09 | 多厂商 AI 供应商配置与密钥加密 | 已完成 | P1 | M3 | 林栈 | `commit f580739`<br>`commit ad49170` |
| M3-10 | Markdown 文件/文件夹/ZIP 导入 | 已完成 | P1 | M3 | 林栈 | `commit 0b3959e`<br>`commit e6fb7e1` |
| M3-11 | 文章图片灯箱与图集交互 | 已完成 | P1 | M3 | 林栈 | `commit 7c6831f`<br>`commit 7e60e5e` |
| M3-12 | 暗色模式 | 已完成 | P2 | M3 | 林栈 | `commit 4ea4f1b`<br>apps/web/src/styles/ |
| M3-13 | 安全加固（一期） | 已完成 | P1 | M3 | 林栈 | `commit 33d50a9`<br>`commit f580739` |
| M3-20 | 测试文章清理与首发内容运营 | 已完成 | P1 | M3 | 苏原 | 用户确认（2026-12-28）：已删除 4 篇排版/SVG 测试文章，上周更新发布 4–5 篇文章<br><https://aicoglab.com/blog> ：共 5 篇已发布（2026.12.23–2026.12.26），列表中已无『排版测试一/二/三』『测试 SVG 图』 |
| M3-23 | GitHub 分支保护与发布审批策略 | 已完成 | P1 | M3 | 云舟 | 用户决定（2026-12-28）：个人开发者，暂时不需要分支保护<br>gh repo view: TSamSun/Monorepo isPrivate=true |
| M3-24 | 站点文案与页脚合规更新（国学 ticker / ICP 备案 / 清理旧标签） | 已完成 | P1 | M3 | 林栈 | apps/web/src/pages/index.astro<br>apps/web/src/components/SiteHeader.astro |
| M3-25 | 编辑器粘贴图片与段间距 | 已完成 | P0 | M3 | 林栈 | `commit 92f3a6a20eeab856adbea84214bff14f93877d35`<br><https://aicoglab.com> |
| M3-26 | 首页与博客文章列表一致性 | 已完成 | P0 | M3 | 林栈 | `commit 551b96b21521b2141cb55195dcbc4aaa43dc7b8f`<br><https://aicoglab.com> |
| M3-27 | 首页国学名句 ticker 在减少动态效果下不滚动修复 | 已完成 | P1 | M3 | 林栈 | `commit bcf3b6c`<br>`commit a1dc463` |
| M3-28 | 后台管理界面整体改版（FEAT-003 第一期 + 验收反馈修复） | 已完成 | P1 | M3 | 林栈 | docs/features/FEAT-003/00-intake/intake-sheet.md<br>docs/features/FEAT-003/03-design/plan.md |
| M7-02 | 进度看板 Vercel 在线部署与项目说明接入 | 已完成 | P1 | M7 | 林栈 | <https://monorepo-progress.vercel.app/><br>`commit 65adc78e8cb3e0262110112d89f8de19395201ae` |
| M7-03 | 页脚备案信息补齐 | 已完成 | P1 | M7 | 林栈 | `commit 20db93a63a1c13577aed9245e9e7aa079eb3a778`<br><https://aicoglab.com/> |
| M3-29 | 主站展示改版：作品展示页 / 独立关于页 / 博客标签去重（FEAT-006） | 已完成 | P1 | M3 | 林栈 | docs/features/FEAT-006/00-intake/intake-sheet.md<br>docs/features/FEAT-006/03-design/plan.md |

</details>

## 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Napkin 免费版水印/额度 | AI 配图可能带水印或额度耗尽，影响文章视觉与内容生产连续性。 | 实测当前账号配额与输出水印；评估升级或替代供应商；保留 DeepSeek SVG→PNG 回退。 |
| 服务器出海网络 | 跨境访问 GitHub/npm/Docker 或部分 AI 接口慢/失败，影响构建与 AI 生成。 | 保持服务器本地构建与 npmmirror 镜像；部署失败重试与超时管理；监控部署时长。 |
| HTTPS 证书续期 | 证书过期将导致站点 HTTPS 不可用。 | 增加证书到期监控；定期 certbot renew --dry-run；确认 80 端口 ACME 路径与 DNS。 |
| COS 权限与公网暴露 | 媒体桶公网可读、权限/密钥配置不当可能导致滥用、泄露或流量成本。 | 审计 CAM 子账号最小权限与桶策略；按需启用防盗链/签名 URL；限制上传类型与大小。 |
| 产品内容为空 | 产品页仅有空状态，无法验证产品展示、下载与未来购买链路。 | 确定首批产品与文案/截图/下载地址，先填充内容再推进购买与 License。 |
| 真实 AI 生图与 Pexels 未配齐 | MediaPicker 图库与生图入口体验不完整，内容生产仍依赖人工找图。 | 配置 Pexels Key；选定真实 image 能力供应商并验证成本、额度与国内可达性。 |
| 备份与监控缺失 | 数据库/媒体误删或故障时恢复困难，故障与证书问题发现滞后。 | 落地定时备份到 COS/异地并演练恢复；接入 uptime/错误日志/证书/备份任务告警。 |
| 安全头与访问控制不完整 | 缺少 CSP/X-Frame-Options/限流/2FA，后台 /admin 公网可达，存在点击劫持、XSS 与爆破风险。 | 先加基础安全响应头（CSP report-only）与登录限流；评估 2FA 与管理入口来源限制。 |
| 定价/会员档位/语言/支付渠道未决策 | M4/M5 无法进入设计与开发，多语言范围不清。 | 召开产品决策会，输出会员档位、License 定价、首发语言、支付渠道优先级并写入文档。 |
| 多产品子站方案 B 未入库/未实施 | 后续产品子域名、文档与发布流程可能与当前单站结构冲突。 | 先补方案/ADR 文档，明确泛解析、泛域名证书、Host 渲染与 product-docs/releases 边界后再排期。 |

## 决策

### 待决策（未选型）（4）

| 决策 | 为什么 | 选项 |
| --- | --- | --- |
| 待决策：支付统一使用 PaymentAdapter，是否先落 Stripe 测试模式 | 统一接口可隔离三渠道差异并保证回调幂等；Stripe 测试模式可先验证完整订单闭环。 | PaymentAdapter + Stripe 先测试（建议）；先做国内微信/支付宝；三渠道并行 |
| 待决策：多产品子站采用方案 B（单 Astro 按 Host 渲染） | 避免复制多套应用，复用同一技术栈；需要泛解析与泛域名证书配合。 | 方案 B 单应用按 Host 渲染（既定方案，未实施）；每个产品独立应用/仓库；主站下路径式产品页 |
| 待决策：全文搜索采用 Meilisearch | 适合中文全文检索与独立索引，权限过滤可控；当前仅搜索弹窗占位。 | Meilisearch（规划）；PostgreSQL 全文检索/pg_trgm；外部搜索 SaaS |
| 待决策：Napkin 免费版/付费版或替代 AI 配图供应商 | 免费版可能存在水印/额度限制，影响内容生产；DeepSeek SVG→PNG 可作回退。 | 继续 Napkin 免费版；升级 Napkin 付费；切换其他 AI 配图供应商（保留 DeepSeek SVG 回退） |

### 已选型（7）

| 决策 | 为什么 | 选项 |
| --- | --- | --- |
| 采用 Astro + React Islands + Tailwind，文章页 SSR | 保持轻量、SEO 友好，同时支持会员/支付等动态路径；文章页不能改为构建时生成。 | Astro + React Islands + Tailwind（已选）；纯静态站点生成；全量 SPA/Next 前端 |
| 采用 Payload 3 + PostgreSQL，正文支持 Markdown 与 Lexical 双格式 | 内容模型与后台可控，Lexical 适合结构化编辑，Markdown 便于导入/迁移与纯文本维护。 | Payload 3 + PostgreSQL + 双格式（已选）；纯 Markdown CMS；第三方 SaaS CMS |
| 媒体统一存腾讯 COS，不落本地磁盘 | 部署容器无状态、便于迁移与 CDN，避免本地磁盘丢失与扩容问题。 | 腾讯 COS（已选）；服务器本地磁盘；其他对象存储 |
| GitHub Actions 触发、服务器本地构建 Docker 镜像 | 规避跨境镜像传输瓶颈，部署更快更可控。 | 服务器本地构建（已选）；runner 构建并推 GHCR；手工 SSH 部署 |
| AI 供应商配置入库并加密，统一多厂商路由 | 可在后台切换厂商/测试连接而无需改代码或重新部署，默认项互斥避免误用。 | 数据库配置 + AES-256-GCM 加密（已选）；仅环境变量；每家供应商写死代码 |
| 图片编辑与换图使用单层弹窗 + 焦点陷阱 | 避免两个全屏弹窗叠加遮挡，保证 Esc/X/焦点归还与移动端可用性。 | 单层切换（已选）；弹窗叠加并 inert 下层；页面内联编辑 |
| 暂不启用 GitHub 分支保护 | 个人开发者单人交付，暂时不需要分支保护；保留 main 推送人工门禁与 workflow_dispatch git_ref 回滚。 | 暂不启用分支保护（已选，2026-12-28 用户决定）；启用分支保护/rulesets |

## 下一步

### P0（1）

| 事项 | 为什么 | 负责人 |
| --- | --- | --- |
| 建立定时备份、恢复演练与迁移演练基线 | 当前无自动化备份证据，数据库与 COS 媒体误删风险高；在增加真实内容/会员前先补齐数据安全底线。 | 林栈 |

### P1（7）

| 事项 | 为什么 | 负责人 |
| --- | --- | --- |
| GitHub Actions 计费恢复后复核 FEAT-006 的 CI 与生产部署 | FEAT-006 已验收通过，但推送期 CI/部署 run 受 GitHub 计费/额度阻塞未执行；恢复后需复核 verify/compose 校验与 admin-e2e，并按 06-acceptance/uat-checklist.md UAT-003/006/015 完成线上 /works、/about、/products* 301 与迁移回填验证。 | 林栈 |
| 补齐供应商：Pexels Key、真实 AI 生图供应商、Napkin 配额/水印评估 | 内容生产依赖图库与配图；当前 Pexels 无 Key、无 image 能力 AI 供应商，Napkin 额度与水印未确认。 | 林栈 |
| 完成全文搜索 MVP（Meilisearch）并替换搜索占位弹窗 | 搜索入口已存在但不可用，/search 404；索引与中文检索是基线核心能力。 | 林栈 |
| 确定多语言范围并落地 zh/en MVP | CMS 字段已预留 zh/en，但前台仅中文；越晚决策越影响路由与 SEO 结构。 | 云舟 |
| 实现表单/订阅后端 MVP | 首页与博客侧栏订阅按钮均为禁用占位，需要收集邮箱、反垃圾与后台查看。 | 林栈 |
| 上线监控告警与证书/备份/COS 巡检 | 当前仅有健康检查接口，缺少故障发现与证书到期告警，运维保障不足。 | 团队助理 |
| 安全二期：基础安全响应头、登录限流与 2FA 评估 | 线上目前仅 HSTS，缺少 CSP/X-Frame-Options/限流/2FA，后台公网可达。 | 林栈 |

### P2（4）

| 事项 | 为什么 | 负责人 |
| --- | --- | --- |
| 召开会员/License/支付产品决策会并产出 PRD 与数据模型 | M4/M5 尚未开始，定价、会员档位、License 规则与支付渠道优先级未决策会阻塞后续实现。 | 云舟 |
| 实现产品定价、购买与下载鉴权最小闭环 | 产品页与下载字段已有但 products=0，且无购买/权益/下载鉴权；需在产品内容明确后推进。 | 苏原 |
| 将多产品子站方案 B 文档化并评估构建/部署影响 | 方案已完成但未实施且仓库无文档；泛解析/泛域名证书与 Host 渲染需要先形成 ADR 再排期。 | 云舟 |
| 补齐 sitemap/robots/结构化数据与社交渠道扩展 | SEO 进阶与 B站/小红书等渠道可提升收录与分发，当前 sitemap/robots 404、仅公众号配置。 | 林栈 |

## 维护说明

- 唯一数据源：`progress/progress-data.json`（状态取值：`done` / `in_progress` / `todo` / `blocked`）。
- 修改 JSON 后运行 `pnpm progress:generate`，并提交 `progress/progress-data.json`、`PROGRESS.md`、`progress/index.html`。
- 校验生成物是否最新：`pnpm progress:check`。
- 不要手改 `PROGRESS.md` 与 `progress/index.html` 中的生成内容；交互看板的数据块由脚本替换。
- 在线看板地址配置在 `progress/dashboard.config.json` 的 `boardUrl`；Vercel 已接入 `progress/` 目录，推送后自动部署。
- GitHub Action（`.github/workflows/progress.yml`）每天 09:00（北京时间，UTC 01:00）和数据变更时自动刷新；有差异时由 `github-actions[bot]` 提交 `chore(progress): refresh dashboard [skip ci]`，无差异直接成功；部署流水线忽略进度相关路径。
