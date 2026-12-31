/* =========================================================
   轻量代码编辑器增强（零依赖，离线 / file:// 可用）
   ---------------------------------------------------------
   给 <textarea data-code-editor> 补上：
   · 行号栏（与输入区同步滚动，aria-hidden）
   · 顶部工具条：A− / 缩放比例 / A+ / 专注，支持 Ctrl/Cmd + 滚轮、
     Ctrl/Cmd + + / - / 0 缩放字号（缩放比例保存在 localStorage）
   · 底部拖动条：上下拖动调整编辑区高度（双击恢复默认）
   · 编辑 / 预览分栏之间的拖动条：左右拖动调整宽度（双击恢复默认）
   · 专注模式：全屏放大当前编辑器，Esc 退出
   · Tab / Shift+Tab 缩进、反缩进（支持多行选区）
   · 回车自动缩进；行尾是 { ( [ 或未闭合的 HTML 开始标签时多缩一层
   · 括号与引号自动配对；在成对符号中间按退格一起删掉
   · Ctrl/Cmd + Enter 运行（派发 code-editor-run 事件）
   · Ctrl/Cmd + S 保存（派发 code-editor-save 事件）
   · data-comment="line" 的编辑器支持 Ctrl/Cmd + / 切换行注释
   只改 textarea 的值与选区并派发 input 事件，原有脚本照常读取 value。
   ========================================================= */
(function () {
  'use strict';
  var PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
  var CLOSERS = { ')': '(', ']': '[', '}': '{', '"': '"', "'": "'", '`': '`' };
  var INDENT = '  ';

  var PREF_KEY = 'linkseep.editor.prefs.v1';
  var MIN_ZOOM = 0.8;
  var MAX_ZOOM = 2.2;
  var ZOOM_STEP = 0.1;
  var DEFAULT_SPLIT = 56; /* 编辑区默认占分栏宽度的百分比 */

  function clampZoom(z) {
    z = Math.round(Number(z) * 100) / 100;
    if (!isFinite(z)) z = 1;
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  }

  function loadPrefs() {
    var p = { zoom: 1, heights: {}, splits: {} };
    try {
      var raw = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (typeof raw.zoom === 'number' && isFinite(raw.zoom)) p.zoom = clampZoom(raw.zoom);
        if (raw.heights && typeof raw.heights === 'object') p.heights = raw.heights;
        if (raw.splits && typeof raw.splits === 'object') p.splits = raw.splits;
      }
    } catch (e) {}
    return p;
  }

  var prefs = loadPrefs();

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function isWordChar(ch) { return !!ch && /[A-Za-z0-9_$]/.test(ch); }

  function fireInput(ta, data) {
    var ev;
    try { ev = new InputEvent('input', { bubbles: true, inputType: 'insertText', data: data == null ? null : data }); }
    catch (e) { ev = document.createEvent('Event'); ev.initEvent('input', true, false); }
    ta.dispatchEvent(ev);
  }

  /* 优先用 execCommand：保留浏览器原生撤销栈；失败时退回 setRangeText */
  function replaceRange(ta, start, end, text, selStart, selEnd) {
    try { ta.focus(); } catch (e) {}
    var done = false;
    try {
      ta.setSelectionRange(start, end);
      if (document.activeElement === ta) done = document.execCommand('insertText', false, text);
    } catch (e) { done = false; }
    if (!done) {
      ta.setRangeText(text, start, end, 'end');
      fireInput(ta, text);
    }
    if (selStart != null) {
      try { ta.setSelectionRange(selStart, selEnd == null ? selStart : selEnd); } catch (e) {}
    }
    if (GUTTER_OF.get(ta)) syncGutter(ta);
  }

  var GUTTER_OF = new WeakMap();
  var META_OF = new WeakMap();
  var META_LIST = [];
  var focusedMeta = null;
  var lastWheelAt = 0;

  function lineCount(v) { return v.split('\n').length; }

  function syncGutter(ta) {
    var g = GUTTER_OF.get(ta);
    if (!g) return;
    var n = lineCount(ta.value);
    var out = '';
    for (var i = 1; i <= n; i++) out += (i > 1 ? '\n' : '') + i;
    g.textContent = out;
    g.classList.toggle('is-wide', n >= 100);
    g.scrollTop = ta.scrollTop;
  }

  /* ---------- 字号缩放（与 VS Code 一致的 Ctrl+滚轮 / Ctrl + + - 0） ---------- */
  function applyZoom() {
    var pct = Math.round(prefs.zoom * 100) + '%';
    for (var i = 0; i < META_LIST.length; i++) {
      var m = META_LIST[i];
      var fs = Math.round(m.base * prefs.zoom * 10) / 10;
      m.wrap.style.setProperty('--ed-font', fs + 'px');
      if (m.pct) m.pct.textContent = pct;
      syncGutter(m.ta);
    }
  }

  function setZoom(z) {
    var next = clampZoom(z);
    if (next !== prefs.zoom) {
      prefs.zoom = next;
      savePrefs();
    }
    applyZoom();
  }

  function zoomStep(dir) { setZoom(prefs.zoom + dir * ZOOM_STEP); }

  /* ---------- 高度 / 分栏设置 ---------- */
  function gridId(grid) {
    var host = grid || null;
    if (!host) return 'grid';
    if (host.id) return host.id;
    var p = host.parentNode;
    while (p && p !== document) {
      if (p.id) return p.id;
      p = p.parentNode;
    }
    return 'grid';
  }

  function heightKeyFor(meta) {
    var grid = meta.wrap.closest('.sb-grid');
    if (grid) return 'g:' + location.pathname + ':' + gridId(grid);
    if (meta.wrap.closest('.q-editor')) return 'q:' + location.pathname;
    if (meta.wrap.closest('.pm-code-panel')) return 'p:' + location.pathname;
    return 'e:' + location.pathname + ':' + (meta.ta.id || 'editor');
  }

  function splitKeyFor(grid) {
    return location.pathname + ':' + gridId(grid);
  }

  function readSavedHeight(key) {
    var h = Number(prefs.heights && prefs.heights[key]);
    if (!isFinite(h) || h < 160 || h > 1600) return 0;
    return Math.round(h);
  }

  function setEditorHeight(meta, grid, total, key, persist) {
    total = Math.round(total);
    if (grid) {
      grid.style.setProperty('--sb-ed-h', total + 'px');
    } else {
      /* 同页多个代码标签（如发布页 HTML/CSS/JS）共用同一高度 */
      for (var i = 0; i < META_LIST.length; i++) {
        var m = META_LIST[i];
        if (!m.wrap.closest('.sb-grid') && heightKeyFor(m) === key) m.wrap.style.setProperty('--ed-h', total + 'px');
      }
    }
    if (persist) {
      prefs.heights[key] = total;
      savePrefs();
    }
  }

  function resetEditorHeight(meta) {
    var grid = meta.wrap.closest('.sb-grid');
    var key = heightKeyFor(meta);
    if (grid) {
      grid.style.removeProperty('--sb-ed-h');
    } else {
      for (var i = 0; i < META_LIST.length; i++) {
        var m = META_LIST[i];
        if (!m.wrap.closest('.sb-grid') && heightKeyFor(m) === key) m.wrap.style.removeProperty('--ed-h');
      }
    }
    if (prefs.heights) delete prefs.heights[key];
    savePrefs();
  }

  function applySavedHeights() {
    for (var i = 0; i < META_LIST.length; i++) {
      var m = META_LIST[i];
      var h = readSavedHeight(heightKeyFor(m));
      if (!h) continue;
      var grid = m.wrap.closest('.sb-grid');
      if (grid) {
        if (!grid.style.getPropertyValue('--sb-ed-h')) grid.style.setProperty('--sb-ed-h', h + 'px');
      } else if (!m.wrap.style.getPropertyValue('--ed-h')) {
        m.wrap.style.setProperty('--ed-h', h + 'px');
      }
    }
  }

  function bindHeightDrag(handle, meta) {
    var drag = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      var grid = meta.wrap.closest('.sb-grid');
      drag = {
        y: e.clientY,
        start: meta.wrap.getBoundingClientRect().height,
        grid: grid,
        key: heightKeyFor(meta),
        moved: false,
        last: meta.wrap.getBoundingClientRect().height
      };
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      handle.classList.add('is-drag');
      document.documentElement.classList.add('is-row-resizing');
    });
    handle.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) < 2) return;
      drag.moved = true;
      var total = Math.max(190, Math.min(1400, drag.start + dy));
      drag.last = total;
      setEditorHeight(meta, drag.grid, total, drag.key, false);
      syncGutter(meta.ta);
    });
    function end(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      handle.classList.remove('is-drag');
      document.documentElement.classList.remove('is-row-resizing');
      if (d.moved) setEditorHeight(meta, d.grid, d.last, d.key, true);
      try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('dblclick', function () { resetEditorHeight(meta); });
    handle.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      var grid = meta.wrap.closest('.sb-grid');
      var cur = meta.wrap.getBoundingClientRect().height;
      var next = Math.max(190, Math.min(1400, cur + (e.key === 'ArrowDown' ? 36 : -36)));
      setEditorHeight(meta, grid, next, heightKeyFor(meta), true);
      syncGutter(meta.ta);
    });
  }

  /* ---------- 编辑 / 预览分栏拖拽 ---------- */
  function setSplit(grid, pct, handle, persist) {
    pct = Math.max(22, Math.min(78, Math.round(pct)));
    grid.style.setProperty('--sb-left', pct + '%');
    if (handle) handle.setAttribute('aria-valuenow', String(pct));
    if (persist) {
      prefs.splits = prefs.splits || {};
      prefs.splits[splitKeyFor(grid)] = pct;
      savePrefs();
    }
    return pct;
  }

  function bindSplitter(handle, grid) {
    var drag = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      drag = {
        key: splitKeyFor(grid),
        moved: false,
        last: Math.round(parseFloat(grid.style.getPropertyValue('--sb-left')) || DEFAULT_SPLIT)
      };
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      handle.classList.add('is-drag');
      document.documentElement.classList.add('is-col-resizing');
    });
    handle.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var rect = grid.getBoundingClientRect();
      if (!rect.width) return;
      drag.moved = true;
      drag.last = setSplit(grid, ((e.clientX - rect.left) / rect.width) * 100, handle, false);
    });
    function end(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      handle.classList.remove('is-drag');
      document.documentElement.classList.remove('is-col-resizing');
      if (d.moved) {
        prefs.splits = prefs.splits || {};
        prefs.splits[d.key] = d.last;
        savePrefs();
      }
      try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('dblclick', function () {
      setSplit(grid, DEFAULT_SPLIT, handle, true);
    });
    handle.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var cur = parseFloat(grid.style.getPropertyValue('--sb-left')) || DEFAULT_SPLIT;
      setSplit(grid, cur + (e.key === 'ArrowRight' ? 4 : -4), handle, true);
    });
  }

  function enhanceLayouts(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var grids = scope.querySelectorAll('.sb-grid');
    for (var i = 0; i < grids.length; i++) {
      var grid = grids[i];
      if (grid.getAttribute('data-ed-split') === '1') continue;
      var editors = grid.querySelector('.sb-editors');
      var preview = grid.querySelector('.sb-preview');
      if (!editors || !preview) continue;
      var single = grid.classList.contains('is-single');
      grid.setAttribute('data-ed-split', '1');
      if (single) continue;
      var handle = document.createElement('div');
      handle.className = 'sb-splitter';
      handle.setAttribute('role', 'separator');
      handle.setAttribute('aria-orientation', 'vertical');
      handle.setAttribute('aria-label', '左右拖动调整编辑区与预览区宽度，双击恢复默认');
      handle.tabIndex = 0;
      handle.title = '左右拖动调整编辑区与预览区宽度（双击恢复默认）';
      grid.insertBefore(handle, preview);
      var saved = prefs.splits && prefs.splits[splitKeyFor(grid)];
      setSplit(grid, typeof saved === 'number' ? saved : DEFAULT_SPLIT, handle, false);
      bindSplitter(handle, grid);
    }
  }

  /* ---------- 专注模式 ---------- */
  function enterFocus(meta) {
    if (!meta) return;
    if (focusedMeta && focusedMeta !== meta) exitFocus(true);
    focusedMeta = meta;
    meta.wrap.classList.add('is-focus');
    meta.focusBtn.textContent = '退出专注';
    meta.focusBtn.setAttribute('aria-pressed', 'true');
    document.documentElement.classList.add('ed-focus-lock');
    try { meta.ta.focus({ preventScroll: true }); } catch (e) { try { meta.ta.focus(); } catch (e2) {} }
    syncGutter(meta.ta);
  }

  function exitFocus(keepFocus) {
    if (!focusedMeta) return;
    var meta = focusedMeta;
    focusedMeta = null;
    meta.wrap.classList.remove('is-focus');
    meta.focusBtn.textContent = '专注';
    meta.focusBtn.setAttribute('aria-pressed', 'false');
    document.documentElement.classList.remove('ed-focus-lock');
    syncGutter(meta.ta);
    if (!keepFocus) {
      try { meta.ta.focus({ preventScroll: true }); } catch (e) { try { meta.ta.focus(); } catch (e2) {} }
    }
  }

  function toggleFocus(meta) {
    if (!meta) return;
    if (focusedMeta === meta) exitFocus();
    else enterFocus(meta);
  }

  /* ---------- Tab / Shift+Tab ---------- */
  function indentLines(ta, outdent) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    if (s === e && !outdent) { replaceRange(ta, s, s, INDENT, s + INDENT.length); return; }
    var start = v.lastIndexOf('\n', s - 1) + 1;
    var block = v.slice(start, e);
    var lines = block.split('\n');
    var tailIsEmpty = e > s && lines.length > 1 && lines[lines.length - 1] === '' && v.charAt(e - 1) === '\n';
    if (tailIsEmpty) lines.pop();
    var delta = 0, removedFirst = 0;
    var mapped = lines.map(function (ln, i) {
      var out;
      if (outdent) {
        var m = /^( {1,2}|\t)/.exec(ln);
        var rm = m ? m[0].length : 0;
        out = rm ? ln.slice(rm) : ln;
        if (i === 0) removedFirst = rm;
      } else out = INDENT + ln;
      delta += out.length - ln.length;
      return out;
    });
    var orig = block + (tailIsEmpty ? '\n' : '');
    var next = mapped.join('\n') + (tailIsEmpty ? '\n' : '');
    if (next === orig) return;
    var ns, ne;
    if (s === e) ns = ne = s - Math.min(removedFirst, s - start);
    else { ns = start; ne = e + delta; }
    replaceRange(ta, start, e, next, ns, ne);
  }

  /* ---------- 回车自动缩进 ---------- */
  function newline(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var lineStart = v.lastIndexOf('\n', s - 1) + 1;
    var cur = v.slice(lineStart, s);
    var base = (/^[ \t]*/.exec(cur) || [''])[0];
    var trimmed = cur.replace(/\s+$/, '');
    var extra = '';
    if (/[{\[(]$/.test(trimmed) || /=>$/.test(trimmed)) extra = INDENT;
    else if (/<(?!\/)[A-Za-z][^<>]*>$/.test(trimmed) && !/\/>$/.test(trimmed)) extra = INDENT;
    var nextCh = v.charAt(e);
    var closerNext = extra && nextCh && '}])'.indexOf(nextCh) !== -1;
    var closerAhead = /^[ \t\r\n]*[}\])]/.test(v.slice(e));
    if (!extra && closerAhead && base.length >= INDENT.length) base = base.slice(INDENT.length);
    var insert = '\n' + base + extra;
    if (closerNext) {
      insert += '\n' + base;
      replaceRange(ta, s, e, insert, s + 1 + base.length + extra.length);
    } else {
      replaceRange(ta, s, e, insert, s + insert.length);
    }
  }

  /* ---------- Ctrl+/ 行注释（仅 data-comment="line"） ---------- */
  function toggleComment(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var start = v.lastIndexOf('\n', s - 1) + 1;
    var scanFrom = (e > s && v.charAt(e - 1) === '\n') ? e - 1 : e;
    var end = v.indexOf('\n', scanFrom);
    if (end === -1) end = v.length;
    var lines = v.slice(start, end).split('\n');
    var real = lines.filter(function (ln) { return ln.trim() !== ''; });
    if (!real.length) return;
    var all = real.every(function (ln) { return /^\s*\/\//.test(ln); });
    var out = lines.map(function (ln) {
      if (ln.trim() === '') return ln;
      return all ? ln.replace(/^(\s*)\/\/ ?/, '$1') : ln.replace(/^(\s*)/, '$1// ');
    }).join('\n');
    var delta = out.length - (end - start);
    replaceRange(ta, start, end, out, start, end + delta);
  }

  function onKeydown(e) {
    var ta = e.currentTarget;
    var key = e.key;
    var mod = e.ctrlKey || e.metaKey;

    if (mod && (key === 'Enter')) {
      e.preventDefault();
      ta.dispatchEvent(new CustomEvent('code-editor-run', { bubbles: true }));
      return;
    }
    if (mod && (key === 's' || key === 'S')) {
      e.preventDefault();
      ta.dispatchEvent(new CustomEvent('code-editor-save', { bubbles: true }));
      return;
    }
    if (mod && key === '/' && ta.getAttribute('data-comment') === 'line') {
      e.preventDefault();
      toggleComment(ta);
      return;
    }
    if (mod || e.altKey) return;

    var v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;

    if (key === 'Tab') {
      e.preventDefault();
      /* 课程页等旧脚本也监听 Tab：这里已经完成缩进，阻止它再插入一次空格 */
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      indentLines(ta, e.shiftKey);
      return;
    }
    if (key === 'Enter') {
      e.preventDefault();
      newline(ta);
      return;
    }
    if (key === 'Backspace' && s === en && s > 0) {
      var pb = v.charAt(s - 1), nx = v.charAt(s);
      if (PAIRS[pb] && PAIRS[pb] === nx) {
        e.preventDefault();
        replaceRange(ta, s - 1, s + 1, '', s - 1);
      }
      return;
    }

    /* 成对符号：包住选中内容 / 自动补全 / 跳过已有的右半 */
    if (PAIRS[key]) {
      if (s !== en) {
        e.preventDefault();
        var sel = v.slice(s, en), close = PAIRS[key];
        replaceRange(ta, s, en, key + sel + close, s + 1, en + 1);
        return;
      }
      var before = v.charAt(s - 1), after = v.charAt(s);
      var isQuote = key === '"' || key === "'" || key === '`';
      if (isQuote && after === key) {
        e.preventDefault();
        try { ta.setSelectionRange(s + 1, s + 1); } catch (err) {}
        return;
      }
      if (isQuote && isWordChar(before) && before !== key) return;
      var canClose = after === '' || /[\s)\]},;:]/.test(after);
      if (isQuote ? (after === '' || !isWordChar(after)) : canClose) {
        e.preventDefault();
        replaceRange(ta, s, s, key + PAIRS[key], s + 1);
      }
      return;
    }
    if (CLOSERS[key] && s === en) {
      if (v.charAt(s) === key) {
        e.preventDefault();
        try { ta.setSelectionRange(s + 1, s + 1); } catch (err) {}
        return;
      }
      /* 光标在只有缩进的空行上、下一行开头就是同一个右括号：并成一行，避免打出重复的 } */
      var ls = v.lastIndexOf('\n', s - 1) + 1;
      if (/^[ \t]*$/.test(v.slice(ls, s))) {
        var m = new RegExp('^[ \\t]*\\r?\\n[ \\t]*\\' + key).exec(v.slice(s));
        if (m) {
          e.preventDefault();
          var closePos = s + m[0].length - 1;
          replaceRange(ta, ls, closePos + 1, key, ls + 1);
        }
      }
    }
  }

  function onDocKeydown(e) {
    if (e.key === 'Escape' && focusedMeta) {
      e.preventDefault();
      exitFocus();
      return;
    }
    var mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return;
    var t = e.target;
    var wrap = t && t.closest ? t.closest('.ed-wrap') : null;
    if (!wrap) return;
    if (e.key === '=' || e.key === '+') {
      e.preventDefault();
      zoomStep(1);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomStep(-1);
    } else if (e.key === '0') {
      e.preventDefault();
      setZoom(1);
    }
  }

  function makeBtn(text, cls, title, act) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.title = title;
    if (act) b.setAttribute('data-ed-' + act.kind, act.value);
    return b;
  }

  function enhance(ta) {
    if (!ta || ta.getAttribute('data-editor-ready') === '1') return null;
    var base = 13;
    try { base = parseFloat(window.getComputedStyle(ta).fontSize) || 13; } catch (e) {}
    ta.setAttribute('data-editor-ready', '1');

    var wrap = document.createElement('div');
    wrap.className = 'ed-wrap';
    var lang = String(ta.getAttribute('data-lang') || '').toUpperCase();
    wrap.setAttribute('data-ed-lang', lang || 'CODE');

    var bar = document.createElement('div');
    bar.className = 'ed-bar';
    var title = document.createElement('span');
    title.className = 'ed-bar-title';
    title.textContent = lang || '代码';
    var spacer = document.createElement('span');
    spacer.className = 'ed-bar-spacer';
    var btnOut = makeBtn('A−', 'ed-btn', '缩小字号（Ctrl + - 或 Ctrl + 滚轮）', { kind: 'zoom', value: 'out' });
    btnOut.setAttribute('aria-label', '缩小字号');
    var pct = makeBtn('100%', 'ed-btn ed-zoom-val', '当前缩放比例，点击恢复 100%（Ctrl + 0）', { kind: 'zoom', value: 'reset' });
    pct.setAttribute('aria-label', '重置字号');
    var btnIn = makeBtn('A+', 'ed-btn', '放大字号（Ctrl + + 或 Ctrl + 滚轮）', { kind: 'zoom', value: 'in' });
    btnIn.setAttribute('aria-label', '放大字号');
    var sep = document.createElement('span');
    sep.className = 'ed-bar-sep';
    sep.setAttribute('aria-hidden', 'true');
    var btnFocus = makeBtn('专注', 'ed-btn ed-btn-focus', '专注编辑：全屏放大当前编辑区（Esc 退出）', { kind: 'focus', value: 'toggle' });
    btnFocus.setAttribute('aria-pressed', 'false');
    bar.appendChild(title);
    bar.appendChild(spacer);
    bar.appendChild(btnOut);
    bar.appendChild(pct);
    bar.appendChild(btnIn);
    bar.appendChild(sep);
    bar.appendChild(btnFocus);

    var main = document.createElement('div');
    main.className = 'ed-main';
    var gutter = document.createElement('div');
    gutter.className = 'ed-gutter';
    gutter.setAttribute('aria-hidden', 'true');

    var resize = document.createElement('div');
    resize.className = 'ed-resize';
    resize.setAttribute('role', 'separator');
    resize.setAttribute('aria-orientation', 'horizontal');
    resize.setAttribute('aria-label', '上下拖动调整编辑区高度，双击恢复默认');
    resize.tabIndex = 0;
    resize.title = '上下拖动调整编辑区高度（双击恢复默认）';

    ta.parentNode.insertBefore(wrap, ta);
    main.appendChild(gutter);
    main.appendChild(ta);
    wrap.appendChild(bar);
    wrap.appendChild(main);
    wrap.appendChild(resize);
    GUTTER_OF.set(ta, gutter);

    var meta = { ta: ta, wrap: wrap, base: base, pct: pct, focusBtn: btnFocus, handle: resize, main: main, bar: bar, lang: lang };
    META_OF.set(ta, meta);
    META_LIST.push(meta);

    ta.addEventListener('keydown', onKeydown);
    ta.addEventListener('input', function () { syncGutter(ta); });
    ta.addEventListener('scroll', function () { gutter.scrollTop = ta.scrollTop; }, { passive: true });
    ta.addEventListener('focus', function () { syncGutter(ta); });
    gutter.addEventListener('click', function () { try { ta.focus(); } catch (e) {} });

    btnOut.addEventListener('click', function () { zoomStep(-1); });
    btnIn.addEventListener('click', function () { zoomStep(1); });
    pct.addEventListener('click', function () { setZoom(1); });
    btnFocus.addEventListener('click', function () { toggleFocus(meta); });

    wrap.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      var now = Date.now();
      if (now - lastWheelAt < 45) return;
      lastWheelAt = now;
      zoomStep(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });

    bindHeightDrag(resize, meta);
    applyZoom();
    syncGutter(ta);
    return gutter;
  }

  function enhanceAll(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var list = scope.querySelectorAll('textarea[data-code-editor]');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
    enhanceLayouts(scope);
    applySavedHeights();
    applyZoom();
  }

  document.addEventListener('keydown', onDocKeydown);

  window.LSEditor = {
    enhance: enhance,
    enhanceAll: enhanceAll,
    refresh: function (ta) { if (ta) syncGutter(ta); },
    zoom: function () { return prefs.zoom; },
    setZoom: setZoom,
    zoomIn: function () { zoomStep(1); },
    zoomOut: function () { zoomStep(-1); },
    resetZoom: function () { setZoom(1); },
    isFocused: function () { return !!focusedMeta; },
    toggleFocus: function (ta) {
      var m = ta ? META_OF.get(ta) : null;
      if (m) toggleFocus(m);
    },
    focus: function (ta) {
      var m = ta ? META_OF.get(ta) : null;
      if (m) enterFocus(m);
    },
    exitFocus: exitFocus,
    prefs: function () { return { zoom: prefs.zoom, heights: prefs.heights, splits: prefs.splits }; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { enhanceAll(document); });
  else enhanceAll(document);
})();
