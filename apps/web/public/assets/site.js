/* 07B 青瓷浅绿 · 共享交互层（纯原生 JS，无依赖） */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- 移动端导航 ---------- */
  $$('[data-nav-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var header = btn.closest('[data-nav]') || document;
      var panel = $('[data-mobile-nav]', header);
      if (!panel) return;
      var open = panel.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
      btn.classList.toggle('is-active', open);
      document.body.classList.toggle('nav-open', open);
    });
  });

  $$('[data-mobile-nav] a').forEach(function (link) {
    link.addEventListener('click', function () {
      var panel = link.closest('[data-mobile-nav]');
      if (!panel) return;
      panel.classList.remove('is-open');
      document.body.classList.remove('nav-open');
      var btn = $('[data-nav-toggle]');
      if (btn) {
        btn.setAttribute('aria-expanded', 'false');
        btn.classList.remove('is-active');
      }
    });
  });

  /* ---------- Toast ---------- */
  var toastEl = null;
  var toastTimer = null;
  window.siteToast = function (message) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'site-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2800);
  };

  /* ---------- 站内搜索（尚未接入 Meilisearch 索引，仅展示即将上线） ---------- */
  var searchModal = null;
  var searchInput = null;

  function buildSearchModal() {
    if (searchModal) return;
    searchModal = document.createElement('dialog');
    searchModal.className = 'search-modal';
    searchModal.setAttribute('aria-label', '站内搜索');
    searchModal.innerHTML = [
      '<div class="search-panel">',
      '  <div class="search-top">',
      '    <svg class="search-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4.5 4.5"></path></svg>',
      '    <input class="search-input" type="search" placeholder="搜索即将上线" aria-label="搜索（即将上线）" autocomplete="off" spellcheck="false" disabled>',
      '    <button type="button" class="search-close" data-search-close>ESC</button>',
      '  </div>',
      '  <div class="search-meta"><span>SEARCH / 搜索</span><span class="search-keys">ESC 关闭</span></div>',
      '  <div class="search-soon">',
      '    <strong>搜索即将上线</strong>',
      '    <p>全文搜索将在接入 Meilisearch 索引后开放。现在可以先浏览文章列表与产品索引。</p>',
      '    <span class="search-soon-tag">MEILISEARCH // COMING SOON</span>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(searchModal);

    searchInput = $('.search-input', searchModal);

    searchModal.addEventListener('click', function (e) {
      if (e.target === searchModal) closeSearch();
    });

    $$('[data-search-close]', searchModal).forEach(function (btn) {
      btn.addEventListener('click', closeSearch);
    });
  }

  function openSearch() {
    buildSearchModal();
    if (typeof searchModal.showModal === 'function') {
      if (!searchModal.open) searchModal.showModal();
    } else {
      searchModal.setAttribute('open', '');
    }
  }

  function closeSearch() {
    if (!searchModal) return;
    if (typeof searchModal.close === 'function' && searchModal.open) {
      searchModal.close();
    } else {
      searchModal.removeAttribute('open');
    }
  }

  $$('[data-search-open]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      openSearch();
    });
  });

  document.addEventListener('keydown', function (e) {
    var isTyping = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === '/' && !isTyping) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape') {
      closeSearch();
      var panel = $('[data-mobile-nav].is-open');
      if (panel) {
        panel.classList.remove('is-open');
        document.body.classList.remove('nav-open');
        var toggle = $('[data-nav-toggle]');
        if (toggle) {
          toggle.setAttribute('aria-expanded', 'false');
          toggle.classList.remove('is-active');
        }
      }
    }
  });

  /* ---------- 代码复制 ---------- */
  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var block = btn.closest('.code-block');
      var code = block ? $('code', block) : null;
      if (!code) return;
      var text = code.innerText;
      var done = function () {
        var original = btn.getAttribute('data-label') || btn.textContent;
        btn.setAttribute('data-label', original);
        btn.textContent = '已复制';
        btn.classList.add('is-copied');
        window.setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove('is-copied');
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
      } else {
        fallbackCopy(text, done);
      }
    });
  });

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (err) { window.siteToast('复制失败，请手动选择代码'); }
    document.body.removeChild(ta);
  }

  /* ---------- 通用标签页 / 截图切换 ---------- */
  $$('[data-tab]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var group = tab.getAttribute('data-tab-group') || 'default';
      var value = tab.getAttribute('data-tab');
      $$('[data-tab][data-tab-group="' + group + '"]').forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        t.setAttribute('tabindex', on ? '0' : '-1');
      });
      $$('[data-tab-panel][data-tab-group="' + group + '"]').forEach(function (panel) {
        var on = panel.getAttribute('data-tab-panel') === value;
        panel.classList.toggle('is-active', on);
        panel.hidden = !on;
      });
    });
  });

  /* ---------- 文章目录高亮 & 阅读进度 ---------- */
  var tocLinks = $$('[data-toc] a[href^="#"]');
  var headings = $$('.article-body h2[id], .article-body h3[id]');
  if (tocLinks.length && headings.length && 'IntersectionObserver' in window) {
    var setActive = function (id) {
      tocLinks.forEach(function (a) {
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
      });
    };
    var visible = {};
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visible[entry.target.id] = entry.isIntersecting;
      });
      var first = headings.filter(function (h) { return visible[h.id]; })[0];
      if (first) setActive(first.id);
    }, { rootMargin: '-12% 0px -68% 0px', threshold: 0 });
    headings.forEach(function (h) { observer.observe(h); });
  }

  var progressBar = $('[data-reading-progress]');
  if (progressBar) {
    var updateProgress = function () {
      var body = $('.article-body');
      if (!body) return;
      var rect = body.getBoundingClientRect();
      var total = rect.height - window.innerHeight * 0.55;
      var passed = Math.min(Math.max(-rect.top + window.innerHeight * 0.25, 0), total);
      var pct = total > 0 ? (passed / total) * 100 : 0;
      progressBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    updateProgress();
  }

  /* ---------- 复制文章链接 ---------- */
  $$('[data-share-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = window.location.href;
      var done = function () {
        window.siteToast('文章链接已复制');
        var original = btn.getAttribute('data-label') || btn.textContent;
        btn.setAttribute('data-label', original);
        btn.textContent = '已复制';
        window.setTimeout(function () { btn.textContent = original; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url, done); });
      } else {
        fallbackCopy(url, done);
      }
    });
  });

  /* ---------- 返回顶部 ---------- */
  $$('[data-top]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  /* ---------- 顶栏滚动状态 ---------- */
  var headers = $$('[data-header]');
  if (headers.length) {
    var onScroll = function () {
      headers.forEach(function (h) { h.classList.toggle('is-scrolled', window.scrollY > 10); });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 博客列表按标签筛选 ---------- */
  var blogFilterBtns = $$('[data-blog-filter]');
  var blogListEl = $('[data-blog-list]');
  if (blogFilterBtns.length && blogListEl) {
    var blogStatus = $('[data-blog-status]');
    blogFilterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-blog-filter') || 'all';
        blogFilterBtns.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        var shown = 0;
        Array.prototype.forEach.call(blogListEl.children, function (li) {
          var tags = [];
          try { tags = JSON.parse(li.getAttribute('data-tags') || '[]'); } catch (err) { tags = []; }
          var match = tag === 'all' || tags.indexOf(tag) !== -1;
          li.hidden = !match;
          if (match) shown++;
        });
        if (blogStatus) blogStatus.textContent = '已显示 ' + shown + ' 篇文章。';
      });
    });
  }

  /* ---------- 侧栏标签点击筛选 ---------- */
  $$('[data-blog-filter-link]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      var tag = el.getAttribute('data-blog-filter-link') || 'all';
      var target = blogFilterBtns.filter(function (b) {
        return b.getAttribute('data-blog-filter') === tag;
      })[0];
      if (target) {
        e.preventDefault();
        target.click();
        var list = $('[data-blog-list]');
        if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
})();

/* ---------- 二维码放大灯箱 ---------- */
(function () {
  'use strict';

  var dialog = document.querySelector('[data-qr-dialog]');
  if (!dialog) return;
  var image = dialog.querySelector('[data-qr-image]');
  var title = dialog.querySelector('[data-qr-title]');
  var lastTrigger = null;

  function openDialog(trigger) {
    lastTrigger = trigger;
    var src = trigger.getAttribute('data-qr-src') || '';
    var alt = trigger.getAttribute('data-qr-alt') || '二维码';
    var label = trigger.getAttribute('data-qr-title') || alt;
    if (image && src) {
      image.src = src;
      image.alt = alt;
    }
    if (title) title.textContent = label;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeDialog() {
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var trigger = target.closest('[data-qr-open]');
    if (trigger) {
      e.preventDefault();
      openDialog(trigger);
      return;
    }
    if (target.closest('[data-qr-close]') || target === dialog) {
      e.preventDefault();
      closeDialog();
    }
  });

  dialog.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog();
    }
  });

  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) closeDialog();
  });
})();

/* ---------- 主题切换（亮 / 暗 两态图标；内部 mode 保留 system = 未显式选择，按系统偏好解析并跟随） ---------- */
(function () {
  'use strict';

  var STORAGE_KEY = 'aicoglab-theme';
  var root = document.documentElement;
  var mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getMode() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch (err) {
      // 忽略 localStorage 不可用
    }
    return root.dataset.themeMode === 'light' || root.dataset.themeMode === 'dark'
      ? root.dataset.themeMode
      : 'system';
  }

  function resolveTheme(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return mql && mql.matches ? 'dark' : 'light';
  }

  function applyTheme(mode) {
    var resolved = resolveTheme(mode);
    root.dataset.theme = resolved;
    root.dataset.themeMode = mode;
    root.style.colorScheme = resolved;
    var meta = document.querySelector('[data-theme-color]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0e1412' : '#e8f1eb');
    var buttons = document.querySelectorAll('[data-theme-set]');
    Array.prototype.forEach.call(buttons, function (btn) {
      // 两态图标按钮按「解析后的实际主题」同步选中态（内部 system 模式 = 未显式选择，选中解析结果对应图标）
      var active = btn.getAttribute('data-theme-set') === resolved;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });
  }

  function setMode(mode) {
    // 写入域收窄为 light / dark（UI 已无 system 入口；存量 system 仍由 getMode 只读兼容）
    if (mode !== 'light' && mode !== 'dark') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch (err) {
      // 忽略 localStorage 不可用
    }
    applyTheme(mode);
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-theme-set]'), function (btn) {
    btn.addEventListener('click', function () {
      setMode(btn.getAttribute('data-theme-set'));
    });
  });

  if (mql) {
    var onChange = function () {
      if (getMode() === 'system') applyTheme('system');
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
    }
  }

  applyTheme(getMode());
})();

/* ---------- 文章图片灯箱（图集切换 / 缩放 / 平移 / 内联 SVG） ---------- */
(function () {
  'use strict';

  var dialog = document.querySelector('[data-image-dialog]');
  if (!dialog) return;
  var stage = dialog.querySelector('[data-image-stage]');
  var content = dialog.querySelector('[data-image-content]');
  var imgEl = dialog.querySelector('[data-image-lightbox-img]');
  var svgHost = dialog.querySelector('[data-image-lightbox-svg]');
  var errorEl = dialog.querySelector('[data-image-error]');
  var errorDetailEl = dialog.querySelector('[data-image-error-detail]');
  var captionEl = dialog.querySelector('[data-image-caption]');
  var counterEl = dialog.querySelector('[data-image-counter]');
  var liveEl = dialog.querySelector('[data-image-live]');
  var closeBtn = dialog.querySelector('[data-image-close]');
  var prevBtn = dialog.querySelector('[data-image-prev]');
  var nextBtn = dialog.querySelector('[data-image-next]');
  var zoomInBtn = dialog.querySelector('[data-image-zoom-in]');
  var zoomOutBtn = dialog.querySelector('[data-image-zoom-out]');
  var zoomResetBtn = dialog.querySelector('[data-image-zoom-reset]');
  var zoomFitBtn = dialog.querySelector('[data-image-zoom-fit]');
  var zoomLabel = dialog.querySelector('[data-image-zoom-label]');

  var galleryItems = [];
  var activeIndex = -1;
  var lastTrigger = null;
  var isOpen = false;
  var preloadCache = {};
  var stageClickTimer = null;

  var MIN_SCALE = 0.5;
  var MAX_SCALE = 3;
  var ZOOM_STEP = 1.25;
  var SWIPE_MIN_DISTANCE = 56;
  var SWIPE_MAX_DURATION = 900;

  var scale = 1;
  var panX = 0;
  var panY = 0;
  var pointers = new Map();
  var dragState = null;
  var pinchState = null;
  var suppressClickUntil = 0;

  var EXCLUDE_CLOSEST =
    '[data-qr-open], .qr-thumb, [data-qr-dialog], [data-image-dialog], .image-lightbox, .qr-lightbox, ' +
    '.site-header, .site-footer, .author-box, .article-social, [data-no-lightbox], [aria-hidden="true"]';
  var DECORATIVE_TOKEN = /(?:^|[\s_-])(logo|icon|avatar|qr|qrcode)(?:$|[\s_-])/i;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isExcludedMedia(el) {
    if (!el || !el.closest) return true;
    if (el.closest(EXCLUDE_CLOSEST)) return true;
    var tag = el.tagName ? el.tagName.toLowerCase() : '';
    var identity = [el.id || '', el.getAttribute('class') || '', el.getAttribute('role') || ''].join(' ');
    if (DECORATIVE_TOKEN.test(identity)) return true;
    if (tag === 'img') {
      var alt = (el.getAttribute('alt') || '').trim();
      if (/(?:二维码|qrcode|qr\s*code)/i.test(alt)) return true;
      if (/(?:^|[\s_-])(logo|icon|图标)(?:$|[\s_-])/i.test(alt)) return true;
    }
    if (tag === 'svg') {
      if (el.parentElement && el.parentElement.closest && el.parentElement.closest('svg')) return true;
      if (el.getAttribute('aria-hidden') === 'true') return true;
    }
    return false;
  }

  function getFigureCaption(trigger) {
    var figure = trigger.closest ? trigger.closest('figure') : null;
    var figcaption = figure ? figure.querySelector('figcaption') : null;
    return figcaption ? (figcaption.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function getSvgFallbackCaption(svg) {
    var titleNode = svg.querySelector('title');
    return (svg.getAttribute('aria-label') || (titleNode ? titleNode.textContent : '') || '').trim();
  }

  function getTriggerKind(trigger) {
    return trigger.getAttribute('data-image-kind') || (trigger.tagName && trigger.tagName.toLowerCase() === 'svg' ? 'svg' : 'img');
  }

  function getTriggerCaption(trigger, kind) {
    var caption = getFigureCaption(trigger);
    if (!caption && kind === 'svg') caption = getSvgFallbackCaption(trigger);
    if (!caption && kind === 'svg') caption = (trigger.getAttribute('data-image-caption') || '').trim();
    if (!caption && kind !== 'svg') {
      caption = (trigger.getAttribute('alt') || trigger.getAttribute('data-image-caption') || '').trim();
    }
    if (!caption && kind === 'svg') caption = '内联图形';
    return caption;
  }

  function getTriggerSrc(trigger) {
    return trigger.currentSrc || trigger.getAttribute('src') || '';
  }

  function preloadIndex(index) {
    if (index < 0 || index >= galleryItems.length) return;
    var trigger = galleryItems[index];
    if (!trigger || (trigger.tagName && trigger.tagName.toLowerCase() === 'svg')) return;
    var src = getTriggerSrc(trigger);
    if (!src || preloadCache[src]) return;
    var preload = new Image();
    preload.decoding = 'async';
    preload.src = src;
    preloadCache[src] = preload;
  }

  function preloadAround(index) {
    preloadIndex(index - 1);
    preloadIndex(index + 1);
  }

  function clampPan() {
    if (!stage || !content) return;
    if (scale <= 1.001) {
      panX = 0;
      panY = 0;
      return;
    }
    var stageRect = stage.getBoundingClientRect();
    var scaledWidth = content.offsetWidth * scale;
    var scaledHeight = content.offsetHeight * scale;
    var maxX = Math.max(0, (scaledWidth - stageRect.width) / 2);
    var maxY = Math.max(0, (scaledHeight - stageRect.height) / 2);
    panX = clamp(panX, -maxX, maxX);
    panY = clamp(panY, -maxY, maxY);
  }

  function applyTransform() {
    if (!content) return;
    content.style.transform =
      'translate3d(' + panX.toFixed(2) + 'px, ' + panY.toFixed(2) + 'px, 0) scale(' + scale.toFixed(4) + ')';
    if (stage) stage.classList.toggle('is-zoomed', scale > 1.001);
    if (zoomLabel) zoomLabel.textContent = Math.round(scale * 100) + '%';
    if (zoomInBtn) zoomInBtn.disabled = scale >= MAX_SCALE - 0.001;
    if (zoomOutBtn) zoomOutBtn.disabled = scale <= MIN_SCALE + 0.001;
  }

  function resetView() {
    scale = 1;
    panX = 0;
    panY = 0;
    applyTransform();
  }

  function setZoom(nextScale, clientX, clientY) {
    if (!stage) return;
    var target = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    if (Math.abs(target - scale) < 0.0001) return;
    var rect = stage.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;
    var pointX = typeof clientX === 'number' ? clientX : centerX;
    var pointY = typeof clientY === 'number' ? clientY : centerY;
    var ratio = target / scale;
    panX = panX + (pointX - centerX - panX) * (1 - ratio);
    panY = panY + (pointY - centerY - panY) * (1 - ratio);
    scale = target;
    clampPan();
    applyTransform();
  }

  function sanitizeSvgClone(clone) {
    var blocked = clone.querySelectorAll('script, foreignObject');
    Array.prototype.forEach.call(blocked, function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });
    var nodes = [clone];
    Array.prototype.forEach.call(clone.querySelectorAll('*'), function (node) { nodes.push(node); });
    nodes.forEach(function (node) {
      if (!node.attributes) return;
      Array.prototype.slice.call(node.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var value = String(attr.value || '');
        if (name.indexOf('on') === 0) {
          node.removeAttribute(attr.name);
          return;
        }
        if (name === 'style') {
          node.removeAttribute(attr.name);
          return;
        }
        if (name === 'href' || name === 'xlink:href') {
          if (value.charAt(0) !== '#') node.removeAttribute(attr.name);
          return;
        }
        if (/javascript:/i.test(value) || /url\s*\(\s*['"]?(?!#)/i.test(value)) {
          node.removeAttribute(attr.name);
        }
      });
    });
  }

  function showImageError(src) {
    if (errorEl) {
      errorEl.hidden = false;
      if (errorDetailEl) errorDetailEl.textContent = src ? '无法加载：' + src : '';
    }
    if (imgEl) imgEl.hidden = true;
    resetView();
  }

  function updateGalleryChrome(caption) {
    var total = galleryItems.length;
    if (counterEl) {
      counterEl.textContent = total > 0 && activeIndex >= 0 ? (activeIndex + 1) + ' / ' + total : '';
    }
    if (prevBtn) prevBtn.disabled = total <= 1 || activeIndex <= 0;
    if (nextBtn) nextBtn.disabled = total <= 1 || activeIndex >= total - 1;
    if (liveEl) {
      liveEl.textContent =
        total > 0 && activeIndex >= 0
          ? '第 ' + (activeIndex + 1) + ' 张，共 ' + total + ' 张' + (caption ? '：' + caption : '')
          : '';
    }
  }

  function showItem(index) {
    var total = galleryItems.length;
    if (!total) return false;
    var nextIndex = clamp(index, 0, total - 1);
    activeIndex = nextIndex;
    var trigger = galleryItems[activeIndex];
    var kind = getTriggerKind(trigger);
    var caption = getTriggerCaption(trigger, kind);

    pointers.clear();
    dragState = null;
    pinchState = null;
    if (stage) stage.classList.remove('is-dragging');
    resetView();

    if (kind === 'svg') {
      if (imgEl) {
        imgEl.hidden = true;
        imgEl.removeAttribute('src');
        imgEl.alt = '';
      }
      if (errorEl) errorEl.hidden = true;
      var clone = trigger.cloneNode(true);
      clone.removeAttribute('tabindex');
      clone.removeAttribute('role');
      clone.removeAttribute('data-image-trigger');
      clone.removeAttribute('data-image-kind');
      clone.removeAttribute('data-image-caption');
      if ((clone.getAttribute('aria-label') || '').indexOf('放大查看') === 0) {
        clone.removeAttribute('aria-label');
      }
      sanitizeSvgClone(clone);
      if (clone.hasAttribute('viewBox')) clone.classList.add('is-scalable');
      if (svgHost) {
        svgHost.innerHTML = '';
        svgHost.appendChild(clone);
        svgHost.hidden = false;
      }
    } else {
      var src = getTriggerSrc(trigger);
      var alt = trigger.getAttribute('alt') || '';
      if (svgHost) {
        svgHost.hidden = true;
        svgHost.innerHTML = '';
      }
      if (errorEl) errorEl.hidden = true;
      if (imgEl) {
        imgEl.alt = alt;
        if (!src) {
          imgEl.hidden = true;
          imgEl.removeAttribute('src');
          showImageError('图片地址为空');
        } else {
          imgEl.hidden = false;
          imgEl.src = src;
          if (imgEl.complete) {
            if (imgEl.naturalWidth > 0) {
              if (errorEl) errorEl.hidden = true;
              imgEl.hidden = false;
            } else {
              showImageError(src);
            }
          }
        }
      }
    }

    if (captionEl) {
      captionEl.textContent = caption;
      captionEl.hidden = !caption;
    }
    updateGalleryChrome(caption);
    preloadAround(activeIndex);
    if (isOpen) ensureDialogFocus();
    return true;
  }

  function goTo(index) {
    if (!isOpen) return false;
    if (index < 0 || index >= galleryItems.length) return false;
    if (index === activeIndex) return false;
    return showItem(index);
  }

  function stepGallery(delta) {
    return goTo(activeIndex + delta);
  }

  function isFocusable(el) {
    if (!el || el.disabled || el.hidden) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    return typeof el.getClientRects === 'function' && el.getClientRects().length > 0;
  }

  function getFocusableElements() {
    var nodes = dialog.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    return Array.prototype.filter.call(nodes, isFocusable);
  }

  function focusElement(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      el.focus();
    }
  }

  function ensureDialogFocus() {
    if (!isOpen || !dialog.open) return;
    var active = document.activeElement;
    if (active && dialog.contains(active) && !active.disabled) return;
    var target = null;
    if (active === nextBtn && prevBtn && !prevBtn.disabled) target = prevBtn;
    else if (active === prevBtn && nextBtn && !nextBtn.disabled) target = nextBtn;
    if (!target) target = closeBtn || getFocusableElements()[0] || null;
    focusElement(target);
  }

  function trapFocus(e) {
    var focusable = getFocusableElements();
    if (!focusable.length) {
      e.preventDefault();
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    var active = document.activeElement;
    if (!dialog.contains(active)) {
      e.preventDefault();
      focusElement(e.shiftKey ? last : first);
      return;
    }
    if (e.shiftKey && active === first) {
      e.preventDefault();
      focusElement(last);
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      focusElement(first);
    }
  }

  function openLightbox(trigger) {
    if (!trigger) return;
    var index = galleryItems.indexOf(trigger);
    if (index < 0) {
      galleryItems = [trigger];
      index = 0;
    }
    lastTrigger = trigger;
    activeIndex = -1;
    isOpen = true;
    pointers.clear();
    dragState = null;
    pinchState = null;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('image-lightbox-open');
    showItem(index);
    focusElement(closeBtn);
  }

  function finishClose() {
    if (!isOpen) return;
    isOpen = false;
    pointers.clear();
    dragState = null;
    pinchState = null;
    if (stage) stage.classList.remove('is-dragging');
    document.documentElement.classList.remove('image-lightbox-open');
    if (liveEl) liveEl.textContent = '';
    var trigger = lastTrigger;
    lastTrigger = null;
    activeIndex = -1;
    if (trigger && typeof trigger.focus === 'function') {
      try {
        trigger.focus({ preventScroll: true });
      } catch (err) {
        trigger.focus();
      }
    }
  }

  function closeLightbox() {
    if (!isOpen) return;
    window.clearTimeout(stageClickTimer);
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
      finishClose();
    } else {
      dialog.removeAttribute('open');
      finishClose();
    }
  }

  dialog.addEventListener('close', finishClose);
  dialog.addEventListener('cancel', function (e) {
    e.preventDefault();
    closeLightbox();
  });
  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      closeLightbox();
    });
  }
  function onNavClick(delta) {
    return function (e) {
      e.preventDefault();
      e.stopPropagation();
      stepGallery(delta);
    };
  }
  if (prevBtn) prevBtn.addEventListener('click', onNavClick(-1));
  if (nextBtn) nextBtn.addEventListener('click', onNavClick(1));
  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setZoom(scale * ZOOM_STEP);
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setZoom(scale / ZOOM_STEP);
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      resetView();
    });
  }
  if (zoomFitBtn) {
    zoomFitBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      resetView();
    });
  }
  if (imgEl) {
    imgEl.addEventListener('load', function () {
      if (!isOpen) return;
      if (svgHost && !svgHost.hidden) return;
      if (!imgEl.getAttribute('src')) return;
      if (errorEl) errorEl.hidden = true;
      imgEl.hidden = false;
      resetView();
    });
    imgEl.addEventListener('error', function () {
      if (!isOpen) return;
      if (svgHost && !svgHost.hidden) return;
      var failedSrc = imgEl.getAttribute('src') || '';
      if (!failedSrc) return;
      showImageError(failedSrc);
    });
  }

  function onBackdropClick(e) {
    if (Date.now() < suppressClickUntil) return;
    if (e.target && e.target.closest && e.target.closest('.image-lightbox-nav')) return;
    if (e.target === dialog) {
      closeLightbox();
      return;
    }
    if (e.target === stage) {
      if (e.detail > 1) {
        window.clearTimeout(stageClickTimer);
        return;
      }
      window.clearTimeout(stageClickTimer);
      stageClickTimer = window.setTimeout(closeLightbox, 220);
    }
  }
  dialog.addEventListener('click', onBackdropClick);
  if (stage) stage.addEventListener('click', onBackdropClick);

  if (stage) {
    stage.addEventListener('dblclick', function (e) {
      if (!isOpen) return;
      if (e.target && e.target.closest && e.target.closest('.image-lightbox-tools, .image-lightbox-nav')) return;
      window.clearTimeout(stageClickTimer);
      e.preventDefault();
      if (scale <= 1.05) {
        setZoom(2, e.clientX, e.clientY);
      } else {
        resetView();
      }
    });

    stage.addEventListener('wheel', function (e) {
      if (!isOpen) return;
      e.preventDefault();
      var factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setZoom(scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    stage.addEventListener('pointerdown', function (e) {
      if (!isOpen) return;
      if (e.target && e.target.closest && e.target.closest('.image-lightbox-nav')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragState = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          panX: panX,
          panY: panY,
          moved: false,
          startTime: Date.now(),
          pinched: false,
        };
        pinchState = null;
      } else if (pointers.size === 2) {
        if (dragState) dragState.pinched = true;
        var pair = Array.from(pointers.values());
        var dx = pair[0].x - pair[1].x;
        var dy = pair[0].y - pair[1].y;
        pinchState = {
          distance: Math.max(1, Math.hypot(dx, dy)),
          midX: (pair[0].x + pair[1].x) / 2,
          midY: (pair[0].y + pair[1].y) / 2,
          scale: scale,
          panX: panX,
          panY: panY,
        };
        dragState = null;
        suppressClickUntil = Date.now() + 500;
        e.preventDefault();
      }
      stage.classList.add('is-dragging');
    });

    stage.addEventListener('pointermove', function (e) {
      if (!isOpen || !pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size >= 2 && pinchState) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        var pair = Array.from(pointers.values()).slice(0, 2);
        var dx = pair[0].x - pair[1].x;
        var dy = pair[0].y - pair[1].y;
        var distance = Math.max(1, Math.hypot(dx, dy));
        var midX = (pair[0].x + pair[1].x) / 2;
        var midY = (pair[0].y + pair[1].y) / 2;
        var targetScale = clamp(pinchState.scale * (distance / pinchState.distance), MIN_SCALE, MAX_SCALE);
        var rect = stage.getBoundingClientRect();
        var centerX = rect.left + rect.width / 2;
        var centerY = rect.top + rect.height / 2;
        var ratio = targetScale / pinchState.scale;
        scale = targetScale;
        panX =
          pinchState.panX +
          (pinchState.midX - centerX - pinchState.panX) * (1 - ratio) +
          (midX - pinchState.midX);
        panY =
          pinchState.panY +
          (pinchState.midY - centerY - pinchState.panY) * (1 - ratio) +
          (midY - pinchState.midY);
        clampPan();
        applyTransform();
        suppressClickUntil = Date.now() + 300;
        e.preventDefault();
        return;
      }

      if (dragState && dragState.id === e.pointerId) {
        var moveX = e.clientX - dragState.startX;
        var moveY = e.clientY - dragState.startY;
        if (Math.abs(moveX) > 3 || Math.abs(moveY) > 3) dragState.moved = true;
        if (scale > 1.001) {
          if (dragState.moved) {
            try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          }
          panX = dragState.panX + moveX;
          panY = dragState.panY + moveY;
          clampPan();
          applyTransform();
          suppressClickUntil = Date.now() + 250;
          e.preventDefault();
        }
      }
    });

    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchState = null;
      if (pointers.size === 0) {
        var drag = dragState;
        if (drag && drag.moved) suppressClickUntil = Date.now() + 250;
        dragState = null;
        stage.classList.remove('is-dragging');
        if (drag && drag.id === e.pointerId && !drag.pinched && scale <= 1.001) {
          var dx = e.clientX - drag.startX;
          var dy = e.clientY - drag.startY;
          var duration = Date.now() - drag.startTime;
          if (
            Math.abs(dx) >= SWIPE_MIN_DISTANCE &&
            Math.abs(dx) > Math.abs(dy) * 1.4 &&
            duration <= SWIPE_MAX_DURATION
          ) {
            suppressClickUntil = Date.now() + 350;
            stepGallery(dx < 0 ? 1 : -1);
          }
        }
      }
      try { stage.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
  }

  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLightbox();
      return;
    }
    if (e.key === 'Tab') {
      trapFocus(e);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepGallery(-1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepGallery(1);
      return;
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom(scale * ZOOM_STEP);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      setZoom(scale / ZOOM_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      resetView();
    }
  });

  var root = document.querySelector('.article-page');
  if (!root) return;

  function bindTrigger(trigger, kind, caption) {
    trigger.setAttribute('data-image-trigger', 'true');
    trigger.setAttribute('data-image-kind', kind);
    if (caption) trigger.setAttribute('data-image-caption', caption);
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('role', 'button');
    if (kind === 'svg') {
      if (!trigger.hasAttribute('aria-label')) trigger.setAttribute('aria-label', '放大查看内联图形');
    } else {
      trigger.setAttribute('aria-label', '放大查看图片' + (caption ? '：' + caption : ''));
    }
    trigger.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openLightbox(trigger);
    });
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        e.stopPropagation();
        openLightbox(trigger);
      }
    });
  }

  function collectGallery() {
    galleryItems = [];
    var groups = [
      root.querySelectorAll('.article-cover img'),
      root.querySelectorAll('.article-body img'),
      root.querySelectorAll('.article-body svg'),
    ];
    groups.forEach(function (nodes) {
      Array.prototype.forEach.call(nodes, function (node) {
        if (isExcludedMedia(node)) return;
        var kind = node.tagName && node.tagName.toLowerCase() === 'svg' ? 'svg' : 'img';
        if (!node.hasAttribute('data-image-trigger')) {
          var caption = kind === 'svg' ? getSvgFallbackCaption(node) : (node.getAttribute('alt') || '').trim();
          bindTrigger(node, kind, caption);
        }
        galleryItems.push(node);
      });
    });
  }

  collectGallery();
})();
