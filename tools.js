/* =========================================================
   LinkSeep Team · 在线效率工具箱 tools.js
   ---------------------------------------------------------
   · 6 个纯本地浏览器工具：JSON、配色对比度、正则测试、番茄专注钟、CSS 生成、Markdown
   · 数据只保存在本机 localStorage（草稿 + 使用统计 + 专注次数），不上传服务器
   · 所有用户输入写入页面时统一转义或使用 textContent
   ========================================================= */
(function () {
  'use strict';

  var rootEl = document.getElementById('tlApp');
  if (!rootEl) return;

  var STORE_KEY = 'linkseep.tools.v1';
  var TOOL_IDS = ['json', 'palette', 'regex', 'focus', 'css', 'md'];
  var sessionUsed = {};

  function $(sel, r) { return (r || document).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }
  function toast(msg) {
    if (window.LSToast) window.LSToast(msg);
  }

  function defaultState() {
    return {
      v: 1,
      draft: {},
      focusSessions: 0,
      focusDays: {},
      actions: 0,
      used: {}
    };
  }
  function loadState() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { raw = null; }
    var st = defaultState();
    if (raw && typeof raw === 'object') {
      st.draft = raw.draft && typeof raw.draft === 'object' ? raw.draft : {};
      st.focusSessions = Math.max(0, Number(raw.focusSessions) || 0);
      st.focusDays = raw.focusDays && typeof raw.focusDays === 'object' ? raw.focusDays : {};
      st.actions = Math.max(0, Number(raw.actions) || 0);
      st.used = raw.used && typeof raw.used === 'object' ? raw.used : {};
    }
    return st;
  }
  var state = loadState();
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('ls-tools-change', { detail: { actions: state.actions, focusSessions: state.focusSessions } })); } catch (e2) {}
  }
  function markUsed(toolId, actionLabel) {
    if (!toolId) return;
    state.actions += 1;
    state.used[toolId] = (Number(state.used[toolId]) || 0) + 1;
    saveState();
    if (!sessionUsed[toolId]) {
      sessionUsed[toolId] = true;
      if (window.LSActivity && LSActivity.log) LSActivity.log('tool', toolId);
    }
    try { document.dispatchEvent(new CustomEvent('ls:tools-change', { detail: { tool: toolId } })); } catch (e) {}
    if (actionLabel) toast(actionLabel);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        resolve(!!ok);
      } catch (e) { resolve(false); }
    });
  }
  function copyText(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return Promise.race([
        navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; }),
        new Promise(function (r) { setTimeout(function () { r(false); }, 1200); })
      ]).then(function (ok) { return ok ? true : legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function downloadFile(name, content, mime) {
    try {
      var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);
      return true;
    } catch (e) { return false; }
  }
  function setStatus(id, msg, isErr) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('is-err', !!isErr);
  }

  /* ---------- 标签切换与 hash 直达 ---------- */
  var activeTool = 'json';
  function validTool(id) { return TOOL_IDS.indexOf(id) >= 0 ? id : 'json'; }
  function selectTool(id, updateHash) {
    id = validTool(id);
    activeTool = id;
    $$('[data-tl-tab]', rootEl).forEach(function (b) {
      var on = b.getAttribute('data-tl-tab') === id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('[data-tl-panel]', rootEl).forEach(function (p) {
      p.hidden = p.getAttribute('data-tl-panel') !== id;
    });
    if (updateHash) {
      try {
        if (history.replaceState) history.replaceState(null, '', '#' + id);
        else location.hash = id;
      } catch (e) {}
    }
    try { document.documentElement.setAttribute('data-tl-active', id); } catch (e) {}
  }

  /* =========================================================
     1. JSON 格式化与校验
     ========================================================= */
  var jsonIn = $('#tlJsonIn'), jsonOut = $('#tlJsonOut');
  var DEFAULT_JSON = '{\n  "project": "LinkSeep",\n  "stack": ["HTML", "CSS", "JavaScript"],\n  "pwa": true,\n  "stars": 4.9\n}';

  function jsonErrorLine(text, err) {
    var m = /position\s+(\d+)/i.exec(String((err && err.message) || ''));
    if (m) {
      var pos = Number(m[1]);
      var upto = text.slice(0, pos).split('\n');
      return { line: upto.length, col: upto[upto.length - 1].length + 1 };
    }
    m = /line\s+(\d+)\s+column\s+(\d+)/i.exec(String((err && err.message) || ''));
    if (m) return { line: Number(m[1]), col: Number(m[2]) };
    return null;
  }
  function validateJsonLive() {
    var v = jsonIn ? jsonIn.value : '';
    if (!v.trim()) { setStatus('tlJsonStatus', '输入 JSON 后会在这里实时显示格式校验结果。', false); return false; }
    try {
      var obj = JSON.parse(v);
      var type = Array.isArray(obj) ? '数组（' + obj.length + ' 项）' : (obj === null ? 'null' : typeof obj === 'object' ? '对象（' + Object.keys(obj).length + ' 个键）' : typeof obj);
      setStatus('tlJsonStatus', '✓ JSON 格式合法 · 顶层为' + type + ' · 共 ' + v.length + ' 字符', false);
      return true;
    } catch (e) {
      var lc = jsonErrorLine(v, e);
      setStatus('tlJsonStatus', '✕ JSON 语法错误' + (lc ? '（第 ' + lc.line + ' 行，第 ' + lc.col + ' 列）' : '') + '：' + (e && e.message || ''), true);
      return false;
    }
  }
  if (jsonIn) {
    if (state.draft.json) jsonIn.value = state.draft.json;
    jsonIn.addEventListener('input', function () {
      state.draft.json = jsonIn.value;
      saveState();
      validateJsonLive();
    });
  }
  function bindJsonBtn(id, fn) { var b = document.getElementById(id); if (b) b.addEventListener('click', fn); }
  bindJsonBtn('tlJsonFormat', function () {
    if (!validateJsonLive()) { jsonIn.focus(); return; }
    try {
      jsonOut.value = JSON.stringify(JSON.parse(jsonIn.value), null, 2);
      markUsed('json', '已格式化为 2 空格缩进');
    } catch (e) {}
  });
  bindJsonBtn('tlJsonMin', function () {
    if (!validateJsonLive()) { jsonIn.focus(); return; }
    try {
      jsonOut.value = JSON.stringify(JSON.parse(jsonIn.value));
      markUsed('json', '已压缩为单行 JSON');
    } catch (e) {}
  });
  bindJsonBtn('tlJsonSample', function () {
    jsonIn.value = DEFAULT_JSON;
    state.draft.json = DEFAULT_JSON;
    saveState();
    validateJsonLive();
    jsonOut.value = JSON.stringify(JSON.parse(DEFAULT_JSON), null, 2);
    markUsed('json', '已载入示例 JSON');
  });
  bindJsonBtn('tlJsonClear', function () {
    jsonIn.value = ''; jsonOut.value = '';
    state.draft.json = '';
    saveState();
    validateJsonLive();
    jsonIn.focus();
  });
  bindJsonBtn('tlJsonCopy', function () {
    var t = jsonOut.value || jsonIn.value;
    if (!t) { setStatus('tlJsonStatus', '还没有可复制的 JSON 内容。', true); return; }
    copyText(t).then(function (ok) {
      if (ok) markUsed('json', '已复制 JSON 到剪贴板');
      else setStatus('tlJsonStatus', '复制失败，请手动全选结果复制。', true);
    });
  });
  bindJsonBtn('tlJsonDownload', function () {
    var t = jsonOut.value || jsonIn.value;
    if (!t) { setStatus('tlJsonStatus', '还没有可下载的 JSON 内容。', true); return; }
    if (downloadFile('data-' + dayKey() + '.json', t, 'application/json;charset=utf-8')) markUsed('json', '已开始下载 .json 文件');
  });
  validateJsonLive();

  /* =========================================================
     2. 配色方案与 WCAG 对比度
     ========================================================= */
  var PAL = {
    base: '#4fd8ff', mode: 'analogous', hexes: [], locks: [false, false, false, false, false]
  };
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-f]{6}$/i.test(h)) return { r: 79, g: 216, b: 255 };
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function rgbToHex(r, g, b) {
    function p(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
    return '#' + p(r) + p(g) + p(b);
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2, d = max - min;
    if (d) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }
  function relLum(hex) {
    var c = hexToRgb(hex);
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  }
  function contrast(a, b) {
    var l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function generatePalette(keepBase) {
    var base = keepBase ? PAL.base : hslToHex(Math.random() * 360, 68 + Math.random() * 20, 52 + Math.random() * 18);
    PAL.base = base;
    var hsl = rgbToHsl(hexToRgb(base).r, hexToRgb(base).g, hexToRgb(base).b);
    var next = [];
    for (var i = 0; i < 5; i++) {
      var hex;
      if (PAL.mode === 'analogous') hex = hslToHex(hsl.h + (i - 2) * 26, hsl.s, Math.max(26, Math.min(80, hsl.l + (i - 2) * 8)));
      else if (PAL.mode === 'complementary') hex = hslToHex(hsl.h + [0, 18, 180, 165, 200][i], Math.max(35, hsl.s - i * 6), [hsl.l, 42, 52, 68, 32][i]);
      else if (PAL.mode === 'triadic') hex = hslToHex(hsl.h + [0, 0, 120, 120, 240][i], hsl.s, [hsl.l, 38, 55, 68, 48][i]);
      else hex = hslToHex(hsl.h, hsl.s, [26, 40, 54, 68, 82][i]);
      if (i === 0) hex = base;
      next.push(hex);
    }
    PAL.hexes = next.map(function (hex, idx) { return PAL.locks[idx] && PAL.hexes[idx] ? PAL.hexes[idx] : hex; });
    renderPalette();
  }
  function renderPalette() {
    var wrap = $('#tlSwatches');
    if (!wrap) return;
    var modeSel = $('#tlPalMode');
    if (modeSel && modeSel.value !== PAL.mode) modeSel.value = PAL.mode;
    var baseColor = $('#tlPalBase');
    if (baseColor) baseColor.value = PAL.base;
    var baseHex = $('#tlPalBaseHex');
    if (baseHex) baseHex.textContent = PAL.base.toUpperCase();
    wrap.innerHTML = PAL.hexes.map(function (hex, i) {
      var cw = contrast(hex, '#ffffff'), cb = contrast(hex, '#000000');
      var lock = !!PAL.locks[i];
      return '<li class="tl-swatch" style="--sw:' + hex + ';--sw-text:' + (cb >= cw ? '#000000' : '#ffffff') + '">' +
        '<button type="button" class="tl-swatch-main" data-tl-pal-copy="' + hex + '">' +
          '<span class="tl-swatch-hex">' + hex.toUpperCase() + '</span>' +
          '<span class="tl-swatch-rgb">点击复制 HEX</span>' +
        '</button>' +
        '<div class="tl-swatch-meta">' +
          '<span title="白色文字在此底色上的对比度">白字 ' + cw.toFixed(1) + (cw >= 4.5 ? ' AA' : cw >= 3 ? ' 大字' : ' 低') + '</span>' +
          '<span title="深色文字在此底色上的对比度">深字 ' + cb.toFixed(1) + (cb >= 4.5 ? ' AA' : cb >= 3 ? ' 大字' : ' 低') + '</span>' +
        '</div>' +
        '<button type="button" class="tl-swatch-lock" data-tl-pal-lock="' + i + '" aria-pressed="' + (lock ? 'true' : 'false') + '">' + (lock ? '已锁定' : '锁定') + '<span class="sr-only">第 ' + (i + 1) + ' 个颜色</span></button>' +
      '</li>';
    }).join('');
  }
  var palModeEl = $('#tlPalMode');
  if (palModeEl) palModeEl.addEventListener('change', function () { PAL.mode = palModeEl.value; generatePalette(true); markUsed('palette', ''); });
  var palBaseEl = $('#tlPalBase');
  if (palBaseEl) palBaseEl.addEventListener('input', function () { PAL.base = palBaseEl.value; generatePalette(true); markUsed('palette', ''); });
  bindJsonBtn('tlPalRandom', function () { generatePalette(true); markUsed('palette', '已换一组和谐配色（锁定的色块保持不变）'); });
  bindJsonBtn('tlPalCss', function () {
    var css = ':root {\n' + PAL.hexes.map(function (h, i) { return '  --color-' + (i + 1) + ': ' + h + ';'; }).join('\n') + '\n}';
    copyText(css).then(function (ok) { if (ok) markUsed('palette', '配色 CSS 变量已复制'); });
  });
  if ($('#tlSwatches')) {
    $('#tlSwatches').addEventListener('click', function (e) {
      var lb = e.target && e.target.closest ? e.target.closest('[data-tl-pal-lock]') : null;
      if (lb) {
        var li = Number(lb.getAttribute('data-tl-pal-lock'));
        PAL.locks[li] = !PAL.locks[li];
        renderPalette();
        return;
      }
      var cb = e.target && e.target.closest ? e.target.closest('[data-tl-pal-copy]') : null;
      if (cb) {
        var hex = cb.getAttribute('data-tl-pal-copy');
        copyText(hex).then(function (ok) {
          setStatus('tlPalStatus', ok ? '已复制色值 ' + hex.toUpperCase() : '复制失败，请手动记录 ' + hex.toUpperCase(), !ok);
          if (ok) markUsed('palette', '');
        });
      }
    });
  }
  generatePalette(false);

  /* =========================================================
     3. 正则表达式实时测试
     ========================================================= */
  var RE_PRESETS = {
    phone: { pat: '1[3-9]\\d{9}', text: '联系电话：13812345678，备用座机 010-12345678，无效号码 12345678901。' },
    email: { pat: '[\\w.+-]+@[\\w-]+\\.[\\w.]+', text: '联系我们：hello@linkseep.team 或 support@example.com。' },
    date: { pat: '\\d{4}-\\d{2}-\\d{2}', text: '项目立项 2026-01-15，上线日期 2026-12-30。' }
  };
  function runRegex() {
    var patEl = $('#tlRePat'), textEl = $('#tlReText'), hl = $('#tlReHighlight'), list = $('#tlReMatches');
    if (!patEl || !textEl) return;
    var pat = patEl.value;
    var flags = '';
    if ($('#tlReG').checked) flags += 'g';
    if ($('#tlReI').checked) flags += 'i';
    if ($('#tlReM').checked) flags += 'm';
    var text = textEl.value || '';
    if (!pat) {
      setStatus('tlReStatus', '请输入正则表达式。', false);
      if (hl) hl.textContent = text;
      if (list) list.innerHTML = '';
      return;
    }
    var re, reAll;
    try {
      re = new RegExp(pat, flags);
      reAll = new RegExp(pat, flags.indexOf('g') < 0 ? flags + 'g' : flags);
    } catch (e) {
      setStatus('tlReStatus', '✕ 正则语法错误：' + (e && e.message || ''), true);
      if (hl) hl.textContent = text;
      if (list) list.innerHTML = '';
      return;
    }
    var matches = [], m, guard = 0;
    while ((m = reAll.exec(text)) !== null && guard < 500) {
      guard++;
      matches.push({ text: m[0], index: m.index, groups: m.slice(1) });
      if (m[0].length === 0) reAll.lastIndex += 1;
    }
    /* 单条高亮（非 g 时仅高亮首个匹配） */
    var parts = [], last = 0;
    var useList = flags.indexOf('g') >= 0 ? matches : matches.slice(0, 1);
    useList.forEach(function (mm) {
      parts.push(esc(text.slice(last, mm.index)));
      parts.push('<mark>' + (esc(mm.text) || '<span class="tl-empty-hit">∅</span>') + '</mark>');
      last = mm.index + mm.text.length;
    });
    parts.push(esc(text.slice(last)));
    if (hl) hl.innerHTML = parts.join('');
    if (list) {
      list.innerHTML = matches.map(function (mm, i) {
        return '<li><b>#' + (i + 1) + '</b> <code>' + (esc(mm.text) || '空字符串') + '</code>' +
          '<span>位置 ' + mm.index + '</span>' +
          (mm.groups.length ? '<em>分组：' + mm.groups.map(function (g) { return esc(g == null ? 'undefined' : g); }).join(' | ') + '</em>' : '') + '</li>';
      }).join('');
    }
    setStatus('tlReStatus', '✓ 共匹配 ' + matches.length + ' 处' + (flags.indexOf('g') >= 0 ? '' : '（未勾选 g，仅高亮第 1 处，列表列出全部）'), false);
    state.draft.rePat = pat; state.draft.reText = text; saveState();
  }
  if ($('#tlRePat')) {
    $('#tlRePat').value = state.draft.rePat || '\\d+';
    $('#tlReText').value = state.draft.reText || '订单号 A1024 共 3 件，金额 299 元；日期 2026-12-30。';
    ['tlRePat', 'tlReText', 'tlReG', 'tlReI', 'tlReM'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', runRegex);
      if (el && el.type === 'checkbox') el.addEventListener('change', runRegex);
    });
    $$('[data-tl-re-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = RE_PRESETS[b.getAttribute('data-tl-re-preset')];
        if (!p) return;
        $('#tlRePat').value = p.pat;
        $('#tlReText').value = p.text;
        $('#tlReG').checked = true;
        runRegex();
        markUsed('regex', '已载入正则模板并测试完成');
      });
    });
    bindJsonBtn('tlReCopy', function () {
      copyText($('#tlRePat').value).then(function (ok) { if (ok) markUsed('regex', '正则表达式已复制'); });
    });
    runRegex();
  }

  /* =========================================================
     4. 番茄专注钟 + Web Audio 雨声白噪
     ========================================================= */
  var F = { seconds: 25 * 60, remain: 25 * 60, running: false, mode: 'focus', endAt: 0, timer: null, audio: null, noiseGain: null };
  function fmtClock(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }
  function paintFocus() {
    var clock = $('#tlFocusClock');
    if (clock) clock.textContent = fmtClock(F.remain);
    var label = $('#tlFocusModeLabel');
    if (label) label.textContent = F.running ? (F.mode === 'rest' ? '休息中 · 起身活动一下' : '专注进行中 · 保持心流') : (F.remain < F.seconds && F.remain > 0 ? '已暂停 · 随时继续' : '准备开始专注');
    var tog = $('#tlFocusToggle');
    if (tog) tog.textContent = F.running ? '暂停计时' : (F.remain < F.seconds && F.remain > 0 ? '继续专注' : '开始专注');
    $$('[data-tl-focus-min]').forEach(function (b) {
      var on = Number(b.getAttribute('data-tl-focus-min')) * 60 === F.seconds && !F.running && F.remain === F.seconds;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var st = $('#tlFocusStats');
    if (st) st.innerHTML = '累计已完成专注 <b id="tlFocusDoneN">' + state.focusSessions + '</b> 次 · 今日 <b>' + (state.focusDays[dayKey()] || 0) + '</b> 次';
    document.title = (F.running ? fmtClock(F.remain) + ' · ' : '') + '在线工具箱 · LinkSeep Team';
  }
  function tickFocus() {
    if (!F.running) return;
    F.remain = Math.max(0, Math.round((F.endAt - Date.now()) / 1000));
    if (F.remain <= 0) {
      completeFocus();
      return;
    }
    paintFocus();
  }
  function completeFocus() {
    F.running = false;
    if (F.timer) { clearInterval(F.timer); F.timer = null; }
    if (F.mode === 'focus') {
      state.focusSessions += 1;
      var dk = dayKey();
      state.focusDays[dk] = (state.focusDays[dk] || 0) + 1;
      saveState();
      if (window.LSActivity && LSActivity.log) LSActivity.log('focus', 'pomodoro');
      setStatus('tlFocusMsg', '太棒了！完成了一次 ' + Math.round(F.seconds / 60) + ' 分钟的深度专注，休息 5 分钟再继续吧。', false);
      markUsed('focus', '专注完成！已计入「深度专注时刻」成就');
      beepDone();
    } else {
      setStatus('tlFocusMsg', '休息结束，准备进入下一段专注。', false);
      F.mode = 'focus';
    }
    F.remain = 0;
    paintFocus();
  }
  function beepDone() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 1.2);
      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 1500);
    } catch (e) {}
  }
  function startFocus(customSeconds) {
    var sec = Number(customSeconds);
    if (!sec || isNaN(sec) || sec <= 0) {
      if (F.remain <= 0) F.remain = F.seconds;
      sec = F.remain;
    }
    F.remain = sec;
    F.endAt = Date.now() + sec * 1000;
    F.running = true;
    if (F.timer) clearInterval(F.timer);
    F.timer = setInterval(tickFocus, 250);
    paintFocus();
    markUsed('focus', '');
  }
  function resetFocus(seconds) {
    F.running = false;
    if (F.timer) { clearInterval(F.timer); F.timer = null; }
    if (seconds) { F.seconds = seconds; F.mode = 'focus'; }
    F.remain = F.seconds;
    paintFocus();
  }
  function stopNoise() {
    if (F.audio) { try { F.audio.close(); } catch (e) {} }
    F.audio = null; F.noiseGain = null;
    var nb = $('#tlFocusNoise');
    if (nb) { nb.setAttribute('aria-pressed', 'false'); nb.textContent = '播放雨声白噪'; }
  }
  function toggleNoise() {
    if (F.audio) { stopNoise(); return; }
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { setStatus('tlFocusMsg', '当前浏览器不支持 Web Audio 白噪音。', true); return; }
      var ctx = new Ctx();
      var len = ctx.sampleRate * 3;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
      var gain = ctx.createGain(); gain.gain.value = 0.35;
      src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
      src.start();
      F.audio = ctx; F.noiseGain = gain;
      var nb = $('#tlFocusNoise');
      if (nb) { nb.setAttribute('aria-pressed', 'true'); nb.textContent = '关闭雨声白噪'; }
    } catch (e) { setStatus('tlFocusMsg', '白噪音启动失败：' + (e && e.message || ''), true); }
  }
  $$('[data-tl-focus-min]').forEach(function (b) {
    b.addEventListener('click', function () { resetFocus(Number(b.getAttribute('data-tl-focus-min')) * 60); markUsed('focus', ''); });
  });
  bindJsonBtn('tlFocusToggle', function () { if (F.running) resetFocus(); else startFocus(); });
  bindJsonBtn('tlFocusReset', function () { resetFocus(F.seconds); setStatus('tlFocusMsg', '计时器已重置。', false); });
  bindJsonBtn('tlFocusApplyCustom', function () {
    var v = Number($('#tlFocusCustom') && $('#tlFocusCustom').value);
    if (!v || v < 1 || v > 120) { setStatus('tlFocusMsg', '请输入 1–120 之间的分钟数。', true); return; }
    resetFocus(Math.round(v) * 60);
    setStatus('tlFocusMsg', '已设置为 ' + Math.round(v) + ' 分钟，点击「开始专注」启动。', false);
    markUsed('focus', '');
  });
  bindJsonBtn('tlFocusNoise', toggleNoise);
  window.addEventListener('pagehide', function () { if (F.timer) clearInterval(F.timer); stopNoise(); });
  paintFocus();

  /* =========================================================
     5. CSS 渐变与阴影生成器
     ========================================================= */
  function updateCss() {
    var typeEl = $('#tlCssType'), angleEl = $('#tlCssAngle'), blurEl = $('#tlCssBlur'), yEl = $('#tlCssY');
    if (!typeEl) return null;
    var type = typeEl.value;
    var angle = Number(angleEl.value), blur = Number(blurEl.value), y = Number(yEl.value);
    var ca = $('#tlCssColorA').value, cb = $('#tlCssColorB').value;
    var rule, style;
    if (type === 'linear') {
      rule = 'background: linear-gradient(' + angle + 'deg, ' + ca + ' 0%, ' + cb + ' 100%);';
      style = { background: 'linear-gradient(' + angle + 'deg, ' + ca + ' 0%, ' + cb + ' 100%)', boxShadow: 'none' };
    } else if (type === 'radial') {
      rule = 'background: radial-gradient(circle at 30% 30%, ' + ca + ' 0%, ' + cb + ' 100%);';
      style = { background: 'radial-gradient(circle at 30% 30%, ' + ca + ' 0%, ' + cb + ' 100%)', boxShadow: 'none' };
    } else {
      var op = (0.25 + blur / 150).toFixed(2);
      rule = 'box-shadow: 0 ' + y + 'px ' + blur + 'px rgba(0, 0, 0, ' + op + ');\nbackground: ' + ca + ';';
      style = { background: ca, boxShadow: '0 ' + y + 'px ' + blur + 'px rgba(0,0,0,' + op + ')' };
    }
    var card = $('#tlCssPreview');
    if (card) {
      card.style.background = style.background;
      card.style.boxShadow = style.boxShadow;
      card.style.borderRadius = type === 'shadow' ? '22px' : '18px';
    }
    var codeEl = $('#tlCssCode');
    if (codeEl) codeEl.value = rule;
    var label = $('#tlCssRangeVal');
    if (label) label.textContent = type === 'shadow' ? ('偏移 Y ' + y + 'px · 模糊 ' + blur + 'px') : ('渐变角度 ' + angle + '°');
    return rule;
  }
  ['tlCssType', 'tlCssAngle', 'tlCssBlur', 'tlCssY', 'tlCssColorA', 'tlCssColorB'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.addEventListener('input', updateCss); el.addEventListener('change', updateCss); }
  });
  bindJsonBtn('tlCssCopy', function () {
    var rule = updateCss();
    if (rule) copyText(rule).then(function (ok) { if (ok) markUsed('css', 'CSS 代码已复制，可直接粘贴到样式表'); });
  });
  bindJsonBtn('tlCssRandom', function () {
    var c1 = hslToHex(Math.random() * 360, 78, 60), c2 = hslToHex(Math.random() * 360, 78, 55);
    $('#tlCssColorA').value = c1; $('#tlCssColorB').value = c2;
    $('#tlCssAngle').value = Math.floor(Math.random() * 36) * 10;
    updateCss();
    markUsed('css', '已随机生成一组渐变配色');
  });
  updateCss();

  /* =========================================================
     6. Markdown 安全预览与导出
     ========================================================= */
  function mdInline(s) {
    var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (m, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, function (whole, text, url) {
      if (!/^https?:\/\//i.test(url)) return text;
      return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
    });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    s = s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return codes[Number(i)] || ''; });
    return s;
  }
  function mdToHtml(src) {
    src = String(src || '').replace(/\r\n?/g, '\n');
    var lines = src.split('\n'), out = [], i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*```/.test(line)) {
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if (!line.trim()) { i++; continue; }
      var hm = line.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        var lv = hm[1].length;
        out.push('<h' + lv + '>' + mdInline(esc(hm[2])) + '</h' + lv + '>');
        i++; continue;
      }
      if (/^\s*---+\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(mdInline(esc(lines[i].replace(/^\s*>\s?/, '')))); i++; }
        out.push('<blockquote>' + q.join('<br>') + '</blockquote>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push('<li>' + mdInline(esc(lines[i].replace(/^\s*[-*]\s+/, ''))) + '</li>'); i++; }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }
      var pbuf = [];
      while (i < lines.length && lines[i].trim() && !/^(\s*#{1,4}\s|\s*```|\s*[-*]\s|\s*>|\s*---+\s*$)/.test(lines[i])) {
        pbuf.push(mdInline(esc(lines[i].trim())));
        i++;
      }
      if (pbuf.length) out.push('<p>' + pbuf.join('<br>') + '</p>');
      else i++;
    }
    return out.join('\n');
  }
  var mdIn = $('#tlMdIn');
  var DEFAULT_MD = '# 我的项目周报\n\n这是一段 **加粗重点** 和 *斜体说明*，以及 `inline code`。\n\n## 本周完成\n\n- 完成作品文件上传功能\n- 上线在线工具箱\n\n> 保持简洁，专注用户体验。\n\n[访问 LinkSeep](https://linkseep-cloud.onrender.com)\n\n```js\nconsole.log("Hello LinkSeep");\n```\n';
  function renderMd() {
    var prev = $('#tlMdPreview');
    if (prev) prev.innerHTML = mdToHtml(mdIn.value);
    state.draft.md = mdIn.value; saveState();
  }
  if (mdIn) {
    mdIn.value = typeof state.draft.md === 'string' && state.draft.md ? state.draft.md : DEFAULT_MD;
    mdIn.addEventListener('input', renderMd);
    bindJsonBtn('tlMdSample', function () { mdIn.value = DEFAULT_MD; renderMd(); markUsed('md', '已恢复示例文档'); });
    bindJsonBtn('tlMdCopyHtml', function () {
      copyText(mdToHtml(mdIn.value)).then(function (ok) { if (ok) markUsed('md', '渲染后的 HTML 已复制'); });
    });
    bindJsonBtn('tlMdDownload', function () {
      if (downloadFile('notes-' + dayKey() + '.md', mdIn.value, 'text/markdown;charset=utf-8')) markUsed('md', '已开始下载 Markdown 文件');
    });
    renderMd();
  }

  /* ---------- 页签绑定与快捷键 ---------- */
  $$('[data-tl-tab]', rootEl).forEach(function (b) {
    b.addEventListener('click', function () {
      selectTool(b.getAttribute('data-tl-tab'), true);
      var panel = $('[data-tl-panel="' + activeTool + '"]', rootEl);
      if (panel) {
        try { panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
      }
    });
  });
  document.addEventListener('keydown', function (e) {
    if (activeTool !== 'palette') return;
    if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || (e.target && e.target.isContentEditable)) return;
    e.preventDefault();
    generatePalette(true);
    markUsed('palette', '');
  });
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (TOOL_IDS.indexOf(h) >= 0) selectTool(h, false);
  });

  var initHash = (location.hash || '').replace('#', '');
  selectTool(TOOL_IDS.indexOf(initHash) >= 0 ? initHash : 'json', false);

  window.LSTools = {
    STORE_KEY: STORE_KEY,
    tools: TOOL_IDS.slice(),
    select: function (id) { selectTool(id, true); },
    active: function () { return activeTool; },
    focus: {
      start: startFocus,
      stop: function () { if (F.timer) clearInterval(F.timer); F.timer = null; F.running = false; paintFocus(); },
      state: function () { return { running: F.running, remain: F.remain, sessions: state.focusSessions }; }
    },
    markdown: mdToHtml,
    contrast: contrast,
    state: function () { return loadState(); }
  };
})();
