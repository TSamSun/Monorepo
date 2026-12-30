/* ==========================================================================
 * FEAT-003 原型 · 视图二：媒体库 / AI 与图库供应商 / 用户 / 站点设置 /
 * 设计 Token 规范 / 分期路线图 / 登录交互 / 启动
 * ========================================================================== */
(function () {
'use strict';
const P = window.PROTO;
const esc = P.esc;
const S = () => P.state;

/* 状态徽标 / 演示条依赖 app.js 导出 */
const badge = (cls, txt, dot) => `<span class="badge ${cls}">${dot ? '<span class="dot"></span>' : ''}${txt}</span>`;
const canEdit = () => P.canEdit();
const emptyState = (o) => P.emptyState(o);
const errorState = (s, l) => P.errorState(s, l);
const skeleton = (n, c) => P.skeletonRows(n, c);
const strip = (sc, opts) => P.demoStrip(sc, opts);

/* ==========================================================
 * 媒体库（AC-006：统一素材管理视图概念 + 现有能力保留）
 * ========================================================== */
const SRC_LABEL = P.mediaSourceLabels;
const SRC_OPTIONS = [['all', '全部'], ['upload', '本地上传'], ['pexels', 'Pexels'], ['unsplash', 'Unsplash'], ['pixabay', 'Pixabay'], ['ai', 'AI 生图']];

function mediaFiltered() {
  const s = S().media;
  return P.data.media.filter((m) =>
    (s.source === 'all' || m.source === s.source) &&
    (!s.missAlt || !m.alt) &&
    P.matchQ(m, s.q, ['filename', 'originalName', 'alt', 'credit']));
}
function mediaSrcBadge(m) {
  const cls = m.source === 'ai' ? 'badge--default' : m.source === 'upload' ? 'badge--info' : 'badge--draft';
  return `<span class="badge ${cls}" style="background:rgba(255,255,255,.9)">${esc(SRC_LABEL[m.source] || m.source)}</span>`;
}
function mediaBodyHtml() {
  const s = S().media;
  if (s.demo === 'loading') return `<div style="padding:var(--sp-5)"><div class="media-grid" style="padding:0">${Array.from({ length: 8 }, () => '<div class="skel" style="height:186px;border-radius:var(--r-lg)"></div>').join('')}</div></div>`;
  if (s.demo === 'error') return errorState('media');
  if (s.demo === 'empty') return emptyState({ icon: 'image', title: '媒体库还是空的', desc: '上传本地图片、从图库导入或使用 AI 生图，素材会出现在这里。', action: canEdit() ? '<button type="button" class="btn btn--primary" data-act="upload-open">' + P.icon('upload') + '上传素材</button>' : '' });
  const rows = mediaFiltered();
  if (!rows.length) {
    return emptyState({ icon: 'image', title: s.q || s.missAlt || s.source !== 'all' ? '没有符合条件的素材' : '媒体库还是空的', desc: s.q || s.missAlt || s.source !== 'all' ? '调整来源筛选、关键词或「缺 alt」条件试试。' : '上传本地图片、从图库导入或使用 AI 生图，素材会出现在这里。', action: `<button type="button" class="btn btn--secondary" data-act="media-reset">清空筛选</button>` + (canEdit() ? ' <button type="button" class="btn btn--primary" data-act="upload-open">' + P.icon('upload') + '上传素材</button>' : '') });
  }
  if (s.mode === 'grid') {
    return `<div class="media-grid" role="list">${rows.map((m) => `
      <button type="button" class="media-card" role="listitem" data-act="media-open" data-id="${m.id}" data-ac="AC-006" aria-label="查看素材 ${esc(m.originalName || m.filename)}">
        <span class="media-card__thumb" style="background:${esc(m.thumb)}">
          <span class="src">${mediaSrcBadge(m)}</span>
          <strong style="text-shadow:0 1px 3px rgba(0,0,0,.35)">${esc((m.originalName || m.filename).split('.').pop().toUpperCase())}</strong>
        </span>
        <span class="media-card__info">
          <span class="media-card__name">${esc(m.originalName || m.filename)}</span>
          <span class="media-card__meta"><span>${m.w}×${m.h}</span><span>${esc(m.size)}</span></span>
          <span class="media-card__meta">${m.alt ? `<span class="muted">${esc(m.alt.slice(0, 16))}${m.alt.length > 16 ? '…' : ''}</span>` : '<span class="media-alt-warn">⚠ 缺少 alt</span>'}</span>
        </span>
      </button>`).join('')}</div>`;
  }
  return `<div class="table-wrap"><table class="data">
    <thead><tr><th>素材</th><th>alt</th><th>来源</th><th>尺寸</th><th>更新</th><th style="text-align:right">操作</th></tr></thead>
    <tbody>${rows.map((m) => `
      <tr>
        <td><span class="cell-title" style="display:flex;align-items:center;gap:var(--sp-2)">
          <span style="width:34px;height:26px;border-radius:var(--r-sm);background:${esc(m.thumb)};flex:none"></span>
          <a href="#/media" data-act="media-open" data-id="${m.id}">${esc(m.originalName || m.filename)}</a></span>
          <span class="cell-sub">${esc(m.filename)}</span></td>
        <td>${m.alt ? esc(m.alt) : '<span class="media-alt-warn">⚠ 缺少 alt</span>'}</td>
        <td>${mediaSrcBadge(m)}</td>
        <td class="num muted">${m.w}×${m.h} · ${esc(m.size)}</td>
        <td class="num muted">${esc(m.updatedAt)}</td>
        <td><div class="row-actions"><button type="button" class="btn btn--secondary btn--sm" data-act="media-open" data-id="${m.id}">元数据</button></div></td>
      </tr>`).join('')}</tbody></table></div>`;
}
function refreshMedia() { const b = document.getElementById('mediaBody'); if (b) b.innerHTML = mediaBodyHtml(); }
P.refreshMedia = refreshMedia;

function viewMedia() {
  const s = S().media;
  const counts = {}; SRC_OPTIONS.forEach(([v]) => { counts[v] = v === 'all' ? P.data.media.length : P.data.media.filter((m) => m.source === v).length; });
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">媒体库</h1>
      <p class="page-desc">文章配图与素材。生产环境文件保存在腾讯云 COS；支持后台上传、图库导入与 AI 生图，并可在媒体库中编辑元数据。</p>
    </div>
    <span class="phase-chip" title="方案 A 口径：本期统一视觉与页面方案；素材工作台深化在第二期">第二期深化 · 本期展示统一视觉方案</span>
    ${canEdit() ? `<button type="button" class="btn btn--primary" data-act="upload-open">${P.icon('upload')}上传素材</button>` : '<span class="badge badge--warning">只读演示</span>'}
  </div>
  <div class="alert alert--info" data-ac="AC-006">${P.icon('info')}<div class="alert__body">上传、图库导入、AI 生图与元数据编辑均为<strong>现有能力（保留不回归）</strong>；缩略图工作台、来源筛选、空态与批量管理为<strong>统一视觉下的新布局方案</strong>，完整能力按<a href="#/roadmap">路线图第二期</a>立项。缩略图为 CSS 渐变占位（离线原型，不引用远程图片）。</div></div>
  ${strip('media', [['normal', '正常'], ['loading', '加载'], ['empty', '空数据'], ['error', '错误']])}
  <section class="card" data-ac="AC-006">
    <div class="toolbar" style="border-top:0">
      <div class="search">${P.icon('search')}<input type="search" placeholder="搜索文件名 / alt / 署名…" aria-label="搜索素材" value="${esc(s.q)}" data-live="media-search"></div>
      <div class="filter-tabs" role="group" aria-label="按来源筛选">
        ${SRC_OPTIONS.map(([v, l]) => `<button type="button" aria-pressed="${s.source === v}" ${s.source === v ? 'aria-selected="true"' : ''} data-act="media-source" data-val="${v}">${l}<span class="n">${counts[v]}</span></button>`).join('')}
      </div>
      <label class="check"><input type="checkbox" data-act="media-miss" ${s.missAlt ? 'checked' : ''}>只看缺 alt</label>
      <span style="flex:1"></span>
      <div class="view-toggle" role="group" aria-label="视图切换">
        <button type="button" aria-pressed="${s.mode === 'grid'}" data-act="media-mode" data-val="grid" aria-label="缩略图网格视图">${P.icon('gridv')}</button>
        <button type="button" aria-pressed="${s.mode === 'list'}" data-act="media-mode" data-val="list" aria-label="列表视图">${P.icon('listv')}</button>
      </div>
    </div>
    <div id="mediaBody">${mediaBodyHtml()}</div>
  </section>`;
}

function mediaDetail(id) {
  const m = P.data.media.find((x) => x.id === +id);
  if (!m) return;
  const ro = !canEdit();
  P.drawer(m.originalName || m.filename, `
    <div style="aspect-ratio:16/10;border-radius:var(--r-lg);background:${esc(m.thumb)};display:grid;place-items:center;color:rgba(255,255,255,.95);margin-bottom:var(--sp-4)"><strong>${esc(m.filename)}</strong></div>
    <p class="muted" style="margin-bottom:var(--sp-4)">文件名：<code>${esc(m.filename)}</code> · ${m.w}×${m.h} · ${esc(m.size)} · 更新于 ${esc(m.updatedAt)}</p>
    <div class="field">
      <label class="field__label" for="md-alt">替代文本（alt）</label>
      <input class="input" id="md-alt" value="${esc(m.alt)}" ${ro ? 'disabled' : ''} placeholder="用于无障碍与 SEO；插入文章时会一并保留。">
      ${!m.alt && !ro ? '<p class="field__help" style="color:var(--warning)">⚠ 缺少 alt，建议补全（影响前台无障碍与 SEO）</p>' : ''}
    </div>
    <div class="field"><label class="field__label" for="md-cap">图片说明（caption）</label><textarea class="textarea" id="md-cap" rows="2" ${ro ? 'disabled' : ''}>${esc(m.caption || '')}</textarea></div>
    <div class="field"><label class="field__label" for="md-credit">来源署名（credit）</label><input class="input" id="md-credit" value="${esc(m.credit || '')}" ${ro ? 'disabled' : ''}></div>
    <div class="field"><label class="field__label" for="md-src">来源类型</label>
      <select class="select" id="md-src" ${ro ? 'disabled' : ''}>${Object.entries(SRC_LABEL).map(([v, l]) => `<option value="${v}" ${m.source === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    </div>
    <div class="field"><label class="field__label" for="md-surl">来源页面链接</label><input class="input" id="md-surl" value="${esc(m.sourceUrl || '')}" ${ro ? 'disabled' : ''} placeholder="https://…"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3)">
      <div class="field"><label class="field__label" for="md-author">作者</label><input class="input" id="md-author" value="${esc(m.author || '')}" ${ro ? 'disabled' : ''}></div>
      <div class="field"><label class="field__label" for="md-lic">许可信息</label><input class="input" id="md-lic" value="${esc(m.license || '')}" ${ro ? 'disabled' : ''}></div>
    </div>`,
    `${canEdit() ? `<button type="button" class="btn btn--danger btn--sm" data-act="media-del" data-id="${m.id}" style="margin-right:auto">${P.icon('trash')}删除素材</button>` : ''}
     <button type="button" class="btn btn--secondary" data-act="overlay-close">关闭</button>
     ${canEdit() ? '<button type="button" class="btn btn--primary" data-act="media-save" data-id="' + m.id + '">保存元数据</button>' : '<span class="badge badge--warning">只读角色</span>'}`);
}

/* 上传演示（模拟现有上传链路的交互反馈） */
function uploadDialog() {
  S().media.uploads = [
    { name: 'hero-banner.png', size: '1.8 MB', st: 'progress', pct: 0 },
    { name: 'diagram-v2.png', size: '640 KB', st: 'wait', pct: 0 },
    { name: 'huge-photo-raw.tif', size: '26 MB', st: 'wait', pct: 0 },
  ];
  P.modal({
    title: '上传素材（交互演示）',
    wide: true,
    body: `
      <div class="upload-zone" id="dropzone">
        ${P.icon('upload').replace('<svg', '<svg width="34" height="34"')}
        <p><strong>将图片拖到此处</strong>，或点击下方按钮选择文件</p>
        <p class="muted">支持 PNG / JPG / WebP / AVIF（栅格图片）；单文件 ≤ 20MB；上传文件名自动随机化并校验 MIME 与尺寸（现有校验规则）。</p>
        <button type="button" class="btn btn--primary" data-act="upload-start">选择 3 个示例文件开始上传</button>
      </div>
      <div id="uploadList" aria-live="polite" style="margin-top:var(--sp-3)"></div>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">关闭</button>`,
  });
}
function uploadStep() {
  const list = S().media.uploads;
  const box = document.getElementById('uploadList');
  if (!box || !list) return;
  box.innerHTML = list.map((u) => `
    <div class="upload-item">
      <span style="flex:none">${u.st === 'done' ? '<span class="test-result ok">' + P.icon('check') + ' 完成</span>' : u.st === 'error' ? '<span class="test-result fail">' + P.icon('alert') + ' 失败</span>' : u.st === 'progress' ? '<span class="spin"></span>' : '<span class="muted">排队</span>'}</span>
      <span class="grow"><strong>${esc(u.name)}</strong> <span class="muted">${esc(u.size)}</span>
        ${(u.st === 'progress' || u.st === 'done') ? `<span class="progress" style="margin-top:4px"><span class="progress__bar${u.st === 'error' ? ' is-error' : ''}" style="width:${u.pct}%"></span></span>` : ''}
        ${u.st === 'error' ? '<p class="field__error">' + P.icon('alert') + '文件超过 20MB 限制（413 示意错误），请压缩后重试</p>' : ''}
      </span>
    </div>`).join('');
  if (list.every((u) => u.st === 'done' || u.st === 'error')) {
    if (!S().media._uploadDone) {
      S().media._uploadDone = true;
      list.forEach((u, i) => {
        if (u.st === 'done') P.data.media.unshift({ id: 100 + i, filename: 'e' + (9123 + i) + 'f7a.png', originalName: u.name, alt: '', source: 'upload', credit: '本地上传', w: 1600, h: 900, size: u.size, updatedAt: '刚刚', thumb: 'linear-gradient(135deg,#0f766e,#99f6e4)' });
      });
      P.toast('2 个文件上传成功，1 个被拒绝；新素材缺少 alt，可在详情中补全', 'success');
      refreshMedia();
    }
    return;
  }
  let started = false;
  list.forEach((u) => {
    if (u.st === 'wait' && !started) { u.st = 'progress'; started = true; }
    else if (u.st === 'progress') {
      u.pct += 34;
      if (u.name.includes('tif')) { u.st = 'error'; }
      else if (u.pct >= 100) { u.pct = 100; u.st = 'done'; }
    }
  });
  setTimeout(uploadStep, 350);
}

/* ==========================================================
 * AI 供应商（AC-007：统一视觉 + 状态/默认/掩码/能力 + 校验反馈）
 * ========================================================== */
const TYPE_LABEL = { 'openai-compatible': 'OpenAI 兼容', 'openai-images': 'OpenAI 兼容生图', napkin: 'Napkin AI', anthropic: 'Anthropic' };
const CAP_LABEL = { text: '文本', figure: '配图', image: '生图' };
function keyMask(last4) { return last4 ? `••••••••${esc(last4)}` : '未配置'; }

function providerSummary(list, isStock) {
  const on = list.filter((x) => x.enabled !== false).length;
  return `<div class="provider-sum">
    ${badge('badge--published', '已启用 ' + on, true)} ${badge('badge--disabled', '已停用 ' + (list.length - on), true)}
    ${!isStock && P.data.aiProviders.some((x) => x.defaultText) ? badge('badge--default', '默认文本：' + (P.data.aiProviders.find((x) => x.defaultText) || {}).name) : ''}
    ${!isStock && P.data.aiProviders.some((x) => x.defaultFigure) ? badge('badge--default', '默认配图：' + (P.data.aiProviders.find((x) => x.defaultFigure) || {}).name) : ''}
    ${!isStock && P.data.aiProviders.some((x) => x.defaultImage) ? badge('badge--default', '默认生图：' + (P.data.aiProviders.find((x) => x.defaultImage) || {}).name) : ''}
    ${isStock && P.data.stockProviders.some((x) => x.isDefault) ? badge('badge--default', '默认图库：' + (P.data.stockProviders.find((x) => x.isDefault) || {}).name) : ''}
  </div>`;
}

function viewAiProviders() {
  const st = S().ai;
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">AI 供应商</h1>
      <p class="page-desc">统一管理 AI 文本、配图与生图供应商。API Key 使用 AES-256-GCM 加密保存，列表与接口只返回后 4 位掩码；同一能力只允许一个默认供应商。</p>
    </div>
    <span class="phase-chip">第二期深化 · 本期展示统一视觉方案</span>
    ${canEdit() ? '<button type="button" class="btn btn--primary" data-act="ai-edit" data-id="new">' + P.icon('plus') + '新建供应商</button>' : ''}
  </div>
  ${strip('ai', [['normal', '正常'], ['loading', '加载'], ['error', '错误']])}
  <section class="card" data-ac="AC-007">
    <div class="toolbar" style="border-top:0;justify-content:space-between">
      ${providerSummary(P.data.aiProviders)}
      <span class="muted">共 ${P.data.aiProviders.length} 条 · 卡片式列表沿用现有 ProviderListView 结构</span>
    </div>
    ${st.demo === 'loading' ? `<div style="padding:var(--sp-4)">${skeleton(5, 5)}</div>`
      : st.demo === 'error' ? errorState('ai')
      : `<div class="table-wrap"><table class="data">
        <thead><tr><th>名称</th><th>类型</th><th>能力</th><th>启用</th><th>默认</th><th>API Key（掩码）</th><th>排序</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${P.data.aiProviders.slice().sort((a, b) => a.sortOrder - b.sortOrder).map((x) => {
          const t = st.tests[x.id];
          return `
          <tr class="${x.enabled === false ? 'is-dim' : ''}">
            <td><span class="cell-title">${esc(x.name)}<span class="cell-sub">${esc(x.model || '')}${x.model ? ' · ' : ''}${esc(x.baseUrl || '')}</span></span></td>
            <td>${esc(TYPE_LABEL[x.type] || x.type)}</td>
            <td>${(x.capabilities || []).map((c) => `<span class="tag">${CAP_LABEL[c] || c}</span>`).join(' ')}</td>
            <td>${x.enabled !== false ? badge('badge--published', '已启用', true) : badge('badge--disabled', '已停用', true)}</td>
            <td>${['defaultText', 'defaultFigure', 'defaultImage'].filter((k) => x[k]).map((k) => `<span class="badge badge--default">${CAP_LABEL[k.replace('default', '')] || k}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
            <td>${x.keyLast4 ? `<code class="key-mask">${keyMask(x.keyLast4)}</code>` : '<span class="badge badge--error">未配置</span>'}</td>
            <td class="num muted">${x.sortOrder}</td>
            <td><div class="row-actions">
              ${t ? (t === 'testing' ? '<span class="muted test-result"><span class="spin"></span> 测试中…</span>' : `<span class="test-result ${t.startsWith('ok') ? 'ok' : 'fail'}" title="${esc(t)}">${t.startsWith('ok') ? P.icon('check') + ' 连接成功' : P.icon('alert') + ' 测试失败'}</span>`) : ''}
              <button type="button" class="btn btn--secondary btn--sm" data-act="ai-test" data-id="${x.id}">测试</button>
              <button type="button" class="btn btn--secondary btn--sm" ${canEdit() ? '' : 'disabled'} data-act="ai-edit" data-id="${x.id}">编辑</button>
              ${canEdit() ? '<button type="button" class="btn btn--danger btn--sm" data-act="ai-del" data-id="' + x.id + '" aria-label="删除 ' + esc(x.name) + '">' + P.icon('trash') + '</button>' : ''}
            </div></td>
          </tr>`; }).join('')}</tbody></table></div>`}
  </section>`;
}

function aiEditModal(id) {
  const isNew = id === 'new';
  const x = isNew ? { name: '', type: 'openai-compatible', baseUrl: '', model: '', capabilities: ['text', 'figure'], enabled: true, defaultText: false, defaultFigure: false, defaultImage: false, keyLast4: '', sortOrder: 0 } : P.data.aiProviders.find((a) => a.id === +id);
  if (!x) return;
  P.modal({
    title: isNew ? '新建 AI 供应商' : '编辑：' + x.name,
    wide: true,
    body: `<div id="aiFormErr"></div>
      <div class="field"><label class="field__label" for="af-name">名称 <span class="req">*</span></label>
        <input class="input" id="af-name" value="${esc(x.name)}" placeholder="例如：DeepSeek、通义千问、本地 Ollama"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3)">
        <div class="field"><label class="field__label" for="af-type">类型</label>
          <select class="select" id="af-type">${Object.entries(TYPE_LABEL).map(([v, l]) => `<option ${x.type === v ? 'selected' : ''}>${v === x.type ? l + '|' + v : l + '|' + v}</option>`).join('')}</select></div>
        <div class="field"><label class="field__label" for="af-sort">排序（数字越小越靠前）</label>
          <input class="input" type="number" id="af-sort" value="${x.sortOrder}"></div>
      </div>
      <div class="field"><label class="field__label" for="af-base">Base URL</label>
        <input class="input" id="af-base" value="${esc(x.baseUrl)}" placeholder="https://api.deepseek.com/v1">
        <p class="field__help">留空时按类型使用默认地址（生图 → api.openai.com/v1；Napkin → api.napkin.ai）。</p></div>
      <div class="field"><label class="field__label" for="af-model">模型</label>
        <input class="input" id="af-model" value="${esc(x.model)}" placeholder="deepseek-chat / qwen-plus / gpt-image-1"></div>
      <div class="field"><label class="field__label" for="af-key">API Key</label>
        <input class="input" id="af-key" type="text" placeholder="${x.keyLast4 ? '已保存 ••••••••' + esc(x.keyLast4) + '（留空保持不变）' : '粘贴新 Key，保存后立即加密'}" autocomplete="off">
        <p class="field__help">${x.keyLast4 ? '密钥仅写入不回显（afterRead 始终返回空），AES-256-GCM 加密存储。' : '<span style="color:var(--danger)">尚未配置密钥；Napkin 类型必须填写。</span>'}</p></div>
      <div class="field"><span class="field__label">能力 <span class="req">*</span></span>
        <div style="display:flex;gap:var(--sp-4);flex-wrap:wrap">
          ${Object.entries(CAP_LABEL).map(([v, l]) => `<label class="check"><input type="checkbox" data-cap="${v}" ${x.capabilities.includes(v) ? 'checked' : ''}> ${l}（${v}）</label>`).join('')}
        </div>
        <p class="field__help">生图（image）仅 openai-images 类型可用；默认标记要求对应能力已勾选。</p></div>
      <div class="field"><span class="field__label">默认供应商（同一能力全局唯一）</span>
        <div style="display:flex;gap:var(--sp-4);flex-wrap:wrap">
          <label class="check"><input type="checkbox" id="af-dt" ${x.defaultText ? 'checked' : ''}> 默认文本</label>
          <label class="check"><input type="checkbox" id="af-df" ${x.defaultFigure ? 'checked' : ''}> 默认配图</label>
          <label class="check"><input type="checkbox" id="af-di" ${x.defaultImage ? 'checked' : ''}> 默认生图</label>
        </div></div>
      <label class="check"><input type="checkbox" id="af-enabled" ${x.enabled !== false ? 'checked' : ''}> 启用该供应商</label>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">取消</button>
      ${canEdit() ? '<button type="button" class="btn btn--primary" data-act="ai-save" data-id="' + (isNew ? 'new' : id) + '">保存</button>' : '<span class="badge badge--warning">只读角色</span>'}`,
  });
  const sel = document.getElementById('af-type');
  sel.innerHTML = Object.entries(TYPE_LABEL).map(([v, l]) => `<option value="${v}" ${x.type === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
}

function aiSave(id) {
  const g = (i) => document.getElementById(i);
  const caps = Array.from(document.querySelectorAll('[data-cap]:checked')).map((c) => c.dataset.cap);
  const rec = {
    name: g('af-name').value.trim(), type: g('af-type').value, baseUrl: g('af-base').value.trim(),
    model: g('af-model').value.trim(), sortOrder: Number(g('af-sort').value || 0),
    capabilities: caps, enabled: g('af-enabled').checked,
    defaultText: g('af-dt').checked, defaultFigure: g('af-df').checked, defaultImage: g('af-di').checked,
    newKey: g('af-key').value.trim(),
  };
  const old = id === 'new' ? null : P.data.aiProviders.find((a) => a.id === +id);
  const hasKey = Boolean(rec.newKey || (old && old.keyLast4));
  /* 校验规则与 AiProviders.ts beforeChange 对齐 */
  const errs = [];
  if (!rec.name) errs.push('请填写供应商名称');
  if (!caps.length) errs.push('请至少选择一项能力（text / figure / image）');
  if (rec.type === 'openai-images' && (caps.includes('text') || caps.includes('figure'))) errs.push('openai-images 类型仅支持生图（image）能力');
  if (caps.includes('image') && rec.type !== 'openai-images') errs.push('生图（image）能力目前仅支持 openai-images 类型');
  if (rec.enabled && !rec.baseUrl && rec.type !== 'openai-images' && rec.type !== 'napkin') errs.push('请填写 Base URL');
  if (rec.enabled && (rec.type === 'openai-compatible' || rec.type === 'openai-images') && !rec.model) errs.push('请填写模型名称');
  if (rec.type === 'napkin' && !hasKey) errs.push('Napkin 供应商需要填写 API Key');
  if (rec.defaultText && !caps.includes('text')) errs.push('设为默认文本供应商前，请勾选 text 能力');
  if (rec.defaultFigure && !caps.includes('figure')) errs.push('设为默认配图供应商前，请勾选 figure 能力');
  if (rec.defaultImage && !caps.includes('image')) errs.push('设为默认生图供应商前，请勾选 image 能力');
  if ((rec.defaultText || rec.defaultFigure || rec.defaultImage) && !rec.enabled) errs.push('默认供应商必须启用');
  const box = document.getElementById('aiFormErr');
  if (errs.length) {
    box.innerHTML = `<div class="alert alert--error" role="alert">${P.icon('alert')}<div class="alert__body"><strong>保存失败，请修正 ${errs.length} 个问题</strong>（字段内容已保留）<ul class="alert__list">${errs.map((e) => '<li>' + esc(e) + '</li>').join('')}</ul></div></div>`;
    box.scrollIntoView({ block: 'nearest' });
    return;
  }
  let clearedDefaults = [];
  const apply = (field, label) => {
    if (rec[field]) {
      P.data.aiProviders.forEach((a) => { if (a !== (old || rec) && a[field]) { a[field] = false; clearedDefaults.push(a.name); } });
    }
  };
  apply('defaultText'); apply('defaultFigure'); apply('defaultImage');
  const merged = Object.assign(old || {}, {
    name: rec.name, type: rec.type, baseUrl: rec.baseUrl, model: rec.model, capabilities: caps,
    enabled: rec.enabled, defaultText: rec.defaultText, defaultFigure: rec.defaultFigure, defaultImage: rec.defaultImage,
    sortOrder: rec.sortOrder,
    keyLast4: rec.newKey ? rec.newKey.slice(-4) : (old ? old.keyLast4 : ''),
  });
  if (!old) { merged.id = Math.max(0, ...P.data.aiProviders.map((a) => a.id)) + 1; P.data.aiProviders.push(merged); }
  P.closeOverlay(); P.render();
  P.toast(`「${rec.name}」已保存${clearedDefaults.length ? '；已自动取消 ' + clearedDefaults.join('、') + ' 的默认标记（唯一默认逻辑）' : ''}`, 'success');
}

function aiTest(id) {
  const x = P.data.aiProviders.find((a) => a.id === +id);
  if (!x) return;
  S().ai.tests[id] = 'testing'; P.render();
  setTimeout(() => {
    let r;
    if (x.enabled === false) r = 'fail:供应商已停用';
    else if (x.type === 'napkin' && !x.keyLast4) r = 'fail:401 缺少 API Key（示意）';
    else r = 'ok:连接成功 · 286ms（示意）';
    S().ai.tests[id] = r; P.render();
    if (r.startsWith('fail')) P.toast('连接测试失败：' + r.slice(5), 'error');
  }, 900);
}

/* ==========================================================
 * 图库供应商（AC-007）
 * ========================================================== */
function viewStockProviders() {
  const st = S().stock;
  const label = { pexels: 'Pexels', unsplash: 'Unsplash', pixabay: 'Pixabay' };
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">图库供应商</h1>
      <p class="page-desc">管理免费图库（Pexels / Unsplash / Pixabay）接入配置。API Key 加密保存，列表只显示后 4 位掩码；同一时间只允许一个默认图库供应商。</p>
    </div>
    <span class="phase-chip">第二期深化 · 本期展示统一视觉方案</span>
  </div>
  ${strip('stock', [['normal', '正常'], ['loading', '加载'], ['error', '错误']])}
  <section class="card" data-ac="AC-007">
    <div class="toolbar" style="border-top:0;justify-content:space-between">
      ${providerSummary(P.data.stockProviders, true)}
      <span class="muted">共 ${P.data.stockProviders.length} 条</span>
    </div>
    ${st.demo === 'loading' ? `<div style="padding:var(--sp-4)">${skeleton(3, 4)}</div>`
      : st.demo === 'error' ? errorState('stock')
      : `<div class="table-wrap"><table class="data">
        <thead><tr><th>供应商</th><th>名称</th><th>启用</th><th>默认</th><th>API Key（掩码）</th><th>排序</th><th style="text-align:right">操作</th></tr></thead>
        <tbody>${P.data.stockProviders.slice().sort((a, b) => a.sortOrder - b.sortOrder).map((x) => {
          const t = st.tests[x.id];
          return `<tr class="${x.enabled === false ? 'is-dim' : ''}">
            <td><span class="tag tag--brand">${esc(label[x.provider] || x.provider)}</span></td>
            <td class="cell-title">${esc(x.name)}</td>
            <td>${x.enabled !== false ? badge('badge--published', '已启用', true) : badge('badge--disabled', '已停用', true)}</td>
            <td>${x.isDefault ? badge('badge--default', '默认', true) : '<span class="muted">否</span>'}</td>
            <td>${x.keyLast4 ? `<code class="key-mask">${keyMask(x.keyLast4)}</code>` : '<span class="badge badge--error">未配置</span>'}</td>
            <td class="num muted">${x.sortOrder}</td>
            <td><div class="row-actions">
              ${t ? (t === 'testing' ? '<span class="muted test-result"><span class="spin"></span> 测试中…</span>' : `<span class="test-result ${t.startsWith('ok') ? 'ok' : 'fail'}">${t.startsWith('ok') ? P.icon('check') + ' 可用' : P.icon('alert') + ' 不可用'}</span>`) : ''}
              <button type="button" class="btn btn--secondary btn--sm" data-act="stock-test" data-id="${x.id}">测试</button>
              <button type="button" class="btn btn--secondary btn--sm" ${canEdit() ? '' : 'disabled'} data-act="stock-edit" data-id="${x.id}">编辑</button>
            </div></td>
          </tr>`; }).join('')}</tbody></table></div>`}
    <div class="card__body"><p class="muted">说明：每个供应商仅一条记录（provider 字段唯一）；默认项会在 MediaPicker「图库」标签中默认选中——能力均为现状保留，本页面展示的是统一视觉与反馈样式。</p></div>
  </section>`;
}

function stockEditModal(id) {
  const x = P.data.stockProviders.find((a) => a.id === +id);
  if (!x) return;
  P.modal({
    title: '编辑：' + x.name,
    body: `<div id="skFormErr"></div>
      <div class="field"><label class="field__label" for="sf-name">名称 <span class="req">*</span></label><input class="input" id="sf-name" value="${esc(x.name)}"></div>
      <div class="field"><label class="field__label" for="sf-key">API Key</label>
        <input class="input" id="sf-key" autocomplete="off" placeholder="${x.keyLast4 ? '已保存 ••••••••' + esc(x.keyLast4) + '（留空保持不变）' : '粘贴新 Key，保存后立即加密'}">
        <p class="field__help">写入一次即加密，不回显；设为默认前必须已配置 Key。</p></div>
      <div class="field"><label class="field__label" for="sf-sort">排序</label><input class="input" type="number" id="sf-sort" value="${x.sortOrder}" style="max-width:140px"></div>
      <label class="check" style="display:block;margin-bottom:var(--sp-2)"><input type="checkbox" id="sf-enabled" ${x.enabled !== false ? 'checked' : ''}> 启用</label>
      <label class="check"><input type="checkbox" id="sf-default" ${x.isDefault ? 'checked' : ''}> 设为默认图库供应商（同一时间仅一个）</label>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">取消</button>
      <button type="button" class="btn btn--primary" data-act="stock-save" data-id="${id}">保存</button>`,
  });
}
function stockSave(id) {
  const x = P.data.stockProviders.find((a) => a.id === +id);
  const g = (i) => document.getElementById(i);
  const name = g('sf-name').value.trim();
  const enabled = g('sf-enabled').checked;
  const isDefault = g('sf-default').checked;
  const newKey = g('sf-key').value.trim();
  const hasKey = Boolean(newKey || x.keyLast4);
  const errs = [];
  if (!name) errs.push('请填写图库供应商名称');
  if (isDefault && !enabled) errs.push('默认图库供应商必须启用');
  if (isDefault && !hasKey) errs.push('设为默认图库供应商前，请先填写 API Key');
  const box = document.getElementById('skFormErr');
  if (errs.length) { box.innerHTML = `<div class="alert alert--error" role="alert">${P.icon('alert')}<div class="alert__body"><strong>保存失败</strong><ul class="alert__list">${errs.map((e) => '<li>' + esc(e) + '</li>').join('')}</ul></div></div>`; return; }
  let cleared = null;
  if (isDefault) P.data.stockProviders.forEach((a) => { if (a.id !== x.id && a.isDefault) { a.isDefault = false; cleared = a.name; } });
  Object.assign(x, { name, enabled, isDefault, sortOrder: Number(g('sf-sort').value || 0), keyLast4: newKey ? newKey.slice(-4) : x.keyLast4 });
  P.closeOverlay(); P.render();
  P.toast(`「${name}」已保存${cleared ? '；已取消「' + cleared + '」的默认标记（唯一默认逻辑）' : ''}`, 'success');
}
function stockTest(id) {
  const x = P.data.stockProviders.find((a) => a.id === +id);
  S().stock.tests[id] = 'testing'; P.render();
  setTimeout(() => {
    const ok = x.enabled !== false && x.keyLast4;
    S().stock.tests[id] = ok ? 'ok' : 'fail';
    P.render();
    if (!ok) P.toast(`${x.name}：${x.enabled === false ? '供应商已停用' : '未配置 API Key'}，MediaPicker 中将不可用（示意）`, 'error');
  }, 800);
}

/* ==========================================================
 * 用户管理（仅视觉统一，Q-005：不出现角色/权限配置）
 * ========================================================== */
function viewUsers() {
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">用户管理</h1>
      <p class="page-desc">后台管理员账号（auth: users）。本期仅统一页面视觉，不调整权限模型；前台会员体系在 M4 单独设计。</p>
    </div>
    ${canEdit() ? '<button type="button" class="btn btn--primary" data-act="user-add">' + P.icon('plus') + '新建用户</button>' : '<span class="badge badge--warning">只读演示</span>'}
  </div>
  <div class="alert alert--info" data-ac="AC-001">${P.icon('info')}<div class="alert__body">口径确认（Q-005）：<strong>不新增角色 / 权限字段</strong>——列表与表单保持「邮箱 + 密码」最小集合，只套用统一 token 的卡片、徽标与表单样式。</div></div>
  <section class="card" data-ac="AC-001">
    ${P.state.users.demo === 'loading' ? `<div style="padding:var(--sp-4)">${skeleton(2, 4)}</div>` : `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>邮箱</th><th>创建时间</th><th>最近更新</th><th style="text-align:right">操作</th></tr></thead>
      <tbody>${P.data.users.map((u) => `
        <tr>
          <td><span style="display:inline-flex;align-items:center;gap:var(--sp-2)"><span class="avatar" style="width:26px;height:26px;font-size:var(--fs-xs)">${esc(u.email.slice(0, 2).toUpperCase())}</span><strong>${esc(u.email)}</strong>${u.email === P.meta.user.email ? '<span class="tag">当前登录</span>' : ''}</span></td>
          <td class="num muted">${esc(u.createdAt)}</td>
          <td class="num muted">${esc(u.updatedAt)}</td>
          <td><div class="row-actions">
            <button type="button" class="btn btn--secondary btn--sm" ${canEdit() ? '' : 'disabled'} data-act="user-edit" data-id="${u.id}">修改密码</button>
            <button type="button" class="btn btn--danger btn--sm" ${canEdit() && u.email !== P.meta.user.email ? '' : 'disabled'} data-act="user-del" data-id="${u.id}" aria-label="删除 ${esc(u.email)}">${P.icon('trash')}</button>
          </div></td>
        </tr>`).join('')}</tbody>
    </table></div>
    <div class="pagination"><span>共 ${P.data.users.length} 个账号</span><span class="muted">Payload auth 字段保持默认</span></div>`}
  </section>`;
}
function userAddModal() {
  P.modal({
    title: '新建用户',
    body: `<div id="uFormErr"></div>
      <div class="field"><label class="field__label" for="u-email">邮箱 <span class="req">*</span></label><input class="input" id="u-email" type="email" autocomplete="off" placeholder="name@aicoglab.com"></div>
      <div class="field"><label class="field__label" for="u-pass">密码 <span class="req">*</span></label><input class="input" id="u-pass" type="password" autocomplete="new-password"><p class="field__help">演示阈值：至少 10 位（实际以 Payload auth 配置为准）。</p></div>
      <div class="field"><label class="field__label" for="u-pass2">确认密码 <span class="req">*</span></label><input class="input" id="u-pass2" type="password" autocomplete="new-password"></div>`,
    foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">取消</button>
      <button type="button" class="btn btn--primary" data-act="user-save">创建用户</button>`,
  });
}
function userSave() {
  const g = (i) => document.getElementById(i);
  const email = g('u-email').value.trim(), p1 = g('u-pass').value, p2 = g('u-pass2').value;
  const errs = [];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.push('请输入有效邮箱');
  if (P.data.users.some((u) => u.email === email)) errs.push('该邮箱已存在');
  if (p1.length < 10) errs.push('密码至少 10 位');
  if (p1 !== p2) errs.push('两次输入的密码不一致');
  const box = document.getElementById('uFormErr');
  if (errs.length) { box.innerHTML = `<div class="alert alert--error" role="alert">${P.icon('alert')}<div class="alert__body"><ul class="alert__list" style="margin-top:0">${errs.map((e) => '<li>' + esc(e) + '</li>').join('')}</ul></div></div>`; return; }
  P.data.users.push({ id: Date.now(), email, createdAt: new Date().toISOString().slice(0, 10), updatedAt: '刚刚' });
  P.closeOverlay(); P.render(); P.toast('用户已创建（示意）', 'success');
}

/* ==========================================================
 * 站点设置（统一视觉；字段沿用 SiteSettings 现状）
 * ========================================================== */
const PLATFORM = { wechat: '微信公众号', bilibili: '哔哩哔哩', xiaohongshu: '小红书', github: 'GitHub', email: '邮箱', other: '其他' };
const PLACE = { footer: '全站页脚', article: '文章底部', about: '首页关于区' };
function viewSettings() {
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">站点设置</h1>
      <p class="page-desc">管理全站展示的社交渠道、二维码与关注入口。</p>
    </div>
    ${canEdit() ? '<button type="button" class="btn btn--primary" data-act="chan-add">' + P.icon('plus') + '添加渠道</button>' : ''}
  </div>
  <div class="alert alert--info" data-ac="AC-001">${P.icon('info')}<div class="alert__body">本页为全局（globals）配置的统一视觉示例：数组字段以卡片呈现，启用/排序/展示位置使用统一的开关与标签组件；保存反馈与列表页一致。</div></div>
  ${P.state.settings.demo === 'loading' ? `<div class="card" style="padding:var(--sp-4)">${skeleton(3, 3)}</div>` : P.data.channels.length === 0 ? emptyState({ icon: 'settings', title: '还没有配置渠道', desc: '添加公众号、哔哩哔哩等关注入口。', action: canEdit() ? '<button type="button" class="btn btn--primary" data-act="chan-add">' + P.icon('plus') + '添加渠道</button>' : '' }) : `
  <div style="display:grid;gap:var(--sp-4)" data-ac="AC-001">
    ${P.data.channels.map((c) => `
      <section class="card">
        <div class="card__head">
          <div style="display:flex;align-items:center;gap:var(--sp-3)">
            <span class="stat__icon">${P.icon('globe')}</span>
            <div><h2 class="card__title" style="font-size:var(--fs-lg)">${esc(c.label || '未命名渠道')}</h2>
            <span class="muted">${esc(PLATFORM[c.platform] || c.platform)}${c.handle ? ' · ' + esc(c.handle) : ''}</span></div>
          </div>
          <div style="display:flex;align-items:center;gap:var(--sp-3)">
            ${c.enabled ? badge('badge--published', '已启用', true) : badge('badge--disabled', '已停用', true)}
            ${canEdit() ? '<button type="button" class="btn btn--danger btn--sm" data-act="chan-del" data-id="' + c.id + '" aria-label="删除渠道 ' + esc(c.label) + '">' + P.icon('trash') + '</button>' : ''}
          </div>
        </div>
        <div class="card__body" style="padding-top:var(--sp-3)">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:var(--sp-3)">
            <div class="field" style="margin:0"><label class="field__label">平台</label><span class="tag">${esc(PLATFORM[c.platform] || c.platform)}</span></div>
            <div class="field" style="margin:0"><label class="field__label">显示名称</label><input class="input" data-chan="${c.id}:label" value="${esc(c.label)}" ${canEdit() ? '' : 'disabled'}></div>
            <div class="field" style="margin:0"><label class="field__label">账号 ID / 昵称</label><input class="input" data-chan="${c.id}:handle" value="${esc(c.handle)}" ${canEdit() ? '' : 'disabled'}></div>
            <div class="field" style="margin:0"><label class="field__label">排序</label><input class="input" type="number" data-chan="${c.id}:sortOrder" value="${c.sortOrder}" style="max-width:90px" ${canEdit() ? '' : 'disabled'}></div>
          </div>
          <div class="field" style="margin:var(--sp-3) 0 0"><label class="field__label">链接 / 二维码 URL</label><input class="input" data-chan="${c.id}:url" value="${esc(c.url || c.qrCodeUrl || '')}" placeholder="${c.platform === 'wechat' ? '/assets/social/wechat-qrcode.jpg' : 'https://…'}" ${canEdit() ? '' : 'disabled'}></div>
          <div style="display:flex;gap:var(--sp-2);margin-top:var(--sp-3);align-items:center;flex-wrap:wrap">
            <span class="muted">展示位置：</span>
            ${Object.entries(PLACE).map(([v, l]) => `<span class="tag${c.placements.includes(v) ? ' tag--brand' : ''}" style="${c.placements.includes(v) ? '' : 'opacity:.55'}">${l}</span>`).join('')}
            <span style="flex:1"></span>
            ${canEdit() ? '<button type="button" class="btn btn--secondary btn--sm" data-act="chan-save" data-id="' + c.id + '">保存该渠道</button>' : ''}
          </div>
        </div>
      </section>`).join('')}
  </div>`}
  ${P.data.channels.length && canEdit() ? '<div style="margin-top:var(--sp-4);display:flex;gap:var(--sp-3)"><button type="button" class="btn btn--primary" data-act="chan-save-all">保存全部设置</button></div>' : ''}`;
}

/* ==========================================================
 * 设计 Token 规范（AC-001）
 * ========================================================== */
function viewTokens() {
  const ramp = (name, vars) => `<div class="swatch-grid">${vars.map(([v, hex]) => `
    <div class="swatch"><div class="swatch__c" style="background:${hex}"></div>
    <div class="swatch__l"><strong>${esc(name)}-${v}</strong><code>${hex}</code><code>--${name}-${v}</code></div></div>`).join('')}</div>`;
  const statusRow = (l, bg, fg, bd, code) => `<div style="display:flex;gap:var(--sp-3);flex-wrap:wrap">
    <span class="badge" style="background:${bg};color:${fg};border-color:${bd}"><span class="dot"></span>${l}</span></div>`;
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">设计 Token 规范</h1>
      <p class="page-desc">全站统一的设计变量（色彩 / 字号 / 间距 / 圆角 / 阴影 / 状态色）。本原型所有页面均由这套 token 渲染——这就是 AC-001 的可运行规格。</p>
    </div>
    <span class="phase-chip">第一期开发范围</span>
  </div>
  <div data-ac="AC-001" style="display:grid;gap:var(--sp-4)">
    <section class="card"><div class="card__head"><h2 class="card__title">品牌色（青绿 Teal）</h2><span class="muted">主色 --brand-700 · 按钮/激活/链接</span></div>
      <div class="card__body">${ramp('brand', [['50', '#f0fdfa'], ['100', '#ccfbf1'], ['200', '#99f6e4'], ['300', '#5eead4'], ['500', '#14b8a6'], ['600', '#0d9488'], ['700', '#0f766e'], ['800', '#115e59'], ['900', '#134e4a']])}</div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">中性色（微绿底灰）</h2><span class="muted">正文 gray-800 对比度 ≥ 7:1 · 辅助文字 gray-600 ≥ 4.5:1</span></div>
      <div class="card__body">${ramp('gray', [['50', '#f6f9f7'], ['100', '#ebf1ee'], ['200', '#dce5e1'], ['300', '#c8d3cf'], ['400', '#93a29d'], ['500', '#6b7c77'], ['600', '#566863'], ['700', '#3f4f4b'], ['800', '#263431'], ['900', '#1a2623']])}</div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">状态色（统一徽标 / 提示）</h2></div>
      <div class="card__body" style="display:grid;gap:var(--sp-3)">
        ${statusRow('已发布 / 成功', '#f0fdf4', '#15803d', '#bbf7d0')}
        ${statusRow('草稿 / 停用', '#ebf1ee', '#566863', '#dce5e1')}
        ${statusRow('警告 / 待补全', '#fffbeb', '#b45309', '#fde68a')}
        ${statusRow('错误 / 未配置', '#fef2f2', '#b91c1c', '#fecaca')}
        ${statusRow('信息 / 链接', '#f0f9ff', '#0369a1', '#bae6fd')}
        <p class="muted">同一语义在列表徽标、Toast、Alert、校验错误中复用同一组 token，不再各组件自行取色。</p>
      </div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">字号与行高</h2><span class="muted">系统字体栈（离线无外部字体）</span></div>
      <div class="card__body">
        ${[['--fs-3xl / 30px / 1.35', 'font-size:var(--fs-3xl);font-weight:700', '页面大标题（登录 Hero）'], ['--fs-2xl / 24px / 1.35', 'font-size:var(--fs-2xl);font-weight:700', '页面标题 H1'], ['--fs-xl / 20px / 1.35', 'font-size:var(--fs-xl);font-weight:700', '弹窗标题 H2'], ['--fs-lg / 16px / 1.6', 'font-size:var(--fs-lg);font-weight:600', '区块标题 / 输入文字'], ['--fs-md / 14px / 1.6', 'font-size:var(--fs-md)', '正文与表格（后台默认）'], ['--fs-sm / 13px / 1.6', 'font-size:var(--fs-sm);color:var(--gray-600)', '辅助说明'], ['--fs-xs / 12px / 1.5', 'font-size:var(--fs-xs);color:var(--gray-500)', '徽标 / 标签 / 分组名']]
          .map(([spec, style, use]) => `<div class="type-row"><span style="${style}">${use}</span><span class="spec">${spec}</span></div>`).join('')}
      </div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">间距 · 圆角 · 阴影</h2></div>
      <div class="card__body" style="display:grid;gap:var(--sp-5)">
        <div class="spacing-demo">${[['1', '4'], ['2', '8'], ['3', '12'], ['4', '16'], ['5', '24'], ['6', '32'], ['7', '48']]
          .map(([n, px]) => `<span style="text-align:center;font-size:var(--fs-xs);color:var(--gray-500)"><i style="width:${px}px;height:${px}px;display:block;margin:0 auto 4px"></i>${n}</span>`).join('')}</div>
        <div style="display:flex;gap:var(--sp-3);flex-wrap:wrap;align-items:center">
          ${[['sm · 4px', '4px'], ['md · 8px', '8px'], ['lg · 12px（卡片）', '12px'], ['xl · 16px（弹窗）', '16px'], ['full（徽标）', '999px']].map(([l, r]) => `<span style="border:1px solid var(--brand-200);background:var(--brand-50);border-radius:${r};padding:10px 16px;font-size:var(--fs-sm);color:var(--brand-900)">${l}</span>`).join('')}
        </div>
        <div style="display:flex;gap:var(--sp-4);flex-wrap:wrap">
          ${[['shadow-sm · 卡片', 'var(--shadow-sm)'], ['shadow-md · 悬浮', 'var(--shadow-md)'], ['shadow-lg · 弹层', 'var(--shadow-lg)']].map(([l, sh]) => `<span style="background:var(--surface);border:1px solid var(--gray-100);box-shadow:${sh};border-radius:var(--r-md);padding:10px 16px;font-size:var(--fs-sm)">${l}</span>`).join('')}
        </div>
      </div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">与 Payload 主题的对接方式（第一期实现约定）</h2></div>
      <div class="card__body">
        <div class="table-wrap"><table class="data map-table">
          <thead><tr><th>Token</th><th>Payload / 实现落点</th><th>说明</th></tr></thead>
          <tbody>
            <tr><td><code>--brand-700 #0f766e</code></td><td><code>--theme-primary</code>（payload 主题 CSS 变量）</td><td>主按钮、激活导航、链接；具体变量名以方案阶段核实为准</td></tr>
            <tr><td><code>--brand-500 / 50</code></td><td><code>--theme-accent</code> / <code>--theme-success-100</code> 等</td><td>悬浮强调与浅色底</td></tr>
            <tr><td><code>--gray-*</code></td><td><code>--theme-elevation-*</code></td><td>统一替换现有 custom.scss 中硬编码灰值</td></tr>
            <tr><td><code>--r-lg: 12px</code></td><td><code>--theme-radius</code> 基准</td><td>卡片 / 输入 / 按钮圆角统一</td></tr>
            <tr><td><code>--sp-*</code></td><td>布局层 SCSS 变量</td><td>替代各组件内零散 padding 数值</td></tr>
            <tr><td>状态色 4 组</td><td><code>--theme-success/warning/error/info</code></td><td>徽标、Toast、校验错误共用；ProviderListView 等现有组件样式改引 token</td></tr>
          </tbody>
        </table></div>
        <p class="muted" style="margin-top:var(--sp-3)">落点：以 <code>apps/cms/src/app/(payload)/custom.scss</code> 为入口收敛为 token 层 + 组件覆盖层；现有 <code>.media-picker-*</code> / <code>.provider-list-*</code> 局部样式逐步改为引用 token（不再各自取色）。具体覆盖策略由方案阶段（architect）确定。</p>
      </div></section>
    <section class="card"><div class="card__head"><h2 class="card__title">组件样例</h2><span class="muted">同一套 token 的按钮 / 徽标 / 输入 / 提示</span></div>
      <div class="card__body" style="display:grid;gap:var(--sp-4)">
        <div style="display:flex;gap:var(--sp-3);flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn--primary">主要操作</button>
          <button type="button" class="btn btn--secondary">次要操作</button>
          <button type="button" class="btn btn--danger">危险操作</button>
          <button type="button" class="btn btn--primary" disabled>禁用</button>
          <button type="button" class="btn btn--secondary"><span class="spin"></span>加载中</button>
        </div>
        <div style="display:flex;gap:var(--sp-2);flex-wrap:wrap">
          ${badge('badge--published', '已发布', true)} ${badge('badge--draft', '草稿', true)} ${badge('badge--disabled', '已停用', true)} ${badge('badge--default', '默认文本')} ${badge('badge--error', '未配置')} ${badge('badge--warning', '缺少 alt', true)} ${badge('badge--info', 'localized')}
        </div>
        <div style="max-width:360px">
          <div class="field has-error" style="margin:0"><label class="field__label" for="tk-demo">Slug</label>
          <input class="input" id="tk-demo" value="Hello World!"><p class="field__error">${P.icon('alert')}slug 只能包含小写字母、数字和连字符</p></div>
        </div>
        <div style="display:grid;gap:var(--sp-2);max-width:560px">
          <div class="alert alert--success" style="margin:0">${P.icon('check')}操作成功反馈（Toast / 内嵌提示共用）</div>
          <div class="alert alert--error" style="margin:0">${P.icon('alert')}校验错误集中提示，可定位到字段</div>
        </div>
      </div></section>
  </div>
  <p class="muted" style="margin-top:var(--sp-4)">键盘可达性与对比度要求见 AC-008：本原型内 <kbd>Tab</kbd> 可遍历导航、表格操作与弹层控件；焦点环为 2px 品牌色。</p>`;
}

/* ==========================================================
 * 分期路线图（AC-009）
 * ========================================================== */
function viewRoadmap() {
  return `
  <div class="page-head">
    <div class="page-head__grow">
      <h1 class="page-title">分期开发路线图</h1>
      <p class="page-desc">整体设计分三期落地；每期独立立项（/intake → /design → /build），本期仅开发第一期。本页为只读规划视图（不属于后台正式功能）。</p>
    </div>
    <span class="phase-chip">对应 AC-009</span>
  </div>
  <div class="road-grid" data-ac="AC-009">
    <section class="card road-card road-card--now">
      <div class="card__body" style="display:flex;flex-direction:column;gap:var(--sp-3)">
        <div class="road-head"><h2 class="card__title">第一期 · 统一基础</h2><span class="badge badge--published"><span class="dot"></span>本期开发</span></div>
        <p class="road-when">优先级：高 · 依赖：无（admin 主题层与配置层改动）</p>
        <ol>
          <li>统一设计 token 与全局主题生效（AC-001）</li>
          <li>侧边导航分组 + 全集合中文化（AC-002）</li>
          <li>Dashboard：真实统计端点 + 待处理项 + 快捷入口（AC-003）</li>
          <li>文章 / 产品列表改造：状态筛选、搜索、统一徽标、分页、空态（AC-004）</li>
          <li>文章编辑页：信息分区、统一操作区、校验集中提示；保留沉浸写作与草稿预览（AC-005）</li>
          <li>用户管理 / 站点设置仅套用统一视觉（Q-005 口径）</li>
          <li>响应式 1280/1440 与键盘可达、对比度基线（AC-008）</li>
          <li>回归保障：登录、建文/保存/预览、上传选图、供应商保存；后台冒烟 E2E 起步（AC-010）</li>
        </ol>
      </div>
    </section>
    <section class="card road-card">
      <div class="card__body" style="display:flex;flex-direction:column;gap:var(--sp-3)">
        <div class="road-head"><h2 class="card__title">第二期 · 素材与配置深化</h2><span class="badge badge--draft">后续立项</span></div>
        <p class="road-when">优先级：中高 · 依赖：第一期 token 与导航；COS 已就绪</p>
        <ol>
          <li>媒体库工作台完整版：网格/列表、来源筛选、批量上传、元数据编辑、缺 alt 治理视图（AC-006 完整目标）</li>
          <li>AI / 图库供应商配置增强：连接测试、健康状态、统一保存与校验反馈（AC-007 完整目标）</li>
          <li>文章封面 / 产品截图从 URL 字段升级为 media 关系选择（依赖媒体库）</li>
        </ol>
      </div>
    </section>
    <section class="card road-card">
      <div class="card__body" style="display:flex;flex-direction:column;gap:var(--sp-3)">
        <div class="road-head"><h2 class="card__title">第三期 · 效率与规划扩展</h2><span class="badge badge--draft">远期</span></div>
        <p class="road-when">优先级：中 · 依赖：第一、二期；部分依赖 M4/M5 里程碑</p>
        <ol>
          <li>列表批量操作与保存视图（筛选预设）</li>
          <li>版本历史管理 UI（对比 / 恢复）</li>
          <li>后台 E2E 测试基线扩充（当前 tests/ 以前台为主）</li>
          <li>会员（M4）与支付（M5）相关管理页面纳入同一设计系统</li>
        </ol>
      </div>
    </section>
  </div>
  <section class="card" style="margin-top:var(--sp-4)"><div class="card__body">
    <h2 class="card__title" style="font-size:var(--fs-lg);margin-bottom:var(--sp-3)">AC 覆盖总览</h2>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>验收标准</th><th>原型覆盖</th><th>说明</th></tr></thead>
      <tbody>
        <tr><td>AC-001 统一设计 token</td><td>全部页面 + <a href="#/tokens">Token 规范视图</a></td><td>本期开发</td></tr>
        <tr><td>AC-002 导航分组与信息架构</td><td>侧边导航（外壳）+ Dashboard 快捷入口</td><td>本期开发</td></tr>
        <tr><td>AC-003 Dashboard 概览</td><td><a href="#/dashboard">仪表盘视图</a></td><td>本期开发；原型数据为占位</td></tr>
        <tr><td>AC-004 列表筛选/搜索/徽标/空态</td><td>文章、产品列表视图</td><td>本期开发</td></tr>
        <tr><td>AC-005 编辑页分区与操作区</td><td>文章编辑视图（含校验/预览/沉浸入口）</td><td>本期开发</td></tr>
        <tr><td>AC-006 媒体库工作台</td><td><a href="#/media">媒体库视图（统一视觉方案）</a></td><td>深化能力属第二期，本期防回归 + 展示方案</td></tr>
        <tr><td>AC-007 供应商统一展示与反馈</td><td><a href="#/providers/ai">AI</a> / <a href="#/providers/stock">图库</a> 供应商视图</td><td>同上（第二期深化）</td></tr>
        <tr><td>AC-008 桌面视口 / 对比度 / 键盘</td><td>原型外壳全局属性（缩窗口可体验 375px 抽屉导航）</td><td>本期开发并以 E2E/人工验收</td></tr>
        <tr><td>AC-009 分期路线图</td><td>本视图</td><td>设计交付物，本期完成</td></tr>
        <tr><td>AC-010 回归 + typecheck/build/E2E</td><td>不适用原型</td><td>实现阶段由测试与验收保证</td></tr>
      </tbody>
    </table></div>
  </div></section>`;
}

/* ==========================================================
 * 登录提交 / 自定义动作 / 启动
 * ========================================================== */
function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass = document.getElementById('login-pass').value;
  const fe = document.getElementById('f-login-email');
  const fp = document.getElementById('f-login-pass');
  const errBox = document.getElementById('loginError');
  fe.classList.remove('has-error'); fp.classList.remove('has-error');
  fe.querySelector('.field__error').hidden = true; fp.querySelector('.field__error').hidden = true;
  errBox.innerHTML = '';
  let bad = false;
  if (!email) { fe.classList.add('has-error'); fe.querySelector('.field__error').hidden = false; bad = true; }
  if (!pass) { fp.classList.add('has-error'); fp.querySelector('.field__error').hidden = false; bad = true; }
  if (bad) return;
  const btn = document.getElementById('loginSubmit');
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>登录中…';
  setTimeout(() => {
    btn.disabled = false; btn.textContent = '登录';
    if (email === P.meta.demoAccount.email && pass === P.meta.demoAccount.password) {
      P.state.loggedIn = true; P.toast('登录成功（原型演示，不请求后端）', 'success'); location.hash = '#/dashboard'; P.render();
    } else {
      errBox.innerHTML = `<div class="alert alert--error" role="alert">${P.icon('alert')}<div class="alert__body"><strong>邮箱或密码不正确</strong><br>请重试，或使用演示账号 ${esc(P.meta.demoAccount.email)} / ${esc(P.meta.demoAccount.password)}。</div></div>`;
    }
  }, 700);
}

P.customActions = {
  'toggle-pass': (t) => { const i = document.getElementById('login-pass'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.setAttribute('aria-label', show ? '隐藏密码' : '显示密码'); },
  'media-source': (t) => { S().media.source = t.dataset.val; P.render(); },
  'media-mode': (t) => { S().media.mode = t.dataset.val; P.render(); },
  'media-miss': (t) => { S().media.missAlt = t.checked; refreshMedia(); },
  'media-reset': () => { S().media.source = 'all'; S().media.q = ''; S().media.missAlt = false; S().media.demo = 'normal'; P.render(); },
  'media-open': (t, ev) => { if (ev) ev.preventDefault(); mediaDetail(t.dataset.id); },
  'media-save': (t) => {
    const m = P.data.media.find((x) => x.id === +t.dataset.id); if (!m) return;
    const g = (i) => document.getElementById(i);
    m.alt = g('md-alt').value.trim(); m.caption = g('md-cap').value; m.credit = g('md-credit').value.trim();
    m.source = g('md-src').value; m.sourceUrl = g('md-surl').value.trim();
    m.author = g('md-author').value.trim(); m.license = g('md-lic').value.trim(); m.updatedAt = '刚刚';
    P.closeOverlay(); P.render();
    P.toast(m.alt ? '元数据已保存（示意）' : '已保存，但 alt 仍为空——会影响无障碍（提示示意）', m.alt ? 'success' : 'warning');
  },
  'media-del': (t) => {
    const m = P.data.media.find((x) => x.id === +t.dataset.id); if (!m) return;
    P.confirm('删除素材', `确定删除 <code>${esc(m.filename)}</code>？<br><span class="muted">已发布文章引用该图时将出现死链（实现期需引用检查）。</span>`, () => {
      P.data.media = P.data.media.filter((x) => x.id !== m.id); P.closeOverlay(); P.render(); P.toast('素材已删除（示意）', 'success');
    }, '删除', true);
  },
  'upload-open': () => { S().media._uploadDone = false; uploadDialog(); },
  'upload-start': () => { const dz = document.getElementById('dropzone'); dz.classList.add('is-hot'); setTimeout(uploadStep, 250); },
  'ai-edit': (t) => aiEditModal(t.dataset.id),
  'ai-save': (t) => aiSave(t.dataset.id),
  'ai-test': (t) => aiTest(t.dataset.id),
  'ai-del': (t) => {
    const x = P.data.aiProviders.find((a) => a.id === +t.dataset.id);
    P.confirm('删除供应商', `确定删除「${esc(x.name)}」？加密密钥将一并删除，调用该供应商的功能（生图 / 配图 / 摘要）将不可用。`, () => {
      P.data.aiProviders = P.data.aiProviders.filter((a) => a.id !== x.id); P.closeOverlay(); P.render(); P.toast('供应商已删除（示意）', 'success');
    }, '删除', true);
  },
  'stock-edit': (t) => stockEditModal(t.dataset.id),
  'stock-save': (t) => stockSave(t.dataset.id),
  'stock-test': (t) => stockTest(t.dataset.id),
  'user-add': () => userAddModal(),
  'user-save': () => userSave(),
  'user-edit': (t) => P.modal({ title: '修改密码', body: `<div class="field"><label class="field__label">当前密码</label><input class="input" type="password"></div><div class="field"><label class="field__label">新密码</label><input class="input" type="password"></div><p class="muted">Payload auth 标准流程示意；字段保持最小集合（不新增角色）。</p>`, foot: `<button type="button" class="btn btn--secondary" data-act="overlay-close">取消</button><button type="button" class="btn btn--primary" data-act="overlay-close" onclick="PROTO.toast('密码已更新（示意）','success')">保存</button>` }),
  'user-del': (t) => {
    const u = P.data.users.find((x) => x.id === +t.dataset.id);
    P.confirm('删除用户', `确定删除账号 <strong>${esc(u.email)}</strong>？`, () => { P.data.users = P.data.users.filter((x) => x.id !== u.id); P.closeOverlay(); P.render(); P.toast('用户已删除（示意）', 'success'); }, '删除', true);
  },
  'chan-add': () => { P.data.channels.push({ id: 'c' + Date.now(), platform: 'other', enabled: false, sortOrder: P.data.channels.length + 1, label: '新渠道', accountName: '', handle: '', url: '', qrCodeUrl: '', placements: ['footer'] }); P.render(); P.toast('已添加渠道卡片，填写后保存', 'info'); },
  'chan-del': (t) => { const c = P.data.channels.find((x) => x.id === t.dataset.id); P.confirm('删除渠道', `确定移除「${esc(c.label)}」配置？前台对应入口将消失。`, () => { P.data.channels = P.data.channels.filter((x) => x.id !== c.id); P.closeOverlay(); P.render(); P.toast('渠道已删除（示意）', 'success'); }, '删除', true); },
  'chan-save': (t) => P.toast('渠道已保存（示意，全局配置统一走 Save 流程）', 'success'),
  'chan-save-all': () => P.toast('站点设置已保存（示意）', 'success'),
};

/* 媒体详情 / 上传步骤 需暴露给 closeOverlay 后的焦点恢复等（内部使用即可） */

/* app.js 在渲染映射中按全局标识符引用这些视图函数 */
Object.assign(window, { viewMedia, viewAiProviders, viewStockProviders, viewUsers, viewSettings, viewTokens, viewRoadmap });

/* 角色切换与原型面板（静态标记在 index.html） */
function boot() {
  document.addEventListener('submit', (ev) => { if (ev.target.id === 'loginForm') { ev.preventDefault(); doLogin(); } });
  const roleA = document.getElementById('pp-admin');
  const roleV = document.getElementById('pp-viewer');
  const sync = () => { roleA.setAttribute('aria-pressed', String(S().viewer === 'admin')); roleV.setAttribute('aria-pressed', String(S().viewer === 'viewer')); };
  roleA.addEventListener('click', () => { S().viewer = 'admin'; sync(); P.render(); P.toast('已切换为管理员角色（演示）', 'info'); });
  roleV.addEventListener('click', () => { S().viewer = 'viewer'; sync(); P.render(); P.toast('已切换为只读演示角色：观察按钮禁用与提示差异', 'info'); });
  const routeSel = document.getElementById('pp-route');
  if (!location.hash || location.hash === '#/') location.hash = '#/dashboard';
  window.addEventListener('hashchange', () => { routeSel.value = location.hash; });
  routeSel.addEventListener('change', () => { if (routeSel.value === '#/login') { P.state.loggedIn = false; } else { P.state.loggedIn = true; } location.hash = routeSel.value; P.render(); });
  routeSel.value = location.hash;
  sync();
  P.render();
}
boot();
})();
