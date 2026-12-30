/* ==========================================================================
 * FEAT-003 原型示例数据（占位）
 * 字段结构取自 apps/cms/src/collections/*（Posts / Products / Media /
 * AiProviders / StockProviders / Users / SiteSettings），内容均为示意数据，
 * 不代表生产环境真实数据。实现期数据来自 payload.find / 自定义统计端点。
 * ========================================================================== */
window.PROTO = window.PROTO || {};

PROTO.meta = {
  site: 'aicoglab.com',
  user: { email: 'admin@aicoglab.com', initials: 'AT' },
  demoAccount: { email: 'admin@aicoglab.com', password: 'demo12345' },
};

/* 文章：_status draft|published；localized 字段简化为字符串 */
PROTO.posts = [
  { id: 12, title: '用 AI 把长文自动拆成系列文章的实践', slug: 'ai-series-splitter', _status: 'published', excerpt: '把一篇 8000 字的长文拆成 4 篇系列文章的完整流程与提示词模板。', publishedAt: '2026-12-21', updatedAt: '2026-12-26 14:20', format: 'markdown', tags: ['AI 写作', '工作流'] },
  { id: 11, title: 'Payload CMS 后台主题定制要点（即将发布）', slug: 'payload-admin-theme', _status: 'draft', excerpt: '', publishedAt: '', updatedAt: '2026-12-27 09:41', format: 'lexical', tags: ['CMS'] },
  { id: 10, title: '从 0 写一个 Markdown 沉浸编辑器', slug: 'markdown-immersive-editor', _status: 'published', excerpt: '工具栏、快捷键、自动保存与预览令牌的设计取舍。', publishedAt: '2026-12-15', updatedAt: '2026-12-15 22:03', format: 'markdown', tags: ['编辑器', '前端'] },
  { id: 9, title: '图库供应商接入对比：Pexels / Unsplash / Pixabay', slug: 'stock-provider-compare', _status: 'published', excerpt: '三家免费图库在配额、检索质量与许可协议上的差异。', publishedAt: '2026-12-10', updatedAt: '2026-12-12 18:30', format: 'lexical', tags: ['素材', 'API'] },
  { id: 8, title: 'AI 生图提示词：技术封面图的风格控制', slug: 'ai-cover-prompts', _status: 'draft', excerpt: 'gpt-image-1 与本地 ComfyUI 出图对比（草稿）。', publishedAt: '', updatedAt: '2026-12-25 11:02', format: 'markdown', tags: ['AI 生图'] },
  { id: 7, title: 'PostgreSQL 在 VPS 上的备份与恢复演练', slug: 'postgres-backup-drill', _status: 'published', excerpt: 'pg_dump + 对象存储异地留存的最小可行方案。', publishedAt: '2026-11-28', updatedAt: '2026-11-28 20:15', format: 'markdown', tags: ['运维', '数据库'] },
  { id: 6, title: 'Astro 内容集合与 CMS 双数据源的取舍', slug: 'astro-content-collections', _status: 'published', excerpt: '', publishedAt: '2026-11-20', updatedAt: '2026-11-22 10:08', format: 'lexical', tags: ['Astro'] },
  { id: 5, title: '写给独立开发者的 SEO 清单', slug: 'seo-checklist-indie', _status: 'published', excerpt: '发布前逐项自查：标题、描述、结构化数据与图片 alt。', publishedAt: '2026-11-12', updatedAt: '2026-11-12 08:55', format: 'markdown', tags: ['SEO'] },
  { id: 4, title: '用 Ollama 在本地跑 deepseek-r1 做摘要', slug: 'local-ollama-summary', _status: 'published', excerpt: '8GB 显存下的量化模型选型与并发设置。', publishedAt: '2026-10-30', updatedAt: '2026-11-01 16:44', format: 'markdown', tags: ['本地模型'] },
  { id: 3, title: 'Napkin AI：把文字一键变示意图', slug: 'napkin-ai-figures', _status: 'draft', excerpt: '', publishedAt: '', updatedAt: '2026-12-24 21:37', format: 'lexical', tags: ['配图', '工具'] },
  { id: 2, title: '站点设置的数据建模：社交渠道为何用数组', slug: 'social-channels-model', _status: 'published', excerpt: '可增删、可排序、可配置展示位置的轻量方案。', publishedAt: '2026-10-18', updatedAt: '2026-10-18 09:12', format: 'markdown', tags: ['建模'] },
  { id: 1, title: '欢迎来到 AICOGLAB 博客（示例占位）', slug: 'hello-aicoglab', _status: 'published', excerpt: '第一篇占位文章，用于列表分页与空态演示。', publishedAt: '2026-10-01', updatedAt: '2026-10-01 12:00', format: 'markdown', tags: ['公告'] },
];

/* 产品 */
PROTO.products = [
  { id: 4, name: 'AI 图文工坊', slug: 'ai-figure-studio', _status: 'published', summary: '从草稿到带图长文的一站式工具。', features: 6, downloadUrl: 'https://dl.example.com/figure-studio-1.4.2.zip', publishedAt: '2026-11-05', updatedAt: '2026-12-19 10:11' },
  { id: 3, name: 'PromptVault 提示词库', slug: 'promptvault', _status: 'published', summary: '本地优先的提示词管理与版本对比。', features: 4, downloadUrl: '', publishedAt: '2026-10-22', updatedAt: '2026-12-01 15:40' },
  { id: 2, name: 'SiteWatch 站点监控', slug: 'sitewatch', _status: 'draft', summary: '最小化的可用性 + SSL 到期提醒。', features: 3, downloadUrl: '', publishedAt: '', updatedAt: '2026-12-23 19:02' },
  { id: 1, name: 'MarkNote 写作面板', slug: 'marknote', _status: 'published', summary: 'Markdown 快速笔记与发布助手。', features: 5, downloadUrl: 'https://dl.example.com/marknote-0.9.1.zip', publishedAt: '2026-09-30', updatedAt: '2026-11-11 08:21' },
];

/* 媒体素材：source 与 Media.ts 选项一致；thumb 为 CSS 渐变（离线占位，不引用远程图片） */
PROTO.media = [
  { id: 21, filename: 'a3f9c2e17b8d4f6a.png', originalName: 'figure-pipeline.png', alt: '内容生产流水线示意图', source: 'ai', credit: 'AI 生成 · gpt-image-1', w: 1536, h: 1024, size: '862 KB', updatedAt: '2026-12-26', thumb: 'linear-gradient(135deg,#0f766e,#5eead4)' },
  { id: 20, filename: 'b81d0c9e2f5a7c34.jpg', originalName: 'dev-desk.jpg', alt: '', source: 'pexels', credit: 'Photo by K. on Pexels', w: 1920, h: 1280, size: '412 KB', updatedAt: '2026-12-20', thumb: 'linear-gradient(135deg,#155e75,#67e8f9)' },
  { id: 19, filename: 'c72e5a10b9d3f841.jpg', originalName: 'forest-fog.jpg', alt: '雾中森林', source: 'unsplash', credit: 'Photo by A. on Unsplash', w: 2400, h: 1600, size: '1.2 MB', updatedAt: '2026-12-18', thumb: 'linear-gradient(135deg,#14532d,#86efac)' },
  { id: 18, filename: 'd94f3b2c8e10a57.png', originalName: 'cms-diagram.png', alt: 'CMS 架构图', source: 'upload', credit: '自制图', w: 1200, h: 900, size: '188 KB', updatedAt: '2026-12-15', thumb: 'linear-gradient(135deg,#334155,#94a3b8)' },
  { id: 17, filename: 'e05a8d4f26b91c3.png', originalName: 'napkin-flow.png', alt: '', source: 'ai', credit: 'Napkin AI 配图', w: 1024, h: 1024, size: '96 KB', updatedAt: '2026-12-12', thumb: 'linear-gradient(135deg,#7c2d12,#fdba74)' },
  { id: 16, filename: 'f16b9e5a37c02d4.jpg', originalName: 'server-rack.jpg', alt: '机柜与布线', source: 'pixabay', credit: 'pixabay user 8821', w: 1800, h: 1200, size: '534 KB', updatedAt: '2026-12-08', thumb: 'linear-gradient(135deg,#312e81,#a5b4fc)' },
  { id: 15, filename: 'a27c0f6b48d13e5.png', originalName: 'seo-checklist.png', alt: 'SEO 自查清单截图', source: 'upload', credit: '自制图', w: 1080, h: 720, size: '220 KB', updatedAt: '2026-12-02', thumb: 'linear-gradient(135deg,#0d9488,#bbf7d0)' },
  { id: 14, filename: 'b38d1a7c59e24f6.jpg', originalName: 'desk-plant.jpg', alt: '', source: 'pexels', credit: 'Photo by M. on Pexels', w: 1600, h: 1067, size: '380 KB', updatedAt: '2026-11-27', thumb: 'linear-gradient(135deg,#3f6212,#bef264)' },
  { id: 13, filename: 'c49e2b8d60f35a7.svg', originalName: 'logo-old.svg', alt: '旧版 Logo（历史素材）', source: 'svg', credit: '历史上传', w: 512, h: 512, size: '9 KB', updatedAt: '2026-09-14', thumb: 'linear-gradient(135deg,#4c1d95,#c4b5fd)' },
];

/* AI 供应商：type/capabilities/默认项 与 AiProviders.ts 一致；key 展示后 4 位掩码 */
PROTO.aiProviders = [
  { id: 1, name: '本地 Ollama', type: 'openai-compatible', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:14b', capabilities: ['text', 'figure'], enabled: true, defaultText: false, defaultFigure: false, defaultImage: false, keyLast4: '', sortOrder: 5 },
  { id: 2, name: 'DeepSeek', type: 'openai-compatible', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', capabilities: ['text', 'figure'], enabled: true, defaultText: true, defaultFigure: false, defaultImage: false, keyLast4: 'v3k9', sortOrder: 1 },
  { id: 3, name: '通义千问', type: 'openai-compatible', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', capabilities: ['text'], enabled: true, defaultText: false, defaultFigure: false, defaultImage: false, keyLast4: '8f2d', sortOrder: 2 },
  { id: 4, name: 'OpenAI 生图', type: 'openai-images', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', capabilities: ['image'], enabled: true, defaultText: false, defaultFigure: false, defaultImage: true, keyLast4: 'd1c7', sortOrder: 3 },
  { id: 5, name: 'Napkin AI', type: 'napkin', baseUrl: 'https://api.napkin.ai', model: 'napkin-v1', capabilities: ['figure'], enabled: false, defaultText: false, defaultFigure: false, defaultImage: false, keyLast4: 'q4x2', sortOrder: 4 },
];

PROTO.stockProviders = [
  { id: 1, provider: 'pexels', name: 'Pexels', enabled: true, isDefault: true, keyLast4: '5t7h', sortOrder: 1 },
  { id: 2, provider: 'unsplash', name: 'Unsplash', enabled: true, isDefault: false, keyLast4: 'm0p4', sortOrder: 2 },
  { id: 3, provider: 'pixabay', name: 'Pixabay', enabled: false, isDefault: false, keyLast4: '', sortOrder: 3 },
];

/* 用户：Users.ts 仅邮箱 + 密码（auth），原型不得出现角色/权限字段（Q-005 口径） */
PROTO.users = [
  { id: 1, email: 'admin@aicoglab.com', createdAt: '2026-09-01', updatedAt: '2026-12-26' },
  { id: 2, email: 'editor@aicoglab.com', createdAt: '2026-10-12', updatedAt: '2026-12-19' },
];

/* 站点设置 · 社交渠道：与 SiteSettings.ts 字段一致 */
PROTO.channels = [
  { id: 'c1', platform: 'wechat', enabled: true, sortOrder: 1, label: '公众号', accountName: 'AICOGLAB', handle: 'aicoglab', url: '', qrCodeUrl: '/assets/social/wechat-qrcode.jpg', placements: ['footer', 'article'] },
  { id: 'c2', platform: 'bilibili', enabled: true, sortOrder: 2, label: '哔哩哔哩', accountName: '', handle: '@AICOGLAB', url: 'https://space.bilibili.com/example', qrCodeUrl: '', placements: ['footer'] },
  { id: 'c3', platform: 'github', enabled: true, sortOrder: 3, label: 'GitHub', accountName: '', handle: 'TSamSun', url: 'https://github.com/TSamSun', qrCodeUrl: '', placements: ['footer', 'about'] },
  { id: 'c4', platform: 'xiaohongshu', enabled: false, sortOrder: 4, label: '小红书', accountName: '', handle: '', url: '', qrCodeUrl: '', placements: [] },
];

PROTO.mediaSourceLabels = {
  upload: '本地上传', pexels: 'Pexels 图库', unsplash: 'Unsplash 图库',
  pixabay: 'Pixabay 图库', ai: 'AI 生图', svg: 'SVG（历史）',
};
