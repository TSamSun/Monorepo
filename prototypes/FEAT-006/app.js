/* ============================================================================
   FEAT-006 原型 · 路由与站点外壳（header / footer / toast / 原型工具面板）
   - hash 路由模拟多页面（file:// 离线可开）；真实站点为 Astro 多页
   - 仅驱动本地演示数据，不请求任何后端
   ========================================================================== */
(function () {
  'use strict';

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var fmtDate = function (iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  };

  /* ---------- 状态 ---------- */
  function freshState() {
    return {
      works: JSON.parse(JSON.stringify(window.PROTO_DATA.works)),
      posts: JSON.parse(JSON.stringify(window.PROTO_DATA.posts)),
      worksState: 'normal',   // normal | empty | loading（AC-002 状态演示）
      blogState: 'normal',    // normal | error（服务不可用演示）
      aboutChannels: true,    // SiteSettings about placement 是否配置（AC-005）
      adminRole: 'admin',     // admin | viewer（AC-001 无权限状态）
      blogFilter: 'all',      // AC-006 左侧筛选
      redirectFrom: null,     // AC-004 模拟重定向来源
      adminView: 'all',       // 后台保存视图 all | published | draft
      adminQuery: '',
      adminTab: 'info'        // 编辑页 tab：info | publish | seo
    };
  }
  var state = freshState();

  var publishedWorks = function () {
    return state.works
      .filter(function (w) { return w.status === 'published'; })
      .slice()
      .sort(function (a, b) {
        var sa = (a.sortOrder === '' || a.sortOrder == null) ? Infinity : Number(a.sortOrder);
        var sb = (b.sortOrder === '' || b.sortOrder == null) ? Infinity : Number(b.sortOrder);
        if (sa !== sb) return sa - sb;
        return String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''));
      });
  };
  var tagCounts = function () {
    var map = new Map();
    state.posts.forEach(function (p) {
      (p.tags || []).forEach(function (t) {
        var c = String(t).trim();
        if (!c) return;
        map.set(c, (map.get(c) || 0) + 1);
      });
    });
    return Array.from(map.entries()).sort(function (a, b) {
      return b[1] - a[1] || a[0].localeCompare(b[0], 'zh');
    });
  };

  /* ---------- 路由 ---------- */
  var routes = [];
  var register = function (pattern, renderFn) { routes.push({ pattern: pattern, render: renderFn }); };
  var parseHash = function () {
    var h = location.hash.replace(/^#/, '');
    if (!h || h === '/') return { path: '/', seg: [] };
    var seg = h.split('/').filter(Boolean);
    return { path: '/' + seg.join('/'), seg: seg };
  };

  /* AC-004：旧路径在路由层拦截，重定向到 /works */
  function interceptLegacy() {
    var r = parseHash();
    if (r.path === '/products' || /^\/products\/[^/]+$/.test(r.path)) {
      state.redirectFrom = r.path;
      history.replaceState(null, '', '#/works');
      return { path: '/works' };
    }
    return r;
  }

  var lastPath = null;
  function currentPath() { return parseHash().path; }

  function view404(path) {
    return PROTO.siteHeader(path) +
      '<main id="main"><div class="container about-body"><p class="eyebrow">404 / PROTOTYPE</p>' +
      '<div class="article-stub"><h1 data-focus-title>原型中不存在该路径</h1>' +
      '<div class="stub-note"><p style="margin:0 0 14px">未匹配到演示路由 <code>' + esc(path) +
      '</code>。真实站点的 404 页不在本期改版范围。</p>' +
      '<a class="btn btn-outline btn-sm" href="#/">回到首页</a></div></div></div></main>' +
      PROTO.siteFooter();
  }

  function render(opts) {
    var r = interceptLegacy();
    if (!state.redirectFrom && r.path !== '/works') state.redirectFrom = null;
    var matched = null;
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].pattern.exec(r.path);
      if (m) { matched = { render: routes[i].render, m: m.slice(1), path: r.path }; break; }
    }
    var html = matched
      ? matched.render(matched.m)
      : view404(r.path);
    document.getElementById('app').innerHTML = html;
    wireCommon();
    var isRouteChange = r.path !== lastPath;
    lastPath = r.path;
    if (isRouteChange && !(opts && opts.keepScroll)) {
      window.scrollTo(0, 0);
      var h = document.querySelector('[data-focus-title]');
      if (h) h.focus({ preventScroll: true });
    }
    syncRouteSelect();
  }
  function rerenderKeepScroll() { render({ keepScroll: true }); }

  function syncRouteSelect() {
    var sel = document.getElementById('pp-route');
    if (!sel) return;
    var want = '#' + currentPath();
    for (var i = 0; i < sel.options.length; i++) {
      if (sel.options[i].value === want) { sel.value = want; return; }
    }
    sel.value = '';
  }

  /* ---------- 站点外壳 ---------- */
  var LOGO =
    '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" aria-hidden="true" focusable="false">' +
    '<rect x="1" y="1" width="34" height="34" rx="4" stroke="currentColor" stroke-width="1.4"/>' +
    '<path d="M8 27V13l10-4 10 4v14" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M14 27v-7h8v7" stroke="currentColor" stroke-width="1.4"/>' +
    '<circle cx="27" cy="10" r="2.4" fill="var(--green)"/></svg>';
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3.9"/><path d="M12 3.1v2.3M12 18.6v2.3M3.1 12h2.3M18.6 12h2.3M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.6 13.3A8.7 8.7 0 1 1 10.7 3.4a6.8 6.8 0 0 0 9.9 9.9Z"/></svg>';

  var NAV = [
    { href: '#/', label: '首页', code: '01', key: '/' },
    { href: '#/works', label: '作品', code: '02', key: '/works' },
    { href: '#/blog', label: '文章', code: '03', key: '/blog' },
    { href: '#/about', label: '关于', code: '04', key: '/about' }
  ];
  function isOn(key, path) {
    if (key === '/') return path === '/';
    return path === key || path.indexOf(key + '/') === 0;
  }

  // unslop-anything-ignore staccato-slogan（站点标语为 aicoglab.com 生产 SiteHeader/SiteFooter 原文，真实品牌，见 chart.md Brand-Keep）
  var BRAND_TAGLINE = 'Build. Share. Compound.';

  function siteHeader(path) {
    var desktop = NAV.map(function (it) {
      var on = isOn(it.key, path);
      return '<a href="' + it.href + '"' + (on ? ' class="is-active" aria-current="page"' : '') +
        '><i>' + it.code + '</i>' + it.label + '</a>';
    }).join('');
    var mobile = NAV.map(function (it) {
      var on = isOn(it.key, path);
      return '<a href="' + it.href + '"' + (on ? ' class="is-active" aria-current="page"' : '') +
        '><span>' + it.code + '</span>' + it.label + '</a>';
    }).join('');
    return (
      '<a class="skip-link" href="#main">跳到主内容</a>' +
      '<header class="site-header" data-ac="AC-003">' +
      '<div class="container header-inner">' +
      '<a class="brand" href="#/" aria-label="AICOGLAB 首页"><span class="brand-mark">' + LOGO + '</span>' +
      '<span class="brand-text"><strong>AICOGLAB</strong><small>' + BRAND_TAGLINE + '</small></span></a>' +
      '<nav class="desktop-nav" aria-label="主导航">' + desktop + '</nav>' +
      '<div class="header-actions">' +
      '<div class="theme-switch" role="group" aria-label="主题切换">' +
      '<button type="button" data-theme-set="light" aria-label="亮色主题" title="亮色主题">' + SUN + '</button>' +
      '<button type="button" data-theme-set="dark" aria-label="暗色主题" title="暗色主题">' + MOON + '</button></div>' +
      '<button class="search-trigger" type="button" data-search-demo><span>搜索</span><kbd>⌘K</kbd></button>' +
      '<button class="nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-controls="mobile-nav" aria-label="打开导航菜单"><span></span><span></span></button>' +
      '</div></div>' +
      '<div class="mobile-nav" id="mobile-nav" data-mobile-nav><nav aria-label="移动端导航">' + mobile + '</nav></div>' +
      '</header>'
    );
  }

  function siteFooter() {
    var works = publishedWorks().slice(0, 3);
    var workLinks = works.map(function (w) {
      // unslop-anything-ignore template-punctuation（生产页脚 WORKS 列「作品名 ↗」外链样式，AC-003 口径）
      return '<a href="' + esc(w.linkUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(w.name) + ' ↗</a>';
    }).join('');
    return (
      '<footer class="site-footer" data-ac="AC-003"><div class="container footer-grid">' +
      '<div class="footer-brand">' +
      '<a class="brand" href="#/" aria-label="AICOGLAB 首页"><span class="brand-mark">' + LOGO + '</span>' +
      '<span class="brand-text"><strong>AICOGLAB</strong><small>' + BRAND_TAGLINE + '</small></span></a>' +
      '<p>左手人文，右手科技。<br>造小而美的工具，记录构建它们的过程。</p>' +
      // unslop-anything-ignore staccato-slogan（生产页脚坐标行原文）
      '<div class="footer-coords">' + BRAND_TAGLINE + '</div></div>' +
      '<div class="footer-col"><span class="footer-label">SITEMAP / 站点</span>' +
      '<a href="#/">首页</a><a href="#/works">作品</a><a href="#/blog">文章</a><a href="#/about">关于</a><a href="#/admin/works">后台</a></div>' +
      '<div class="footer-col"><span class="footer-label">WORKS / 作品</span>' +
      // unslop-anything-ignore template-punctuation（「全部作品 ↗」为 AC-003 明文口径；空态兜底同款）
      (workLinks || '<a href="#/works">作品索引 ↗</a>') + '<a href="#/works">全部作品 ↗</a></div>' +
      '<div class="footer-col"><span class="footer-label">COLOPHON / 版记</span>' +
      '<p class="footer-note">Astro + Payload + PostgreSQL。<br>本地优先，静态优先，不追踪读者。</p></div>' +
      '</div><div class="container footer-bottom">' +
      '<span class="footer-copy">© 2026 AICOGLAB · aicoglab.com</span>' +
      '<div class="footer-beian"><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">鲁ICP备2026067850号-2</a>' +
      '<span aria-hidden="true">·</span>' +
      '<a href="https://beian.mps.gov.cn/#/query/webSearch?code=37070002001304" target="_blank" rel="noopener noreferrer">鲁公网安备37070002001304号</a></div>' +
      '<button type="button" class="to-top" data-top>回到顶部 ↑</button>' +
      '</div></footer>'
    );
  }

  /* ---------- 公共交互 ---------- */
  function wireCommon() {
    document.querySelectorAll('[data-nav-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nav = document.querySelector('[data-mobile-nav]');
        var open = nav.classList.toggle('is-open');
        btn.classList.toggle('is-active', open);
        btn.setAttribute('aria-expanded', String(open));
        btn.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
        document.body.classList.toggle('nav-open', open);
      });
    });
    document.querySelectorAll('[data-mobile-nav] a').forEach(function (a) {
      a.addEventListener('click', function () { closeMobileNav(); });
    });
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape') { closeMobileNav(); document.removeEventListener('keydown', onEsc); }
    });
    document.querySelectorAll('[data-theme-set]').forEach(function (btn) {
      btn.addEventListener('click', function () { setTheme(btn.getAttribute('data-theme-set')); });
    });
    document.querySelectorAll('[data-search-demo]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        toast('站内搜索即将上线。实现后空态文案将同步改为「文章列表与作品索引」（AC-003）。');
      });
    });
    document.querySelectorAll('[data-top]').forEach(function (btn) {
      btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    });
    document.querySelectorAll('[data-dismiss-redirect]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.redirectFrom = null;
        var n = document.querySelector('.redirect-note');
        if (n) n.remove();
      });
    });
    syncThemeButtons();
  }
  function closeMobileNav() {
    var nav = document.querySelector('[data-mobile-nav]');
    if (nav) nav.classList.remove('is-open');
    document.body.classList.remove('nav-open');
    var t = document.querySelector('[data-nav-toggle]');
    if (t) { t.classList.remove('is-active'); t.setAttribute('aria-expanded', 'false'); t.setAttribute('aria-label', '打开导航菜单'); }
  }
  function syncThemeButtons() {
    var t = currentTheme();
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === t));
    });
  }
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('feat006-theme', t); } catch (e) { /* file:// 可能不可用 */ }
    syncThemeButtons();
  }
  try {
    if (localStorage.getItem('feat006-theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) { /* ignore */ }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var zone = document.getElementById('toasts');
    zone.innerHTML = '<div class="site-toast is-visible">' + esc(msg) + '</div>';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      var t = zone.querySelector('.site-toast');
      if (t) t.classList.remove('is-visible');
    }, 3600);
  }

  /* ---------- 原型工具面板（非设计范围） ---------- */
  function initPanel() {
    var sel = document.getElementById('pp-route');
    sel.addEventListener('change', function () { location.hash = sel.value; });
    var links = document.getElementById('pp-legacy');
    links.innerHTML =
      '<button type="button" data-legacy="/products">模拟访问 /products</button>' +
      '<button type="button" data-legacy="/products/navalism">模拟访问 /products/navalism</button>';
    links.querySelectorAll('[data-legacy]').forEach(function (b) {
      b.addEventListener('click', function () { location.hash = '#' + b.getAttribute('data-legacy'); });
    });
    document.querySelectorAll('#pp [data-toggle-group]').forEach(function (group) {
      group.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-toggle-value]');
        if (!btn) return;
        var key = group.getAttribute('data-toggle-group');
        var val = btn.getAttribute('data-toggle-value');
        if (key === 'worksState') state.worksState = val;
        if (key === 'blogState') state.blogState = val;
        if (key === 'aboutChannels') state.aboutChannels = (val === 'on');
        if (key === 'adminRole') state.adminRole = val;
        group.querySelectorAll('[data-toggle-value]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        render({ keepScroll: false });
      });
    });
    document.getElementById('pp-reset').addEventListener('click', function () {
      state = freshState();
      document.querySelectorAll('#pp [data-toggle-group]').forEach(function (group) {
        group.querySelectorAll('[data-toggle-value]').forEach(function (b, idx) {
          b.setAttribute('aria-pressed', String(idx === 0));
        });
      });
      render();
      toast('演示数据已重置为初始状态');
    });
    document.getElementById('pp-guide').addEventListener('click', function () { location.hash = '#/guide'; });
  }

  /* ---------- 对外 API ---------- */
  var PROTO = {
    esc: esc, pad: pad, fmtDate: fmtDate,
    get state() { return state; },
    publishedWorks: publishedWorks,
    tagCounts: tagCounts,
    register: register,
    render: render,
    rerender: rerenderKeepScroll,
    toast: toast,
    siteHeader: siteHeader,
    siteFooter: siteFooter,
    LOGO: LOGO
  };
  window.PROTO = PROTO;

  document.addEventListener('DOMContentLoaded', function () {
    if (!location.hash) location.replace('#/');
    window.addEventListener('hashchange', function () { state.redirectFrom = null; render(); });
    initPanel();
    render();
  });
})();
