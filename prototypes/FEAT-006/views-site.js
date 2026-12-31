/* ============================================================================
   FEAT-006 原型 · 前台视图（首页 / works / about / blog / 文章占位 / 导读）
   ========================================================================== */
(function () {
  'use strict';

  function U() { return window.PROTO; }
  function S() { return window.PROTO.state; }

  /* ---------- 共用小组件 ---------- */

  // 作品卡封面的占位画（离线 SVG，三种变体）
  function coverArt(w, i) {
    var v = i % 3;
    var svg = '';
    if (v === 0) {
      svg = '<svg viewBox="0 0 320 180" role="img" aria-label="作品占位插画：水墨山形与电路节点">' +
        '<path class="art-ridge" d="M6 148 C46 112 74 122 104 88 C128 62 154 76 178 52 C196 34 212 44 230 70 L238 148 Z" fill="none" stroke-width="1.4" opacity=".8"/>' +
        '<path class="art-ridge" d="M6 166 C52 140 84 150 122 120 C152 96 178 108 204 84" fill="none" stroke-width="1.1" opacity=".4"/>' +
        '<circle class="art-sun" cx="268" cy="46" r="14"/>' +
        '<path class="art-wire" d="M182 148 H224 V120 H262 V96" fill="none"/>' +
        '<circle class="art-node" cx="224" cy="120" r="2.6"/><circle class="art-node" cx="262" cy="96" r="2.6"/>' +
        '</svg>';
    } else if (v === 1) {
      svg = '<svg viewBox="0 0 320 180" role="img" aria-label="作品占位插画：文档栅格与电路走线">' +
        '<rect class="art-inkline" x="24" y="34" width="84" height="112" rx="3" fill="none" stroke-width="1.3" opacity=".7"/>' +
        '<path class="art-inkline" d="M38 58h56M38 76h56M38 94h56M38 112h34" stroke-width="1.1" opacity=".55"/>' +
        '<path class="art-wire" d="M126 90 H178 V52 H240 V128 H292" fill="none"/>' +
        '<circle class="art-node" cx="178" cy="52" r="2.8"/><circle class="art-node" cx="240" cy="128" r="2.8"/>' +
        '<rect class="art-chip" x="252" y="34" width="40" height="40" rx="3"/>' +
        '<rect class="art-chip" x="262" y="44" width="20" height="20" rx="2" fill="none"/>' +
        '</svg>';
    } else {
      svg = '<svg viewBox="0 0 320 180" role="img" aria-label="作品占位插画：山形与节点网络">' +
        '<path class="art-ridge" d="M14 150 C54 118 78 128 112 92 C138 66 162 82 186 60" fill="none" stroke-width="1.3" opacity=".65"/>' +
        '<path class="art-wire" d="M198 40 H252 V76 H290 M198 40 V110 H242" fill="none"/>' +
        '<circle class="art-node" cx="252" cy="76" r="2.8"/><circle class="art-node" cx="242" cy="110" r="2.8"/>' +
        '<circle class="art-node" cx="198" cy="40" r="3.4"/>' +
        '<circle class="art-sun" cx="60" cy="52" r="9"/>' +
        '</svg>';
    }
    var isPlaceholder = !w.coverUrl;
    var tagText = isPlaceholder ? '占位画（无封面）' : '示意插画';
    return '<div class="wc-cover">' + svg + '<span class="wc-cover-tag">' + tagText + '</span></div>';
  }

  function workCard(w, i) {
    var e = U().esc;
    var date = U().fmtDate(w.publishedAt) || 'PUBLISHED';
    var tags = (w.tags || []).filter(Boolean);
    return (
      '<article class="work-card" data-ac="AC-002">' +
      coverArt(w, i) +
      '<div class="wc-body">' +
      '<div class="wc-top"><span class="wc-code">W-' + U().pad(i + 1) + '</span>' +
      '<time class="wc-date" datetime="' + e(w.publishedAt || '') + '">' + e(date) + '</time></div>' +
      '<h3>' + e(w.name) + (tags[0] ? '<small>' + e(tags[0]) + '</small>' : '') + '</h3>' +
      '<p class="wc-summary">' + e(w.summary) + '</p>' +
      (tags.length ? '<div class="wc-tags">' + tags.map(function (t) { return '<span>' + e(t) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="wc-foot">' +
      '<span class="ext-note">外部子站 · 新窗口</span>' +
      '<a class="btn btn-green btn-sm" href="' + e(w.linkUrl) + '" target="_blank" rel="noopener noreferrer">' +
      '访问作品 <span aria-hidden="true">↗</span></a>' +
      '</div></div></article>'
    );
  }

  function worksLoading() {
    return '<div class="works-grid skel" role="status"><span class="sr-only">作品列表加载中</span>' +
      '<div class="skel-card"><div class="skel-block"></div><div class="skel-line w60"></div><div class="skel-line w80"></div><div class="skel-line w40"></div></div>' +
      '<div class="skel-card"><div class="skel-block"></div><div class="skel-line w60"></div><div class="skel-line w80"></div><div class="skel-line w40"></div></div>' +
      '<div class="skel-card"><div class="skel-block"></div><div class="skel-line w60"></div><div class="skel-line w80"></div><div class="skel-line w40"></div></div></div>';
  }

  function worksEmpty() {
    return (
      '<div class="empty-panel" data-ac="AC-002"><div>' +
      '<p class="eyebrow">EMPTY / 暂无作品</p>' +
      '<h2>还没有已发布作品</h2>' +
      '<p>在后台「作品」集合创建并发布作品、填好作品链接后，重新构建站点即可在这里看到内容。</p>' +
      '<div class="empty-actions">' +
      '<a class="btn btn-outline" href="#/admin/works">前往作品管理 <span aria-hidden="true">→</span></a>' +
      '<a class="btn btn-text" href="#/">回到首页 <span aria-hidden="true">→</span></a>' +
      '</div></div>' +
      '<div class="empty-art"><svg viewBox="0 0 420 300" role="img" aria-label="水墨山形线条与朱砂圆点">' +
      '<circle cx="330" cy="66" r="27" fill="var(--cinnabar)" opacity=".92"/>' +
      '<circle cx="330" cy="66" r="38" fill="none" stroke="var(--cinnabar)" stroke-opacity=".32"/>' +
      '<path d="M8 250 C58 196 96 214 140 152 C176 102 214 126 252 78 C280 44 304 62 332 104 L346 250 Z" fill="var(--fusion-ink)" opacity=".08"/>' +
      '<path d="M8 250 C58 196 96 214 140 152 C176 102 214 126 252 78 C280 44 304 62 332 104" fill="none" stroke="var(--fusion-ink)" stroke-opacity=".8" stroke-width="1.8"/>' +
      '<path d="M8 274 C64 242 108 254 154 210 C196 170 230 186 266 148" fill="none" stroke="var(--fusion-ink)" stroke-opacity=".45" stroke-width="1.2"/>' +
      '<circle cx="252" cy="78" r="3.6" fill="var(--cinnabar)"/></svg></div></div>'
    );
  }

  function redirectNote() {
    var st = S();
    if (!st.redirectFrom) return '';
    var e = U().esc;
    return (
      '<div class="redirect-note" data-ac="AC-004"><div class="container">' +
      '<span>旧路径 <code>' + e(st.redirectFrom) + '</code> 已重定向到 <code>/works</code>。' +
      '原型在 hash 路由层模拟拦截与跳转（不出现 404）；真实机制（Astro redirects / Nginx 301）由方案阶段确定。</span>' +
      '<button type="button" data-dismiss-redirect>关闭</button>' +
      '</div></div>'
    );
  }

  function postItemHtml(p, i, featured) {
    var e = U().esc;
    var tags = (p.tags || []).filter(Boolean);
    return (
      '<a class="post-item' + (featured ? ' post-item-feature' : '') + '" href="#/blog/' + e(p.slug) + '">' +
      '<div class="post-rail"><span>' + U().pad(i + 1) + '</span>' +
      '<time datetime="' + e(p.publishedAt) + '">' + U().fmtDate(p.publishedAt) + '</time></div>' +
      '<div class="post-main"><div class="post-meta"><span>' + e(tags[0] || '文章') + '</span></div>' +
      '<h3>' + e(p.title) + '</h3>' +
      (p.excerpt ? '<p>' + e(p.excerpt) + '</p>' : '') +
      (featured ? '<span class="post-more">READ / 阅读全文 <span aria-hidden="true">→</span></span>' :
        (tags.length ? '<div class="blog-tags">' + tags.map(function (t) { return '<span># ' + e(t) + '</span>'; }).join('') + '</div>' : '')) +
      '</div></a>'
    );
  }

  /* ---------- 首页 ---------- */
  function home() {
    var st = S();
    var e = U().esc;
    var works = U().publishedWorks();
    var posts = st.posts;
    var fusion =
      '<svg class="fusion-svg" viewBox="0 0 640 520" role="img" aria-label="左半为水墨山形线条，右半为电路与数据网格">' +
      '<defs><pattern id="g-grid" width="32" height="32" patternUnits="userSpaceOnUse">' +
      '<path d="M32 0H0V32" fill="none" class="art-gridline" stroke-width=".6" opacity=".22"/></pattern></defs>' +
      '<rect x="0" y="0" width="640" height="520" fill="url(#g-grid)"/>' +
      '<line x1="318" y1="20" x2="318" y2="500" class="art-divide" stroke-dasharray="2 6"/>' +
      '<text x="24" y="34" class="fusion-label">HUMANITIES / 人文</text>' +
      '<text x="616" y="34" text-anchor="end" class="fusion-label fusion-label-green">TECHNOLOGY / 科技</text>' +
      '<path class="art-ridge" d="M14 420 C58 372 92 386 130 330 C162 282 196 304 228 262 C252 230 272 248 296 286" fill="none" stroke-width="1.4" opacity=".8"/>' +
      '<path class="art-ridge" d="M14 452 C64 420 104 432 146 390 C184 352 214 368 246 332 C266 310 284 322 304 348" fill="none" stroke-width="1.1" opacity=".45"/>' +
      '<path class="art-ridge" d="M14 484 C72 458 118 468 164 432 C206 400 238 414 270 384 C284 370 296 376 306 388" fill="none" stroke-width="1" opacity=".3"/>' +
      '<circle cx="228" cy="262" r="3.2" fill="var(--cinnabar)"/>' +
      '<circle cx="228" cy="262" r="10" fill="none" stroke="var(--cinnabar)" stroke-opacity=".5"/>' +
      '<text x="240" y="252" class="fusion-tag">墨 · INK</text>' +
      '<text x="70" y="112" class="fusion-vertical">左 手 人 文</text>' +
      '<text x="104" y="112" class="fusion-vertical fusion-vertical-dim">右 手 科 技</text>' +
      '<g class="fusion-circuit" fill="none" stroke-width="1.3">' +
      '<path d="M332 92 H420 V150 H470" opacity=".85"/><path d="M332 132 H392 V196 H446 V240" opacity=".6"/>' +
      '<path d="M470 150 V196 H540 V250" opacity=".8"/><path d="M332 240 H388 V300 H446" opacity=".65"/>' +
      '<path d="M332 300 H368 V356 H430 V392" opacity=".5"/><path d="M540 250 H604 V300 H560" opacity=".8"/>' +
      '<path d="M446 300 H492 V340 H560 V392" opacity=".7"/><path d="M430 392 H500 V430 H600" opacity=".55"/></g>' +
      '<g class="fusion-nodes"><circle cx="420" cy="92" r="3.4"/><circle cx="470" cy="150" r="3.4"/>' +
      '<circle cx="446" cy="240" r="3.4"/><circle cx="540" cy="250" r="3.4"/><circle cx="446" cy="300" r="3.4"/>' +
      '<circle cx="430" cy="392" r="3.4"/><circle cx="600" cy="430" r="3"/></g>' +
      '<g><rect x="478" y="286" width="78" height="78" rx="4" class="fusion-chip-box"/>' +
      '<rect x="494" y="302" width="46" height="46" rx="2" fill="none" class="fusion-chip-in"/>' +
      '<text x="517" y="329" text-anchor="middle" class="fusion-chip-text" font-size="7.5" letter-spacing=".4">AICOGLAB</text></g>' +
      '<text x="24" y="506" class="fusion-label fusion-label-dim">INK &amp; CIRCUIT // 2026</text>' +
      '<text x="616" y="506" text-anchor="end" class="fusion-label fusion-label-dim">SYNC 0x2F7A6A</text>' +
      '</svg>';

    var tickerItems = window.PROTO_DATA.tickerQuotes.map(function (q) {
      return '<span class="ticker-entry"><span class="ticker-item">' +
        '<span class="ticker-quote">' + e(q.text) + '</span>' +
        '<span class="ticker-source">· ' + e(q.source) + '</span></span><i aria-hidden="true">◆</i></span>';
    }).join('');

    var worksSection;
    if (st.worksState === 'loading') {
      worksSection = worksLoading();
    } else if (works.length === 0) {
      worksSection =
        '<div class="home-empty" data-ac="AC-002"><strong>还没有已发布作品</strong>' +
        '作品模型沿用后台 products 集合，文案已改为「作品」口径。发布作品并填好作品链接后，' +
        '这里会展示可直达子站的作品卡片。' +
        '<div class="empty-actions" style="margin-top:16px">' +
        '<a class="btn btn-outline" href="#/works">查看作品页 <span aria-hidden="true">→</span></a></div></div>';
    } else {
      worksSection = '<div class="works-grid">' + works.slice(0, 3).map(workCard).join('') + '</div>';
    }

    var main =
      '<main id="main">' +
      '<section class="hero">' +
      '<div class="container hero-inner"><div class="hero-grid">' +
      '<div class="hero-copy">' +
      '<p class="eyebrow">AICOGLAB / PERSONAL SITE</p>' +
      '<h1 data-focus-title>左手人文，<br>右手科技。</h1>' +
      '<p class="hero-lead">这里是 AICOGLAB 的个人站。用技术把想法做成作品，也用文字记录构建它们的过程。没有广告，不追踪读者。</p>' +
      '<div class="hero-actions" data-ac="AC-003">' +
      '<a class="btn btn-green" href="#/works">查看作品 <span aria-hidden="true">↓</span></a>' +
      '<a class="btn btn-ghost" href="#/blog">阅读文章 <span aria-hidden="true">→</span></a></div>' +
      '<dl class="hero-readout" data-ac="AC-003">' +
      '<div><dt>WORKS</dt><dd>' + U().pad(works.length) + '</dd></div>' +
      '<div><dt>WRITING</dt><dd>' + U().pad(posts.length) + '</dd></div>' +
      '<div><dt>COMMENTS</dt><dd>OFF</dd></div>' +
      '<div><dt>STACK</dt><dd>TS / ASTRO</dd></div></dl></div>' +
      '<div class="hero-art">' + fusion + '</div>' +
      '</div></div>' +
      '<div class="ticker" aria-label="国学名句轮播"><div class="ticker-track" style="--ticker-duration:84s">' +
      '<div class="ticker-group">' + tickerItems + '</div>' +
      '<div class="ticker-group" aria-hidden="true">' + tickerItems + '</div>' +
      '</div></div></section>' +

      '<section class="section" id="works" data-ac="AC-003"><div class="container">' +
      '<div class="section-head"><div><span class="section-kicker">01 // WORKS</span>' +
      // unslop-anything-ignore accent-word（.section-head h2 em 绿色强调是 07B 生产全站 h2 版式，见 style-07b.css 第 188 行；真实品牌）
      '<h2>把想法，<em>做成作品</em></h2></div>' +
      '<p>知识站点、小工具与实验。点击「访问作品」直达对应子站，不设中间详情页。</p></div>' +
      worksSection +
      '<p class="section-note"><a class="btn btn-text" href="#/works">查看全部作品 <span aria-hidden="true">→</span></a></p>' +
      '</div></section>' +

      '<section class="section" id="writing" style="padding-top:0"><div class="container writing-grid">' +
      '<div class="writing-intro"><span class="section-kicker">02 // WRITING</span>' +
      '<h2>最近写下</h2>' +
      '<p>关于工程实践、独立开发与设计思考。技术是骨架，人文是为什么而做。</p>' +
      '<a class="btn btn-text" href="#/blog">阅读全部文章 <span aria-hidden="true">→</span></a></div>' +
      '<ol class="post-list">' + posts.slice().sort(function (a, b) { return b.publishedAt.localeCompare(a.publishedAt); }).slice(0, 4)
        .map(function (p, i) { return '<li>' + postItemHtml(p, i, false) + '</li>'; }).join('') +
      '</ol></div></section>' +
      // AC-005：首页不再包含原 #about 区块（理念引言 / 订阅占位 / 渠道 迁至 /about）
      '</main>';

    return (
      U().siteHeader('/') +
      '<div class="demo-strip"><div class="container">原型演示 · navalism 为真实数据；其余作品与文章为占位示例。原首页 #about 区块已移除（AC-005），「关于」现在独立页面。</div></div>' +
      main + U().siteFooter()
    );
  }

  /* ---------- /works ---------- */
  function works() {
    var st = S();
    var worksList = U().publishedWorks();
    var latest = worksList.length ? worksList[0].publishedAt : '';
    var latestDate = '';
    worksList.forEach(function (w) {
      if (w.publishedAt > (latest || '')) latest = w.publishedAt;
    });
    latestDate = U().fmtDate(latest) || '—';

    var body;
    if (st.worksState === 'loading') body = worksLoading();
    else if (st.worksState === 'empty' || worksList.length === 0) body = worksEmpty();
    else body = '<div class="works-grid">' + worksList.map(workCard).join('') + '</div>' +
      '<p class="section-note">已发布作品 ' + U().pad(worksList.length) + ' 件 · 按「排序」字段升序（相同或空按发布时间倒序）· 未发布作品不展示（AC-002）</p>';

    var main =
      '<main id="main">' + redirectNote() +
      '<section class="page-head"><div class="container">' +
      '<div class="page-topline"><span>WORKS // ' + U().pad(worksList.length) + '</span><span>Build. Share. Compound.</span></div>' +
      '<div class="page-head-grid"><div>' +
      '<p class="eyebrow">WORKS / 作品</p>' +
      '<h1 data-focus-title>做成，<br>才算想清楚。</h1>' +
      '<p class="page-lead">知识站点、工具与实验都在这里。每张卡片直达作品本身：本地优先，数据可带走，尽量不打扰。</p>' +
      '</div>' +
      '<dl class="hero-readout page-readout" aria-label="作品概览">' +
      '<div><dt>WORKS</dt><dd>' + U().pad(worksList.length) + '</dd></div>' +
      '<div><dt>LINKS</dt><dd>外链</dd></div>' +
      '<div><dt>DETAIL</dt><dd>无详情页</dd></div>' +
      '<div><dt>UPDATED</dt><dd>' + latestDate + '</dd></div></dl>' +
      '</div></div></section>' +
      '<section class="section" style="padding-top:56px"><div class="container" data-ac="AC-002">' + body + '</div></section>' +
      '</main>';

    return (
      U().siteHeader('/works') +
      '<div class="demo-strip"><div class="container">原型演示 · navalism 为真实数据（作品链接 https://navalism.aicoglab.com/，标签「研究学习」），其余卡片标注「示例」。实现期页面 title / description / canonical 按「作品」口径输出（AC-002）。</div></div>' +
      main + U().siteFooter()
    );
  }

  /* ---------- /about ---------- */
  function about() {
    var st = S();
    var e = U().esc;
    var d = window.PROTO_DATA;

    var channelBlock = '';
    if (st.aboutChannels) {
      var qr = d.channels.qr.map(function (c) {
        return (
          '<div class="channel-grid" style="margin-bottom:26px">' +
          '<div class="qr-slot" role="img" aria-label="公众号二维码占位示意（非真实二维码）">' +
          '<svg viewBox="0 0 108 108" aria-hidden="true" focusable="false">' +
          '<rect x="2" y="2" width="104" height="104" fill="none" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
          '<rect x="12" y="12" width="26" height="26" fill="none" stroke="var(--ink)" stroke-width="2.4"/>' +
          '<rect x="19" y="19" width="12" height="12" fill="var(--ink)"/>' +
          '<rect x="70" y="12" width="26" height="26" fill="none" stroke="var(--ink)" stroke-width="2.4"/>' +
          '<rect x="77" y="19" width="12" height="12" fill="var(--ink)"/>' +
          '<rect x="12" y="70" width="26" height="26" fill="none" stroke="var(--ink)" stroke-width="2.4"/>' +
          '<rect x="19" y="77" width="12" height="12" fill="var(--ink)"/>' +
          '<path d="M46 14h6v6h-6zM56 24h8v6h-8zM46 36h6v6h-6zM64 40h6v6h-6zM14 46h6v6h-6zM28 52h8v6h-8zM46 50h10v8h-10zM62 56h6v6h-6zM76 50h8v6h-8zM90 46h6v6h-6zM46 66h6v8h-6zM58 72h6v6h-6zM70 66h6v6h-6zM84 72h10v6h-10zM46 82h8v6h-8zM60 88h6v6h-6zM74 84h6v6h-6z" fill="var(--ink)" opacity=".85"/>' +
          '</svg></div>' +
          '<div class="channel-copy"><span class="section-kicker">WECHAT / 关注公众号</span>' +
          '<strong style="margin-top:8px;display:block">' + e(c.title) + '</strong>' +
          '<p>' + e(c.desc) + '</p>' +
          '<span class="account">' + e(c.accountName) + '</span></div>' +
          '</div>'
        );
      }).join('');
      var links = d.channels.links.map(function (c) {
        var isMail = c.href.indexOf('mailto:') === 0;
        return '<a class="social-link" href="' + e(c.href) + '"' +
          (isMail ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true" focusable="false">' +
          (c.platform === 'github'
            ? '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>'
            : '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>') +
          '</svg><span>' + e(c.label) + '</span></a>';
      }).join('');
      channelBlock =
        '<section class="about-channels" data-ac="AC-005">' +
        '<span class="section-kicker">FOLLOW / 关注渠道</span>' +
        '<h2>在别的地方，也能找到这里</h2>' +
        qr +
        '<div><span class="section-kicker">MORE / 更多渠道</span><div class="social-link-list">' + links + '</div></div>' +
        '</section>';
    } else {
      channelBlock =
        '<div class="about-missing" data-ac="AC-005">渠道未配置（原型演示切到了「隐藏」）：真实站点此时<b>不渲染关注渠道区块</b>，' +
        '本页只剩站点简介与理念引言。此提示条本身属于原型标注，非界面内容。</div>';
    }

    var main =
      '<main id="main">' +
      '<section class="page-head"><div class="container">' +
      '<div class="page-topline"><span>ABOUT // AICOGLAB</span><span>Build. Share. Compound.</span></div>' +
      '<div class="page-head-grid"><div>' +
      '<p class="eyebrow">ABOUT / 关于</p>' +
      '<h1 data-focus-title>关于这个站，<br>和它为什么存在。</h1>' +
      '<p class="page-lead">原首页 #about 锚点区块已拆出，迁至本独立页面；导航「关于」直达这里，并在本页高亮。</p>' +
      '</div></div></div></section>' +

      '<div class="container about-body">' +
      '<div class="about-cols">' +
      '<div class="about-quote-col"><span class="section-kicker">MANIFEST / 理念</span>' +
      '<blockquote data-ac="AC-005">' + e(d.aboutQuote) + '</blockquote>' +
      '<span class="quote-from">AICOGLAB · 站点立意，自 2026 年建站</span></div>' +
      '<div class="about-text">' +
      '<span class="section-kicker">SITE / 站点简介</span>' +
      '<p class="about-lead" style="margin-top:14px">左手人文，右手科技。</p>' +
      d.aboutCopy.map(function (p) { return '<p data-ac="AC-005">' + e(p) + '</p>'; }).join('') +
      '<ul class="about-principles">' +
      '<li><b>LOCAL-FIRST</b><span>本地优先：数据放在自己能带走的地方。</span></li>' +
      '<li><b>STATIC-FIRST</b><span>静态优先：能静态就静态，动态只留给需要的页面。</span></li>' +
      '<li><b>NO TRACKING</b><span>不追踪读者：没有广告，没有埋点，没有 Cookie 墙。</span></li>' +
      '<li><b>MANAGED</b><span>内容由 Payload 管理，文章发布后即时可见。</span></li>' +
      '</ul></div></div>' +
      channelBlock +
      '<div class="about-missing" style="margin-top:34px">按 AC-005，本页不出现 Newsletter 订阅占位；全站仅 /blog 侧栏保留一处。请对比导航「关于」的高亮状态。</div>' +
      '</div></main>';

    return (
      U().siteHeader('/about') +
      '<div class="demo-strip"><div class="container">原型演示 · 引言与简介文案为线上真实内容（迁移）；公众号名称、二维码码图与更多渠道均为占位示例，真实渠道以站点设置 about placement 配置为准。</div></div>' +
      main + U().siteFooter()
    );
  }

  /* ---------- /blog ---------- */
  function blog() {
    var st = S();
    var e = U().esc;
    var posts = st.posts;
    var tags = U().tagCounts();
    var filtered = st.blogFilter === 'all'
      ? posts.slice().sort(function (a, b) { return b.publishedAt.localeCompare(a.publishedAt); })
      : posts.filter(function (p) { return (p.tags || []).indexOf(st.blogFilter) >= 0; })
          .sort(function (a, b) { return b.publishedAt.localeCompare(a.publishedAt); });

    var filters =
      '<div class="blog-filters" role="group" aria-label="按标签筛选" data-ac="AC-006">' +
      ['<button type="button" data-blog-filter="all"' +
        (st.blogFilter === 'all' ? ' class="is-active" aria-pressed="true"' : ' aria-pressed="false"') +
        '>全部 <span>' + U().pad(posts.length) + '</span></button>'].concat(
        tags.map(function (tc) {
          return '<button type="button" data-blog-filter="' + e(tc[0]) + '"' +
            (st.blogFilter === tc[0] ? ' class="is-active" aria-pressed="true"' : ' aria-pressed="false"') +
            '>' + e(tc[0]) + ' <span>' + U().pad(tc[1]) + '</span></button>';
        })
      ).join('') + '</div>' +
      '<p class="sr-only" role="status">' + (st.blogFilter === 'all' ? '当前显示全部文章' : '当前按标签「' + e(st.blogFilter) + '」筛选，共 ' + filtered.length + ' 篇') + '</p>';

    var body;
    if (st.blogState === 'error') {
      body =
        '<div class="empty-panel blog-empty-panel" data-ac="AC-006"><div>' +
        '<p class="eyebrow">SERVICE UNAVAILABLE</p>' +
        '<h2>内容服务暂时不可用</h2>' +
        '<p>文章列表加载失败（原型演示的错误态，与空态区分：失败不会被渲染成「暂无文章」）。请稍后刷新重试。</p>' +
        '<div class="empty-actions"><button type="button" class="btn btn-outline" data-blog-retry>刷新重试</button>' +
        '<a class="btn btn-text" href="#/">回到首页 <span aria-hidden="true">→</span></a></div>' +
        '</div></div>';
    } else if (posts.length === 0) {
      body =
        '<div class="empty-panel blog-empty-panel"><div>' +
        '<p class="eyebrow">EMPTY / 暂无文章</p><h2>还没有已发布文章</h2>' +
        '<p>在 Payload 后台创建文章并发布后，刷新本页即可看到内容，无需重新构建。</p>' +
        '<div class="empty-actions"><a class="btn btn-outline" href="#/admin/works">进入后台示例 <span aria-hidden="true">→</span></a></div>' +
        '</div></div>';
    } else {
      var feat = filtered[0];
      body =
        (feat ? postItemHtml(feat, 0, true) : '') +
        filters +
        (filtered.length ?
          '<ol class="blog-list">' + filtered.map(function (p, i) {
            return '<li>' + postItemHtml(p, i, false) + '</li>';
          }).join('') + '</ol>' +
          '<p class="blog-count-line">共 ' + filtered.length + ' 篇文章 · 按发布时间排序</p>'
          : '<p class="blog-empty-line">该标签下暂无文章，换一个标签或点「全部」。</p>');
    }

    var aside =
      '<aside class="blog-aside" aria-label="文章侧栏">' +
      '<div class="aside-block" data-ac="AC-006">' +
      '<span class="aside-label">STATUS / 状态</span>' +
      '<ul><li><span>文章总数</span><em>' + U().pad(posts.length) + '</em></li>' +
      '<li><span>标签数量</span><em>' + U().pad(tags.length) + '</em></li>' +
      '<li><span>评论功能</span><em>OFF</em></li>' +
      '<li><span>渲染方式</span><em>SSR</em></li></ul>' +
      '<p class="about-missing" style="margin-top:12px">对比线上：此位置原有 <b>TAGS / 标签</b> 标签云，本期已删除（AC-006），页面不再出现第二个标签入口。此标注为原型说明。</p>' +
      '</div>' +
      '<div class="aside-block aside-sub" data-ac="AC-006">' +
      '<span class="aside-label">NEWSLETTER / 每月一封</span>' +
      '<h3>实验室来信</h3>' +
      '<p>作品更新、构建日志，以及最近读到的好东西。订阅功能即将开放，当前不收集邮箱。</p>' +
      '<button class="btn btn-solid btn-block" type="button" disabled>订阅即将开放</button>' +
      '</div></aside>';

    var main =
      '<main id="main" class="blog-page">' +
      '<section class="page-head"><div class="container">' +
      '<div class="page-topline"><span>WRITING // ' + U().pad(posts.length) + '</span><span>LONG-FORM · NO COMMENTS</span></div>' +
      '<div class="page-head-grid"><div>' +
      '<p class="eyebrow">WRITING / 文章</p>' +
      '<h1 data-focus-title>写下，<br>是为了想清楚。</h1>' +
      '<p class="page-lead">关于工程实践、独立开发与设计思考。技术是骨架，人文是为什么而做。</p></div>' +
      '<dl class="hero-readout page-readout" aria-label="写作概览">' +
      '<div><dt>ESSAYS</dt><dd>' + U().pad(posts.length) + '</dd></div>' +
      '<div><dt>TOPICS</dt><dd>' + U().pad(tags.length) + '</dd></div>' +
      '<div><dt>COMMENTS</dt><dd>OFF</dd></div>' +
      '<div><dt>UPDATED</dt><dd>' + (U().fmtDate(posts.length ? posts.reduce(function (a, b) { return a.publishedAt > b.publishedAt ? a : b; }).publishedAt : '') || '—') + '</dd></dl>' +
      '</div></div></section>' +
      '<section class="section blog-section"><div class="container blog-layout">' +
      '<div class="blog-main">' + body + '</div>' + aside +
      '</div></section></main>';

    return (
      U().siteHeader('/blog') +
      '<div class="demo-strip"><div class="container">原型演示 · 文章均为占位示例。本期改动：右侧栏已删除 TAGS / 标签云（AC-006），仅保留 STATUS 与 NEWSLETTER；左侧筛选条保留并带计数。</div></div>' +
      main + U().siteFooter()
    );
  }

  /* ---------- 文章详情占位（非本期范围，保证链接可达） ---------- */
  function postStub(slug) {
    var e = U().esc;
    var p = S().posts.filter(function (x) { return x.slug === slug; })[0];
    var main =
      '<main id="main"><div class="container article-stub">' +
      '<p class="eyebrow">OUT OF SCOPE / 非本期范围</p>' +
      '<h1 data-focus-title>' + e(p ? p.title : slug) + '</h1>' +
      '<div class="stub-note"><p style="margin:0 0 14px">文章详情页不在 FEAT-006 原型范围内（本期只改列表与侧栏），此处仅作占位，' +
      '保证列表卡片是真实可达的链接而非死链。正文渲染、目录、分享等保持线上现状，AC-007 要求实现期不回归。</p>' +
      '<a class="btn btn-outline btn-sm" href="#/blog">← 返回文章列表</a></div>' +
      '</div></main>';
    return U().siteHeader('/blog') + main + U().siteFooter();
  }

  /* ---------- 原型导读（非设计范围） ---------- */
  function guide() {
    var rows = [
      ['AC-001 作品后台（轻量示意）', '#/admin/works、#/admin/works/new、编辑 navalism', '列表「作品」口径、新建作品 CTA、状态徽标与排序列；编辑表单含「作品链接」必填校验（留空或填 ftp:// 后保存即错误态）、排序字段、旧字段 details 分组保留；只读视角演示禁用态'],
      ['AC-002 /works 作品展示页', '#/works', '已发布作品按排序值升序；卡片 = 封面（无封面用占位画并标注）+ 作品名 + 简介 + 标签 +「访问作品 ↗」新窗口外链（rel=noopener）；工具面板可切 空态 / 加载态；title/canonical「作品」口径为实现期说明'],
      ['AC-003 全站「作品」口径', '#/ 首页（导航、Hero、#works 作品区、页脚）', '导航「作品」「关于」随页面高亮（aria-current）；Hero「查看作品」→ /works、readout WORKS、作品区卡片可直达作品外链；页脚 SITEMAP「作品」「关于」与 WORKS / 作品 外链列；前台可见文案无「产品」'],
      ['AC-004 旧路径兼容', '工具面板「模拟访问 /products」按钮', 'hash 路由层拦截 /products、/products/<slug>，重定向落到 #/works 并显示来源提示条；真实机制（Astro redirects / Nginx 301）方案阶段定'],
      ['AC-005 独立 /about', '#/about', '站点简介 + 理念引言（迁移自首页 #about）+ 关注渠道（二维码/渠道为占位示例）；「渠道未配置」开关验证区块不渲染；首页已无 #about 区块；订阅占位全站仅 /blog 侧栏一处'],
      ['AC-006 博客标签去重', '#/blog', '右侧栏无 TAGS / 标签云（原位留原型标注）；保留左侧「按标签筛选」+计数+筛选高亮（aria-pressed）；右侧保留 STATUS 与 NEWSLETTER；错误态可演示「服务不可用」而非空态'],
      ['AC-007 回归门槛', '不在原型内实现', 'typecheck / build / test、暗色与双视口自动化回归属实现期；原型内已提供暗色主题与 375/1440 布局供人工走查']]
      .map(function (r) {
        return '<tr style="border-bottom:1px solid var(--line)"><td style="padding:10px 12px;vertical-align:top;white-space:nowrap"><b>' +
          U().esc(r[0]) + '</b></td><td style="padding:10px 12px;vertical-align:top;font-family:var(--font-mono);font-size:11.5px">' +
          U().esc(r[1]) + '</td><td style="padding:10px 12px;vertical-align:top;font-size:12.5px;color:var(--ink-soft)">' + U().esc(r[2]) + '</td></tr>';
      }).join('');
    return (
      U().siteHeader('/guide') +
      '<div class="demo-strip"><div class="container">本页是原型导读（非设计范围），仅供确认验收映射与查看建议路径。</div></div>' +
      '<main id="main">' +
      '<section class="page-head"><div class="container">' +
      '<div class="page-topline"><span>GUIDE // FEAT-006</span><span>作品展示页 / 独立关于页 / 标签去重</span></div>' +
      '<div class="page-head-grid"><div>' +
      '<p class="eyebrow">PROTOTYPE GUIDE / 原型导读</p>' +
      '<h1 data-focus-title>FEAT-006 原型怎么看</h1>' +
      '<p class="page-lead">可点击 UI 原型：hash 路由模拟多页面，离线自包含，不发起任何网络请求。右下角深色面板用于导航与状态切换，不属于设计产出。</p>' +
      '</div></div></div></section>' +
      '<div class="container about-body">' +
      '<h2 style="margin:0 0 14px;font-size:22px;letter-spacing:.04em;font-weight:500">验收标准 → 原型位置</h2>' +
      '<div style="overflow-x:auto;max-width:100%"><table style="min-width:660px;width:100%;border-collapse:collapse;border-top:1px solid var(--ink);background:var(--surface)"><thead><tr>' +
      '<th style="text-align:left;padding:8px 12px;font-family:var(--font-mono);font-size:9px;letter-spacing:.1em;color:var(--muted)">AC</th>' +
      '<th style="text-align:left;padding:8px 12px;font-family:var(--font-mono);font-size:9px;letter-spacing:.1em;color:var(--muted)">原型位置（hash 路由）</th>' +
      '<th style="text-align:left;padding:8px 12px;font-family:var(--font-mono);font-size:9px;letter-spacing:.1em;color:var(--muted)">要点</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<h2 style="margin:38px 0 12px;font-size:22px;letter-spacing:.04em;font-weight:500">数据口径</h2>' +
      '<ul style="margin:0;padding-left:22px;font-size:13.5px;line-height:2;color:var(--ink-soft)">' +
      '<li><b>真实</b>：navalism 的 slug、标签「研究学习」、作品链接（https://navalism.aicoglab.com/）、发布时间（2026-12-31 经线上 API 核实）；理念引言；ticker 名句；页脚备案信息；前台版式与主题 token（取自 apps/web 生产样式）。</li>' +
      '<li><b>示例 / 占位</b>：另外两件已发布作品与一件草稿、全部文章、公众号名称与二维码码图、更多渠道链接、作品简介文案。界面均就近标注。</li></ul>' +
      '<h2 style="margin:38px 0 12px;font-size:22px;letter-spacing:.04em;font-weight:500">建议点击路径</h2>' +
      '<ol style="margin:0;padding-left:22px;font-size:13.5px;line-height:2;color:var(--ink-soft)">' +
      '<li>首页 → 导航「作品」→ /works 且导航高亮 → 卡片「访问作品 ↗」新窗口 → 页脚 WORKS 列外链</li>' +
      '<li>工具面板「模拟访问 /products」→ 重定向提示条 → 已在 /works（AC-004）</li>' +
      '<li>导航「关于」→ /about 高亮 → 切「关注渠道：未配置」看区块不渲染（AC-005）</li>' +
      '<li>/blog：点左侧标签筛选并观察高亮；确认右侧没有标签云；订阅占位全站仅此一处（AC-006）</li>' +
      '<li>后台：编辑 navalism → 清空「作品链接」点「发布作品」→ 校验失败态；「新建作品」同理；切「只读视角」看禁用态（AC-001）</li>' +
      '<li>主题切换（明/暗）与 375px 窄窗口各走查一遍</li></ol>' +
      '<div class="about-missing" style="margin-top:34px">范围外：文章详情正文渲染（本期不改，仅占位保链接可达）、真实搜索、后台版本历史/保存视图（FEAT-005 已确认，此处示意）、AC-007 的自动化回归。</div>' +
      '</div></main>' + U().siteFooter()
    );
  }

  /* ---------- 注册 ---------- */
  U().register(/^\/$/, home);
  U().register(/^\/works$/, works);
  U().register(/^\/about$/, about);
  U().register(/^\/blog$/, blog);
  U().register(/^\/blog\/([^/]+)$/, function (m) { return postStub(decodeURIComponent(m[0])); });
  U().register(/^\/guide$/, guide);

  /* ---------- 视图内交互接线 ---------- */
  document.addEventListener('click', function (ev) {
    var f = ev.target.closest('[data-blog-filter]');
    if (f) {
      S().blogFilter = f.getAttribute('data-blog-filter');
      var focusTag = S().blogFilter;
      window.PROTO.rerender();
      var again = document.querySelector('[data-blog-filter="' + CSS.escape(focusTag) + '"]');
      if (again) again.focus();
      return;
    }
    var retry = ev.target.closest('[data-blog-retry]');
    if (retry) {
      S().blogState = 'normal';
      window.PROTO.render();
      window.PROTO.toast('已恢复演示数据（正常态）');
      var bar = document.querySelector('#pp [data-toggle-group="blogState"] [data-toggle-value="normal"]');
      if (bar) bar.setAttribute('aria-pressed', 'true');
    }
  });
})();
