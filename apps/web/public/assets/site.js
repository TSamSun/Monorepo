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

/* ---------- 文章图片灯箱（正文图片 / 内联 SVG / 封面图） ---------- */
(function () {
  'use strict';

  var dialog = document.querySelector('[data-image-dialog]');
  if (!dialog) return;
  var stage = dialog.querySelector('[data-image-stage]');
  var imgEl = dialog.querySelector('[data-image-lightbox-img]');
  var svgHost = dialog.querySelector('[data-image-lightbox-svg]');
  var captionEl = dialog.querySelector('[data-image-caption]');
  var closeBtn = dialog.querySelector('[data-image-close]');
  var lastTrigger = null;
  var isOpen = false;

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

  function openLightbox(trigger) {
    var kind = trigger.getAttribute('data-image-kind') || (trigger.tagName.toLowerCase() === 'svg' ? 'svg' : 'img');
    var caption = '';
    var figure = trigger.closest ? trigger.closest('figure') : null;
    var figcaption = figure ? figure.querySelector('figcaption') : null;
    if (figcaption) {
      caption = (figcaption.textContent || '').replace(/\s+/g, ' ').trim();
    }
    if (!caption) {
      caption = (trigger.getAttribute('data-image-caption') || '').trim();
    }

    if (kind === 'svg') {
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
      svgHost.innerHTML = '';
      svgHost.appendChild(clone);
      svgHost.hidden = false;
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
      if (!caption) caption = '内联图形';
    } else {
      var src = trigger.currentSrc || trigger.getAttribute('src') || '';
      if (!src) return;
      imgEl.src = src;
      imgEl.alt = trigger.getAttribute('alt') || '';
      imgEl.hidden = false;
      svgHost.hidden = true;
      svgHost.innerHTML = '';
      if (!caption) caption = imgEl.alt || '图片预览';
    }

    captionEl.textContent = caption;
    captionEl.hidden = !caption;
    lastTrigger = trigger;
    isOpen = true;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('image-lightbox-open');
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); }
    }
  }

  function finishClose() {
    if (!isOpen) return;
    isOpen = false;
    document.documentElement.classList.remove('image-lightbox-open');
    var trigger = lastTrigger;
    lastTrigger = null;
    if (trigger && typeof trigger.focus === 'function') {
      try { trigger.focus({ preventScroll: true }); } catch (err) { trigger.focus(); }
    }
  }

  function closeLightbox() {
    if (!isOpen) return;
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
  function onBackdropClick(e) {
    if (e.target === dialog || e.target === stage) closeLightbox();
  }
  dialog.addEventListener('click', onBackdropClick);
  if (stage) stage.addEventListener('click', onBackdropClick);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      closeLightbox();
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

  Array.prototype.forEach.call(
    root.querySelectorAll('.article-body img, .article-cover img'),
    function (img) {
      if (img.closest('[data-qr-open], .qr-thumb')) return;
      if (img.hasAttribute('data-image-trigger')) return;
      bindTrigger(img, 'img', (img.getAttribute('alt') || '').trim());
    }
  );

  Array.prototype.forEach.call(root.querySelectorAll('.article-body svg'), function (svg) {
    if (svg.closest('[data-qr-open], .qr-thumb')) return;
    if (svg.parentElement && svg.parentElement.closest && svg.parentElement.closest('svg')) return;
    if (svg.hasAttribute('data-image-trigger')) return;
    var titleNode = svg.querySelector('title');
    var caption = (svg.getAttribute('aria-label') || (titleNode ? titleNode.textContent : '') || '').trim();
    bindTrigger(svg, 'svg', caption);
  });
})();
