/* ============================================================================
   FEAT-006 原型数据层
   - navalism 为真实记录（2026-12-31 经 https://aicoglab.com/api/products 核实的
     slug / tags / downloadUrl(将回填为作品链接) / publishedAt）；简介文案为示例，
     实现期以 CMS 实际 summary 为准。
   - 其余作品、文章、渠道均为「示例/占位」，界面已就近标注。
   - 不请求任何后端，不加载任何远程资源。
   ========================================================================== */
window.PROTO_DATA = {
  /* products 集合改版后的「作品」口径字段（AC-001 / AC-002） */
  works: [
    {
      id: 'w-navalism',
      name: 'navalism',
      slug: 'navalism',
      summary: '纳瓦尔思想知识静态站：围绕财富、判断力与杠杆的读书笔记体系，按主题浏览，免费、无需登录。',
      tags: ['研究学习'],
      linkUrl: 'https://navalism.aicoglab.com/',
      coverUrl: '',
      coverAlt: '',
      sortOrder: 10,
      publishedAt: '2026-12-31T02:48:42.284Z',
      status: 'published',
      pricingRef: '免费 / 无需登录',
      features: [{ text: '按主题组织的概念卡片' }, { text: '可检索的语录与笔记' }],
      screenshots: [{ url: 'https://navalism.aicoglab.com/', alt: 'navalism 首页（示意）' }],
      real: true
    },
    {
      id: 'w-inkwell',
      name: 'inkwell（示例）',
      slug: 'inkwell',
      summary: '本地优先的写作碎片箱：片段先落本地，攒够一篇再整理发布。（占位示例作品）',
      tags: ['工具', '本地优先'],
      linkUrl: 'https://example.invalid/inkwell/',
      coverUrl: '',
      coverAlt: '',
      sortOrder: 20,
      publishedAt: '2026-11-18T09:30:00.000Z',
      status: 'published',
      pricingRef: '',
      features: [],
      screenshots: [],
      real: false
    },
    {
      id: 'w-beian-check',
      name: '备案核对小工具（示例）',
      slug: 'beian-check',
      summary: '给个人站用的备案信息核对脚本与查询页，静态输出。（占位示例作品）',
      tags: ['工具'],
      linkUrl: 'https://example.invalid/beian-check/',
      coverUrl: '',
      coverAlt: '',
      sortOrder: 5,
      publishedAt: '2026-12-02T14:00:00.000Z',
      status: 'published',
      pricingRef: '',
      features: [],
      screenshots: [],
      real: false
    },
    {
      id: 'w-draft',
      name: '季度阅读地图（示例草稿）',
      slug: 'reading-map',
      summary: '正在整理的阅读地图，未发布，前台不出现。（占位示例）',
      tags: ['研究学习'],
      linkUrl: '',
      coverUrl: '',
      coverAlt: '',
      sortOrder: 30,
      publishedAt: '',
      status: 'draft',
      pricingRef: '',
      features: [],
      screenshots: [],
      real: false
    }
  ],

  /* 示例文章（真实站点有 39 个标签、数十篇文章；此处取 6 篇演示筛选与去重） */
  posts: [
    {
      slug: 'works-page-restructure',
      title: '把「作品」放回它该在的位置：一次信息架构的纠偏',
      excerpt: 'navalism 是一个知识静态站，不该被叫作软件商品。记录从集合口径到前台导航的整链路改版思路。（占位示例）',
      tags: ['建站手记', '信息架构'],
      publishedAt: '2026-12-28T08:00:00.000Z',
      real: false
    },
    {
      slug: 'astro-ssr-vs-ssg',
      title: 'Astro 里哪些页面该 SSG，哪些该 SSR',
      excerpt: '作品页走静态、首页与文章列表走实时，边界怎么划、回退快照怎么用。（占位示例）',
      tags: ['Astro', '工程实践'],
      publishedAt: '2026-12-19T08:00:00.000Z',
      real: false
    },
    {
      slug: 'local-first-notes',
      title: '本地优先的代价与回报',
      excerpt: '数据可带走意味着你要自己处理同步、备份与迁移。这半年的实践清单。（占位示例）',
      tags: ['本地优先', '工程实践'],
      publishedAt: '2026-12-05T08:00:00.000Z',
      real: false
    },
    {
      slug: 'payload-admin-iterate',
      title: 'Payload 后台改版手记：从能用好用',
      excerpt: '保存视图、状态徽标、版本历史这些「编辑器手感」的细节是怎么磨出来的。（占位示例）',
      tags: ['Payload', '设计'],
      publishedAt: '2026-11-21T08:00:00.000Z',
      real: false
    },
    {
      slug: 'ink-and-circuit',
      title: '水墨与电路：07B 主题为什么长这样',
      excerpt: '青瓷浅绿、朱砂点缀、等宽版记标签——站点视觉的三条约束线。（占位示例）',
      tags: ['设计', '信息架构'],
      publishedAt: '2026-11-08T08:00:00.000Z',
      real: false
    },
    {
      slug: 'naval-reading-log',
      title: '读纳瓦尔：把「知道」拆成能查的东西',
      excerpt: '为什么把读书笔记做成独立子站，以及 navalism 的信息组织方式。（占位示例）',
      tags: ['研究学习', '阅读'],
      publishedAt: '2026-10-27T08:00:00.000Z',
      real: false
    }
  ],

  /* SiteSettings about placement 渠道（占位示例：真实配置以后台为准） */
  channels: {
    qr: [
      {
        platform: 'wechat',
        accountName: 'AICOGLAB（示例公众号名）',
        title: '关注公众号',
        desc: '不定期发一些构建记录与读书摘记。二维码为占位示意，非真实码图。'
      }
    ],
    links: [
      { platform: 'github', label: 'GitHub（示例渠道）', href: 'https://github.com/' },
      { platform: 'mail', label: '邮件联系（示例渠道）', href: 'mailto:hello@aicoglab.invalid' }
    ]
  },

  /* 首页 ticker：真实取自 apps/web/src/pages/index.astro */
  tickerQuotes: [
    { text: '苟日新，日日新，又日新', source: '礼记·大学' },
    { text: '日就月将', source: '诗经·周颂·敬之' },
    { text: '日计不足，岁计有余', source: '庄子·庚桑楚' },
    { text: '积微成著', source: '荀子·强国' },
    { text: '山不让尘，川不辞盈', source: '张华·励志诗' },
    { text: '锲而不舍，金石可镂', source: '荀子·劝学' },
    { text: '为者常成，行者常至', source: '晏子春秋' },
    { text: '周虽旧邦，其命维新', source: '诗经·大雅·文王' },
    { text: '千里之行，始于足下', source: '老子' },
    { text: '博学之，审问之，慎思之，明辨之，笃行之', source: '礼记·中庸' },
    { text: '功崇惟志，业广惟勤', source: '尚书·周书' },
    { text: '不积跬步，无以至千里', source: '荀子·劝学' }
  ],

  /* 理念引言：真实（原首页 #about 区块，将迁至 /about） */
  aboutQuote: '科技能让你造出东西，人文精神能确保你的内核是稳定的。',

  aboutCopy: [
    '这里是 AICOGLAB 的个人站，记录作品构建、工程实践与设计思考。用技术把想法做成作品，也用文字记录构建它们的过程。',
    '本站坚持本地优先、静态优先，不追踪读者；内容由 Payload 管理，文章发布后即时可见。'
  ]
};
