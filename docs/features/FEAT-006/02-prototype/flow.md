# FEAT-006 原型 · 信息架构与页面流

> 原型入口：`prototypes/FEAT-006/index.html`（双击离线打开，hash 路由模拟多页面）。
> 真实站点为 Astro 多页；原型中的 `#/xxx` 对应线上 `/xxx`。

## 1. 改版后的信息架构

```mermaid
flowchart TB
  subgraph 前台站点
    HOME["/ 首页<br/>Hero「查看作品」+ readout WORKS + #works 作品区<br/>（原 #about 区块已移除）"]
    WORKS["/works 作品展示页<br/>已发布作品卡片：封面/名称/简介/标签/访问作品↗"]
    ABOUT["/about 独立关于页<br/>站点简介 + 理念引言 + 关注渠道"]
    BLOG["/blog 文章列表<br/>左侧按标签筛选（唯一标签入口）<br/>右侧仅 STATUS + NEWSLETTER"]
    POST["/blog/&lt;slug&gt; 文章详情<br/>（本期不改，原型仅占位）"]
    NAV["主导航（桌面+移动）<br/>首页01 · 作品02→/works · 文章03→/blog · 关于04→/about<br/>当前页高亮 aria-current"]
    FOOT["页脚<br/>SITEMAP：作品→/works 关于→/about<br/>WORKS/作品列：作品名↗外链 + 全部作品↗"]
  end
  subgraph 旧路径
    OLD1["/products"]
    OLD2["/products/&lt;slug&gt;"]
  end
  subgraph 外部
    EXT["作品子站<br/>例：https://navalism.aicoglab.com/"]
  end
  subgraph CMS 后台（示意）
    AL["作品列表<br/>新建作品 / 状态徽标 / 排序列"]
    AE["作品编辑<br/>作品信息（作品名称/slug/简介/作品链接*/排序/标签）<br/>旧字段分组保留 · 发布 · SEO"]
  end

  NAV --> HOME
  NAV --> WORKS
  NAV --> ABOUT
  NAV --> BLOG
  HOME -->|"查看作品 ↓"| WORKS
  HOME -->|"作品区卡片 访问作品 ↗"| EXT
  HOME -->|"阅读全部文章 →"| BLOG
  BLOG --> POST
  WORKS -->|"访问作品 ↗（新窗口，rel=noopener noreferrer）"| EXT
  FOOT --> WORKS
  FOOT --> ABOUT
  FOOT -->|"作品名 ↗"| EXT
  OLD1 -->|"301（原型：路由层拦截）"| WORKS
  OLD2 -->|"301（原型：路由层拦截）"| WORKS
  AL --> AE
  FOOT -->|"后台"| AL
```

## 2. 页面清单（原型路由）

| 原型路由 | 对应真实路径 | 页面 | 覆盖 AC | 关键状态 |
|---|---|---|---|---|
| `#/` | `/` | 首页（Hero、readout WORKS、`#works` 作品区、最近写下；**无** `#about` 区块） | AC-003（AC-002 卡片复用） | 正常 / 作品空态 / 加载（随工具面板） |
| `#/works` | `/works` | 作品展示页（排序升序卡片 + 访问作品外链） | AC-002、AC-003 | 正常 / 空态 / 加载骨架 |
| `#/about` | `/about` | 独立关于页（简介 + 引言 + 渠道） | AC-005、AC-003 | 渠道已配置 / 未配置（不渲染） |
| `#/blog` | `/blog` | 文章列表（左侧筛选唯一入口；右侧无标签云） | AC-006 | 正常 / 服务不可用（错误态） |
| `#/blog/<slug>` | `/blog/<slug>` | 文章详情占位视图（保证链接可达，非本期范围） | —（AC-007 回归提示） | — |
| `#/products`、`#/products/<slug>` | 旧路径 | 无独立页面：路由层拦截 → 重定向 `#/works` + 来源提示条 | AC-004 | 提示条可关闭 |
| `#/admin/works` | CMS `/admin/collections/products` | 后台作品列表（新建作品 CTA、状态徽标、排序列、保存视图/状态页签/搜索示意） | AC-001 | 正常 / 只读视角 |
| `#/admin/works/new`、`#/admin/works/edit/<id>` | 同上编辑页 | 作品编辑（作品信息 / 发布 / SEO 三 tab；旧字段 details 分组） | AC-001 | 正常 / 校验失败 / 只读禁用 |
| `#/guide` | — | 原型导读（AC 映射表、数据口径、建议路径）**非设计范围** | 全部索引导览 | — |

## 3. 导航与关键路径

1. **读者直达作品（核心路径，AC-002/AC-003）**  
   任意页导航「作品」→ `/works`（导航项高亮）→ 卡片「访问作品 ↗」新窗口打开子站；  
   或 首页 Hero「查看作品 ↓」→ `/works`；或 首页 `#works` 作品区卡片、页脚 WORKS 列「作品名 ↗」。
2. **关于（AC-003/AC-005）**  
   导航「关于」→ `/about`（高亮）；页脚 SITEMAP「关于」同达。首页不再有 `#about` 锚点区块。
3. **博客筛选（AC-006）**  
   进入 `/blog` → 左侧「按标签筛选」点标签 → 列表过滤 + 按钮高亮 + 计数行更新；右侧栏只有 STATUS 与 NEWSLETTER。
4. **旧路径（AC-004）**  
   直接访问 `#/products` 或 `#/products/navalism`（工具面板有模拟按钮）→ 地址落到 `#/works`，顶部出现重定向提示条（可关闭）。
5. **站长维护（AC-001）**  
   页脚「后台」→ 作品列表 → 新建/编辑作品 → 作品链接留空或填 `ftp://` 保存 → 错误汇总 + 字段标红 → 修正后保存/发布 → 列表与前台 `/works` 同步（内存演示）。

## 4. 组件级复用关系

- `workCard`（作品卡片）：`/works` 页与首页 `#works` 作品区共用同一渲染（AC-002 定义卡片，AC-003 要求首页卡片可到达作品）。
- 站点外壳（SiteHeader / SiteFooter / 主题切换 / toast）：所有前台视图共用，导航高亮由当前路由驱动。
- 后台外壳（admin-shell：深墨侧栏 + 顶栏面包屑）：列表与编辑共用；仅示意 Payload 结构。
