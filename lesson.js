/* =========================================================
   LinkSeep Team · 课程页脚本（lesson-*.html）
   ---------------------------------------------------------
   · 代码练习：编辑器页签、实时预览、控制台、自动判题
   · 动手清单：勾选进度保存，全部完成即完成本课
   · 随堂测验：单选提交、对错反馈、答对计入 XP
   · 完成反馈：彩带、提示条、课程目录勾选、顶栏学习档案同步
   ========================================================= */
(function () {
  'use strict';

  var P = window.LSProgress;
  var page = document.querySelector('[data-lesson-page]');
  var cfgEl = document.getElementById('lessonConfig');
  if (!P || !page || !cfgEl) return;

  var cfg = null;
  try { cfg = JSON.parse(cfgEl.textContent); } catch (e) { return; }
  var ID = cfg.id;
  var state = P.state;
  var toast = window.LSToast || function () {};
  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- 完成状态与庆祝 ---------- */
  function paintDone() {
    var done = P.isDone(ID);
    var chip = document.getElementById('lessonDoneChip');
    if (chip) {
      chip.textContent = done ? '已完成 ✓' : '未完成';
      chip.classList.toggle('is-done', done);
    }
    $$('[data-rail-lesson]').forEach(function (a) {
      a.classList.toggle('is-done', P.isDone(a.getAttribute('data-rail-lesson')));
    });
  }

  function celebrate() {
    if (reduceMotion) return;
    var box = document.createElement('div');
    box.className = 'confetti';
    box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 20; i++) {
      var s = document.createElement('span');
      s.style.setProperty('--dx', (Math.random() * 460 - 230).toFixed(0) + 'px');
      s.style.setProperty('--dy', (Math.random() * 260 + 60).toFixed(0) + 'px');
      s.style.setProperty('--rot', (Math.random() * 540 - 270).toFixed(0) + 'deg');
      s.style.setProperty('--hue', String(Math.round(175 + Math.random() * 115)));
      s.style.setProperty('--delay', Math.round(Math.random() * 110) + 'ms');
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1700);
  }

  function nextLabel() {
    var next = $('.lesson-pager .pager-next b');
    return next ? next.textContent.trim() : '';
  }

  function completeLesson(msg) {
    var res = P.markDone(ID);
    paintDone();
    if (!res.newly) return;
    celebrate();
    var label = nextLabel();
    toast(msg + (label ? ' · 下一站：' + label : ''));
  }

  /* =========================================================
     一、代码练习：沙箱 + 判题
     ========================================================= */
  var BASE_CSS = "html{-webkit-text-size-adjust:100%}body{margin:0;padding:16px;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;line-height:1.7;color:#101828;background:#fff}button,input{font:inherit}";

  function safeJson(obj) {
    return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
  }

  function harnessScript(p) {
    var checksJson = safeJson(p.checks.map(function (c) { return { label: c.label, code: c.code }; }));
    return '<script>' +
      'window.__lsLogs=[];' +
      'function __lsSend(m){try{parent.postMessage(m,"*")}catch(e){}}' +
      '["log","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){var a=[].slice.call(arguments).map(function(x){try{return x===undefined?"undefined":(typeof x==="object"?JSON.stringify(x):String(x))}catch(e){return String(x)}}).join(" ");__lsLogs.push(k+":"+a);__lsSend({type:"ls-log",level:k,text:a});o.apply(console,arguments)}});' +
      'window.addEventListener("error",function(e){__lsSend({type:"ls-error",text:e.message})});' +
      'window.addEventListener("unhandledrejection",function(e){__lsSend({type:"ls-error",text:String((e.reason&&e.reason.message)||e.reason||"Unhandled rejection")})});' +
      'var __lsChecks=' + checksJson + ';' +
      'window.addEventListener("message",async function(e){var d=e.data||{};if(d.type!=="ls-check")return;var out=[];for(var i=0;i<__lsChecks.length;i++){var c=__lsChecks[i];try{var f=new Function("win","doc","return ("+c.code+")");var ok=await f()(window,document);out.push({ok:!!ok,label:c.label});}catch(err){out.push({ok:false,label:c.label,err:String((err&&err.message)||err)});}}__lsSend({type:"ls-check-result",id:d.id,results:out});});' +
    '<\/script>';
  }

  function mockFetchScript() {
    return '<script>' +
      'window.__lsLastFetch=null;' +
      'window.__lsProjects=[{id:1,title:"潮汐之后",author:"LinkSeep"},{id:2,title:"玻璃植物",author:"LinkSeep"}];' +
      'window.__lsNextId=3;' +
      'window.fetch=function(url,opts){' +
        'var u=String(url), o=opts||{}, m=String(o.method||"GET").toUpperCase();' +
        'window.__lsLastFetch={url:u,opts:o};' +
        'var status=200, data=null;' +
        'if (/^\\/api\\/projects(\\?.*)?$/.test(u) && m==="GET") {' +
          'status=200; data=window.__lsProjects.slice();' +
        '} else if (/^\\/api\\/projects$/.test(u) && m==="POST") {' +
          'var body={}; try{body=JSON.parse(o.body||"{}")}catch(e){}' +
          'if (!body.title || !String(body.title).trim()) { status=400; data={error:"title 必填"}; }' +
          'else { var row={id:window.__lsNextId++, title:String(body.title), author:String(body.author||"匿名")}; window.__lsProjects.push(row); status=201; data=row; }' +
        '} else if (u==="/api/chat" && m==="POST") {' +
          'var q=""; try{q=(JSON.parse(o.body||"{}").question)||""}catch(e){}' +
          'status=200; data={answer:"来自后端的回答："+q};' +
        '} else { status=404; data={error:"接口不存在"}; }' +
        'return Promise.resolve({ok:status>=200&&status<300, status:status, json:function(){return Promise.resolve(data)}, text:function(){return Promise.resolve(JSON.stringify(data))}});' +
      '};' +
    '<\/script>';
  }

  function buildSrcdoc(p, code) {
    var css = code.css || '';
    var html = code.html || '';
    var js = code.js || '';
    var head = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>' + BASE_CSS + css + '<\/style>' +
      '<script>window.__lsCss=' + safeJson(css) + ';<\/script>' +
      harnessScript(p) +
      (p.mockFetch ? mockFetchScript() : '') +
      '</head><body>' + html;
    return head + (js ? '<script>' + js + '<\/script>' : '') + '</body></html>';
  }

  function initCodePractice(p) {
    var root = document.getElementById('lsSandbox');
    var frame = document.getElementById('lsFrame');
    if (!root || !frame) return;
    var tabs = $$('.sb-tab', root);
    var inputs = $$('.sb-code', root);
    var statusEl = document.getElementById('lsStatus');
    var consoleBox = document.getElementById('lsConsole');
    var consoleBody = document.getElementById('lsConsoleBody');
    var checkBtn = document.getElementById('lsCheckBtn');

    var saved = (state.code[ID] && typeof state.code[ID] === 'object') ? state.code[ID] : {};
    var editors = {};
    p.tabs.forEach(function (t) {
      var ta = root.querySelector('[data-editor="' + t + '"]');
      editors[t] = typeof saved[t] === 'string' ? saved[t] : (p.starter[t] || '');
      if (ta) { ta.value = editors[t]; if (window.LSEditor) window.LSEditor.refresh(ta); }
    });

    var checking = false, pending = null, checkSeq = 0, runSeq = 0, runTimer = null, activeTab = p.tabs[0];

    function setStatus(text, kind) {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.className = 'sb-status' + (kind ? ' is-' + kind : '');
    }
    function clearConsole() {
      if (consoleBox) consoleBox.hidden = true;
      if (consoleBody) consoleBody.innerHTML = '';
    }
    function appendConsole(level, text) {
      if (!consoleBox || !consoleBody) return;
      consoleBox.hidden = false;
      var row = document.createElement('div');
      row.className = 'sb-log is-' + (level || 'log');
      row.textContent = (level === 'error' ? '✕ ' : (level === 'warn' ? '! ' : '› ')) + text;
      consoleBody.appendChild(row);
      while (consoleBody.children.length > 40) consoleBody.removeChild(consoleBody.firstChild);
      consoleBody.scrollTop = consoleBody.scrollHeight;
    }

    function persist() {
      P.setCode(ID, { html: editors.html || '', css: editors.css || '', js: editors.js || '' });
    }

    function selectTab(lang, focusTab, focusEditor) {
      activeTab = lang;
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-tab') === lang;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1');
        if (on && focusTab) { try { t.focus(); } catch (e) {} }
      });
      inputs.forEach(function (ta) {
        var on = ta.getAttribute('data-editor') === lang;
        if (on) ta.removeAttribute('hidden'); else ta.setAttribute('hidden', '');
        var panel = ta.closest('.sb-panel');
        if (panel) { if (on) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', ''); }
      });
      if (focusEditor) {
        var active = inputs.filter(function (ta) { return ta.getAttribute('data-editor') === lang; })[0];
        if (active) { try { active.focus({ preventScroll: true }); } catch (e) {} }
      }
    }

    function markChecksStale() {
      $$('#lsCheckList li', root).forEach(function (li) {
        li.classList.remove('is-ok', 'is-fail');
        var ic = li.querySelector('.chk-ico');
        if (ic) ic.textContent = '○';
      });
      if (checkBtn && !checking) checkBtn.textContent = '检查任务';
    }

    function runPreview() {
      runSeq++;
      clearConsole();
      setStatus('运行中…', '');
      try {
        frame.srcdoc = buildSrcdoc(p, editors) + '<!--r' + runSeq + '_' + Date.now() + '-->';
      } catch (e) {
        setStatus('预览失败：' + e.message, 'err');
      }
    }

    frame.addEventListener('load', function () {
      setTimeout(function () {
        if (statusEl && statusEl.textContent === '运行中…') setStatus('预览已更新', 'ok');
      }, 80);
    });

    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d || typeof d !== 'object') return;
      if (e.source !== frame.contentWindow) return;
      if (d.type === 'ls-log') appendConsole(d.level, d.text);
      else if (d.type === 'ls-error') {
        appendConsole('error', d.text);
        setStatus('代码有报错，看看控制台', 'err');
      } else if (d.type === 'ls-check-result') {
        if (pending && pending.id === d.id) {
          var pend = pending;
          pending = null;
          clearTimeout(pend.timer);
          pend.resolve(d.results);
        }
      }
    });

    function runChecks() {
      if (checking) return;
      checking = true;
      if (checkBtn) { checkBtn.disabled = true; checkBtn.textContent = '检查中…'; }
      setStatus('正在检查任务…', '');
      clearConsole();
      var id = 'chk_' + (++checkSeq);
      var promise = new Promise(function (resolve) {
        var timer = setTimeout(function () {
          if (pending && pending.id === id) { pending = null; resolve(null); }
        }, 6000);
        pending = { id: id, resolve: resolve, timer: timer };
      });
      var onLoad = function () {
        frame.removeEventListener('load', onLoad);
        setTimeout(function () {
          try {
            if (pending && pending.id === id) frame.contentWindow.postMessage({ type: 'ls-check', id: id }, '*');
          } catch (err) {}
        }, 90);
      };
      frame.addEventListener('load', onLoad);
      runSeq++;
      try {
        frame.srcdoc = buildSrcdoc(p, editors) + '<!--c' + runSeq + '_' + Date.now() + '-->';
      } catch (e) {
        checking = false;
        if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = '检查任务'; }
        setStatus('检查失败：' + e.message, 'err');
        return;
      }
      promise.then(function (res) {
        checking = false;
        if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = '再次检查'; }
        if (!res) { setStatus('检查超时了，点「运行」看看预览有没有报错', 'err'); return; }
        renderResults(res);
      });
    }

    function renderResults(res) {
      var lis = $$('#lsCheckList li', root);
      var pass = 0;
      res.forEach(function (r, i) {
        var li = lis[i];
        if (!li) return;
        li.classList.toggle('is-ok', !!r.ok);
        li.classList.toggle('is-fail', !r.ok);
        var ic = li.querySelector('.chk-ico');
        if (ic) ic.textContent = r.ok ? '✓' : '✕';
        var span = li.querySelector('span:last-child');
        if (span && r.ok) span.textContent = r.label;
        if (r.ok) pass++;
      });
      var all = res.length > 0 && pass === res.length;
      if (all) {
        setStatus('全部任务通过', 'ok');
        if (!P.isDone(ID)) completeLesson('练习通过 · 本课已完成');
        else toast('练习通过，做得不错！');
      } else {
        setStatus('通过 ' + pass + ' / ' + res.length + ' 项，再检查一下红色项', 'warn');
      }
    }

    tabs.forEach(function (tb) {
      tb.addEventListener('click', function () { selectTab(tb.getAttribute('data-tab'), false, false); });
      tb.addEventListener('keydown', function (e) {
        var keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
        if (keys.indexOf(e.key) === -1) return;
        e.preventDefault();
        var cur = tabs.indexOf(tb), next = cur;
        if (e.key === 'ArrowRight') next = (cur + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (cur - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        selectTab(tabs[next].getAttribute('data-tab'), true, false);
      });
    });

    inputs.forEach(function (ta) {
      var lang = ta.getAttribute('data-editor');
      var composing = false;
      function onEdit() {
        editors[lang] = ta.value;
        persist();
        markChecksStale();
        clearTimeout(runTimer);
        runTimer = setTimeout(runPreview, 750);
      }
      /* 中文/日文输入法组合输入期间不触发保存与预览，等组合结束再统一处理 */
      ta.addEventListener('compositionstart', function () { composing = true; });
      ta.addEventListener('compositionend', function () {
        composing = false;
        onEdit();
      });
      ta.addEventListener('input', function (e) {
        if (composing || e.isComposing) return;
        onEdit();
      });
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Tab') {
          e.preventDefault();
          var s = ta.selectionStart, en = ta.selectionEnd;
          ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en);
          ta.selectionStart = ta.selectionEnd = s + 2;
          editors[lang] = ta.value;
          persist();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          runPreview();
        }
      });
    });

    function fill(code, msg) {
      p.tabs.forEach(function (t) {
        editors[t] = code[t] || '';
        var ta = root.querySelector('[data-editor="' + t + '"]');
        if (ta) { ta.value = editors[t]; if (window.LSEditor) window.LSEditor.refresh(ta); }
      });
      persist();
      markChecksStale();
      runPreview();
      if (msg) toast(msg);
    }

    function downloadCode() {
      var html = editors.html || '';
      var css = editors.css || '';
      var js = editors.js || '';
      var doc;
      if (p.tabs.indexOf('html') !== -1) {
        doc = html;
        if (css) {
          doc = /<\/head>/i.test(doc)
            ? doc.replace(/<\/head>/i, '<style>\n' + css + '\n</style>\n</head>')
            : '<style>\n' + css + '\n</style>\n' + doc;
        }
        if (js) {
          doc = /<\/body>/i.test(doc)
            ? doc.replace(/<\/body>/i, '<script>\n' + js + '\n<' + '/script>\n</body>')
            : doc + '\n<script>\n' + js + '\n<' + '/script>';
        }
      } else {
        doc = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + ID + ' · 练习代码</title>\n' +
          (css ? '<style>\n' + css + '\n</style>\n' : '') +
          '</head>\n<body>\n<script>\n' + js + '\n<' + '/script>\n</body>\n</html>\n';
      }
      try {
        var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = ID + '.html';
        a.setAttribute('rel', 'noopener');
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
        toast('已下载当前代码（' + ID + '.html）');
      } catch (err) {
        toast('下载失败：当前浏览器不允许下载文件');
      }
    }

    var resetBtn = root.querySelector('[data-action="reset-code"]');
    var resetArmed = false;
    var resetTimer = null;
    /* 重置确认自动取消时给读屏的播报（视觉上不打扰，toast 已承担可见提示） */
    var sandboxLive = document.createElement('p');
    sandboxLive.className = 'sr-only';
    sandboxLive.id = 'lsSandboxLive';
    sandboxLive.setAttribute('role', 'status');
    sandboxLive.setAttribute('aria-live', 'polite');
    root.appendChild(sandboxLive);
    function disarmReset(announceCancel) {
      var wasArmed = resetArmed;
      resetArmed = false;
      clearTimeout(resetTimer);
      if (resetBtn) {
        resetBtn.textContent = '重置';
        resetBtn.classList.remove('is-armed');
      }
      if (announceCancel && wasArmed) sandboxLive.textContent = '已取消重置，代码保持不变';
    }

    root.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action === 'run') { disarmReset(); if (window.LSActivity) window.LSActivity.log('code'); runPreview(); }
      else if (action === 'check') { disarmReset(); runChecks(); }
      else if (action === 'solution') { disarmReset(); fill(p.solution, '已填入参考实现，可以对照着看'); }
      else if (action === 'download-code') { disarmReset(); downloadCode(); }
      else if (action === 'open-play') {
        disarmReset();
        try {
          window.localStorage.setItem('linkseep.play.handoff', JSON.stringify({
            html: editors.html || '', css: editors.css || '', js: editors.js || ''
          }));
          window.location.href = 'playground.html';
        } catch (err) {
          toast('当前浏览器无法暂存代码，请稍后重试');
        }
      }
      else if (action === 'reset-code') {
        if (!resetArmed) {
          resetArmed = true;
          btn.textContent = '再点一次确认重置';
          btn.classList.add('is-armed');
          toast('再次点击「重置」将丢弃当前代码，恢复为初始模板');
          clearTimeout(resetTimer);
          resetTimer = setTimeout(function () { disarmReset(true); }, 3200);
        } else {
          disarmReset();
          fill(p.starter, '已重置为初始代码');
        }
      }
    });

    selectTab(activeTab, false, false);
    setTimeout(runPreview, 160);
  }

  /* =========================================================
     二、动手清单
     ========================================================= */
  function initWorklist() {
    var list = document.getElementById('lsWorklist');
    if (!list) return;
    var boxes = $$('input[data-work]', list);
    var statusEl = document.getElementById('lsWorkStatus');
    var saved = Array.isArray(state.work[ID]) ? state.work[ID] : [];
    boxes.forEach(function (b) {
      b.checked = saved.indexOf(parseInt(b.getAttribute('data-work'), 10)) !== -1;
    });

    function update() {
      var checked = boxes.filter(function (b) { return b.checked; }).map(function (b) { return parseInt(b.getAttribute('data-work'), 10); });
      P.setWork(ID, checked);
      var all = boxes.length > 0 && checked.length === boxes.length;
      if (statusEl) {
        statusEl.textContent = all
          ? '全部 ' + boxes.length + ' 步已完成，本课已标记为完成 ✓'
          : '已完成 ' + checked.length + ' / ' + boxes.length + ' 步，全部勾选后自动标记本课完成。';
        statusEl.classList.toggle('is-done', all);
      }
      if (all && !P.isDone(ID)) {
        completeLesson('动手清单全部完成 · 本课已标记为完成');
      }
    }

    boxes.forEach(function (b) { b.addEventListener('change', update); });
    update();
  }

  /* =========================================================
     三、随堂测验
     ========================================================= */
  function initQuiz() {
    var root = document.getElementById('quiz');
    if (!root) return;
    var fieldsets = $$('.quiz-q', root);

    function showResult(fs, chosen) {
      var ans = parseInt(fs.getAttribute('data-answer'), 10);
      var why = fs.getAttribute('data-why') || '';
      var labels = $$('.q-opt', fs);
      labels.forEach(function (l) { l.classList.remove('is-right', 'is-wrong'); });
      labels.forEach(function (l, i) {
        if (i === ans) l.classList.add('is-right');
        else if (i === chosen) l.classList.add('is-wrong');
      });
      var right = chosen === ans;
      var box = fs.querySelector('.q-why');
      box.hidden = false;
      box.classList.toggle('is-right', right);
      box.classList.toggle('is-wrong', !right);
      box.textContent = '';
      var b = document.createElement('b');
      b.textContent = right ? '回答正确' : '正确答案是 ' + String.fromCharCode(65 + ans);
      box.appendChild(b);
      if (why) box.appendChild(document.createTextNode(why));
    }

    fieldsets.forEach(function (fs) {
      var qi = parseInt(fs.getAttribute('data-q'), 10);
      var saved = state.quiz[ID] && state.quiz[ID][qi] != null ? state.quiz[ID][qi] : null;
      if (saved != null) {
        var radio = fs.querySelector('input[type="radio"][value="' + saved + '"]');
        if (radio) { radio.checked = true; showResult(fs, saved); }
      }
      fs.addEventListener('change', function (e) {
        if (!e.target || e.target.type !== 'radio') return;
        $$('.q-opt', fs).forEach(function (l) { l.classList.remove('is-right', 'is-wrong'); });
        var box = fs.querySelector('.q-why');
        box.hidden = true;
        box.textContent = '';
        box.classList.remove('is-right', 'is-wrong');
      });
      var btn = fs.querySelector('[data-quiz-submit]');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var picked = fs.querySelector('input[type="radio"]:checked');
        var box = fs.querySelector('.q-why');
        if (!picked) {
          box.hidden = false;
          box.classList.remove('is-right', 'is-wrong');
          box.textContent = '请先选择一个选项，再提交答案。';
          return;
        }
        var chosen = parseInt(picked.value, 10);
        var ans = parseInt(fs.getAttribute('data-answer'), 10);
        P.setQuiz(ID, qi, chosen);
        showResult(fs, chosen);
        if (chosen === ans) toast('回答正确，+2 XP');
      });
    });
  }

  /* =========================================================
     四、初始化
     ========================================================= */
  P.setLast(ID);
  paintDone();

  var practiceEl = document.querySelector('[data-practice]');
  if (practiceEl && practiceEl.getAttribute('data-practice') === 'code' && cfg.practice && cfg.practice.tabs) {
    initCodePractice(cfg.practice);
  } else if (practiceEl) {
    initWorklist();
  }
  initQuiz();

  var rail = document.getElementById('railDetails');
  if (rail && window.innerWidth < 1120) rail.removeAttribute('open');

  /* ---------- 阅读进度条 ---------- */
  var readBar = document.getElementById('readProgress');
  if (readBar) {
    var ticking = false;
    var paintRead = function () {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY || doc.scrollTop) / max * 100)) : 0;
      readBar.style.width = pct.toFixed(1) + '%';
    };
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(paintRead); }
    }, { passive: true });
    window.addEventListener('resize', paintRead);
    paintRead();
  }

  /* ---------- 复制本课链接 ----------
     明确行为：复制「本课页面地址 + 当前所在小节锚点」。
     在页面顶部（无锚点）时就是课程页地址；用目录跳到 #sec-2 等小节后，
     复制出来的链接会带上该锚点，同学打开会直接落在同一小节。 */
  var copyLinkBtn = document.getElementById('lessonCopyLink');
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener('click', function () {
      var url = window.location.href.split('#')[0] + (window.location.hash || '');
      if (!window.LSCopy) return;
      window.LSCopy(url).then(function () {
        copyLinkBtn.textContent = '已复制 ✓';
        toast('本课链接已复制' + (window.location.hash ? '（含当前小节）' : '') + '，可以发给同学一起学');
        setTimeout(function () { copyLinkBtn.textContent = '复制本课链接'; }, 1600);
      }).catch(function () {
        toast('复制失败，请手动复制地址栏链接');
      });
    });
  }

  /* ---------- 快捷键：Alt + ← / → 切换上一课 / 下一课 ---------- */
  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target || {};
    var tag = (t.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) return;
    var sel = e.key === 'ArrowLeft' ? '.lesson-pager .pager-prev' : '.lesson-pager .pager-next';
    var link = document.querySelector(sel);
    if (link && link.getAttribute('href')) {
      e.preventDefault();
      window.location.href = link.getAttribute('href');
    }
  });

  document.addEventListener('ls:progress', paintDone);
})();
