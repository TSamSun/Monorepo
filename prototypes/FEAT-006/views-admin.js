/* ============================================================================
   FEAT-006 原型 · 后台作品管理示意（AC-001，轻量）
   - 真实后台为 Payload admin；此处仅示意「作品」口径文案、新增字段与校验
   - 数据仅存内存：保存/发布/删除只影响本次演示，刷新即重置
   ========================================================================== */
(function () {
  'use strict';

  function U() { return window.PROTO; }
  function S() { return window.PROTO.state; }

  var slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var urlRe = /^https?:\/\/\S+$/i;

  function blankDoc() {
    return {
      id: '', name: '', slug: '', summary: '', linkUrl: '', sortOrder: '',
      tags: [], status: 'draft', publishedAt: '', real: false,
      coverUrl: '', coverAlt: '', description: '',
      features: [], screenshots: [],
      videoUrl: '', pricingRef: '', downloadUrl: '', downloadLabel: ''
    };
  }

  var draftDoc = null;      // 编辑中的表单副本
  var errors = {};          // 字段名 → 错误文案
  var triedSave = false;    // 是否已触发过校验（错误态显示开关）

  /* ---------- 外壳 ---------- */
  function adminChrome(content, crumbHtml) {
    var st = S();
    var roleLabel = st.adminRole === 'viewer' ? '只读演示（viewer）' : '管理员（admin）';
    var items = [
      { key: 'posts', label: '文章', count: U().pad(st.posts.length) },
      { key: 'works', label: '作品', count: U().pad(st.works.length), active: true },
      { key: 'media', label: '媒体', count: '—' }
    ];
    return (
      '<a class="skip-link" href="#main">跳到主内容</a>' +
      '<div class="admin-shell">' +
      '<nav class="admin-nav" aria-label="后台导航">' +
      '<a class="brand" href="#/" aria-label="返回前台首页"><span class="brand-mark">' + U().LOGO + '</span>' +
      '<span class="brand-text"><strong>AICOGLAB</strong><small>ADMIN · 示意</small></span></a>' +
      '<span class="anav-group">内容</span>' +
      items.map(function (it) {
        return '<a href="' + (it.active ? '#/admin/works' : '#/admin/works') + '" data-nav="' + it.key + '"' +
          (it.active ? ' class="is-active" aria-current="page"' : '') + '>' + it.label + '<i>' + it.count + '</i></a>';
      }).join('') +
      '<span class="anav-group">站点</span>' +
      '<a href="#/" data-nav="site">查看站点<i>↗</i></a>' +
      '</nav>' +
      '<div class="admin-main">' +
      '<div class="admin-topbar"><span class="admin-crumb">' + crumbHtml + '</span>' +
      '<span class="spacer"></span>' +
      '<span class="badge' + (st.adminRole === 'viewer' ? '' : ' is-published') + '" data-role-badge>视角：' + roleLabel + '</span>' +
      '<a class="btn btn-outline btn-sm" href="#/admin/works">作品列表</a></div>' +
      '<main class="admin-body" id="main">' + content + '</main>' +
      '</div></div>'
    );
  }

  function readonly() { return S().adminRole === 'viewer'; }
  function roAttrs() { return readonly() ? ' disabled' : ''; }
  function roNoteHtml() {
    if (!readonly()) return '';
    return '<p class="ro-note"><strong>只读演示视角：</strong>当前用户无编辑权限，写操作按钮已禁用（示意集合 access 控制）。列表与字段仍可读。</p>';
  }

  /* ---------- 列表 ---------- */
  function adminList() {
    var st = S();
    var e = U().esc;
    var rows = st.works.slice();
    if (st.adminView === 'published') rows = rows.filter(function (w) { return w.status === 'published'; });
    if (st.adminView === 'draft') rows = rows.filter(function (w) { return w.status === 'draft'; });
    var q = st.adminQuery.trim().toLowerCase();
    if (q) rows = rows.filter(function (w) {
      return (w.name + ' ' + w.slug).toLowerCase().indexOf(q) >= 0;
    });
    rows.sort(function (a, b) {
      var sa = (a.sortOrder === '' || a.sortOrder == null) ? Infinity : Number(a.sortOrder);
      var sb = (b.sortOrder === '' || b.sortOrder == null) ? Infinity : Number(b.sortOrder);
      return sa - sb;
    });
    var publishedCount = st.works.filter(function (w) { return w.status === 'published'; }).length;

    var table = rows.length ? rows.map(function (w) {
      return '<tr>' +
        '<td data-label="作品名称"><a href="#/admin/works/edit/' + e(w.id) + '">' + e(w.name) + '</a>' +
        (w.real ? ' <span class="badge is-real">真实数据</span>' : ' <span class="badge">示例</span>') +
        '<div style="font-size:11px;color:var(--muted)">' + e(w.summary.slice(0, 34)) + '…</div></td>' +
        '<td data-label="Slug" class="am-num">' + e(w.slug) + '</td>' +
        '<td data-label="排序" class="am-num">' + (w.sortOrder === '' ? '—' : U().esc(String(w.sortOrder))) + '</td>' +
        '<td data-label="状态"><span class="badge ' + (w.status === 'published' ? 'is-published">已发布' : 'is-draft">草稿') + '</span></td>' +
        '<td data-label="发布时间" class="am-num">' + (U().fmtDate(w.publishedAt) || '—') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:28px">没有符合条件的作品。调整筛选或搜索词，或新建作品。</td></tr>';

    var content =
      '<div class="demo-strip" style="margin:-30px -26px 24px;border-top:0"><div>原型示意 · 后台按 AC-001 仅调整「作品」口径文案并新增作品链接/排序字段。真实后台为 Payload 组件，列表/保存视图/状态页签/版本历史等能力以 FEAT-003/005 已确认实现为准；本页数据仅存内存，刷新即重置。</div></div>' +
      '<div class="am-page-head" data-ac="AC-001">' +
      '<div><span class="section-kicker">COLLECTION // PRODUCTS → 作品</span>' +
      '<h1 tabindex="-1" data-focus-title>作品</h1>' +
      '<p class="am-desc">作品信息；作品页在构建时静态生成。集合沿用 products，标签与字段文案改为「作品」口径。</p></div>' +
      '<a class="btn btn-green" data-admin-write href="#/admin/works/new"' + (readonly() ? ' aria-disabled="true"' : '') + '>新建作品</a></div>' +
      '<div class="am-viewbar" role="group" aria-label="保存视图" data-ac="AC-001">' +
      ['all', 'published', 'draft'].map(function (v) {
        var label = v === 'all' ? '全部作品' : (v === 'published' ? '只看已发布' : '只看草稿');
        return '<button type="button" class="am-viewchip" data-view="' + v + '" aria-pressed="' + (st.adminView === v) + '">' + label + '</button>';
      }).join('') + '</div>' +
      '<div class="am-toolbar">' +
      '<div class="am-tabs" role="tablist" aria-label="状态筛选">' +
      ['all', 'published', 'draft'].map(function (v) {
        var label = v === 'all' ? '全部' : (v === 'published' ? '已发布' : '草稿');
        return '<button type="button" role="tab" aria-selected="' + (st.adminView === v) + '" data-view="' + v + '">' + label + '</button>';
      }).join('') + '</div>' +
      '<div class="am-search"><label class="sr-only" for="am-q">搜索作品</label>' +
      '<span aria-hidden="true" style="color:var(--muted);font-size:12px">⌕</span>' +
      '<input id="am-q" type="text" placeholder="按名称或 slug 搜索" value="' + e(st.adminQuery) + '"></div></div>' +
      '<div class="am-table-wrap" data-ac="AC-001"><table class="am-table">' +
      '<thead><tr><th>作品名称</th><th>Slug</th><th>排序</th><th>状态</th><th>发布时间</th></tr></thead>' +
      '<tbody>' + table + '</tbody></table></div>' +
      '<p class="ro-note" style="margin-top:12px">共 ' + rows.length + ' 件（当前筛选）· 全部 ' + st.works.length + ' 件，其中已发布 ' + publishedCount + ' 件。前台 /works 仅展示已发布并按排序升序（AC-002）。' + roNoteHtml() + '</p>';

    return adminChrome(content, '内容 / <b>作品</b> · 列表');
  }

  /* ---------- 编辑 / 新建 ---------- */
  function loadDraft(id) {
    if (id) {
      var found = S().works.filter(function (w) { return w.id === id; })[0];
      if (!found) return null;
      draftDoc = JSON.parse(JSON.stringify(found));
    } else {
      draftDoc = blankDoc();
    }
    errors = {};
    triedSave = false;
    return draftDoc;
  }

  function validate() {
    var d = draftDoc;
    errors = {};
    var taken = S().works.filter(function (w) { return w.id !== d.id; }).map(function (w) { return w.slug; });
    if (!d.name.trim()) errors.name = '请填写作品名称。';
    if (!d.slug.trim()) errors.slug = '请填写 slug，前台与后台都需要它。';
    else if (!slugRe.test(d.slug.trim())) errors.slug = 'slug 只能包含小写字母、数字和连字符。';
    else if (taken.indexOf(d.slug.trim()) >= 0) errors.slug = 'slug 已存在：' + d.slug + ' 已被其他作品使用。';
    if (!d.linkUrl.trim()) errors.linkUrl = '作品链接为必填：前台「访问作品」按钮直接使用该地址。';
    else if (!urlRe.test(d.linkUrl.trim())) errors.linkUrl = '作品链接需以 http:// 或 https:// 开头，不允许其他协议（如 ftp、javascript）。';
    if (d.sortOrder !== '' && isNaN(Number(d.sortOrder))) errors.sortOrder = '排序需为数字（值小者优先）。';
    return Object.keys(errors).length === 0;
  }

  function field(o) {
    var e = U().esc;
    var err = triedSave ? errors[o.name] : '';
    var input;
    if (o.type === 'textarea') {
      input = '<textarea id="f-' + o.name + '" data-field="' + o.name + '" rows="3"' +
        (o.maxlength ? ' maxlength="' + o.maxlength + '"' : '') + roAttrs() + '>' + e(o.value) + '</textarea>';
    } else {
      input = '<input id="f-' + o.name + '" data-field="' + o.name + '" type="' + o.type + '"' +
        (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
        (o.step ? ' step="' + o.step + '"' : '') +
        ' value="' + e(o.value) + '"' + roAttrs() + '>';
    }
    return (
      '<div class="pf-row' + (err ? ' has-error' : '') + '">' +
      '<label for="f-' + o.name + '">' + e(o.label) +
      (o.required ? '<span class="req" aria-hidden="true">*</span><span class="sr-only">（必填）</span>' : '') + '</label>' +
      input +
      (err ? '<p class="pf-error" role="alert">' + e(err) + '</p>' : '') +
      (!err && o.help ? '<p class="pf-help">' + o.help + '</p>' : '') +
      '</div>'
    );
  }

  function adminEdit(id) {
    var st = S();
    var e = U().esc;
    var doc = draftDoc && draftDoc.id === (id || '') ? draftDoc : loadDraft(id);
    if (!doc) {
      return adminChrome('<p>未找到该作品。<a href="#/admin/works">返回列表</a></p>', '内容 / <b>作品</b>');
    }
    var isNew = !id;
    var errKeys = triedSave ? Object.keys(errors) : [];

    var errSummary = errKeys.length ?
      ('<div class="err-summary" role="alert" data-ac="AC-001"><p>无法保存：有 ' + errKeys.length + ' 个字段未通过校验。</p><ul>' +
        errKeys.map(function (k) { return '<li><a href="#f-' + k + '" data-err-jump="' + k + '">' + e(errors[k]) + '</a></li>'; }).join('') +
        '</ul></div>') : '';

    var infoTab =
      field({ name: 'name', label: '作品名称', type: 'text', value: doc.name, required: true, help: '集合标题字段（useAsTitle）。' }) +
      field({ name: 'slug', label: 'Slug', type: 'text', value: doc.slug, required: true, help: 'URL 片段，仅小写字母、数字和连字符，例如 navalism。' }) +
      field({ name: 'summary', label: '作品简介', type: 'textarea', value: doc.summary, help: '用于 /works 作品卡片与首页作品区。' }) +
      field({ name: 'linkUrl', label: '作品链接', type: 'text', value: doc.linkUrl, required: true, inputmode: 'url',
        help: '必填，仅接受 http:// 或 https:// 地址；允许子域名与外部链接。前台「访问作品 ↗」以新窗口打开该地址。' }) +
      field({ name: 'sortOrder', label: '排序', type: 'number', value: doc.sortOrder, step: '1',
        help: '数字，值小者优先；相同或留空时按发布时间倒序。' }) +
      '<div class="pf-row"><label for="f-tag-input">标签</label>' +
      '<div class="chips" id="tag-chips">' + doc.tags.map(function (t, i) {
        return '<button type="button" data-tag-del="' + i + '">标签：' + e(t) + ' <span aria-hidden="true">×</span></button>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;max-width:560px"><input id="f-tag-input" type="text" placeholder="输入后回车添加"' + roAttrs() + '></div>' +
      '<p class="pf-help">作品卡片展示的分组标签（沿用 tags 字段，hasMany 文本）。</p></div>';

    var legacyTab =
      '<details class="am-group"><summary>旧字段（保留，不删除）<span class="group-note">前台作品页不消费 · 兼容历史数据</span></summary>' +
      '<div class="am-group-body">' +
      field({ name: 'coverUrl', label: '作品封面 URL', type: 'text', value: doc.coverUrl, help: 'COS 媒体库待接入；留空时前台卡片显示占位画。' }) +
      field({ name: 'coverAlt', label: '封面替代文本', type: 'text', value: doc.coverAlt }) +
      field({ name: 'description', label: '详细介绍', type: 'textarea', value: doc.description, help: '富文本字段示意（真实后台为 richText）。' }) +
      '<div class="pf-row"><label>核心功能</label>' + (doc.features.length ? '' : '<p class="pf-help">暂无条目。</p>') +
      doc.features.map(function (f, i) {
        return '<div style="display:flex;gap:8px;margin-bottom:8px;max-width:560px"><input type="text" value="' + e(f.text) + '" data-feature="' + i + '"' + roAttrs() + ' aria-label="功能描述 ' + (i + 1) + '">' +
        '<button type="button" class="btn btn-outline btn-sm" data-feature-del="' + i + '"' + roAttrs() + '>移除</button></div>';
      }).join('') +
      '<button type="button" class="btn btn-outline btn-sm" data-feature-add' + (readonly() ? ' disabled' : '') + '>添加功能</button></div>' +
      '<div class="pf-row"><label>作品截图</label>' + (doc.screenshots.length ? '' : '<p class="pf-help">暂无条目。</p>') +
      doc.screenshots.map(function (s, i) {
        return '<div style="display:grid;gap:8px;margin-bottom:10px;max-width:560px">' +
        '<input type="text" value="' + e(s.url) + '" data-shot-url="' + i + '"' + roAttrs() + ' aria-label="截图图片 URL ' + (i + 1) + '" placeholder="图片 URL">' +
        '<div style="display:flex;gap:8px"><input type="text" value="' + e(s.alt) + '" data-shot-alt="' + i + '"' + roAttrs() + ' aria-label="截图替代文本 ' + (i + 1) + '" placeholder="替代文本">' +
        '<button type="button" class="btn btn-outline btn-sm" data-shot-del="' + i + '"' + roAttrs() + '>移除</button></div></div>';
      }).join('') +
      '<button type="button" class="btn btn-outline btn-sm" data-shot-add' + (readonly() ? ' disabled' : '') + '>添加作品截图</button>' +
      '<p class="pf-help">原截图字段标签随文案口径改为「作品截图」，字段名与数据不动。</p></div>' +
      field({ name: 'videoUrl', label: '演示视频 URL', type: 'text', value: doc.videoUrl }) +
      field({ name: 'pricingRef', label: '价格 / 获取方式引用', type: 'text', value: doc.pricingRef }) +
      field({ name: 'downloadUrl', label: '下载链接 URL', type: 'text', value: doc.downloadUrl, help: '历史字段。navalism 的原下载链接已回填为「作品链接」。' }) +
      field({ name: 'downloadLabel', label: '下载按钮文案', type: 'text', value: doc.downloadLabel }) +
      '</div></details>';

    var publishTab =
      field({ name: 'publishedAt', label: '发布时间', type: 'text', value: doc.publishedAt ? U().fmtDate(doc.publishedAt) + '（日期选择器示意）' : '', help: '首次发布自动填充，可手动调整。' }) +
      '<div class="pf-row"><span style="font-size:12.5px;font-weight:500">当前状态</span><p class="pf-help">草稿（draft）：前台 /works 与首页作品区不显示；发布后立即可被前台构建/请求消费。' +
      (doc.status === 'published' ? ' <b>该作品当前为已发布。</b>' : '') + '</p></div>';

    var seoTab =
      field({ name: 'seoTitle', label: 'SEO 标题', type: 'text', value: doc.seoTitle || '', help: '留空则按「作品名 / AICOGLAB」模板生成。' }) +
      field({ name: 'seoDesc', label: 'SEO 描述', type: 'textarea', value: doc.seoDesc || '' }) +
      field({ name: 'ogImage', label: 'OG 图片 URL', type: 'text', value: doc.ogImage || '' }) +
      '<div class="pf-row"><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" data-field="noindex"' + (doc.noindex ? ' checked' : '') + roAttrs() + '> 禁止搜索引擎索引</label></div>';

    var tabsHtml =
      '<div class="am-tabsbar" role="tablist" aria-label="编辑分区">' +
      [['info', '作品信息'], ['publish', '发布'], ['seo', 'SEO']].map(function (t) {
        return '<button type="button" role="tab" id="tab-' + t[0] + '" aria-selected="' + (st.adminTab === t[0]) + '" data-tab="' + t[0] + '"' +
          ' aria-controls="tabpanel">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div id="tabpanel" role="tabpanel" aria-labelledby="tab-' + st.adminTab + '">' +
      (st.adminTab === 'info' ? infoTab + legacyTab : st.adminTab === 'publish' ? publishTab : seoTab) +
      '</div>';

    var content =
      '<div class="demo-strip" style="margin:-30px -26px 24px;border-top:0"><div>原型示意 · 文案口径示例：<b>新建作品</b> / <b>作品信息</b> / <b>作品链接</b> / <b>作品截图</b>。校验规则：作品链接必填且仅 http/https；slug 唯一并限小写字母数字连字符。点「保存草稿」「发布」触发校验失败状态示例。</div></div>' +
      errSummary +
      '<div class="am-page-head"><div><span class="section-kicker">EDIT // ' + (isNew ? 'NEW WORK' : e(doc.slug || doc.id)) + '</span>' +
      '<h1 tabindex="-1" data-focus-title>' + (isNew ? '新建作品' : '编辑作品：' + e(doc.name)) + '</h1>' +
      '<p class="am-desc">' + (isNew ? '尚未保存。新建时可先留空作品链接试试校验效果。' : 'slug：' + e(doc.slug) + (doc.real ? ' · 线上真实记录（作品链接取原 downloadUrl 回填值）' : ' · 示例数据')) + '</p></div></div>' +
      '<div class="am-edit-grid"><form data-ac="AC-001" id="admin-form" novalidate>' + tabsHtml + '</form>' +
      '<aside class="am-side"><div class="card" data-ac="AC-001">' +
      '<span class="card-label">操作</span>' +
      '<button type="button" class="btn btn-outline" data-admin-write data-act="save"' + (readonly() ? ' aria-disabled="true"' : '') + '>保存草稿</button>' +
      '<button type="button" class="btn btn-green" data-admin-write data-act="publish"' + (readonly() ? ' aria-disabled="true"' : '') + '>发布作品</button>' +
      '<button type="button" class="link-danger" data-admin-write data-act="delete"' + (readonly() ? ' aria-disabled="true"' : '') + '>删除作品</button>' +
      roNoteHtml() +
      '</div><div class="card"><span class="card-label">状态</span>' +
      '<span class="meta-line">当前<span class="badge ' + (doc.status === 'published' ? 'is-published">已发布' : 'is-draft">草稿') + '</span></span>' +
      '<span class="meta-line">前台<b>' + (doc.status === 'published' ? '/works 第 ' + (function () { var ix = U().publishedWorks().findIndex(function (w) { return w.id === doc.id; }); return ix >= 0 ? (ix + 1) : '—'; })() + ' 位' : '不展示') + '</b></span>' +
      '<span class="meta-line">版本历史<b>20 条上限</b></span>' +
      '<p class="pf-help" style="margin:0">版本历史、保存视图等能力沿用 FEAT-005 已确认实现，此处不重复演示。</p></div>' +
      '</aside></div>';

    return adminChrome(content, '内容 / <a href="#/admin/works" style="color:var(--green)">作品</a> / <b>' + (isNew ? '新建' : e(doc.name)) + '</b>');
  }

  /* ---------- 接线 ---------- */
  function writeDocFromForm() {
    var d = draftDoc;
    document.querySelectorAll('[data-field]').forEach(function (el) {
      var k = el.getAttribute('data-field');
      if (el.type === 'checkbox') { d[k] = el.checked; return; }
      if (k === 'publishedAt') return;
      d[k] = el.value;
    });
  }

  function commit(publish) {
    writeDocFromForm();
    triedSave = true;
    if (!validate()) {
      U().render({ keepScroll: false });
      var first = document.querySelector('.pf-row.has-error input, .pf-row.has-error textarea');
      if (first) first.focus();
      U().toast('校验未通过：请修正标红字段后再保存');
      return;
    }
    var st = S();
    var d = draftDoc;
    d.slug = d.slug.trim().toLowerCase();
    if (publish) {
      d.status = 'published';
      if (!d.publishedAt) d.publishedAt = new Date().toISOString();
    }
    var idx = st.works.findIndex(function (w) { return w.id === d.id; });
    if (idx >= 0) st.works[idx] = d;
    else { d.id = 'w-' + d.slug; st.works.push(d); }
    U().toast(publish ? '已发布作品「' + d.name + '」（内存演示，刷新重置）' : '已保存草稿「' + d.name + '」（内存演示，刷新重置）');
    draftDoc = null;
    location.hash = '#/admin/works';
  }

  var deleteArmed = false;

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('#app [data-view]');
    if (btn && btn.classList.contains('am-viewchip') || (btn && btn.getAttribute('role') === 'tab')) {
      if (btn.closest('.admin-shell')) {
        S().adminView = btn.getAttribute('data-view');
        U().render({ keepScroll: true });
        btn.focus();
      }
      return;
    }
    var tab = ev.target.closest('[data-tab]');
    if (tab) {
      writeDocFromForm();
      S().adminTab = tab.getAttribute('data-tab');
      U().render({ keepScroll: true });
      var again = document.querySelector('[data-tab="' + S().adminTab + '"]');
      if (again) again.focus();
      return;
    }
    var del = ev.target.closest('[data-tag-del]');
    if (del) {
      writeDocFromForm();
      draftDoc.tags.splice(Number(del.getAttribute('data-tag-del')), 1);
      U().render({ keepScroll: true });
      return;
    }
    if (ev.target.closest('[data-feature-add]')) {
      if (readonly()) return;
      writeDocFromForm();
      draftDoc.features.push({ text: '' });
      U().render({ keepScroll: true });
      return;
    }
    if (ev.target.closest('[data-shot-add]')) {
      if (readonly()) return;
      writeDocFromForm();
      draftDoc.screenshots.push({ url: '', alt: '' });
      U().render({ keepScroll: true });
      return;
    }
    var fd = ev.target.closest('[data-feature-del]');
    if (fd) { writeDocFromForm(); draftDoc.features.splice(Number(fd.getAttribute('data-feature-del')), 1); U().render({ keepScroll: true }); return; }
    var sd = ev.target.closest('[data-shot-del]');
    if (sd) { writeDocFromForm(); draftDoc.screenshots.splice(Number(sd.getAttribute('data-shot-del')), 1); U().render({ keepScroll: true }); return; }
    var act = ev.target.closest('[data-act]');
    if (act) {
      if (readonly()) {
        if (act.getAttribute('aria-disabled') === 'true') { U().toast('只读演示视角：无编辑权限，写操作不可用（示意 access 控制）'); return; }
      }
      var kind = act.getAttribute('data-act');
      if (kind === 'save') commit(false);
      if (kind === 'publish') commit(true);
      if (kind === 'delete') {
        if (!draftDoc) return;
        if (!deleteArmed) {
          deleteArmed = true;
          act.textContent = '确认删除（再点一次）';
          act.setAttribute('aria-label', '再次点击确认删除该作品');
          setTimeout(function () {
            deleteArmed = false;
            var b = document.querySelector('[data-act="delete"]');
            if (b) { b.textContent = '删除作品'; b.removeAttribute('aria-label'); }
          }, 4000);
          U().toast('再次点击以确认删除（演示内存数据，可点工具面板重置）');
        } else {
          var st2 = S();
          st2.works = st2.works.filter(function (w) { return w.id !== draftDoc.id; });
          deleteArmed = false;
          draftDoc = null;
          U().toast('已删除作品（演示内存数据，可用工具面板重置）');
          location.hash = '#/admin/works';
        }
      }
      return;
    }
    var jump = ev.target.closest('[data-err-jump]');
    if (jump) {
      ev.preventDefault();
      var t = document.getElementById('f-' + jump.getAttribute('data-err-jump'));
      if (t) {
        var tabBtn = document.querySelector('[data-tab="info"]');
        if (S().adminTab !== 'info' && tabBtn) tabBtn.click();
        t.focus();
      }
      return;
    }
    var navItem = ev.target.closest('[data-nav]');
    if (navItem) {
      var k = navItem.getAttribute('data-nav');
      if (k !== 'works' && k !== 'site') {
        ev.preventDefault();
        U().toast('「文章 / 媒体」集合不在本期范围（示意导航，保持现状）');
      }
      return;
    }
    var writeLink = ev.target.closest('[data-admin-write][aria-disabled="true"]');
    if (writeLink) {
      ev.preventDefault();
      U().toast('只读演示视角：无编辑权限，写操作不可用（示意 access 控制）');
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.target.matches('#app [data-field="tags"], #f-tag-input') && ev.key === 'Enter') {
      ev.preventDefault();
      if (readonly()) return;
      var v = ev.target.value.trim();
      if (!v) return;
      writeDocFromForm();
      if (draftDoc.tags.indexOf(v) < 0) draftDoc.tags.push(v);
      U().render({ keepScroll: true });
      var again = document.getElementById('f-tag-input');
      if (again) again.focus();
      return;
    }
    if (ev.target.closest && ev.target.closest('.am-tabsbar') && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      ev.preventDefault();
      var order = ['info', 'publish', 'seo'];
      var cur = order.indexOf(S().adminTab);
      var next = (cur + (ev.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length;
      var btn = document.querySelector('[data-tab="' + order[next] + '"]');
      if (btn) btn.click();
    }
  });

  document.addEventListener('input', function (ev) {
    var q = ev.target.closest('#am-q');
    if (q) {
      S().adminQuery = q.value;
      U().render({ keepScroll: true });
      var again = document.getElementById('am-q');
      if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      return;
    }
    if (ev.target.closest('#app [data-field]') && triedSave && Object.keys(errors).length) {
      var key = ev.target.getAttribute('data-field');
      writeDocFromForm();
      validate();
      U().render({ keepScroll: true });
      var again2 = document.getElementById('f-' + key);
      if (again2) {
        again2.focus();
        try { again2.setSelectionRange(again2.value.length, again2.value.length); } catch (err) { /* number input 不支持 */ }
      }
    }
  });

  U().register(/^\/admin\/works$/, adminList);
  U().register(/^\/admin\/works\/new$/, function () { return adminEdit(''); });
  U().register(/^\/admin\/works\/edit\/([^/]+)$/, function (m) { return adminEdit(m[0]); });
})();
