/* =========================================================
   LinkSeep Team · 代码闯关 quest.js
   ---------------------------------------------------------
   · 关卡列表（按章节筛选）+ 右侧答题区
   · 用户代码只在 sandbox iframe（禁外网 CSP）里执行，测试结果用 postMessage 回传
   · 进度保存：linkseep.quest.v1 = { done:{ [id]:{at} }, xp, codes:{ [id]: 草稿 }, last }
   ========================================================= */
(function () {
  'use strict';
  var DATA = window.LS_QUEST;
  var root = document.getElementById('qsApp');
  if (!DATA || !root) return;

  var KEY = 'linkseep.quest.v1';
  var XP_PER_LEVEL = 20;
  var DIFF_LABEL = { 1: '入门', 2: '基础', 3: '进阶', 4: '挑战' };
  var levels = DATA.levels || [];
  var chapters = DATA.chapters || [];
  var byId = {};
  levels.forEach(function (l) { byId[l.id] = l; });
  var chapterOf = {};
  chapters.forEach(function (c) { chapterOf[c.id] = c; });

  function $(id) { return document.getElementById(id); }
  function toast(t) { if (window.LSToast) window.LSToast(t); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- 存储 ---------- */
  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s || typeof s !== 'object') return { done: {}, xp: 0, codes: {}, last: '' };
      return {
        done: s.done && typeof s.done === 'object' ? s.done : {},
        xp: Number(s.xp) || 0,
        codes: s.codes && typeof s.codes === 'object' ? s.codes : {},
        last: typeof s.last === 'string' ? s.last : ''
      };
    } catch (e) { return { done: {}, xp: 0, codes: {}, last: '' }; }
  }
  var state = read();
  var filter = 'all';
  var curId = '';
  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, done: state.done, xp: state.xp, codes: state.codes, last: state.last, updatedAt: today() }));
    } catch (e) {}
  }
  function doneCount() {
    return levels.filter(function (l) { return !!state.done[l.id]; }).length;
  }

  /* ---------- 元素 ---------- */
  var el = {
    list: $('qsList'), chips: $('qsChips'), code: $('qsCode'), frame: $('qsFrame'),
    done: $('qsDone'), xp: $('qsXp'), rate: $('qsRate'), fill: $('qsFill'),
    kicker: $('qsKicker'), title: $('qsTitle'), diff: $('qsDiff'), badge: $('qsState'),
    brief: $('qsBrief'), task: $('qsTask'), examples: $('qsExamples'),
    hint: $('qsHint'), hintBox: $('qsHintBox'),
    run: $('qsRun'), next: $('qsNext'), prev: $('qsPrev'), sol: $('qsShowSolution'), reset: $('qsResetCode'), copy: $('qsCopyLink'),
    runState: $('qsRunState'), result: $('qsResult'), resultTitle: $('qsResultTitle'), resultMeta: $('qsResultMeta'), cases: $('qsCases'),
    explain: $('qsExplain'), explainText: $('qsExplainText'), solution: $('qsSolution')
  };
  if (!el.list || !el.code || !el.frame) return;

  function argText(args) {
    return (args || []).map(function (a) { return JSON.stringify(a); }).join(', ');
  }
  function callText(level, t) { return level.fn + '(' + argText(t.args) + ')'; }

  /* ---------- 首页统计 ---------- */
  function paintStats() {
    var d = doneCount(), total = levels.length;
    if (el.done) el.done.textContent = String(d);
    if (el.xp) el.xp.textContent = String(state.xp || d * XP_PER_LEVEL);
    if (el.rate) el.rate.textContent = (total ? Math.round(d / total * 100) : 0) + '%';
    if (el.fill) el.fill.style.width = (total ? Math.round(d / total * 100) : 0) + '%';
    var bar = $('qsBar');
    if (bar) { bar.setAttribute('aria-valuenow', String(d)); bar.setAttribute('aria-valuetext', '已通关 ' + d + ' / ' + total); }
  }

  /* ---------- 关卡列表 ---------- */
  function renderChips() {
    if (!el.chips) return;
    var html = '<button type="button" class="q-chip' + (filter === 'all' ? ' is-active' : '') + '" data-qs-filter="all" aria-pressed="' + (filter === 'all') + '">全部 <span>' + levels.length + '</span></button>';
    chapters.forEach(function (c) {
      var n = levels.filter(function (l) { return l.ch === c.id; }).length;
      html += '<button type="button" class="q-chip' + (filter === c.id ? ' is-active' : '') + '" data-qs-filter="' + c.id + '" aria-pressed="' + (filter === c.id) + '">' + esc(c.short) + ' <span>' + n + '</span></button>';
    });
    el.chips.innerHTML = html;
  }
  function renderList() {
    var html = '';
    chapters.forEach(function (c) {
      if (filter !== 'all' && filter !== c.id) return;
      var items = levels.filter(function (l) { return l.ch === c.id; });
      if (!items.length) return;
      html += '<section class="q-ch" aria-label="' + esc(c.name) + '">' +
        '<h3 class="q-ch-title"><span class="q-ch-dot" style="--qc:' + c.accent + '" aria-hidden="true"></span>' + esc(c.name) + '<em>' + esc(c.tag) + '</em></h3>' +
        '<ol class="q-items">' +
        items.map(function (l, i) {
          var idx = levels.indexOf(l) + 1;
          var done = !!state.done[l.id];
          var cur = l.id === curId;
          return '<li><a class="q-item' + (cur ? ' is-cur' : '') + (done ? ' is-done' : '') + '" href="#' + l.id + '" data-qs-level="' + l.id + '"' + (cur ? ' aria-current="true"' : '') + '>' +
            '<span class="q-item-num" aria-hidden="true">' + String(idx).padStart(2, '0') + '</span>' +
            '<span class="q-item-name">' + esc(l.title) + '</span>' +
            '<span class="q-item-mark" aria-hidden="true">' + (done ? '✓' : '·') + '</span>' +
            '<span class="sr-only">' + (done ? '已通关' : '未通关') + '，' + DIFF_LABEL[l.diff] + '</span>' +
          '</a></li>';
        }).join('') +
        '</ol></section>';
    });
    el.list.innerHTML = html || '<p class="q-empty">这个章节暂时没有关卡。</p>';
  }

  /* ---------- 地址栏深链：#q05 直达第 5 关 ---------- */
  function hashLevel() {
    var h = String(location.hash || '').replace(/^#/, '');
    if (!h) return '';
    try { h = decodeURIComponent(h); } catch (e) {}
    if (h.indexOf('level=') === 0) h = h.slice(6);
    return byId[h] ? h : '';
  }
  function setHash(id) {
    var want = '#' + id;
    if (location.hash === want) return;
    try { history.replaceState(null, '', want); }
    catch (e) { location.hash = id; }
  }
  function levelLink(id) {
    return location.href.split('#')[0] + '#' + id;
  }
  function copyLink() {
    var level = byId[curId];
    if (!level) return;
    var url = levelLink(curId);
    var idx = levels.indexOf(level) + 1;
    function done() { toast('已复制第 ' + String(idx).padStart(2, '0') + ' 关「' + level.title + '」的链接'); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        if (ok) done(); else toast('复制失败，请手动复制地址栏链接：' + url);
      } catch (e2) { toast('复制失败，请手动复制地址栏链接：' + url); }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(done, fallback);
    } else fallback();
  }

  /* ---------- 打开关卡 ---------- */
  function openLevel(id, opts) {
    var level = byId[id];
    if (!level) return;
    opts = opts || {};
    curId = id;
    state.last = id;
    write();
    var ch = chapterOf[level.ch] || { name: '', tag: '' };
    var idx = levels.indexOf(level) + 1;
    if (el.kicker) el.kicker.textContent = '第 ' + String(idx).padStart(2, '0') + ' 关 · ' + ch.name;
    if (el.title) el.title.textContent = level.title;
    if (el.diff) el.diff.textContent = DIFF_LABEL[level.diff] || '入门';
    if (el.badge) {
      var done = !!state.done[level.id];
      el.badge.textContent = done ? '已通关 ✓' : '未通关';
      el.badge.className = 'q-state' + (done ? ' is-done' : '');
    }
    if (el.brief) el.brief.textContent = level.brief;
    if (el.task) el.task.textContent = level.task;
    if (el.examples) {
      el.examples.innerHTML = '<span class="q-examples-label">示例</span>' +
        level.tests.slice(0, 3).map(function (t) {
          return '<code>' + esc(callText(level, t)) + ' → ' + esc(JSON.stringify(t.expect)) + '</code>';
        }).join('');
    }
    if (el.hint) el.hint.textContent = level.hint || '';
    if (el.hintBox) el.hintBox.open = false;
    if (el.explain) el.explain.hidden = true;
    if (el.solution) el.solution.textContent = level.solution || '';

    el.code.value = (state.codes && typeof state.codes[id] === 'string' && state.codes[id] !== '') ? state.codes[id] : level.starter;
    if (window.LSEditor) { try { window.LSEditor.refresh(el.code); } catch (e) {} }

    resetRunUI();
    if (el.next) {
      var next = levels[idx];
      el.next.hidden = !next;
      if (next) el.next.setAttribute('data-next-id', next.id);
    }
    if (el.prev) {
      var prev = levels[idx - 2];
      el.prev.disabled = !prev;
      el.prev.setAttribute('data-prev-id', prev ? prev.id : '');
    }
    if (el.sol) el.sol.disabled = false;
    if (opts.hash !== false) setHash(id);
    renderList();
    if (opts.focus) { try { el.code.focus({ preventScroll: true }); } catch (e2) {} }
  }

  function resetRunUI() {
    if (el.result) el.result.hidden = true;
    if (el.cases) el.cases.innerHTML = '';
    if (el.resultTitle) el.resultTitle.textContent = '';
    if (el.resultMeta) el.resultMeta.textContent = '';
    if (el.runState) { el.runState.textContent = ''; el.runState.className = 'q-runstate'; }
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }

  /* ---------- 测试沙箱 ---------- */
  var pendingTimer = null;
  var runSeq = 0;

  function buildDoc(level, userCode) {
    var safe = String(userCode || '').replace(/<\/script/gi, '<\\/script');
    var tests = JSON.stringify(level.tests);
    var fn = level.fn;
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'">' +
      '</head><body><script>' +
      'window.__lsq=function(m){try{parent.postMessage(m,"*")}catch(e){}};' +
      'window.onerror=function(m,s,l){window.__lsq({source:"ls-quest",type:"error",text:String(m),line:l||0});return false;};' +
      'window.addEventListener("unhandledrejection",function(e){window.__lsq({source:"ls-quest",type:"error",text:String((e.reason&&e.reason.message)||e.reason||"异步错误")});});' +
      '<\/script><script>' +
      '(function(){' +
      'function send(m){m.source="ls-quest";window.__lsq(m);}' +
      'function fmt(x){try{if(x===undefined)return "undefined";if(typeof x==="number"&&!isFinite(x))return String(x);if(typeof x==="string")return JSON.stringify(x);if(typeof x==="function")return "[函数]";return JSON.stringify(x)}catch(e){return String(x)}}' +
      'function eq(a,b){if(a===b)return true;if(typeof a==="number"&&typeof b==="number"&&isNaN(a)&&isNaN(b))return true;if(a===null||b===null||typeof a!=="object"||typeof b!=="object")return false;if(Array.isArray(a)!==Array.isArray(b))return false;var ka=Object.keys(a),kb=Object.keys(b);if(ka.length!==kb.length)return false;for(var i=0;i<ka.length;i++){var k=ka[i];if(!Object.prototype.hasOwnProperty.call(b,k)||!eq(a[k],b[k]))return false;}return true;}' +
      '\n' + safe + '\n' +
      'var __tests=' + tests + ';' +
      'var __fn=(typeof ' + fn + '==="function")?' + fn + ':null;' +
      'if(!__fn){send({type:"result",missing:' + JSON.stringify(fn) + ',results:[],passed:0,total:__tests.length});return;}' +
      'var __out=[],__pass=0;' +
      'for(var i=0;i<__tests.length;i++){(function(t){try{var got=__fn.apply(null,t.args);var ok=eq(got,t.expect);if(ok)__pass++;__out.push({ok:ok,got:fmt(got),expect:fmt(t.expect)});}catch(e){__out.push({ok:false,err:String((e&&e.message)||e),expect:fmt(t.expect)});}})(__tests[i]);}' +
      'send({type:"result",results:__out,passed:__pass,total:__tests.length});' +
      '})();' +
      '<\/script></body></html>';
  }

  function setRunState(text, kind) {
    if (!el.runState) return;
    el.runState.textContent = text;
    el.runState.className = 'q-runstate' + (kind ? ' is-' + kind : '');
  }

  function run() {
    var level = byId[curId];
    if (!level) return;
    var code = el.code.value;
    if (!code.trim()) { setRunState('先写一点代码再运行', 'warn'); toast('代码还是空的，先写几行再运行'); return; }
    if (window.LSActivity) window.LSActivity.log('code');
    clearTimeout(pendingTimer);
    runSeq += 1;
    if (el.result) el.result.hidden = true;
    setRunState('运行测试中…', '');
    try {
      el.frame.srcdoc = buildDoc(level, code) + '<!--q' + runSeq + '_' + Date.now() + '-->';
    } catch (e) {
      setRunState('运行失败：' + e.message, 'err');
      return;
    }
    pendingTimer = setTimeout(function () {
      pendingTimer = null;
      setRunState('没有收到运行结果，检查是否有死循环或语法错误', 'err');
    }, 2000);
  }

  function showError(text, line) {
    if (el.result) el.result.hidden = false;
    if (el.resultTitle) el.resultTitle.textContent = '代码有报错';
    if (el.resultMeta) el.resultMeta.textContent = '';
    if (el.cases) el.cases.innerHTML = '<li class="q-case is-fail"><span class="q-case-mark" aria-hidden="true">✕</span><span class="q-case-body"><b>运行出错</b><code>' + esc(String(text)) + (line ? '（第 ' + line + ' 行）' : '') + '</code></span></li>';
    setRunState('代码有报错，先修好再运行', 'err');
  }

  function renderResult(level, d) {
    if (el.result) el.result.hidden = false;
    if (d.missing) {
      if (el.resultTitle) el.resultTitle.textContent = '没有找到函数 ' + d.missing;
      if (el.resultMeta) el.resultMeta.textContent = '';
      if (el.cases) el.cases.innerHTML = '<li class="q-case is-fail"><span class="q-case-mark" aria-hidden="true">✕</span><span class="q-case-body"><b>函数名不一致</b><code>请定义 function ' + esc(d.missing) + '(...) { ... }，不要改动题目要求的函数名</code></span></li>';
      setRunState('没有找到函数 ' + d.missing, 'err');
      return;
    }
    var results = d.results || [];
    var total = d.total || results.length;
    var passed = d.passed || 0;
    var allOk = total > 0 && passed === total;

    if (el.resultTitle) el.resultTitle.textContent = allOk ? '全部通过，通关成功！' : '还有 ' + (total - passed) + ' 组测试没通过';
    if (el.resultMeta) el.resultMeta.textContent = '通过 ' + passed + ' / ' + total + (allOk ? ' · +' + XP_PER_LEVEL + ' XP' : '');
    if (el.cases) {
      el.cases.innerHTML = results.map(function (r, i) {
        var call = callText(level, level.tests[i]);
        var body;
        if (r.ok) body = '返回 ' + r.got + '，符合预期';
        else if (r.err) body = '抛出错误：' + r.err + '（期望 ' + r.expect + '）';
        else body = '期望 ' + r.expect + '，实际返回 ' + r.got;
        return '<li class="q-case ' + (r.ok ? 'is-ok' : 'is-fail') + '">' +
          '<span class="q-case-mark" aria-hidden="true">' + (r.ok ? '✓' : '✕') + '</span>' +
          '<span class="q-case-body"><b>第 ' + (i + 1) + ' 组</b><code>' + esc(call) + '</code><span>' + esc(body) + '</span></span>' +
        '</li>';
      }).join('');
    }

    if (!allOk) { setRunState('还有测试没通过，再改改', 'err'); return; }

    /* 通关 */
    var first = !state.done[level.id];
    if (first) {
      state.done[level.id] = { at: today() };
      state.xp = (Number(state.xp) || 0) + XP_PER_LEVEL;
    }
    write();
    paintStats();
    if (el.badge) { el.badge.textContent = '已通关 ✓'; el.badge.className = 'q-state is-done'; }
    if (el.explain) el.explain.hidden = false;
    if (el.sol) el.sol.disabled = false;
    setRunState('通关成功', 'ok');
    renderList();
    if (first) {
      toast('通关「' + level.title + '」+ ' + XP_PER_LEVEL + ' XP');
      if (doneCount() === levels.length) toast('32 关全部通关，厉害！');
    } else {
      toast('这一关已经通过过了，保持手感');
    }
    if (typeof window.LSQuestPass === 'function') { try { window.LSQuestPass(level.id); } catch (e) {} }
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d !== 'object' || d.source !== 'ls-quest') return;
    if (e.source !== el.frame.contentWindow) return;
    clearTimeout(pendingTimer);
    pendingTimer = null;
    var level = byId[curId];
    if (!level) return;
    if (d.type === 'error') showError(d.text || '未知错误', d.line);
    else if (d.type === 'result') renderResult(level, d);
  });

  /* ---------- 交互 ---------- */
  if (el.list) {
    el.list.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('[data-qs-level]') : null;
      if (!a) return;
      /* Ctrl / Cmd / Shift / 中键点击放行，让浏览器在新标签页打开 #qNN */
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openLevel(a.getAttribute('data-qs-level'), { focus: false });
    });
  }
  window.addEventListener('hashchange', function () {
    var id = hashLevel();
    if (id && id !== curId) openLevel(id, { focus: false, hash: false });
  });
  if (el.copy) el.copy.addEventListener('click', copyLink);
  if (el.chips) {
    el.chips.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-qs-filter]') : null;
      if (!b) return;
      filter = b.getAttribute('data-qs-filter') || 'all';
      renderChips();
      renderList();
    });
  }
  if (el.run) el.run.addEventListener('click', run);
  if (el.next) el.next.addEventListener('click', function () {
    var id = el.next.getAttribute('data-next-id');
    if (id) { openLevel(id, { focus: true }); }
  });
  if (el.prev) el.prev.addEventListener('click', function () {
    var id = el.prev.getAttribute('data-prev-id');
    if (id) openLevel(id, { focus: true });
  });
  if (el.sol) el.sol.addEventListener('click', function () {
    var level = byId[curId];
    if (!level) return;
    if (!state.done[level.id] && !window.confirm('查看参考答案会直接显示这一关的解法，确定要看吗？（看了之后还是建议自己再写一遍）')) return;
    if (el.explain) el.explain.hidden = false;
    if (el.explainText) el.explainText.textContent = level.explain || '';
    if (el.solution) el.solution.textContent = level.solution || '';
    setRunState('已显示解题思路与参考代码', 'warn');
  });
  if (el.reset) el.reset.addEventListener('click', function () {
    var level = byId[curId];
    if (!level) return;
    if (el.code.value !== level.starter && !window.confirm('还原成初始代码会清掉你这一关写的内容，继续吗？')) return;
    el.code.value = level.starter;
    state.codes[curId] = '';
    write();
    if (window.LSEditor) { try { window.LSEditor.refresh(el.code); } catch (e) {} }
    resetRunUI();
    toast('已还原初始代码');
  });

  var saveTimer = null;
  el.code.addEventListener('input', function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      state.codes[curId] = el.code.value;
      write();
    }, 250);
  });
  root.addEventListener('code-editor-run', function (e) {
    e.preventDefault();
    run();
  });

  /* ---------- 初始化 ---------- */
  renderChips();
  var startId = hashLevel() || ((state.last && byId[state.last]) ? state.last : '');
  if (!startId) {
    var firstUndone = levels.filter(function (l) { return !state.done[l.id]; })[0];
    startId = firstUndone ? firstUndone.id : levels[0].id;
  }
  paintStats();
  openLevel(startId, { focus: false });

  window.LSQuest = {
    state: function () { return state; },
    open: openLevel,
    run: run,
    link: levelLink,
    doneCount: doneCount,
    total: levels.length
  };
})();
