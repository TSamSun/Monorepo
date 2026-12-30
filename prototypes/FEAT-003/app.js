/* ==========================================================================
 * FEAT-003 原型 · 核心：状态 / 工具 / 路由 / 外壳 / 登录 / Dashboard /
 * 文章列表与编辑 / 产品列表与编辑
 * 纯原生 JS，离线可运行；仅用于交互演示，不请求任何网络资源。
 * ========================================================================== */
(function () {
'use strict';
const P = (window.PROTO = window.PROTO || {});

/* ---------------- 状态 ---------------- */
P.state = {
  loggedIn: true,          // 演示默认已登录；「查看登录页」会置为未登录
  viewer: 'admin',         // admin | viewer（只读演示，对应 禁用/无权限 状态）
  locale: 'zh',
  posts: { status: 'all', q: '', page: 1, demo: 'normal', selected: [] },
  products: { status: 'all', q: '', demo: 'normal' },
  media: { mode: 'grid', source: 'all', q: '', demo: 'normal', uploads: null, missAlt: false },
  ai: { demo: 'normal', tests: {} },
  stock: { demo: 'normal', tests: {} },
  postEditDemo: { demo: 'normal' },
  users: { demo: 'normal' },
  settings: { demo: 'normal' },
  postEdit: null,
  productEdit: null,
};

P.data = {
  posts: P.posts.slice(),
  products: P.products.slice(),
  media: P.media.slice(),
  aiProviders: P.aiProviders.map((x) => ({ ...x })),
  stockProviders: P.stockProviders.map((x) => ({ ...x })),
  users: P.users.slice(),
  channels: P.channels.map((x) => ({ ...x })),
};

/* ---------------- 工具 ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
P.esc = esc;

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5-9 9"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  library: '<path d="M4 4v16M8 4v16"/><rect x="12" y="4" width="8" height="16" rx="1"/><path d="M15 8h2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><path d="M16 5a3.5 3.5 0 0 1 0 6.5"/><path d="M17.5 14.5a5.5 5.5 0 0 1 3.5 5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s.3-2 1.5-2H18a3 3 0 0 0 3-3 9 9 0 0 0-9-8z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="10.5" r="1"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12.5l5 5L20 7"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><circle cx="12" cy="18" r="0.6" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.6" fill="currentColor"/>',
  pencil: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 20z"/><path d="M13.5 7.5l3 3"/>',
  eye: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>',
  upload: '<path d="M12 17V4"/><path d="M6 9l6-6 6 6"/><path d="M4 20h16"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18-3-4-3-14.5 0-18z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4L10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9-4.3-4.1 5.9-.8z"/>',
  gridv: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
  listv: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
  wand: '<path d="M4 20L15 9"/><path d="M13 7l4 4"/><path d="M18 2v3M21.5 5.5l-2.5 1.5M14 4.5l2.5 1.5"/>',
  key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8 2 2-2 2 2 2-2 2-2-2-4 4"/>',
};
P.icon = (name, cls) =>
  `<svg class="${cls || 'ico'}" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

P.toast = function (msg, type) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast toast--' + (type || 'info');
  el.setAttribute('role', 'status');
  el.innerHTML = `${P.icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info')}<span>${esc(msg)}</span><button type="button" data-act="toast-close" aria-label="关闭提示">${P.icon('x')}</button>`;
  box.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.remove(); }, 3600);
};

P.canEdit = () => P.state.viewer === 'admin';

/* ---------------- 弹层（modal / drawer） ---------------- */
P.closeOverlay = function () {
  const o = document.getElementById('overlayRoot');
  if (o) o.innerHTML = '';
  document.body.style.overflow = '';
  if (P._lastFocus) { try { P._lastFocus.focus(); } catch (e) {} P._lastFocus = null; }
};
function openOverlay(inner) {
  P._lastFocus = document.activeElement;
  const root = document.getElementById('overlayRoot');
  root.innerHTML = inner;
  document.body.style.overflow = 'hidden';
  const f = root.querySelector('input:not([type=hidden]), button, textarea, select, [tabindex]');
  if (f) f.focus();
}
P.modal = function ({ title, body, foot, wide }) {
  openOverlay(
    `<div class="overlay" data-act="overlay-bg">
      <div class="modal"${wide ? ' style="width:min(760px,100%)"' : ''} role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal__head"><h2 class="modal__title">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-act="overlay-close" aria-label="关闭">${P.icon('x')}</button></div>
        <div class="modal__body">${body}</div>
        ${foot ? `<div class="modal__foot">${foot}</div>` : ''}
      </div>
    </div>`
  );
};
P.drawer = function (title, body, foot) {
  openOverlay(
    `<div class="overlay" style="justify-content:flex-end;align-items:stretch;padding:0" data-act="overlay-bg">
      <div class="side-drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="side-drawer__head"><h2 class="modal__title" style="font-size:var(--fs-lg)">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-act="overlay-close" aria-label="关闭">${P.icon('x')}</button></div>
        <div class="side-drawer__body">${body}</div>
        ${foot ? `<div class="side-drawer__foot">${foot}</div>` : ''}
      </div>
    </div>`
  );
};
P.confirm = function (title, message, onYes, yesText, danger) {
  P.modal({
    title,
    body: `<p style="color:var(--gray-700)">${message}</p>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">取消</button>
      <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-act="confirm-yes">${esc(yesText || '确定')}</button>`,
  });
  P._confirmYes = onYes;
};

/* ---------------- 通用小组件 ---------------- */
function demoStrip(scope, opts) {
  if (P._noDemo) return '';
  const cur = P.state[scope].demo;
  return `<div class="notice" style="margin-bottom:var(--sp-3)">
    <strong>原型状态演示</strong>
    <span class="filter-tabs" role="group" aria-label="演示状态切换">
      ${opts.map(([v, l]) => `<button type="button" data-act="demo" data-scope="${scope}" data-val="${v}" aria-selected="${cur === v}" ${cur === v ? 'aria-pressed="true"' : ''} style="border:1px solid ${cur === v ? 'var(--brand-700)' : 'var(--gray-300)'};background:${cur === v ? 'var(--brand-700)' : 'var(--surface)'};color:${cur === v ? '#fff' : 'var(--gray-600)'};border-radius:var(--r-full);padding:3px 10px;font-size:var(--fs-xs);cursor:pointer">${l}</button>`).join('')}
    </span>
    <span style="margin-left:auto">切换下方区域的状态展示（模拟接口不同返回）</span>
  </div>`;
}
P.demoStrip = demoStrip;

function emptyState({ icon, title, desc, action }) {
  return `<div class="empty" data-ac="AC-004">
    ${P.icon(icon, 'empty__art').replace('<svg', '<svg stroke-width="1.2" width="88" height="88"')}
    <p class="empty__title">${esc(title)}</p>
    <p class="empty__desc">${esc(desc)}</p>
    ${action || ''}
  </div>`;
}
P.emptyState = emptyState;

function errorState(scope, retryLabel) {
  return `<div class="empty">
    ${P.icon('alert').replace('<svg', '<svg stroke-width="1.2" width="72" height="72" style="color:var(--danger)"')}
    <p class="empty__title">列表加载失败</p>
    <p class="empty__desc">接口请求超时（HTTP 504，示意错误）。已保留当前筛选条件，重试后自动恢复。</p>
    <button type="button" class="btn btn--primary" data-act="demo-retry" data-scope="${scope}">${P.icon('clock')}${esc(retryLabel || '重新加载')}</button>
  </div>`;
}
P.errorState = errorState;

function skeletonRows(n, cols) {
  let out = '';
  for (let i = 0; i < n; i++) out += `<div class="skel-tr">${Array.from({ length: cols }, () => '<div class="skel skel-line"></div>').join('')}</div>`;
  return `<div aria-busy="true" aria-label="加载中">${out}</div>`;
}
P.skeletonRows = skeletonRows;

function statusBadge(s) {
  return s === 'published'
    ? '<span class="badge badge--published"><span class="dot"></span>已发布</span>'
    : '<span class="badge badge--draft"><span class="dot"></span>草稿</span>';
}
P.statusBadge = statusBadge;

/* ---------------- 导航结构与路由 ---------------- */
const NAV = [
  { label: '概览', items: [{ r: 'dashboard', ico: 'dashboard', name: '仪表盘' }] },
  { label: '内容', items: [{ r: 'posts', ico: 'doc', name: '文章', n: () => P.data.posts.length }, { r: 'products', ico: 'box', name: '产品', n: () => P.data.products.length }] },
  { label: '素材', items: [{ r: 'media', ico: 'image', name: '媒体库', n: () => P.data.media.length }] },
  { label: '配置', items: [{ r: 'settings', ico: 'settings', name: '站点设置' }, { r: 'providers/ai', ico: 'wand', name: 'AI 供应商', n: () => P.data.aiProviders.length }, { r: 'providers/stock', ico: 'library', name: '图库供应商', n: () => P.data.stockProviders.length }] },
  { label: '系统', items: [{ r: 'users', ico: 'users', name: '用户管理', n: () => P.data.users.length }] },
  { label: '设计与规划（原型专属）', items: [{ r: 'tokens', ico: 'palette', name: '设计 Token 规范' }, { r: 'roadmap', ico: 'map', name: '分期路线图' }] },
];
P.NAV = NAV;

const CRUMBS = {
  dashboard: ['仪表盘'], posts: ['内容', '文章'], products: ['内容', '产品'], media: ['素材', '媒体库'],
  'providers/ai': ['配置', 'AI 供应商'], 'providers/stock': ['配置', '图库供应商'],
  users: ['系统', '用户管理'], settings: ['配置', '站点设置'], tokens: ['设计 Token 规范'], roadmap: ['分期路线图'],
};

function parseRoute() {
  const raw = (location.hash || '#/dashboard').replace(/^#\/?/, '');
  return raw.split('/').filter(Boolean); // e.g. ['posts','edit','12']
}

function render() {
  const seg = parseRoute();
  const name = seg.join('/');
  P.state.route = name;
  const app = document.getElementById('app');

  if (!P.state.loggedIn && name !== 'login') { location.hash = '#/login'; return; }
  if (name === 'login') { app.innerHTML = viewLogin(); document.title = '登录 · AICOGLAB 内容后台（原型）'; return; }

  const page = {
    dashboard: viewDashboard, posts: viewPosts, products: viewProducts, media: viewMedia,
    'providers/ai': viewAiProviders, 'providers/stock': viewStockProviders, users: viewUsers,
    settings: viewSettings, tokens: viewTokens, roadmap: viewRoadmap,
  }[name] || viewDashboard;
  const seg0 = seg[0] || 'dashboard';
  if (seg0 === 'posts' && seg[1] === 'edit') { app.innerHTML = shell(viewPostEdit(seg[2])); }
  else if (seg0 === 'products' && seg[1] === 'edit') { app.innerHTML = shell(viewProductEdit(seg[2])); }
  else app.innerHTML = shell(page());

  document.title = ({
    dashboard: '仪表盘', posts: '文章', products: '产品', media: '媒体库', 'providers/ai': 'AI 供应商',
    'providers/stock': '图库供应商', users: '用户管理', settings: '站点设置', tokens: '设计 Token', roadmap: '分期路线图',
  }[name] || '文章') + ' · AICOGLAB 内容后台（原型）';
  const m = document.getElementById('main');
  if (m) m.focus();
}
P.render = render;

/* ---------------- 外壳 ---------------- */
function shell(contentHtml) {
  const seg = parseRoute();
  const here = seg[0] === 'posts' ? 'posts' : seg[0] === 'products' ? 'products' : seg.join('/');
  const crumb = here === 'posts/edit' || seg[1] === 'edit' ? ['内容', '文章', '编辑'] : CRUMBS[here] || ['页面'];
  const ro = P.state.viewer === 'viewer';
  return `
  <div class="shell" data-ac="AC-001 AC-002 AC-008">
    <a class="skip-link" href="#main">跳到主内容</a>
    <aside class="sidebar" id="sidebar" aria-label="后台导航">
      <div class="brand">
        <div class="brand__mark" aria-hidden="true">AC</div>
        <div>
          <div class="brand__name">AICOGLAB</div>
          <div class="brand__sub">内容管理后台 · 改版原型</div>
        </div>
      </div>
      <nav class="nav">
        ${NAV.map((g) => `
          <div class="nav__group" role="group" aria-label="${esc(g.label)}">
            <div class="nav__group-label">${esc(g.label)}</div>
            ${g.items.map((it) => `
              <a class="nav__item" href="#/${it.r}" ${here === it.r ? 'aria-current="page"' : ''}>
                ${P.icon(it.ico, 'nav__icon')}<span>${esc(it.name)}</span>
                ${it.n ? `<span class="nav__count">${it.n()}</span>` : ''}
              </a>`).join('')}
          </div>`).join('')}
      </nav>
      <div class="sidebar__foot">改版原型 v1 · 2026-12-29<br>Payload 3.93 · 品牌青绿轻改</div>
    </aside>
    <header class="topbar">
      <button type="button" class="hamburger" data-act="toggle-nav" aria-label="打开导航菜单" aria-expanded="false">${P.icon('menu')}</button>
      <div class="crumb" aria-label="面包屑">${crumb.map((c, i) => i === crumb.length - 1 ? `<span class="crumb__here">${esc(c)}</span>` : `<span>${esc(c)}</span><span class="crumb__sep" aria-hidden="true">/</span>`).join('')}</div>
      <div class="topbar__spacer"></div>
      ${ro ? '<span class="badge badge--warning"><span class="dot"></span>只读演示（无编辑权限）</span>' : ''}
      <div class="topbar__locale" role="group" aria-label="内容语言（为 M3 多语言预留）">
        <button type="button" aria-pressed="${P.state.locale === 'zh'}" data-act="locale" data-val="zh">中</button>
        <button type="button" aria-pressed="${P.state.locale === 'en'}" data-act="locale" data-val="en">EN</button>
      </div>
      <div class="account">
        <button type="button" class="account__btn" data-act="account-menu" aria-haspopup="true" aria-expanded="false">
          <span class="avatar" aria-hidden="true">${esc(P.meta.user.initials)}</span>
          <span>${esc(P.meta.user.email)}</span>${P.icon('down')}
        </button>
        <div class="menu" id="accountMenu" hidden>
          <div class="menu__head">${esc(P.meta.user.email)}</div>
          <button type="button" data-act="goto" data-val="#/users">账户设置</button>
          <a href="https://aicoglab.com" target="_blank" rel="noreferrer">查看网站 ${P.icon('external')}</a>
          <div class="menu__sep"></div>
          <button type="button" data-act="logout">退出登录</button>
        </div>
      </div>
    </header>
    <main class="main" id="main" tabindex="-1">
      <div class="main__inner">
        ${contentHtml}
      </div>
    </main>
    <div class="drawer-backdrop" data-act="close-nav"></div>
  </div>`;
}

/* ==========================================================
 * 登录页（AC-001 视觉统一；含校验 / 加载 / 错误状态）
 * ========================================================== */
function viewLogin() {
  return `
  <div class="login" data-ac="AC-001">
    <section class="login__hero" aria-label="品牌区">
      <div class="brand" style="border:0;padding:0">
        <div class="brand__mark" aria-hidden="true">AC</div>
        <div><div class="brand__name" style="color:#eafffb">AICOGLAB</div><div class="brand__sub" style="color:#9ad6c9">aicoglab.com/admin · 内容管理后台</div></div>
      </div>
      <div>
        <h1 class="login__headline">统一、清爽的内容工作台</h1>
        <p class="login__sub">品牌青绿设计语言 · 分组导航 · 发布流程与素材管理一体化。</p>
        <div class="login__features">
          <div class="login__feature"><span class="ico">${P.icon('doc')}</span>写作、草稿与一键发布</div>
          <div class="login__feature"><span class="ico">${P.icon('image')}</span>媒体库：上传 / 图库 / AI 生图</div>
          <div class="login__feature"><span class="ico">${P.icon('lock')}</span>供应商密钥加密存储，仅显示后 4 位</div>
        </div>
      </div>
      <p class="muted" style="color:#9ad6c9">改版原型 · 界面非最终实现（2026-12-29）</p>
    </section>
    <section class="login__form-wrap">
      <form class="login__card card" id="loginForm" data-ac="AC-001" novalidate style="padding:var(--sp-6)">
        <h2 class="login__title">登录后台</h2>
        <p class="muted" style="margin:var(--sp-1) 0 var(--sp-5)">使用管理员邮箱与密码登录</p>
        <div id="loginError"></div>
        <div class="field" id="f-login-email">
          <label class="field__label" for="login-email">邮箱 <span class="req" aria-hidden="true">*</span></label>
          <input class="input" id="login-email" name="email" type="email" autocomplete="username" placeholder="admin@aicoglab.com">
          <p class="field__error" hidden>${P.icon('alert')}${'请输入邮箱地址'}</p>
        </div>
        <div class="field" id="f-login-pass">
          <label class="field__label" for="login-pass">密码 <span class="req" aria-hidden="true">*</span></label>
          <div style="position:relative">
            <input class="input" id="login-pass" name="password" type="password" autocomplete="current-password" placeholder="••••••••" style="padding-right:44px">
            <button type="button" class="icon-btn" data-act="toggle-pass" aria-label="显示密码" style="position:absolute;right:4px;top:50%;transform:translateY(-50%)">${P.icon('eye')}</button>
          </div>
          <p class="field__error" hidden>${P.icon('alert')}${'请输入密码'}</p>
        </div>
        <label class="check" style="margin:var(--sp-2) 0 var(--sp-4)"><input type="checkbox" checked>记住我（30 天免登录）</label>
        <button type="submit" class="btn btn--primary btn--block btn--lg" id="loginSubmit">登录</button>
        <div class="login__hint">原型演示账号：<code>${esc(P.meta.demoAccount.email)}</code> / <code>${esc(P.meta.demoAccount.password)}</code><br>错误密码演示：任意其他密码会展示「邮箱或密码不正确」错误态。</div>
        <p class="login__foot">Payload 3.93 · 忘记密码请通过服务器管理员重置</p>
      </form>
    </section>
  </div>`;
}

/* ==========================================================
 * Dashboard（AC-003 / AC-002 快捷入口；数据为占位示例）
 * ========================================================== */
function viewDashboard() {
  const st = P.state.dashboardDemo || 'normal';
  const posts = P.data.posts;
  const drafts = posts.filter((x) => x._status === 'draft');
  const noAlt = P.data.media.filter((m) => !m.alt).length;
  const noKey = P.data.aiProviders.filter((x) => !x.keyLast4).length;
  const stats = [
    { ico: 'doc', num: posts.length, label: '文章总数', meta: [`已发布 ${posts.length - drafts.length}`, `草稿 ${drafts.length}`], href: '#/posts' },
    { ico: 'box', num: P.data.products.length, label: '产品总数', meta: [`已发布 ${P.data.products.filter((x) => x._status === 'published').length}`], href: '#/products' },
    { ico: 'image', num: 87, label: '媒体素材', meta: ['占位总数', `本页示例 ${P.data.media.length} 条`, `缺 alt ${noAlt}`], href: '#/media' },
    { ico: 'wand', num: P.data.aiProviders.length + P.data.stockProviders.length, label: '供应商', meta: [`AI ${P.data.aiProviders.length}`, `图库 ${P.data.stockProviders.length}`, noKey ? `${noKey} 个未配 Key` : '密钥齐备'], href: '#/providers/ai' },
  ];
  const recent = posts.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  if (st === 'loading') {
    return `<div class="dash-hello"><h1 class="page-title">仪表盘</h1></div>
      <div class="notice">正在加载统计数据…（加载态演示）</div>
      <div class="stat-grid">${Array.from({ length: 4 }, () => '<div class="card" style="height:118px"><div class="skel" style="height:100%;border-radius:var(--r-lg)"></div></div>').join('')}</div>
      <div class="card" style="margin-top:var(--sp-4)"><div class="card__body">${skeletonRows(4, 4)}</div></div>`;
  }
  return `
  <div class="dash-hello">
    <div class="page-head">
      <div class="page-head__grow">
        <h1 class="page-title">仪表盘</h1>
        <p class="page-desc">下午好，${esc(P.meta.user.email)} · 站点 <a href="https://aicoglab.com" target="_blank" rel="noreferrer">aicoglab.com ${P.icon('external')}</a></p>
      </div>
      ${P.canEdit() ? `<a class="btn btn--primary" href="#/posts/edit/new" data-ac="AC-002">${P.icon('plus')}写文章</a>` : ''}
    </div>
    <div class="notice" role="note">示例数据（占位）：实现期通过 <code>payload.find</code> 统计与 <code>/api/dashboard-stats</code> 自定义端点获取真实数量与待处理项（对应 AC-003）。</div>
  </div>
  <div class="stat-grid" data-ac="AC-003">
    ${stats.map((s) => `
      <a class="stat" href="${s.href}" style="text-decoration:none;color:inherit">
        <div class="stat__top"><span class="stat__num num">${s.num}</span><span class="stat__icon">${P.icon(s.ico)}</span></div>
        <span class="stat__label">${esc(s.label)}</span>
        <span class="stat__meta">${s.meta.map((m) => `<span class="tag">${esc(m)}</span>`).join('')}</span>
      </a>`).join('')}
  </div>
  <div class="dash-cols">
    <div style="display:grid;gap:var(--sp-4)">
      <section class="card" data-ac="AC-003">
        <div class="card__head"><h2 class="card__title">待处理事项</h2><span class="muted">按优先级示意排序</span></div>
        <div class="todo-list">
          <div class="todo-item">
            <span class="ico" style="background:var(--warning-bg);color:var(--warning)">${P.icon('doc')}</span>
            <span class="grow"><strong>${drafts.length} 篇草稿尚未发布</strong><span class="cell-sub">最近：${esc(drafts[0] ? drafts[0].title : '—')}</span></span>
            <a class="btn btn--secondary btn--sm" href="#/posts?status=draft">去处理</a>
          </div>
          <div class="todo-item">
            <span class="ico" style="background:var(--info-bg);color:var(--info)">${P.icon('image')}</span>
            <span class="grow"><strong>${noAlt} 个素材缺少 alt 文本</strong><span class="cell-sub">影响无障碍与 SEO（前台对比度/无障碍对应 AC-008）</span></span>
            <a class="btn btn--secondary btn--sm" href="#/media?miss=alt">去补全</a>
          </div>
          <div class="todo-item">
            <span class="ico" style="background:var(--danger-bg);color:var(--danger)">${P.icon('key')}</span>
            <span class="grow"><strong>${noKey} 个供应商未配置 API Key</strong><span class="cell-sub">本地 Ollama 可不填 Key；Napkin 必须填写</span></span>
            <a class="btn btn--secondary btn--sm" href="#/providers/ai">去配置</a>
          </div>
        </div>
      </section>
      <section class="card" data-ac="AC-003">
        <div class="card__head"><h2 class="card__title">最近更新</h2><a class="btn btn--ghost btn--sm" href="#/posts">查看全部</a></div>
        <div>
          ${recent.map((p) => `
            <div class="recent-item">
              ${statusBadge(p._status)}
              <span class="grow"><a href="#/posts/edit/${p.id}">${esc(p.title)}</a></span>
              <span class="muted num">${esc(p.updatedAt)}</span>
            </div>`).join('')}
        </div>
      </section>
    </div>
    <div style="display:grid;gap:var(--sp-4)">
      <section class="card" data-ac="AC-002">
        <div class="card__head"><h2 class="card__title">快捷入口</h2><span class="muted">≤2 次点击</span></div>
        <div class="card__body">
          <div class="quick-grid">
            <a class="quick" href="#/posts/edit/new">${P.icon('pencil')}<span>写文章<small>进入编辑页 / 沉浸写作</small></span></a>
            <a class="quick" href="#/media">${P.icon('upload')}<span>上传素材<small>本地 / 图库 / AI 生图</small></span></a>
            <a class="quick" href="#/providers/ai">${P.icon('wand')}<span>AI 供应商<small>文本 / 配图 / 生图</small></span></a>
            <a class="quick" href="#/settings">${P.icon('settings')}<span>站点设置<small>社交渠道与展示位</small></span></a>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="card__head"><h2 class="card__title">系统状态</h2></div>
        <div class="card__body" style="display:grid;gap:var(--sp-2);font-size:var(--fs-sm)">
          <div class="side-row"><span>前台站点</span><span class="badge badge--published"><span class="dot"></span>正常（示意）</span></div>
          <div class="side-row"><span>COS 对象存储</span><span class="badge badge--published"><span class="dot"></span>已连接（示意）</span></div>
          <div class="side-row"><span>默认文本模型</span><span class="badge badge--default">DeepSeek · deepseek-chat</span></div>
          <div class="side-row"><span>默认生图模型</span><span class="badge badge--default">gpt-image-1</span></div>
        </div>
      </section>
    </div>
  </div>`;
}

/* ==========================================================
 * 列表通用：搜索过滤
 * ========================================================== */
function matchQ(row, q, keys) {
  if (!q) return true;
  const s = q.toLowerCase();
  return keys.some((k) => String(row[k] || '').toLowerCase().includes(s));
}
P.matchQ = matchQ;

/* ==========================================================
 * 文章列表（AC-004）
 * ========================================================== */
function viewPosts() {
  const s = P.state.posts;
  const counts = { all: P.data.posts.length, draft: P.data.posts.filter((x) => x._status === 'draft').length, published: P.data.posts.filter((x) => x._status === 'published').length };
  return `
  <div class="page-head" data-ac="AC-004">
    <div class="page-head__grow">
      <h1 class="page-title">文章</h1>
      <p class="page-desc">文章支持草稿与发布；发布后无需重建，前台 SSR 页面立即生效。</p>
    </div>
    ${P.canEdit() ? `<a class="btn btn--primary" href="#/posts/edit/new">${P.icon('plus')}新建文章</a>` : '<span class="badge badge--warning">只读：无新建权限（演示）</span>'}
  </div>
  ${P.canEdit() ? '' : `<div class="alert alert--warning">${P.icon('alert')}<div class="alert__body">当前为<只读演示>角色：新建、编辑、删除与批量操作均不可用，仅可查看列表与预览。</div></div>`.replace('<只读演示>', '「只读演示」')}
  ${demoStrip('posts', [['normal', '正常'], ['loading', '加载'], ['empty', '空数据'], ['error', '错误']])}
  <section class="card" data-ac="AC-004">
    <div class="toolbar" style="border-top:0">
      <div class="filter-tabs" role="tablist" aria-label="按发布状态筛选">
        ${[['all', '全部'], ['draft', '草稿'], ['published', '已发布']].map(([v, l]) =>
          `<button type="button" role="tab" aria-selected="${s.status === v}" data-act="post-filter" data-val="${v}">${l}<span class="n">${counts[v]}</span></button>`).join('')}
      </div>
      <div class="search" data-ac="AC-004">
        ${P.icon('search')}
        <input type="search" id="postSearch" placeholder="搜索标题 / slug / 标签…" aria-label="搜索文章" value="${esc(s.q)}" data-live="post-search">
        ${s.q ? '<button type="button" class="icon-btn" data-act="post-clear-q" aria-label="清空搜索">' + P.icon('x') + '</button>' : ''}
      </div>
      <span class="muted" id="postCount" aria-live="polite"></span>
    </div>
    ${s.selected.length && P.canEdit() ? `
      <div class="bulkbar" data-ac="AC-004">
        <strong class="num">已选 ${s.selected.length} 篇</strong>
        <button type="button" class="btn btn--secondary btn--sm" data-act="bulk-publish">${P.icon('check')}批量发布</button>
        <button type="button" class="btn btn--danger btn--sm" data-act="bulk-delete">${P.icon('trash')}批量删除</button>
        <button type="button" class="btn btn--ghost btn--sm" data-act="bulk-clear">取消选择</button>
      </div>` : ''}
    <div id="postTable">${postTableHtml()}</div>
  </section>`;
}

function postRows() {
  const s = P.state.posts;
  let rows = P.data.posts.filter((p) => (s.status === 'all' || p._status === s.status) && matchQ(p, s.q, ['title', 'slug', 'tags']));
  return rows;
}

function postTableHtml() {
  const s = P.state.posts;
  if (s.demo === 'loading') return skeletonRows(6, 4);
  if (s.demo === 'error') return errorState('posts');
  let rows = postRows();
  if (s.demo === 'empty') {
    return emptyState({ icon: 'doc', title: '还没有文章', desc: '创作第一篇内容，或从 Markdown 文件导入已有草稿。', action: P.canEdit() ? '<a class="btn btn--primary" href="#/posts/edit/new">' + P.icon('plus') + '新建文章</a>' : '' });
  }
  if (!rows.length) {
    return emptyState({ icon: 'search', title: `没有找到与「${s.q}」匹配的文章`, desc: '换个关键词试试，或清空搜索与状态筛选查看全部内容。', action: '<button type="button" class="btn btn--secondary" data-act="post-clear-all">清空筛选条件</button>' });
  }
  const per = 6;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  if (s.page > pages) s.page = pages;
  const page = rows.slice((s.page - 1) * per, s.page * per);
  const allChecked = page.length && page.every((p) => s.selected.includes(p.id));
  return `
  <div class="table-wrap">
    <table class="data">
      <thead><tr>
        ${P.canEdit() ? `<th style="width:36px"><input type="checkbox" data-act="post-check-all" ${allChecked ? 'checked' : ''} aria-label="全选本页"></th>` : ''}
        <th>标题</th><th>状态</th><th>发布时间</th><th>更新时间</th><th style="text-align:right">操作</th>
      </tr></thead>
      <tbody>
        ${page.map((p) => `
        <tr class="${p._status === 'draft' ? 'is-dim' : ''}" data-ac="AC-004">
          ${P.canEdit() ? `<td><input type="checkbox" data-act="post-check" data-id="${p.id}" ${s.selected.includes(p.id) ? 'checked' : ''} aria-label="选择《${esc(p.title)}》"></td>` : ''}
          <td>
            <span class="cell-title"><a href="#/posts/edit/${p.id}">${esc(p.title)}</a>
            <span class="cell-sub">/${esc(p.slug)}${p.tags && p.tags.length ? ' · ' + p.tags.map((t) => esc(t)).join(' / ') : ''}</span></span>
          </td>
          <td>${statusBadge(p._status)}</td>
          <td class="num muted">${esc(p.publishedAt || '—')}</td>
          <td class="num muted">${esc(p.updatedAt)}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn--secondary btn--sm" ${P.canEdit() ? '' : 'disabled aria-disabled="true"'} data-act="post-edit" data-id="${p.id}">编辑</button>
              <button type="button" class="btn btn--secondary btn--sm" data-act="post-preview" data-id="${p.id}" title="使用预览令牌打开草稿预览">预览</button>
              <button type="button" class="btn btn--danger btn--sm" ${P.canEdit() ? '' : 'disabled aria-disabled="true"'} data-act="post-del" data-id="${p.id}" aria-label="删除《${esc(p.title)}》">${P.icon('trash')}</button>
            </div>
          </td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div class="pagination">
    <span>共 <strong class="num">${rows.length}</strong> 篇 · 第 ${s.page} / ${pages} 页</span>
    <div class="pagination__pages">
      <button type="button" class="page-btn" data-act="post-page" data-val="${s.page - 1}" ${s.page <= 1 ? 'disabled' : ''} aria-label="上一页">${P.icon('left')}</button>
      ${Array.from({ length: pages }, (_, i) => `<button type="button" class="page-btn" data-act="post-page" data-val="${i + 1}" ${s.page === i + 1 ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('')}
      <button type="button" class="page-btn" data-act="post-page" data-val="${s.page + 1}" ${s.page >= pages ? 'disabled' : ''} aria-label="下一页">${P.icon('right')}</button>
    </div>
  </div>`;
}

function refreshPostTable() {
  const t = document.getElementById('postTable');
  if (t) t.innerHTML = postTableHtml();
  const c = document.getElementById('postCount');
  if (c) c.textContent = `筛选出 ${postRows().length} 篇`;
}

/* ==========================================================
 * 文章编辑（AC-005）
 * ========================================================== */
function newPostForm() {
  return {
    id: null, title: '', slug: '', excerpt: '', format: 'markdown', body: '',
    coverUrl: '', coverAlt: '', tags: [], _status: 'draft', publishedAt: '',
    seoTitle: '', seoDesc: '', ogImage: '', noindex: false,
    errors: {}, dirty: false, saving: false, publishing: false, savedAt: '',
  };
}
P.newPostForm = newPostForm;

function ensurePostEdit(idSeg) {
  const s = P.state;
  const key = idSeg || 'new';
  if (s.postEdit && s.postEdit._key === key) return s.postEdit;
  let f;
  if (!idSeg || idSeg === 'new') f = newPostForm();
  else {
    const p = P.data.posts.find((x) => String(x.id) === idSeg);
    f = p ? { ...newPostForm(), id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, format: p.format, body: p._status === 'draft' ? '' : '（此处为已发布正文的示意节选…）', _status: p._status, publishedAt: p.publishedAt, tags: (p.tags || []).slice(), dirty: false } : newPostForm();
  }
  f._key = key;
  s.postEdit = f;
  return f;
}

function fieldErr(f, name, msg) { f.errors[name] = msg; }
function validatePost(f, publish) {
  f.errors = {};
  if (!f.title.trim()) fieldErr(f, 'title', '标题为必填项');
  if (!f.slug.trim()) fieldErr(f, 'slug', 'Slug 为必填项');
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim())) fieldErr(f, 'slug', 'slug 只能包含小写字母、数字和连字符');
  if (f.slug.trim() && P.data.posts.some((p) => p.slug === f.slug.trim() && p.id !== f.id)) fieldErr(f, 'slug', '该 slug 已被其他文章占用（唯一性校验）');
  if (!f.body.trim()) fieldErr(f, 'body', f.format === 'markdown' ? 'Markdown 正文不能为空' : 'Lexical 正文不能为空');
  if (publish) {
    if (!f.excerpt.trim()) fieldErr(f, 'excerpt', '发布前建议填写摘要（用于列表与 SEO 描述）');
    if (!f.publishedAt) f.publishedAt = new Date().toISOString().slice(0, 10);
  }
  return Object.keys(f.errors).length === 0;
}
P.validatePost = validatePost;

function viewPostEdit(idSeg) {
  const f = ensurePostEdit(idSeg);
  const ro = !P.canEdit();
  const errCount = Object.keys(f.errors).length;
  const dis = (b) => (ro || b ? 'disabled' : '');
  const title = f.title.trim() || (f.id ? '未命名文章' : '未保存的新文章');
  const seoLen = (f.seoTitle || f.title).trim().length;
  return `
  <div data-ac="AC-005">
    <div class="edit-bar" role="toolbar" aria-label="文档操作区">
      <a class="btn btn--ghost btn--sm" href="#/posts" aria-label="返回文章列表">${P.icon('left')}文章</a>
      <span class="edit-bar__doc">${esc(title)}</span>
      ${statusBadge(f._status)}
      ${f.dirty ? '<span class="save-status"><span class="dirty-dot" aria-hidden="true"></span>有未保存更改</span>' : f.savedAt ? `<span class="save-status">已保存 · ${esc(f.savedAt)}</span>` : ''}
      <span style="flex:1"></span>
      <button type="button" class="btn btn--secondary btn--sm" data-act="immersive" ${dis()} title="全屏沉浸写作，正文与元数据分开（现有能力保留）">${P.icon('wand')}沉浸写作</button>
      <button type="button" class="btn btn--secondary btn--sm" data-act="post-preview-cur">${P.icon('eye')}预览草稿</button>
      <button type="button" class="btn btn--secondary" data-act="post-save" ${dis(f.saving)}>${f.saving ? '<span class="spin"></span>保存中…' : '保存草稿'}</button>
      <button type="button" class="btn btn--primary" data-act="post-publish" ${dis(f.publishing || f._status === 'published')}>${f.publishing ? '<span class="spin"></span>发布中…' : f._status === 'published' ? '已发布' : '发布'}</button>
    </div>

    ${ro ? `<div class="alert alert--warning">${P.icon('alert')}<div class="alert__body">只读演示角色：字段不可编辑，保存/发布按钮已禁用（无权限状态）。</div></div>` : ''}
    ${errCount ? `
      <div class="alert alert--error" role="alert" data-ac="AC-005" id="errSummary">
        ${P.icon('alert')}
        <div class="alert__body">
          <strong>保存失败：有 ${errCount} 个问题需要处理</strong>（已填内容未丢失，修正后可直接重试）
          <ul class="alert__list">
            ${Object.entries(f.errors).map(([k, m]) => `<li><a href="#f-${k}" data-act="focus-field" data-val="f-${k}">${esc(m)}</a></li>`).join('')}
          </ul>
        </div>
      </div>` : ''}

    <div class="form-grid">
      <div class="card">
        <div class="tabs" role="tablist" aria-label="信息分区">
          <button role="tab" aria-selected="${f.tab !== 'publish' && f.tab !== 'seo'}" data-act="post-tab" data-val="content" id="tab-content">内容</button>
          <button role="tab" aria-selected="${f.tab === 'publish'}" data-act="post-tab" data-val="publish" id="tab-publish">发布</button>
          <button role="tab" aria-selected="${f.tab === 'seo'}" data-act="post-tab" data-val="seo" id="tab-seo">SEO</button>
        </div>
        <div class="card__body" role="tabpanel">
        ${(f.tab || 'content') === 'content' ? `
          <div class="field${f.errors.title ? ' has-error' : ''}" id="wrap-title">
            <label class="field__label" for="f-title">标题 <span class="req">*</span></label>
            <input class="input" id="f-title" data-model="title" value="${esc(f.title)}" ${dis()} placeholder="文章标题" aria-describedby="${f.errors.title ? 'e-title' : ''}">
            ${f.errors.title ? `<p class="field__error" id="e-title">${P.icon('alert')}${esc(f.errors.title)}</p>` : ''}
          </div>
          <div class="field${f.errors.slug ? ' has-error' : ''}" id="wrap-slug">
            <label class="field__label" for="f-slug">Slug <span class="req">*</span></label>
            <input class="input" id="f-slug" data-model="slug" value="${esc(f.slug)}" ${dis()} placeholder="hello-world" autocomplete="off">
            <p class="field__help">URL 片段，仅小写字母、数字和连字符；保存时自动转小写并校验唯一。</p>
            ${f.errors.slug ? `<p class="field__error" id="e-slug">${P.icon('alert')}${esc(f.errors.slug)}</p>` : ''}
          </div>
          <div class="field${f.errors.excerpt ? ' has-error' : ''}" id="wrap-excerpt">
            <label class="field__label" for="f-excerpt">摘要</label>
            <textarea class="textarea" id="f-excerpt" data-model="excerpt" rows="3" ${dis()} maxlength="300" placeholder="列表与 SEO 默认描述使用；留空时回退到正文摘要或标题">${esc(f.excerpt)}</textarea>
            <p class="field__count">${f.excerpt.length}/300</p>
            ${f.errors.excerpt ? `<p class="field__error">${P.icon('alert')}${esc(f.errors.excerpt)}</p>` : ''}
          </div>
          <div class="field">
            <label class="field__label" for="f-format">正文格式</label>
            <select class="select" id="f-format" data-model="format" ${dis()} style="max-width:280px">
              <option value="markdown" ${f.format === 'markdown' ? 'selected' : ''}>Markdown</option>
              <option value="lexical" ${f.format === 'lexical' ? 'selected' : ''}>Lexical 富文本</option>
            </select>
            <p class="field__help">切换格式只改变渲染来源，不会删除另一字段内容（与现实现一致）。${P.state.locale === 'en' ? '<span class="badge badge--info">英文版本地化字段示意</span>' : ''}</p>
          </div>
          <div class="field${f.errors.body ? ' has-error' : ''}" id="wrap-body">
            <label class="field__label">正文（${f.format === 'markdown' ? 'Markdown' : 'Lexical 模拟'}） <span class="req">*</span></label>
            <div class="rich-sim" data-ac="AC-005">
              <div class="rich-sim__bar" role="toolbar" aria-label="正文工具栏（示意）">
                <button type="button" disabled title="示意按钮">B</button><button type="button" disabled title="示意按钮"><em>I</em></button>
                <button type="button" disabled title="示意按钮">H2</button><button type="button" disabled title="示意按钮">{ } 代码块</button>
                <button type="button" disabled title="示意按钮">🔗 链接</button>
                <button type="button" data-act="insert-media" ${dis()}>🖼 插入媒体</button>
                <button type="button" data-act="immersive" ${dis()} style="margin-left:auto">${P.icon('wand')} 沉浸写作</button>
              </div>
              <textarea id="f-body" data-model="body" ${dis()} placeholder="${f.format === 'markdown' ? '# 一级标题\n\n支持标题、列表、引用、代码块、链接、图片…' : '（Lexical 富文本编辑区示意，实际为 Payload 富文本组件）'}">${esc(f.body)}</textarea>
            </div>
            <p class="field__count">${f.body.length} 字符 · 自动保存间隔 60s（示意）</p>
            ${f.errors.body ? `<p class="field__error">${P.icon('alert')}${esc(f.errors.body)}</p>` : ''}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3)">
            <div class="field">
              <label class="field__label" for="f-cover">封面图 URL</label>
              <input class="input" id="f-cover" data-model="coverUrl" value="${esc(f.coverUrl)}" ${dis()} placeholder="COS 媒体库接入后可改为素材选择">
              <p class="field__help">当前为 URL 字段（现状保留）；留空时前台使用占位样式。</p>
            </div>
            <div class="field">
              <label class="field__label" for="f-coveralt">封面替代文本</label>
              <input class="input" id="f-coveralt" data-model="coverAlt" value="${esc(f.coverAlt)}" ${dis()} placeholder="用于无障碍与 SEO">
            </div>
          </div>
          <div class="field">
            <span class="field__label" id="tags-label">标签</span>
            <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2);border:1px solid var(--gray-300);border-radius:var(--r-md);padding:var(--sp-2);min-height:44px;background:var(--surface)">
              ${f.tags.map((t, i) => `<span class="tag tag--brand">${esc(t)}${P.canEdit() ? `<button type="button" class="tag__remove" data-act="tag-remove" data-val="${i}" aria-label="移除标签 ${esc(t)}">×</button>` : ''}</span>`).join('') || '<span class="muted" style="font-size:var(--fs-sm);padding:4px">还没有标签</span>'}
              ${P.canEdit() ? `<input id="f-tags" style="border:0;outline:0;flex:1;min-width:120px;font:inherit;background:transparent" placeholder="输入后按回车添加" aria-labelledby="tags-label" data-act="tag-input">` : ''}
            </div>
          </div>
        ` : ''}
        ${f.tab === 'publish' ? `
          <div class="section-title">发布设置</div>
          <div class="side-row"><span>当前状态</span>${statusBadge(f._status)}</div>
          <div class="field" style="margin-top:var(--sp-4)">
            <label class="field__label" for="f-pubdate">发布时间</label>
            <input class="input" type="date" id="f-pubdate" data-model="publishedAt" value="${esc(f.publishedAt)}" ${dis()} style="max-width:220px">
            <p class="field__help">首次发布时自动填充为当天，可手动调整（与 beforeChange 钩子一致）。</p>
          </div>
          <div class="section-title" style="margin-top:var(--sp-5)">版本历史（示意）</div>
          <div class="ver-item"><span class="badge badge--default">当前</span><span class="grow">未保存的本地修改</span><span class="muted">刚刚</span></div>
          <div class="ver-item"><span class="tag">v3</span><span class="grow">${f.savedAt ? '上次保存' : '上次发布版本'}</span><span class="muted">${esc(f.savedAt || '2026-12-26 14:20')}</span><button type="button" class="btn btn--ghost btn--sm" ${dis()}>恢复</button></div>
          <div class="ver-item"><span class="tag">v2</span><span class="grow">自动保存草稿</span><span class="muted">2026-12-25 22:10</span><button type="button" class="btn btn--ghost btn--sm" ${dis()}>恢复</button></div>
          <p class="field__help">最多保留 20 个版本（maxPerDoc: 20，现状保留）。版本管理界面深化见路线图第二期之后。</p>
        ` : ''}
        ${f.tab === 'seo' ? `
          <div class="section-title">SEO 设置</div>
          <div class="field${seoLen > 60 ? ' is-warning' : ''}">
            <label class="field__label" for="f-seotitle">SEO 标题</label>
            <input class="input" id="f-seotitle" data-model="seoTitle" value="${esc(f.seoTitle)}" ${dis()} placeholder="留空时使用文章标题">
            <p class="field__help${seoLen > 60 ? '" style="color:var(--warning)' : ''}">${seoLen}/60 ${seoLen > 60 ? '· 建议精简，搜索结果可能被截断（警告不阻断保存）' : ''}</p>
          </div>
          <div class="field">
            <label class="field__label" for="f-seodesc">SEO 描述</label>
            <textarea class="textarea" id="f-seodesc" data-model="seoDesc" rows="2" ${dis()} maxlength="160" placeholder="留空时使用摘要">${esc(f.seoDesc)}</textarea>
            <p class="field__count">${f.seoDesc.length}/160</p>
          </div>
          <div class="field">
            <label class="field__label" for="f-og">OG 图片 URL</label>
            <input class="input" id="f-og" data-model="ogImage" value="${esc(f.ogImage)}" ${dis()} placeholder="留空时回退到封面图">
          </div>
          <label class="check"><input type="checkbox" data-model="noindex" ${f.noindex ? 'checked' : ''} ${dis()}>禁止搜索引擎索引（noindex）</label>
          <div class="section-title" style="margin-top:var(--sp-5)">搜索结果预览（示意）</div>
          <div class="google-preview" aria-label="搜索引擎结果预览示意">
            <p class="u">aicoglab.com › blog › ${esc(f.slug || 'your-slug')}</p>
            <p class="t">${esc((f.seoTitle || f.title || '文章标题').slice(0, 60))}</p>
            <p class="d">${esc((f.seoDesc || f.excerpt || '摘要留空时将回退到正文开头内容…').slice(0, 120))}</p>
          </div>
        ` : ''}
        </div>
      </div>

      <aside class="form-side" aria-label="文档信息">
        <div class="card">
          <div class="card__head"><h2 class="card__title" style="font-size:var(--fs-md)">文档信息</h2></div>
          <div class="card__body" style="padding-top:0;padding-bottom:var(--sp-2)">
            <div class="side-row"><span class="muted">ID</span><span class="num">${f.id ? '#' + f.id : '未创建'}</span></div>
            <div class="side-row"><span class="muted">创建时间</span><span class="num">${f.id ? '2026-12-' + (10 + (f.id % 20)) : '—'}</span></div>
            <div class="side-row"><span class="muted">作者</span><span>${esc(P.meta.user.email)}</span></div>
            <div class="side-row"><span class="muted">语言版本</span><span class="tag">${P.state.locale === 'zh' ? '简体中文' : 'English'}（localized）</span></div>
          </div>
        </div>
        <div class="card">
          <div class="card__body" style="font-size:var(--fs-sm);color:var(--gray-600);display:grid;gap:var(--sp-2)">
            <strong style="color:var(--gray-900)">操作提示</strong>
            <span><kbd>Ctrl</kbd>+<kbd>S</kbd> 保存草稿（与现有热键一致）</span>
            <span>校验失败时错误集中显示在页面顶部，点击可定位到字段</span>
            <span>预览使用一次性令牌打开前台草稿页（现状能力）</span>
          </div>
        </div>
        ${demoStrip('postEditDemo', [['normal', '正常'], ['invalid', '校验错误']])}
      </aside>
    </div>
  </div>`;
}

/* 编辑页交互 -------------------------------------------------------------- */
function markDirty() {
  const f = P.state.postEdit;
  if (!f) return;
  f.dirty = true;
}
P.bindEditModels = function (root) {
  root.querySelectorAll('[data-model]').forEach((inp) => {
    const key = inp.dataset.model;
    inp.addEventListener('input', () => {
      const f = P.state.postEdit || P.state.productEdit;
      if (!f) return;
      if (inp.type === 'checkbox') f[key] = inp.checked; else f[key] = inp.value;
      markDirty();
      // 即时清除该字段错误展示（不整页重渲染，避免焦点丢失）
      const wrap = inp.closest('.field');
      if (wrap && wrap.classList.contains('has-error')) {
        wrap.classList.remove('has-error');
        const e = wrap.querySelector('.field__error');
        if (e) e.remove();
        const sum = document.getElementById('errSummary');
        if (sum) { const li = Array.from(sum.querySelectorAll('li')).find((x) => x.querySelector('a') && inp.id && x.querySelector('a').getAttribute('href') === '#' + inp.id); if (li) li.remove(); }
        delete f.errors[key];
      }
    });
  });
};

function postSave(publish) {
  const f = P.state.postEdit;
  if (!f || !P.canEdit()) return;
  const ok = validatePost(f, publish);
  if (!ok) { P.render(); setTimeout(() => { const s = document.getElementById('errSummary'); if (s) s.scrollIntoView({ block: 'center' }); }, 30); return; }
  const btn = publish ? 'publishing' : 'saving';
  f[btn] = true; P.render();
  setTimeout(() => {
    f[btn] = false; f.dirty = false; f.savedAt = '刚刚';
    if (!f.id) { f.id = Math.max(...P.data.posts.map((x) => x.id)) + 1; }
    const row = P.data.posts.find((x) => x.id === f.id);
    const rec = { id: f.id, title: f.title.trim(), slug: f.slug.trim(), _status: publish ? 'published' : f._status, excerpt: f.excerpt, publishedAt: publish ? new Date().toISOString().slice(0, 10) : f.publishedAt, updatedAt: '刚刚', format: f.format, tags: f.tags };
    if (row) Object.assign(row, rec); else P.data.posts.unshift(rec);
    if (publish) { f._status = 'published'; f.publishedAt = rec.publishedAt; }
    P.render();
    P.toast(publish ? `《${rec.title || '未命名文章'}》已发布，前台立即可见（示意）` : '草稿已保存（示意）', 'success');
  }, 800);
}

function postPreviewRow(id, cur) {
  let p, slug, title;
  if (cur) { p = null; title = P.state.postEdit?.title || '未命名文章'; slug = P.state.postEdit?.slug || 'unsaved-post'; }
  else { p = P.data.posts.find((x) => String(x.id) === String(id)); title = p.title; slug = p.slug; }
  P.modal({
    title: '草稿预览（示意）',
    wide: true,
    body: `
      <div class="alert alert--info">${P.icon('lock')}<div class="alert__body">预览令牌 <code>token=••••（一次性，1 小时有效）</code> · 仅登录管理员可签发（沿用现有 <code>/api/preview-token</code> 机制）</div></div>
      <div style="border:1px solid var(--gray-200);border-radius:var(--r-lg);overflow:hidden">
        <div style="background:var(--gray-50);padding:var(--sp-2) var(--sp-4);font-size:var(--fs-xs);color:var(--gray-600);display:flex;justify-content:space-between">
          <span>https://aicoglab.com/blog/preview/${esc(slug)}</span><span class="badge badge--draft">草稿水印</span>
        </div>
        <div style="padding:var(--sp-5);max-height:320px;overflow:auto">
          <h3 style="font-size:var(--fs-2xl);margin-bottom:var(--sp-2)">${esc(title)}</h3>
          <p class="muted">2026-12-29 · AICOGLAB</p>
          <p style="margin-top:var(--sp-3)">这里是前台文章页的渲染示意：标题、摘要、正文、封面与配图说明均按线上模板展示。<strong>草稿内容带「草稿」水印，且带 noindex 头。</strong></p>
        </div>
      </div>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">关闭</button>
      <button type="button" class="btn btn--primary" data-act="open-preview-tab">${P.icon('external')}新窗口打开（示意）</button>`,
  });
}

/* 沉浸写作覆盖层（保留现有入口，简化示意） */
function immersiveOverlay() {
  const f = P.state.postEdit;
  const root = document.getElementById('overlayRoot');
  P._lastFocus = document.activeElement;
  root.innerHTML = `
    <div class="overlay" style="padding:0;background:var(--gray-900)" role="dialog" aria-modal="true" aria-label="沉浸写作（示意）">
      <div style="width:100%;height:100%;display:flex;flex-direction:column">
        <div style="display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-3) var(--sp-5);background:#122420;color:#cfe6df">
          <button type="button" class="btn btn--secondary btn--sm" data-act="overlay-close">${P.icon('left')}退出沉浸写作</button>
          <strong>沉浸写作</strong>
          <span class="muted" style="color:#8fb3aa">正文全屏优先，标题与元数据在侧边抽屉（现有能力示意）</span>
          <span style="flex:1"></span>
          <button type="button" class="btn btn--secondary btn--sm" data-act="immersive-meta">${P.icon('settings')}元数据</button>
          <button type="button" class="btn btn--primary btn--sm" data-act="immersive-save">${P.icon('check')}保存草稿</button>
        </div>
        <div style="flex:1;overflow:auto;padding:var(--sp-7) var(--sp-5)">
          <div style="max-width:720px;margin:0 auto">
            <input id="imm-title" value="${esc(f ? f.title : '')}" placeholder="文章标题" aria-label="文章标题"
              style="width:100%;border:0;font-size:var(--fs-2xl);font-weight:700;background:transparent;color:#f2faf8;outline:0;padding:0 0 var(--sp-3)">
            <textarea id="imm-body" placeholder="开始写作…（此处为示意编辑器）" aria-label="正文"
              style="width:100%;min-height:48vh;border:0;background:transparent;color:#dcebe6;font:inherit;line-height:1.8;outline:0;resize:vertical">${esc(f ? f.body : '')}</textarea>
          </div>
        </div>
        <div id="immMeta" hidden style="border-top:1px solid #2a403a;background:#152925;padding:var(--sp-4) var(--sp-5);color:#cfe6df;font-size:var(--fs-sm)">
          元数据抽屉示意：标题 / Slug / 摘要 / 标签 / 封面 / SEO / 发布时间；支持「AI 根据正文生成元数据 → 勾选应用」（现有能力保留，不在本期改造范围）。
        </div>
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  document.getElementById('imm-title').focus();
}

/* ==========================================================
 * 产品列表与编辑（基础改造示意，比文章简化）
 * ========================================================== */
function viewProducts() {
  const s = P.state.products;
  const counts = { all: P.data.products.length, draft: P.data.products.filter((x) => x._status === 'draft').length, published: P.data.products.filter((x) => x._status === 'published').length };
  return `
  <div class="page-head" data-ac="AC-004">
    <div class="page-head__grow">
      <h1 class="page-title">产品</h1>
      <p class="page-desc">软件产品信息；产品页在构建时静态生成。列表能力与文章一致（复用同一套组件与状态）。</p>
    </div>
    ${P.canEdit() ? `<a class="btn btn--primary" href="#/products/edit/new">${P.icon('plus')}新建产品</a>` : '<span class="badge badge--warning">只读演示</span>'}
  </div>
  ${demoStrip('products', [['normal', '正常'], ['loading', '加载'], ['empty', '空数据']])}
  <section class="card" data-ac="AC-004">
    <div class="toolbar" style="border-top:0">
      <div class="filter-tabs" role="tablist" aria-label="按发布状态筛选">
        ${[['all', '全部'], ['draft', '草稿'], ['published', '已发布']].map(([v, l]) =>
          `<button type="button" role="tab" aria-selected="${s.status === v}" data-act="prod-filter" data-val="${v}">${l}<span class="n">${counts[v]}</span></button>`).join('')}
      </div>
      <div class="search">
        ${P.icon('search')}
        <input type="search" placeholder="搜索产品名称 / slug…" aria-label="搜索产品" value="${esc(s.q)}" data-live="prod-search">
      </div>
    </div>
    <div id="prodBody">${prodBodyHtml()}</div>
  </section>`;
}

function prodRows() {
  const s = P.state.products;
  return P.data.products.filter((p) => (s.status === 'all' || p._status === s.status) && matchQ(p, s.q, ['name', 'slug']));
}
function prodBodyHtml() {
  const s = P.state.products;
  const rows = prodRows();
  if (s.demo === 'loading') return `<div style="padding:var(--sp-4)">${skeletonRows(4, 4)}</div>`;
  if (!rows.length || s.demo === 'empty') return emptyState({ icon: 'box', title: s.demo !== 'empty' && s.q ? `没有找到与「${s.q}」匹配的产品` : '还没有产品', desc: s.demo !== 'empty' && s.q ? '换个关键词试试。' : '创建第一个软件产品，配置下载与展示信息。', action: P.canEdit() ? '<a class="btn btn--primary" href="#/products/edit/new">' + P.icon('plus') + '新建产品</a>' : (s.q ? '<button type="button" class="btn btn--secondary" data-act="prod-clear">清空搜索</button>' : '') });
  return `<div class="table-wrap"><table class="data">
        <thead><tr><th>名称</th><th>状态</th><th>下载</th><th>发布时间</th><th>更新时间</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${rows.map((p) => `
          <tr class="${p._status === 'draft' ? 'is-dim' : ''}">
            <td><span class="cell-title"><a href="#/products/edit/${p.id}">${esc(p.name)}</a><span class="cell-sub">/${esc(p.slug)} · ${p.features} 项核心功能</span></span></td>
            <td>${statusBadge(p._status)}</td>
            <td>${p.downloadUrl ? '<span class="badge badge--published"><span class="dot"></span>可下载</span>' : '<span class="muted">即将开放</span>'}</td>
            <td class="num muted">${esc(p.publishedAt || '—')}</td>
            <td class="num muted">${esc(p.updatedAt)}</td>
            <td><div class="row-actions"><button type="button" class="btn btn--secondary btn--sm" ${P.canEdit() ? '' : 'disabled'} data-act="goto" data-val="#/products/edit/${p.id}">编辑</button></div></td>
          </tr>`).join('')}</tbody>
      </table></div>`;
}
function refreshProdBody() {
  const b = document.getElementById('prodBody');
  if (b) b.innerHTML = prodBodyHtml();
}

function ensureProductEdit(idSeg) {
  const s = P.state;
  const key = idSeg || 'new';
  if (s.productEdit && s.productEdit._key === key) return s.productEdit;
  let f = { id: null, name: '', slug: '', summary: '', desc: '', downloadUrl: '', _status: 'draft', errors: {}, dirty: false, saving: false, savedAt: '', _key: key };
  const p = (!idSeg || idSeg === 'new') ? null : P.data.products.find((x) => String(x.id) === idSeg);
  if (p) Object.assign(f, { id: p.id, name: p.name, slug: p.slug, summary: p.summary || '', downloadUrl: p.downloadUrl || '', _status: p._status });
  s.productEdit = f;
  return f;
}

function viewProductEdit(idSeg) {
  const f = ensureProductEdit(idSeg);
  const ro = !P.canEdit();
  const errs = Object.entries(f.errors);
  return `
  <div data-ac="AC-004">
    <div class="edit-bar">
      <a class="btn btn--ghost btn--sm" href="#/products">${P.icon('left')}产品</a>
      <span class="edit-bar__doc">${esc(f.name || '未命名产品')}</span>
      ${statusBadge(f._status)}
      ${f.dirty ? '<span class="save-status"><span class="dirty-dot"></span>有未保存更改</span>' : f.savedAt ? `<span class="save-status">已保存 · ${esc(f.savedAt)}</span>` : ''}
      <span style="flex:1"></span>
      <button type="button" class="btn btn--secondary" data-act="prod-save" ${ro || f.saving ? 'disabled' : ''}>${f.saving ? '<span class="spin"></span>保存中…' : '保存草稿'}</button>
      <button type="button" class="btn btn--primary" data-act="prod-save-publish" ${ro || f._status === 'published' ? 'disabled' : ''}>${f._status === 'published' ? '已发布' : '发布'}</button>
    </div>
    ${ro ? '<div class="alert alert--warning">' + P.icon('alert') + '<div class="alert__body">只读演示角色：不可编辑。</div></div>' : ''}
    ${errs.length ? `<div class="alert alert--error" role="alert">${P.icon('alert')}<div class="alert__body"><strong>无法保存：${errs.length} 个字段需要修正</strong><ul class="alert__list">${errs.map(([k, m]) => `<li>${esc(m)}（${k === 'name' ? '产品名称' : 'Slug'}）</li>`).join('')}</ul>已填内容已保留。</div></div>` : ''}
    <div class="card"><div class="card__body" style="max-width:720px">
      <p class="muted" style="margin-bottom:var(--sp-4)">产品编辑与文章共用同一套分区 / 操作区 / 校验规范（此处按简化范围示意：基本信息即可，截图、功能数组等沿用现有字段）。</p>
      <div class="field${f.errors.name ? ' has-error' : ''}">
        <label class="field__label" for="p-name">产品名称 <span class="req">*</span></label>
        <input class="input" id="p-name" data-pmodel="name" value="${esc(f.name)}" ${ro ? 'disabled' : ''}>
        ${f.errors.name ? `<p class="field__error">${P.icon('alert')}${esc(f.errors.name)}</p>` : ''}
      </div>
      <div class="field${f.errors.slug ? ' has-error' : ''}">
        <label class="field__label" for="p-slug">Slug <span class="req">*</span></label>
        <input class="input" id="p-slug" data-pmodel="slug" value="${esc(f.slug)}" ${ro ? 'disabled' : ''}>
        <p class="field__help">仅小写字母、数字和连字符。</p>
        ${f.errors.slug ? `<p class="field__error">${P.icon('alert')}${esc(f.errors.slug)}</p>` : ''}
      </div>
      <div class="field">
        <label class="field__label" for="p-sum">摘要</label>
        <textarea class="textarea" id="p-sum" data-pmodel="summary" rows="3" ${ro ? 'disabled' : ''}>${esc(f.summary)}</textarea>
      </div>
      <div class="field">
        <label class="field__label" for="p-dl">下载链接 URL</label>
        <input class="input" id="p-dl" data-pmodel="downloadUrl" value="${esc(f.downloadUrl)}" ${ro ? 'disabled' : ''} placeholder="留空则前台显示「下载即将开放」">
      </div>
    </div></div>
  </div>`;
}

/* ---------------- 动作分发 ---------------- */
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act]');
  if (!t) {
    const menu = document.getElementById('accountMenu');
    if (menu && !menu.hidden && !ev.target.closest('.account')) { menu.hidden = true; }
    if (!ev.target.closest('.hamburger') && document.body.classList.contains('nav-open') && !ev.target.closest('.sidebar')) document.body.classList.remove('nav-open');
    return;
  }
  const act = t.dataset.act;
  const id = t.dataset.id;
  const val = t.dataset.val;
  switch (act) {
    case 'toast-close': t.closest('.toast').remove(); break;
    case 'toggle-nav': {
      const open = document.body.classList.toggle('nav-open');
      t.setAttribute('aria-expanded', String(open)); break;
    }
    case 'close-nav': document.body.classList.remove('nav-open'); break;
    case 'account-menu': { const m = document.getElementById('accountMenu'); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) { const f = m.querySelector('button,a'); if (f) f.focus(); } break; }
    case 'logout': P.state.loggedIn = false; location.hash = '#/login'; render(); break;
    case 'locale': P.state.locale = val; render(); P.toast(val === 'zh' ? '已切换到简体中文（字段本地化示意）' : 'Switched to English (localized fields demo)', 'info'); break;
    case 'goto': location.hash = val; break;
    case 'demo': { const sc = t.dataset.scope; if (sc && P.state[sc]) { P.state[sc].demo = val; if (sc === 'postEditDemo' && P.state.postEdit) { P.state.postEdit.errors = val === 'invalid' ? { title: '标题为必填项', slug: 'slug 只能包含小写字母、数字和连字符', body: 'Markdown 正文不能为空' } : {}; } render(); if (val === 'loading') setTimeout(() => { if (P.state[sc] && P.state[sc].demo === 'loading') { P.state[sc].demo = 'normal'; render(); } }, 1300); } break; }
    case 'demo-retry': { const sc = t.dataset.scope; P.state[sc].demo = 'loading'; render(); setTimeout(() => { if (P.state[sc].demo === 'loading') { P.state[sc].demo = 'normal'; render(); } }, 1000); break; }
    /* ---- 文章列表 ---- */
    case 'post-filter': P.state.posts.status = val; P.state.posts.page = 1; P.state.posts.selected = []; render(); break;
    case 'post-clear-q': P.state.posts.q = ''; render(); break;
    case 'post-clear-all': P.state.posts.q = ''; P.state.posts.status = 'all'; P.state.posts.page = 1; render(); break;
    case 'post-page': { const n = parseInt(val, 10); if (n >= 1) { P.state.posts.page = n; refreshPostTable(); } break; }
    case 'post-check': { const sel = P.state.posts.selected; const i = sel.indexOf(+id); i === -1 ? sel.push(+id) : sel.splice(i, 1); render(); break; }
    case 'post-check-all': {
      const page = postRows().slice((P.state.posts.page - 1) * 6, P.state.posts.page * 6);
      P.state.posts.selected = t.checked ? page.map((p) => p.id) : P.state.posts.selected.filter((x) => !page.some((p) => p.id === x));
      render(); break;
    }
    case 'bulk-clear': P.state.posts.selected = []; render(); break;
    case 'bulk-publish': {
      const sel = P.state.posts.selected;
      sel.forEach((pid) => { const row = P.data.posts.find((x) => x.id === pid); if (row) { row._status = 'published'; if (!row.publishedAt) row.publishedAt = new Date().toISOString().slice(0, 10); } });
      P.state.posts.selected = []; render(); P.toast(`已批量发布 ${sel.length} 篇文章（示意，无逐条确认时可在实现期加入）`, 'success'); break;
    }
    case 'bulk-delete': {
      const sel = P.state.posts.selected.slice();
      P.confirm('批量删除', `确定删除选中的 <strong>${sel.length}</strong> 篇文章？删除后不可恢复。`, () => {
        P.data.posts = P.data.posts.filter((x) => !sel.includes(x.id));
        P.state.posts.selected = []; P.closeOverlay(); render(); P.toast(`已删除 ${sel.length} 篇文章（示意）`, 'success');
      }, '删除', true); break;
    }
    case 'post-del': {
      const row = P.data.posts.find((x) => x.id === +id);
      P.confirm('删除文章', `确定删除《${esc(row.title)}》吗？<br><span class="muted">该文章将从前台移除，删除后不可恢复。</span>`, () => {
        P.data.posts = P.data.posts.filter((x) => x.id !== +id); P.closeOverlay(); render(); P.toast('文章已删除（示意）', 'success');
      }, '删除', true); break;
    }
    case 'post-edit': location.hash = `#/posts/edit/${id}`; break;
    case 'post-preview': postPreviewRow(id, false); break;
    case 'post-preview-cur': postPreviewRow(null, true); break;
    case 'open-preview-tab': P.closeOverlay(); P.toast('演示环境不打开真实窗口：实现期由 admin.preview 返回带令牌的 URL', 'info'); break;
    /* ---- 文章编辑 ---- */
    case 'post-tab': { const f = P.state.postEdit; if (f) { f.tab = val; render(); } break; }
    case 'post-save': postSave(false); break;
    case 'post-publish': {
      const f = P.state.postEdit;
      if (!validatePost(f, true)) { P.render(); return; }
      P.confirm('确认发布', `《${esc(f.title)}》发布后前台 SSR 页面立即生效，并自动填写发布时间（${new Date().toISOString().slice(0, 10)}）。`, () => { P.closeOverlay(); postSave(true); }, '发布');
      break;
    }
    case 'focus-field': ev.preventDefault(); { const el = document.getElementById(val); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } break; }
    case 'tag-remove': { const f = P.state.postEdit; f.tags.splice(+val, 1); markDirty(); render(); break; }
    case 'immersive': immersiveOverlay(); break;
    case 'immersive-meta': { const d = document.getElementById('immMeta'); d.hidden = !d.hidden; break; }
    case 'immersive-save': {
      const f = P.state.postEdit; const ti = document.getElementById('imm-title'); const tb = document.getElementById('imm-body');
      if (f && ti) { f.title = ti.value; f.body = tb.value; f.dirty = true; f.savedAt = '刚刚'; }
      P.closeOverlay(); render(); P.toast('草稿已保存，可继续在沉浸写作中编辑（与现有提示一致）', 'success'); break;
    }
    case 'insert-media': P.toast('示意：打开媒体选择抽屉（本地上传 / 图库 / AI 生图 / SVG，现有能力保留）', 'info'); setTimeout(() => { location.hash = '#/media'; }, 500); break;
    /* ---- 产品 ---- */
    case 'prod-filter': P.state.products.status = val; render(); break;
    case 'prod-clear': P.state.products.q = ''; render(); break;
    case 'prod-save': productSave(false); break;
    case 'prod-save-publish': productSave(true); break;
    case 'confirm-yes': if (P._confirmYes) P._confirmYes(); break;
    case 'overlay-close': P.closeOverlay(); break;
    case 'overlay-bg': if (ev.target === t) P.closeOverlay(); break;
    default: if (P.customActions && P.customActions[act]) P.customActions[act](t, ev);
  }
});

function productSave(publish) {
  const f = P.state.productEdit;
  if (!f || !P.canEdit()) return;
  f.errors = {};
  if (!f.name.trim()) f.errors.name = '产品名称为必填项';
  if (!f.slug.trim()) f.errors.slug = 'Slug 为必填项';
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug.trim())) f.errors.slug = 'slug 只能包含小写字母、数字和连字符';
  if (Object.keys(f.errors).length) { render(); return; }
  f.saving = true; render();
  setTimeout(() => {
    f.saving = false; f.dirty = false; f.savedAt = '刚刚';
    if (!f.id) f.id = Math.max(...P.data.products.map((x) => x.id)) + 1;
    const rec = P.data.products.find((x) => x.id === f.id);
    const obj = { id: f.id, name: f.name.trim(), slug: f.slug.trim(), summary: f.summary, features: rec ? rec.features : 0, downloadUrl: f.downloadUrl, _status: publish ? 'published' : f._status, publishedAt: publish ? new Date().toISOString().slice(0, 10) : (rec ? rec.publishedAt : ''), updatedAt: '刚刚' };
    if (rec) Object.assign(rec, obj); else P.data.products.unshift(obj);
    if (publish) f._status = 'published';
    render(); P.toast(publish ? '产品已发布（示意）' : '产品草稿已保存（示意）', 'success');
  }, 700);
}

/* 输入事件（搜索 / 标签 / 产品表单模型） */
document.addEventListener('input', (ev) => {
  const inp = ev.target;
  if (inp.dataset && inp.dataset.live === 'post-search') { P.state.posts.q = inp.value; P.state.posts.page = 1; P.state.posts.demo = 'normal'; refreshPostTable(); }
  if (inp.dataset && inp.dataset.live === 'prod-search') { P.state.products.q = inp.value; refreshProdBody(); }
  if (inp.dataset && inp.dataset.live === 'media-search') { P.state.media.q = inp.value; if (P.refreshMedia) P.refreshMedia(); }
  if (inp.dataset && inp.dataset.pmodel && P.state.productEdit) { P.state.productEdit[inp.dataset.pmodel] = inp.value; P.state.productEdit.dirty = true; }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (document.querySelector('#overlayRoot *')) { P.closeOverlay(); return; }
    if (document.body.classList.contains('nav-open')) { document.body.classList.remove('nav-open'); return; }
  }
  if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.act === 'tag-input') {
    ev.preventDefault();
    const v = ev.target.value.trim();
    const f = P.state.postEdit;
    if (v && f) { if (!f.tags.includes(v)) f.tags.push(v); markDirty(); render(); setTimeout(() => { const el = document.getElementById('f-tags'); if (el) el.focus(); }, 30); }
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
    const r = parseRoute();
    if (r[0] === 'posts' && r[1] === 'edit') { ev.preventDefault(); postSave(false); }
    if (r[0] === 'products' && r[1] === 'edit') { ev.preventDefault(); productSave(false); }
  }
});

/* 表单模型绑定（路由渲染后执行） */
const _origRender = render;
render = function () {
  _origRender();
  const root = document.getElementById('app');
  P.bindEditModels(root);
  document.querySelectorAll('[data-live="post-search"]').forEach((el) => { el.focus && P.state.posts._keepFocus && (el.focus(), document.activeElement.setSelectionRange(el.value.length, el.value.length)); });
  const pc = document.getElementById('postCount');
  if (pc && !pc.textContent) pc.textContent = `筛选出 ${postRows().length} 篇`;
};

P.render = render;
window.addEventListener('hashchange', () => { P.closeOverlay(); render(); });

/* ---- 对外提供渲染钩子给 views.js ---- */
P._helpers = { shell, esc, render };

})();
