/* ============================================================
   交互层：检索状态机 / 历史记录 / 主题 / Toast / 手机预览
   ============================================================ */
(function (w) {
  'use strict';

  var S = w.JDS.SPEC;
  var D = w.JDS.DATA;
  var Q = w.JDS.SEARCH;

  var el = {};
  var countdownEls = [];
  var state = {
    keyword: '',
    history: [],
    mode: 'normal',
    phase: 'idle',
    entries: [],
    visible: 0,
    timer: null,
    hintTimer: null,
    searchTimer: null,
    phoneTimer: null,
    activeIndex: -1,
    hintAction: null
  };

  var ICONS = {
    success: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    error: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
    info: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>'
  };

  function $(id) { return document.getElementById(id); }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---------------- 格式化 ---------------- */
  function fmtPrice(n) { return '¥' + Number(n).toLocaleString(); }

  function fmtCountdown(sec) {
    if (sec <= 0) return '已结束';
    var d = Math.floor(sec / 86400);
    var h = Math.floor((sec % 86400) / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var pad = function (x) { return String(x).padStart(2, '0'); };
    return d > 0 ? d + '天 ' + pad(h) + ':' + pad(m) + ':' + pad(s) : pad(h) + ':' + pad(m) + ':' + pad(s);
  }

  function shortName(p) { return p.name.length > 16 ? p.name.slice(0, 16) + '…' : p.name; }

  /* ---------------- Toast ---------------- */
  function toast(message, type) {
    type = type || 'info';
    var node = make('div', 'toast toast-' + type);
    node.innerHTML = ICONS[type] || ICONS.info;
    var label = make('span', '');
    label.textContent = String(message);
    node.appendChild(label);
    el.toastStack.appendChild(node);
    w.requestAnimationFrame(function () { node.classList.add('show'); });
    w.setTimeout(function () {
      node.classList.remove('show');
      w.setTimeout(function () { node.remove(); }, 320);
    }, 2500);
  }

  /* ---------------- 主题 ---------------- */
  function themeSource() {
    try { return w.localStorage.getItem(S.THEME_SOURCE_KEY) || 'system'; } catch (e) { return 'system'; }
  }

  function applyTheme(theme) {
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    el.themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
    el.themeToggle.setAttribute('aria-label', theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#09090b' : '#ffffff');
    syncTokenValues(theme);
  }

  /* 令牌色值随主题刷新，避免"深色色块配浅色色值"的误读 */
  function syncTokenValues(theme) {
    var cs = w.getComputedStyle(document.documentElement);
    var rows = document.querySelectorAll('.token-row');
    Array.prototype.forEach.call(rows, function (row) {
      var nameEl = row.querySelector('.token-name');
      var valueEl = row.querySelector('.token-value');
      if (!nameEl || !valueEl) return;
      var raw = cs.getPropertyValue('--' + nameEl.textContent.trim()).trim();
      valueEl.textContent = raw ? raw.toUpperCase() : '—';
    });
  }

  function initTheme() {
    var current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current);

    el.themeToggle.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try {
        w.localStorage.setItem(S.THEME_KEY, next);
        w.localStorage.setItem(S.THEME_SOURCE_KEY, 'user');
      } catch (e) { /* 隐私模式下忽略 */ }
    });

    var mq = w.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) {
      if (themeSource() !== 'user') applyTheme(e.matches ? 'dark' : 'light');
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  /* ---------------- 渲染：计数 / 骨架 / 卡片 ---------------- */
  function renderCount(n) {
    el.count.textContent = String(n);
    el.countWrap.classList.remove('is-updating');
    void el.countWrap.offsetWidth;
    el.countWrap.classList.add('is-updating');
    w.setTimeout(function () { el.countWrap.classList.remove('is-updating'); }, 380);
  }

  function clearGrid() {
    countdownEls.length = 0;
    el.grid.textContent = '';
  }

  function renderSkeletons(n) {
    el.grid.textContent = '';
    for (var i = 0; i < n; i++) {
      var card = make('div', 'skeleton-card');
      card.innerHTML = '<div class="skel skel-img"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div>';
      el.grid.appendChild(card);
    }
  }

  function buildPrice(p) {
    var wrap = document.createDocumentFragment();
    var hasBid = p.bidCount > 0;

    var row = make('div', 'product-price-row');
    if (hasBid) {
      var price = make('span', 'product-price');
      price.appendChild(make('small', '', '¥ '));
      price.appendChild(document.createTextNode(p.currentPrice.toLocaleString()));
      row.appendChild(price);
      row.appendChild(make('span', 'product-bid', p.bidCount + ' 人出价'));
    } else {
      row.appendChild(make('span', 'product-label', '起拍'));
      var start = make('span', 'product-price');
      start.appendChild(make('small', '', '¥ '));
      start.appendChild(document.createTextNode(p.startPrice.toLocaleString()));
      row.appendChild(start);
    }
    wrap.appendChild(row);

    var sub = p.cappedPrice > (hasBid ? p.currentPrice : p.startPrice)
      ? make('div', 'product-price-row')
      : null;
    if (sub) {
      sub.appendChild(make('span', 'product-subprice', '封顶 ' + fmtPrice(p.cappedPrice)));
      wrap.appendChild(sub);
    }
    return wrap;
  }

  function buildCard(entry, index) {
    var p = entry.p;
    var card = make('article', 'product-card');
    card.setAttribute('data-proto-card-id', String(p.id));
    card.style.animationDelay = Math.min(index * 0.03, 0.4) + 's';

    var media = make('div', 'product-img');
    var icon = make('span', '', p.icon);
    icon.setAttribute('aria-hidden', 'true');
    media.appendChild(icon);

    var body = make('div', 'product-body');

    var meta = make('div', 'product-meta');
    var badge = make('span', 'badge ' + (p.status === 'ongoing' ? 'badge-primary badge-ongoing' : 'badge-warning'),
      S.STATUS_LABELS[p.status] || p.status);
    var countdown = make('span', 'countdown', fmtCountdown(p.remainSec));
    countdown.setAttribute('data-remain', String(p.remainSec));
    countdownEls.push(countdown);
    meta.appendChild(badge);
    meta.appendChild(countdown);

    var tags = null;
    if (entry.hits.length) {
      tags = make('div', 'product-tags');
      entry.hits.slice(0, 2).forEach(function (field) {
        tags.appendChild(make('span', 'product-tag is-hit', '命中 · ' + field));
      });
    }

    var name = make('h3', 'product-name');
    var link = make('a', 'product-link', null);
    link.href = '#demo';
    link.setAttribute('aria-label', p.name + '，' + fmtPrice(p.bidCount > 0 ? p.currentPrice : p.startPrice));
    Q.appendHighlighted(link, p.name, state.keyword);

    var bid = make('button', 'proto-bid-btn', '立即出价');
    bid.type = 'button';
    bid.setAttribute('data-proto-role', 'bid-button');

    link.addEventListener('click', function (e) {
      e.preventDefault();
      toast('已打开详情 · ' + shortName(p) + '（演示）', 'info');
    });
    bid.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      toast('出价入口 · ' + shortName(p) + '（演示）', 'success');
    });

    body.appendChild(meta);
    body.appendChild(buildPrice(p));
    if (tags) body.appendChild(tags);
    name.appendChild(link);
    body.appendChild(name);
    body.appendChild(bid);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  function renderBatch(batch) {
    var frag = document.createDocumentFragment();
    batch.forEach(function (entry, i) { frag.appendChild(buildCard(entry, i)); });
    el.grid.appendChild(frag);
  }

  function renderEmpty(keyword) {
    el.grid.textContent = '';
    var box = make('div', 'empty-state');
    var icon = make('div', 'empty-icon');
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
    box.appendChild(icon);
    box.appendChild(make('div', 'empty-title', S.COPY.emptyTitle));
    box.appendChild(make('div', 'empty-desc', S.COPY.emptyDesc(keyword)));

    var actions = make('div', 'empty-actions');
    var clearBtn = make('button', 'btn btn-primary btn-sm', S.COPY.emptyAction);
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', clearSearch);
    actions.appendChild(clearBtn);
    box.appendChild(actions);

    var suggest = make('div', 'empty-suggest', '换个词试试：');
    D.SUGGEST.forEach(function (kw) {
      if (kw === keyword) return;
      var chip = make('button', '', kw);
      chip.type = 'button';
      chip.addEventListener('click', function () {
        el.input.value = kw;
        el.clear.classList.add('is-visible');
        state.mode = 'normal';
        syncChips();
        runSearch({ immediate: true });
      });
      suggest.appendChild(chip);
    });
    box.appendChild(suggest);

    el.grid.appendChild(box);
  }

  /* ---------------- 状态条（不占工具栏行） ---------------- */
  function showHint(text, actionLabel, actionMode) {
    el.statusText.textContent = text;
    if (actionLabel) {
      el.statusAction.hidden = false;
      el.statusAction.textContent = actionLabel;
      state.hintAction = actionMode;
    } else {
      el.statusAction.hidden = true;
      state.hintAction = null;
    }
    el.status.classList.add('is-open');
  }

  function hideHint(immediate) {
    w.clearTimeout(state.hintTimer);
    el.status.classList.remove('is-open');
    if (immediate) {
      el.statusText.textContent = '';
      el.statusAction.hidden = true;
      return;
    }
    state.hintTimer = w.setTimeout(function () {
      if (state.phase === 'done' || state.phase === 'idle' || state.phase === 'loading') {
        el.statusText.textContent = '';
        el.statusAction.hidden = true;
      }
    }, 400);
  }

  /* ---------------- 聚合状态机 ---------------- */
  function startAggregation() {
    if (state.timer) { w.clearInterval(state.timer); state.timer = null; }
    if (state.visible >= state.entries.length) { finishAggregation(); return; }

    state.phase = 'aggregating';
    showHint(S.COPY.loading(state.visible), S.COPY.hintStop, 'stop');

    state.timer = w.setInterval(function () {
      var batch = state.entries.slice(state.visible, state.visible + S.DEMO_PAGE);
      if (!batch.length) { finishAggregation(); return; }
      renderBatch(batch);
      state.visible += batch.length;
      renderCount(state.visible);

      if (state.visible >= state.entries.length) { finishAggregation(); return; }
      el.statusText.textContent = S.COPY.loading(state.visible);
    }, S.RESUME_INTERVAL);
  }

  function stopAggregation(manual) {
    if (state.timer) { w.clearInterval(state.timer); state.timer = null; }
    if (manual) {
      state.phase = 'stopped';
      showHint(S.COPY.stopped(state.visible), S.COPY.hintResume, 'resume');
    }
  }

  function finishAggregation() {
    if (state.timer) { w.clearInterval(state.timer); state.timer = null; }
    state.phase = 'done';
    hideHint(false);
  }

  /* ---------------- 检索主流程 ---------------- */
  function runSearch(options) {
    var opts = options || {};
    stopAggregation(false);
    w.clearTimeout(state.searchTimer);
    hideHint(true);

    state.phase = 'loading';
    state.keyword = el.input.value.trim();
    state.entries = state.mode === 'empty' ? [] : Q.searchProducts(state.keyword);
    state.visible = 0;

    renderCount(0);
    el.alert.hidden = state.mode !== 'error';
    el.degrade.hidden = state.mode !== 'error';
    el.grid.setAttribute('aria-busy', 'true');

    var delay = opts.immediate ? 0 : S.FIRST_PAGE_MS;
    renderSkeletons(state.entries.length ? Math.min(6, state.entries.length) : 0);

    if (!state.entries.length) {
      state.phase = 'done';
      state.searchTimer = w.setTimeout(function () {
        el.grid.setAttribute('aria-busy', 'false');
        renderEmpty(state.keyword);
      }, opts.immediate ? 0 : 200);
      return;
    }

    state.searchTimer = w.setTimeout(function () {
      var first = state.entries.slice(0, S.DEMO_PAGE);
      clearGrid();
      renderBatch(first);
      state.visible = first.length;
      renderCount(state.visible);
      el.grid.setAttribute('aria-busy', 'false');
      if (state.visible < state.entries.length) startAggregation();
      else state.phase = 'done';
    }, delay);
  }

  function submitSearch() {
    var kw = el.input.value.trim();
    if (!kw) {
      toast('请输入搜索关键词', 'error');
      el.input.focus();
      return;
    }
    addHistory(kw);
    closeHistory();
    runSearch({ immediate: true });
  }

  function clearSearch() {
    el.input.value = '';
    el.clear.classList.remove('is-visible');
    state.mode = 'normal';
    syncChips();
    closeHistory();
    runSearch({ immediate: true });
    el.input.focus();
  }

  function syncChips() {
    Array.prototype.forEach.call(el.modeGroup.querySelectorAll('.chip'), function (chip) {
      chip.setAttribute('aria-pressed', String(chip.getAttribute('data-mode') === state.mode));
    });
  }

  function setMode(mode) {
    state.mode = mode;
    syncChips();
    runSearch({ immediate: true });
  }

  /* ---------------- 搜索历史 ---------------- */
  function loadHistory() {
    try {
      var raw = w.localStorage.getItem(S.HISTORY_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter(function (x) { return typeof x === 'string'; }).slice(0, S.HISTORY_MAX);
      }
    } catch (e) { /* 存储损坏时回退默认 */ }
    return S.HISTORY_SEED.slice();
  }

  function saveHistory() {
    try { w.localStorage.setItem(S.HISTORY_KEY, JSON.stringify(state.history)); } catch (e) { /* 忽略 */ }
  }

  function renderHistory() {
    el.historyList.textContent = '';
    state.activeIndex = -1;
    el.input.setAttribute('aria-activedescendant', '');
    var hasItems = state.history.length > 0;
    el.historyList.hidden = !hasItems;
    el.historyEmpty.hidden = hasItems;
    if (!hasItems) {
      state.activeIndex = -1;
      el.input.setAttribute('aria-activedescendant', '');
      return;
    }

    state.history.forEach(function (kw, index) {
      var item = make('li', 'ext-history-item');
      item.id = 'proto-history-opt-' + index;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      item.appendChild(make('span', 'ext-history-text', kw));

      var del = make('button', 'ext-history-del', '✕');
      del.type = 'button';
      del.setAttribute('aria-label', '删除历史：' + kw);
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        removeHistory(index);
      });

      item.addEventListener('click', function (e) {
        if (e.target === del) return;
        applyHistory(kw);
      });

      item.appendChild(del);
      el.historyList.appendChild(item);
    });
  }

  function openHistory() {
    el.historyPanel.classList.add('is-open');
    el.input.setAttribute('aria-expanded', 'true');
  }

  function closeHistory() {
    el.historyPanel.classList.remove('is-open');
    el.input.setAttribute('aria-expanded', 'false');
    el.input.setAttribute('aria-activedescendant', '');
    setActive(-1);
  }

  function setActive(index) {
    var items = el.historyList.children;
    Array.prototype.forEach.call(items, function (item, i) {
      var active = i === index;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    state.activeIndex = index;
    if (index >= 0 && items[index]) {
      el.input.setAttribute('aria-activedescendant', items[index].id);
      items[index].scrollIntoView({ block: 'nearest' });
    } else {
      el.input.setAttribute('aria-activedescendant', '');
    }
  }

  function addHistory(kw) {
    kw = String(kw).trim();
    if (!kw) return;
    var i = state.history.indexOf(kw);
    if (i >= 0) state.history.splice(i, 1);
    state.history.unshift(kw);
    if (state.history.length > S.HISTORY_MAX) state.history.length = S.HISTORY_MAX;
    saveHistory();
    renderHistory();
  }

  function removeHistory(index) {
    state.history.splice(index, 1);
    saveHistory();
    renderHistory();
    setActive(-1);
    el.input.focus();
  }

  function applyHistory(kw) {
    el.input.value = kw;
    el.clear.classList.add('is-visible');
    closeHistory();
    runSearch({ immediate: true });
  }

  /* ---------------- 手机预览 ---------------- */
  function renderPhone() {
    var kw = el.phoneInput.value.trim();
    var entries = Q.searchProducts(kw);
    el.phoneCount.textContent = String(entries.length);
    el.phoneList.textContent = '';

    if (!entries.length) {
      el.phoneList.appendChild(make('div', 'phone-empty', '没有匹配商品'));
      return;
    }

    entries.slice(0, 5).forEach(function (entry) {
      var p = entry.p;
      var row = make('div', 'phone-item');
      row.appendChild(make('div', 'phone-thumb', p.icon));
      var info = make('div', '');
      var name = make('div', 'phone-name', p.name);
      info.appendChild(name);
      info.appendChild(make('div', 'phone-price', fmtPrice(p.bidCount > 0 ? p.currentPrice : p.startPrice)));
      row.appendChild(info);
      el.phoneList.appendChild(row);
    });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    el.toolbar = $('proto-toolbar');
    el.input = $('proto-search-input');
    el.clear = $('proto-search-clear');
    el.count = $('proto-count');
    el.countWrap = $('proto-count-wrap');
    el.grid = $('proto-product-grid');
    el.status = $('proto-status');
    el.statusText = $('proto-status-text');
    el.statusAction = $('proto-status-action');
    el.alert = $('proto-alert');
    el.degrade = $('proto-degrade');
    el.historyPanel = $('proto-history-panel');
    el.historyList = $('proto-history-list');
    el.historyEmpty = $('proto-history-empty');
    el.modeGroup = $('proto-mode-group');
    el.phoneInput = $('proto-phone-input');
    el.phoneList = $('proto-phone-list');
    el.phoneCount = $('proto-phone-count');
    el.toastStack = $('proto-toast-stack');
    el.themeToggle = $('proto-theme-toggle');
    el.version = $('proto-version');

    initTheme();
    $('proto-footer-version').textContent = 'Design System ' + el.version.textContent;
    $('proto-hero-catalog').textContent = String(D.PRODUCTS.length);

    state.history = loadHistory();
    renderHistory();

    el.count.textContent = String(D.PRODUCTS.length);

    var debouncedSearch = Q.debounce(function () { runSearch({}); }, 120);
    var debouncedPhone = Q.debounce(renderPhone, 120);

    el.input.addEventListener('input', function () {
      el.clear.classList.toggle('is-visible', el.input.value.length > 0);
      if (el.input.value.trim()) closeHistory();
      debouncedSearch();
    });

    el.input.addEventListener('focus', function () {
      if (!el.input.value.trim()) {
        renderHistory();
        openHistory();
      }
    });

    el.input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      var open = el.historyPanel.classList.contains('is-open');

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!open) openHistory();
        if (state.history.length) setActive((state.activeIndex + 1) % state.history.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) openHistory();
        if (state.history.length) setActive(state.activeIndex <= 0 ? state.history.length - 1 : state.activeIndex - 1);
        return;
      }
      if (e.key === 'Escape') {
        if (open) { e.preventDefault(); closeHistory(); }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (open && state.activeIndex >= 0) applyHistory(state.history[state.activeIndex]);
        else submitSearch();
      }
    });

    el.clear.addEventListener('click', clearSearch);
    $('proto-search-submit').addEventListener('click', submitSearch);

    el.historyPanel.querySelector('#proto-history-clear').addEventListener('click', function () {
      state.history = [];
      saveHistory();
      renderHistory();
      setActive(-1);
    });

    el.toolbar.addEventListener('focusout', function (e) {
      if (!el.toolbar.contains(e.relatedTarget)) closeHistory();
    });

    document.addEventListener('pointerdown', function (e) {
      if (!el.toolbar.contains(e.target)) closeHistory();
    });

    el.statusAction.addEventListener('click', function () {
      if (state.hintAction === 'stop') stopAggregation(true);
      else if (state.hintAction === 'resume') startAggregation();
    });

    el.modeGroup.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (chip) setMode(chip.getAttribute('data-mode'));
    });

    el.phoneInput.addEventListener('input', debouncedPhone);
    el.phoneInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); renderPhone(); } });
    $('proto-phone-submit').addEventListener('click', renderPhone);

    $('proto-hero-demo').addEventListener('click', function () {
      $('demo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('proto-toast-success').addEventListener('click', function () { toast('操作成功', 'success'); });
    $('proto-toast-error').addEventListener('click', function () { toast('发生错误', 'error'); });
    $('proto-toast-info').addEventListener('click', function () { toast('提示信息', 'info'); });
    $('proto-feedback-toast').addEventListener('click', function () { toast('搜索完成 · ' + el.count.textContent + ' 件结果', 'success'); });

    var nav = $('nav');
    w.addEventListener('scroll', function () { nav.classList.toggle('scrolled', w.scrollY > 8); }, { passive: true });

    if ('IntersectionObserver' in w) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
      document.querySelectorAll('.reveal').forEach(function (node) { observer.observe(node); });
    } else {
      document.querySelectorAll('.reveal').forEach(function (node) { node.classList.add('is-visible'); });
    }

    w.setInterval(function () {
      if (document.hidden) return;
      for (var i = countdownEls.length - 1; i >= 0; i--) {
        var node = countdownEls[i];
        if (!node || !node.isConnected) { countdownEls.splice(i, 1); continue; }
        var sec = Math.max(0, Number(node.getAttribute('data-remain')) - 1);
        node.setAttribute('data-remain', String(sec));
        node.textContent = fmtCountdown(sec);
      }
    }, 1000);

    renderPhone();
    runSearch({});

    /* 预览预设：?proto=history|empty|error、?theme=light|dark，便于截图与人工验收 */
    var params = new URLSearchParams(w.location.search);
    var themeParam = params.get('theme');
    if (themeParam === 'light' || themeParam === 'dark') applyTheme(themeParam);
    var preset = params.get('proto');
    if (preset === 'empty') setMode('empty');
    else if (preset === 'error') setMode('error');
    else if (preset === 'history') {
      w.setTimeout(function () {
        el.input.focus({ preventScroll: true });
        renderHistory();
        openHistory();
      }, 320);
    } else if (preset === 'stop') {
      w.setTimeout(function () { stopAggregation(true); }, 2600);
    }

    var q = params.get('q');
    if (q) {
      el.input.value = q;
      el.clear.classList.add('is-visible');
      addHistory(q);
      runSearch({ immediate: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
