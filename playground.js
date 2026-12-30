/* =========================================================
   代码演练场 playground.html
   ---------------------------------------------------------
   · 三个标签页写 HTML / CSS / JS，右侧沙箱 iframe 直接运行
   · 模板一键载入；输入后 1.1 秒自动运行；Ctrl/Cmd + Enter 立即运行
   · 草稿自动保存在 linkseep.play.v1；分享链接把代码编码进 #p=
   · 用户代码只跑在 sandbox iframe（独立源、无同源权限）里
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'linkseep.play.v1';
  var PREV = 'linkseep.play.prev';
  var HANDOFF = 'linkseep.play.handoff';
  var SAVED = 'linkseep.play.saved.v1';
  function toastMsg(t) { if (window.LSToast) window.LSToast(t); }
  var BASE_CSS = "html{-webkit-text-size-adjust:100%}*{box-sizing:border-box}body{margin:0;padding:18px;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;line-height:1.7;color:#101828;background:#fff}button,input{font:inherit}";

  var root = document.getElementById('pgShell');
  var frame = document.getElementById('pgFrame');
  if (!root || !frame) return;
  var statusEl = document.getElementById('pgStatus');
  var consoleBox = document.getElementById('pgConsole');
  var consoleBody = document.getElementById('pgConsoleBody');
  var tplSel = document.getElementById('pgTpl');
  var notice = document.getElementById('pgNotice');
  var noticeText = document.getElementById('pgNoticeText');
  var savedSel = document.getElementById('pgSaved');
  var delCopyBtn = root.querySelector('[data-pg-action="del-copy"]');
  var tabs = [].slice.call(root.querySelectorAll('[data-pg-tab]'));
  var panels = [].slice.call(root.querySelectorAll('[data-pg-panel]'));
  var editors = {};
  ['html', 'css', 'js'].forEach(function (t) { editors[t] = root.querySelector('[data-pg-editor="' + t + '"]'); });

  /* ---------- 模板（全部自包含，预览区可直接交互） ---------- */
  var TEMPLATES = {
    card: {
      name: '个人名片',
      html: '<main class="card">\n  <div class="avatar" aria-hidden="true">LS</div>\n  <h1>林小满</h1>\n  <p class="role">前端学习者 · LinkSeep 学员</p>\n  <p class="bio">正在学 HTML、CSS 和 JavaScript，目标是一个月内做出能上线的个人主页。</p>\n  <ul class="skills">\n    <li>HTML</li>\n    <li>CSS</li>\n    <li>JavaScript</li>\n  </ul>\n  <button id="hi" type="button">打个招呼</button>\n  <p class="msg" id="msg" role="status"></p>\n</main>',
      css: 'body {\n  display: grid;\n  place-items: center;\n  min-height: 340px;\n  background: #f2f6ff;\n}\n.card {\n  width: min(100%, 320px);\n  padding: 26px 24px 22px;\n  border-radius: 20px;\n  background: #fff;\n  box-shadow: 0 14px 34px rgba(30, 64, 140, .14);\n  text-align: center;\n}\n.avatar {\n  width: 64px;\n  height: 64px;\n  margin: 0 auto 12px;\n  display: grid;\n  place-items: center;\n  border-radius: 50%;\n  font-weight: 700;\n  font-size: 22px;\n  color: #fff;\n  background: linear-gradient(135deg, #3b82f6, #22d3ee);\n}\n.card h1 { margin: 0; font-size: 22px; }\n.role { margin: 4px 0 10px; color: #5b6b84; font-size: 13px; }\n.bio { margin: 0 0 14px; text-align: left; color: #33415c; }\n.skills {\n  display: flex;\n  flex-wrap: wrap;\n  justify-content: center;\n  gap: 8px;\n  margin: 0 0 16px;\n  padding: 0;\n  list-style: none;\n}\n.skills li {\n  padding: 3px 12px;\n  border-radius: 999px;\n  font-size: 12.5px;\n  color: #1d4ed8;\n  background: #e0edff;\n}\n#hi {\n  width: 100%;\n  padding: 10px 16px;\n  border: 0;\n  border-radius: 12px;\n  font-weight: 600;\n  color: #fff;\n  background: #2563eb;\n  cursor: pointer;\n}\n#hi:hover { background: #1d4ed8; }\n.msg { min-height: 22px; margin: 10px 0 0; font-size: 13px; color: #0f766e; }',
      js: 'var hi = document.getElementById("hi");\nvar msg = document.getElementById("msg");\nvar times = 0;\nvar lines = [\n  "你好呀！很高兴认识你。",\n  "再点一下，看看 JavaScript 真的在运行。",\n  "按钮每点一次，计数就加 1。",\n  "试着把这里的话改成你自己的自我介绍。"\n];\n\nhi.addEventListener("click", function () {\n  msg.textContent = lines[times % lines.length] + "（第 " + (times + 1) + " 次）";\n  times += 1;\n  console.log("点击了", times, "次");\n});'
    },
    counter: {
      name: '计数器',
      html: '<main class="counter">\n  <p class="label">今天喝了多少杯水</p>\n  <p class="num" id="num">0</p>\n  <div class="row">\n    <button id="minus" type="button">减 1</button>\n    <button id="plus" type="button" class="primary">加 1</button>\n  </div>\n  <button id="reset" type="button" class="ghost">清零</button>\n  <p class="tip" id="tip">目标：8 杯</p>\n</main>',
      css: 'body {\n  display: grid;\n  place-items: center;\n  min-height: 320px;\n  background: #eefbf7;\n}\n.counter {\n  width: min(100%, 280px);\n  padding: 24px 22px;\n  border-radius: 22px;\n  background: #fff;\n  box-shadow: 0 12px 30px rgba(15, 118, 110, .14);\n  text-align: center;\n}\n.label { margin: 0; color: #4b6070; font-size: 13.5px; }\n.num {\n  margin: 6px 0 14px;\n  font-size: 64px;\n  font-weight: 700;\n  line-height: 1;\n  color: #0f766e;\n  font-variant-numeric: tabular-nums;\n}\n.num.is-goal { color: #b45309; }\n.row { display: flex; gap: 10px; }\nbutton {\n  flex: 1;\n  padding: 10px 0;\n  border: 1px solid #cfe3e0;\n  border-radius: 12px;\n  background: #fff;\n  color: #0f3f3a;\n  font-weight: 600;\n  cursor: pointer;\n}\nbutton:active { transform: scale(.97); }\nbutton.primary { border-color: transparent; background: #14b8a6; color: #fff; }\nbutton.ghost { margin-top: 10px; width: 100%; border-style: dashed; color: #5b7280; }\n.tip { margin: 12px 0 0; font-size: 12.5px; color: #5b7280; }',
      js: 'var GOAL = 8;\nvar count = 0;\nvar num = document.getElementById("num");\nvar tip = document.getElementById("tip");\n\nfunction paint() {\n  num.textContent = count;\n  num.classList.toggle("is-goal", count >= GOAL);\n  tip.textContent = count >= GOAL ? "太棒了，今天的目标达成了！" : "目标：" + GOAL + " 杯，还差 " + (GOAL - count) + " 杯";\n}\n\ndocument.getElementById("plus").addEventListener("click", function () {\n  count += 1;\n  paint();\n});\ndocument.getElementById("minus").addEventListener("click", function () {\n  count = Math.max(0, count - 1);\n  paint();\n});\ndocument.getElementById("reset").addEventListener("click", function () {\n  count = 0;\n  paint();\n  console.log("已清零");\n});\n\npaint();'
    },
    todo: {
      name: '待办清单',
      html: '<main class="todo">\n  <h1>今天要做的事</h1>\n  <div class="add">\n    <input id="what" type="text" placeholder="写一件小事，按回车添加" maxlength="30">\n    <button id="addBtn" type="button">添加</button>\n  </div>\n  <ul id="list"></ul>\n  <p class="foot" id="foot"></p>\n</main>',
      css: 'body {\n  display: grid;\n  place-items: start center;\n  min-height: 300px;\n  background: #fdf6ec;\n}\n.todo {\n  width: min(100%, 340px);\n  padding: 22px 20px;\n  border-radius: 20px;\n  background: #fff;\n  box-shadow: 0 12px 30px rgba(146, 90, 20, .12);\n}\n.todo h1 { margin: 0 0 14px; font-size: 19px; color: #7c3f0a; }\n.add { display: flex; gap: 8px; }\n.add input {\n  flex: 1;\n  min-width: 0;\n  padding: 9px 12px;\n  border: 1px solid #ecd9c0;\n  border-radius: 10px;\n  outline: none;\n}\n.add input:focus { border-color: #f59e0b; }\n.add button {\n  padding: 0 14px;\n  border: 0;\n  border-radius: 10px;\n  background: #f59e0b;\n  color: #fff;\n  font-weight: 600;\n  cursor: pointer;\n}\nul { margin: 14px 0 8px; padding: 0; list-style: none; }\nli {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 9px 4px;\n  border-bottom: 1px dashed #f0e1cc;\n  cursor: pointer;\n}\nli::before {\n  content: "";\n  flex: none;\n  width: 16px;\n  height: 16px;\n  border: 2px solid #f59e0b;\n  border-radius: 50%;\n}\nli.done { color: #a39a8e; text-decoration: line-through; }\nli.done::before { background: #f59e0b; }\n.foot { margin: 0; font-size: 12.5px; color: #8a7a66; }',
      js: 'var items = [\n  { text: "读完第 1 课", done: true },\n  { text: "在演练场写一段 JS", done: false }\n];\nvar list = document.getElementById("list");\nvar foot = document.getElementById("foot");\n\nfunction paint() {\n  list.innerHTML = "";\n  items.forEach(function (item, i) {\n    var li = document.createElement("li");\n    li.textContent = item.text;\n    if (item.done) li.className = "done";\n    li.addEventListener("click", function () {\n      items[i].done = !items[i].done;\n      paint();\n    });\n    list.appendChild(li);\n  });\n  var left = items.filter(function (x) { return !x.done; }).length;\n  foot.textContent = items.length ? "还有 " + left + " 件待办，共 " + items.length + " 件" : "还没有待办，添加一件试试";\n}\n\nfunction add() {\n  var input = document.getElementById("what");\n  var text = input.value.trim();\n  if (!text) return;\n  items.push({ text: text, done: false });\n  input.value = "";\n  paint();\n}\n\ndocument.getElementById("addBtn").addEventListener("click", add);\ndocument.getElementById("what").addEventListener("keydown", function (e) {\n  if (e.key === "Enter") add();\n});\n\npaint();'
    },
    picker: {
      name: '取色器',
      html: '<main class="picker">\n  <div class="swatch" id="swatch" aria-hidden="true"></div>\n  <label for="pick">挑一个颜色</label>\n  <input id="pick" type="color" value="#4fd8ff">\n  <dl>\n    <div><dt>HEX</dt><dd id="hex">#4FD8FF</dd></div>\n    <div><dt>RGB</dt><dd id="rgb">79, 216, 255</dd></div>\n  </dl>\n</main>',
      css: 'body {\n  display: grid;\n  place-items: center;\n  min-height: 320px;\n  background: #f5f3ff;\n}\n.picker {\n  width: min(100%, 280px);\n  padding: 20px;\n  border-radius: 20px;\n  background: #fff;\n  box-shadow: 0 12px 30px rgba(79, 70, 229, .14);\n  text-align: center;\n}\n.swatch {\n  height: 96px;\n  border-radius: 14px;\n  background: #4fd8ff;\n  transition: background .25s ease;\n}\n.picker label { display: block; margin: 14px 0 8px; font-size: 13px; color: #5b5f7a; }\n.picker input[type="color"] {\n  width: 100%;\n  height: 42px;\n  padding: 0;\n  border: 1px solid #ddd9f7;\n  border-radius: 12px;\n  background: #fff;\n  cursor: pointer;\n}\ndl { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0 0; }\ndl div { padding: 8px; border-radius: 10px; background: #f4f2ff; }\ndt { font-size: 11px; letter-spacing: .08em; color: #7b7f99; }\ndd { margin: 2px 0 0; font-weight: 600; font-size: 13.5px; color: #312e81; font-variant-numeric: tabular-nums; }',
      js: 'var pick = document.getElementById("pick");\nvar swatch = document.getElementById("swatch");\nvar hexOut = document.getElementById("hex");\nvar rgbOut = document.getElementById("rgb");\n\nfunction hex2(n) {\n  return n.toString(16).padStart(2, "0").toUpperCase();\n}\n\nfunction paint() {\n  var hex = pick.value.toLowerCase();\n  swatch.style.background = hex;\n  hexOut.textContent = hex.toUpperCase();\n  rgbOut.textContent = parseInt(hex.slice(1, 3), 16) + ", " + parseInt(hex.slice(3, 5), 16) + ", " + parseInt(hex.slice(5, 7), 16);\n}\n\npick.addEventListener("input", paint);\npaint();'
    },
    blank: {
      name: '空白画布',
      html: '<h1>你好，LinkSeep</h1>\n<p>把这里换成你的内容，再点「运行」或在右侧看自动更新的效果。</p>',
      css: 'h1 {\n  margin: 0 0 8px;\n  color: #2563eb;\n}\np {\n  margin: 0;\n  color: #475569;\n}',
      js: 'console.log("你好，LinkSeep！");'
    }
  };
  var ORDER = ['card', 'counter', 'todo', 'picker', 'blank'];

  function cloneCode(c) { return { html: c.html || '', css: c.css || '', js: c.js || '' }; }
  function templateCode(id) { return cloneCode(TEMPLATES[id] || TEMPLATES.blank); }
  function codeOf(tplId) { var c = TEMPLATES[tplId] ? TEMPLATES[tplId] : TEMPLATES.card; return { html: c.html, css: c.css, js: c.js }; }
  function sameCode(a, b) { return !!a && !!b && a.html === b.html && a.css === b.css && a.js === b.js; }
  function isTemplateCode(c) { return ORDER.some(function (id) { return sameCode(c, codeOf(id)); }); }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- 沙箱文档（独立源 + 禁止外网请求） ---------- */
  function harnessScript() {
    return '<script>' +
      '(function(){' +
      'function send(m){try{parent.postMessage(m,"*")}catch(e){}}' +
      'function fmt(x){try{if(x===undefined)return "undefined";if(typeof x==="object"&&x!==null)return JSON.stringify(x);return String(x)}catch(e){return String(x)}}' +
      '["log","info","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){var a=[].slice.call(arguments).map(fmt).join(" ");send({source:"ls-play",type:"log",level:k,text:a});try{o.apply(console,arguments)}catch(e){}}});' +
      'window.addEventListener("error",function(e){send({source:"ls-play",type:"error",text:e.message})});' +
      'window.addEventListener("unhandledrejection",function(e){send({source:"ls-play",type:"error",text:String((e.reason&&e.reason.message)||e.reason||"Unhandled rejection")})});' +
      '})();' +
    '<\/script>';
  }

  function buildSrcdoc(code) {
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; font-src data:">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>' + BASE_CSS + (code.css || '') + '<\/style>' +
      harnessScript() +
      '</head><body>' + (code.html || '') +
      (code.js ? '<script>' + code.js + '<\/script>' : '') +
      '</body></html>';
  }

  /* ---------- 状态与存储 ---------- */
  var state = { tpl: 'card', code: templateCode('card'), runs: 0 };
  var prevDraft = null, remixH1 = '';
  var armed = false, armTimer = null;
  var runTimer = null, saveTimer = null, runSeq = 0, lockSave = false;

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !raw.code) return null;
    var tpl = TEMPLATES[raw.tpl] ? raw.tpl : 'card';
    var rm = null;
    if (raw.remix && typeof raw.remix === 'object' && raw.remix.title) {
      rm = {
        id: String(raw.remix.id || '').slice(0, 40),
        title: String(raw.remix.title || '').slice(0, 40),
        author: String(raw.remix.author || '').slice(0, 24),
        category: String(raw.remix.category || '').slice(0, 30),
        cover: String(raw.remix.cover || '').slice(0, 80)
      };
    }
    return {
      tpl: tpl,
      code: { html: String(raw.code.html || ''), css: String(raw.code.css || ''), js: String(raw.code.js || '') },
      runs: Math.max(0, parseInt(raw.runs, 10) || 0),
      remix: rm
    };
  }
  function readStore(key) {
    try { return normalizeState(JSON.parse(localStorage.getItem(key || KEY) || 'null')); } catch (e) { return null; }
  }
  function writeStore() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, tpl: state.tpl, code: state.code, runs: state.runs, remix: state.remix || null, day: todayKey() }));
    } catch (e) {}
  }
  /* lockSave：刚从分享链接载入、还没动过手时不覆盖本机草稿 */
  function save(now) {
    if (lockSave) return;
    clearTimeout(saveTimer);
    if (now) { writeStore(); return; }
    saveTimer = setTimeout(function () { if (!lockSave) writeStore(); }, 300);
  }

  /* ---------- 视图 ---------- */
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
    while (consoleBody.children.length > 60) consoleBody.removeChild(consoleBody.firstChild);
    consoleBody.scrollTop = consoleBody.scrollHeight;
  }

  function applyCode(code) {
    ['html', 'css', 'js'].forEach(function (t) {
      var ta = editors[t];
      if (!ta) return;
      ta.value = code[t] || '';
      if (window.LSEditor) window.LSEditor.refresh(ta);
    });
  }
  function collect() {
    return {
      html: editors.html ? editors.html.value : '',
      css: editors.css ? editors.css.value : '',
      js: editors.js ? editors.js.value : ''
    };
  }

  function syncSelect() {
    if (!tplSel) return;
    var custom = !sameCode(currentCode(), codeOf(state.tpl));
    var opt = tplSel.querySelector('option[value="custom"]');
    if (custom) {
      if (!opt) {
        opt = document.createElement('option');
        opt.value = 'custom';
        opt.textContent = '当前草稿（已修改）';
        tplSel.appendChild(opt);
      }
    } else if (opt) {
      opt.parentNode.removeChild(opt);
    }
    tplSel.value = custom ? 'custom' : state.tpl;
  }
  function currentCode() { return collect(); }

  /* ---------- 草稿副本（多份命名草稿） ---------- */
  function newId() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function readSaved() {
    try {
      var a = JSON.parse(localStorage.getItem(SAVED) || '[]');
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) { return x && x.id && x.code; }).map(function (x) {
        return {
          id: String(x.id),
          name: String(x.name || '未命名').slice(0, 24),
          tpl: TEMPLATES[x.tpl] ? x.tpl : 'blank',
          code: { html: String(x.code.html || ''), css: String(x.code.css || ''), js: String(x.code.js || '') },
          updatedAt: Number(x.updatedAt) || 0
        };
      });
    } catch (e) { return []; }
  }
  function writeSaved(list) {
    try { localStorage.setItem(SAVED, JSON.stringify(list.slice(0, 20))); } catch (e) {}
  }
  function syncDelBtn() { if (delCopyBtn) delCopyBtn.disabled = !(savedSel && savedSel.value); }
  function renderSaved() {
    if (!savedSel) return;
    var list = readSaved();
    var cur = savedSel.value;
    savedSel.innerHTML = '';
    var o = document.createElement('option');
    o.value = '';
    o.textContent = list.length ? ('选择已保存的副本（' + list.length + '）') : '还没有保存的副本';
    savedSel.appendChild(o);
    list.forEach(function (it) {
      var op = document.createElement('option');
      op.value = it.id;
      op.textContent = it.name;
      savedSel.appendChild(op);
    });
    if (cur && list.some(function (it) { return it.id === cur; })) savedSel.value = cur;
    syncDelBtn();
  }
  function saveCopy() {
    var list = readSaved();
    var name = window.prompt('给这份草稿起个名字（最多 24 个字）', '草稿 ' + (list.length + 1));
    if (name === null) return;
    name = String(name).trim().slice(0, 24);
    if (!name) { toastMsg('名称不能为空'); return; }
    var code = collect();
    var found = null;
    for (var i = 0; i < list.length; i++) if (list[i].name === name) { found = list[i]; break; }
    if (found) {
      if (!window.confirm('已有同名草稿「' + name + '」，要覆盖它吗？')) return;
      found.tpl = state.tpl; found.code = code; found.updatedAt = Date.now();
    } else {
      found = { id: newId(), name: name, tpl: state.tpl, code: code, updatedAt: Date.now() };
      list.unshift(found);
    }
    writeSaved(list);
    renderSaved();
    if (savedSel) savedSel.value = found.id;
    syncDelBtn();
    toastMsg('已保存草稿副本「' + name + '」');
  }
  function openCopy(id) {
    var list = readSaved();
    var item = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { item = list[i]; break; }
    if (!item) return;
    var cur = collect();
    if (!sameCode(cur, item.code) && !isTemplateCode(cur)) {
      if (!window.confirm('打开草稿「' + item.name + '」会替换编辑器里当前的代码，继续吗？')) { if (savedSel) savedSel.value = ''; syncDelBtn(); return; }
    }
    disarm();
    prevDraft = null;
    try { localStorage.removeItem(PREV); } catch (e) {}
    hideNotice();
    state.tpl = item.tpl;
    state.remix = null;
    remixH1 = '';
    lockSave = false;
    applyCode(item.code);
    state.code = item.code;
    syncSelect();
    save(true);
    run(false);
    toastMsg('已打开草稿副本「' + item.name + '」');
  }
  function delCopy() {
    if (!savedSel || !savedSel.value) return;
    var id = savedSel.value;
    var list = readSaved();
    var item = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) item = list[i];
    if (!item) return;
    if (!window.confirm('删除草稿副本「' + item.name + '」？删除后无法恢复')) return;
    writeSaved(list.filter(function (x) { return x.id !== id; }));
    savedSel.value = '';
    renderSaved();
    toastMsg('已删除草稿副本「' + item.name + '」');
  }
  function publish() {
    var code = collect();
    var m = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(code.html || '');
    var title = m ? m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';
    if (!title) title = (TEMPLATES[state.tpl] ? TEMPLATES[state.tpl].name + ' · ' : '') + '我的演练场作品';
    if (state.remix && state.remix.title && (!title || title === remixH1 || title === state.remix.title)) title = state.remix.title + ' · 我的改编';
    title = title.slice(0, 30);
    try {
      localStorage.setItem('linkseep.play.pubhandoff', JSON.stringify({ html: code.html, css: code.css, js: code.js, title: title, remix: state.remix || null, at: Date.now() }));
    } catch (e) { toastMsg('当前浏览器无法暂存代码，请改用「下载 HTML」'); return; }
    window.location.href = 'publish.html#from=play';
  }

  function selectTab(lang, focusEditor) {
    tabs.forEach(function (b) {
      var on = b.getAttribute('data-pg-tab') === lang;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    panels.forEach(function (p) {
      var on = p.getAttribute('data-pg-panel') === lang;
      if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
    });
    if (focusEditor && editors[lang]) { try { editors[lang].focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---------- 运行 ---------- */
  function run(manual) {
    clearTimeout(runTimer);
    runTimer = null;
    state.code = collect();
    if (manual) {
      lockSave = false;
      state.runs += 1;
      if (window.LSActivity) window.LSActivity.log('code');
    }
    runSeq += 1;
    clearConsole();
    setStatus('运行中…', '');
    try {
      frame.srcdoc = buildSrcdoc(state.code) + '<!--r' + runSeq + '_' + Date.now() + '-->';
    } catch (e) {
      setStatus('运行失败：' + e.message, 'err');
    }
    save(false);
  }

  function scheduleRun() {
    clearTimeout(runTimer);
    setStatus('编辑中…', '');
    runTimer = setTimeout(function () { run(false); }, 1100);
  }

  frame.addEventListener('load', function () {
    if (statusEl && statusEl.textContent === '运行中…') {
      setTimeout(function () {
        if (statusEl && statusEl.textContent === '运行中…') setStatus('预览已更新', 'ok');
      }, 80);
    }
  });

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d !== 'object' || d.source !== 'ls-play') return;
    if (e.source !== frame.contentWindow) return;
    if (d.type === 'log') appendConsole(d.level || 'log', d.text);
    else if (d.type === 'error') {
      appendConsole('error', d.text);
      setStatus('代码有报错，看看控制台', 'err');
    }
  });

  /* ---------- 编辑器事件 ---------- */
  ['html', 'css', 'js'].forEach(function (t) {
    var ta = editors[t];
    if (!ta) return;
    ta.addEventListener('input', function () {
      lockSave = false;
      state.code = collect();
      save(false);
      syncSelect();
      scheduleRun();
    });
  });
  root.addEventListener('code-editor-run', function () { disarm(); run(true); });
  root.addEventListener('code-editor-save', function () { lockSave = false; save(true); toastMsg('草稿已保存到当前浏览器'); setStatus('草稿已保存', 'ok'); });

  /* ---------- 操作按钮 ---------- */
  function disarm() {
    if (!armed) return;
    armed = false;
    clearTimeout(armTimer);
    var b = root.querySelector('[data-pg-action="reset"]');
    if (b) { b.textContent = '重置'; b.classList.remove('is-armed'); }
  }

  function download() {
    var c = collect();
    var doc = '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>我的 LinkSeep 演练场作品</title>\n<style>\n' + (c.css || '') + '\n</style>\n</head>\n<body>\n' + (c.html || '') +
      (c.js ? '\n<script>\n' + c.js + '\n<\/script>' : '') + '\n</body>\n</html>\n';
    try {
      var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'LinkSeep-playground.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toastMsg('已下载 LinkSeep-playground.html');
    } catch (err) {
      toastMsg('下载失败：当前浏览器不允许下载文件');
    }
  }

  function share() {
    var code = collect();
    var base = window.location.href.split('#')[0];
    if (!window.LSPlayCode) { toastMsg('分享功能暂不可用'); return; }
    var url = base + '#p=' + window.LSPlayCode.encode(code);
    if (url.length > 12000 ) toastMsg('代码较长，链接可能被聊天工具截断；建议改用「下载 HTML」分享');
    function done() { toastMsg('分享链接已复制：对方打开就能看到同一份代码和效果'); }
    if (window.LSCopy) {
      window.LSCopy(url).then(done).catch(function () {
        toastMsg('复制失败，请手动复制地址栏里的链接');
      });
    }
  }

  function resetToTemplate() {
    var code = templateCode(state.tpl);
    state.remix = null;
    lockSave = false;
    applyCode(code);
    state.code = code;
    syncSelect();
    save(true);
    run(false);
    toastMsg('已恢复「' + TEMPLATES[state.tpl].name + '」的初始代码');
  }

  function showNotice(text, withRestore) {
    if (!notice) return;
    notice.hidden = false;
    if (noticeText) noticeText.textContent = text;
    var btn = notice.querySelector('[data-pg-action="restore-draft"]');
    if (btn) btn.hidden = !withRestore;
  }
  function hideNotice() { if (notice) notice.hidden = true; }

  function restoreDraft() {
    if (!prevDraft) return;
    lockSave = false;
    state = prevDraft;
    prevDraft = null;
    try { localStorage.removeItem(PREV); } catch (e) {}
    applyCode(state.code);
    syncSelect();
    save(true);
    hideNotice();
    run(false);
    toastMsg('已恢复你原来的草稿');
  }

  root.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-pg-action]') : null;
    if (!btn || !root.contains(btn)) return;
    var action = btn.getAttribute('data-pg-action');
    if (action === 'run') { disarm(); run(true); }
    else if (action === 'download') { disarm(); download(); }
    else if (action === 'share') { disarm(); share(); }
    else if (action === 'publish') { disarm(); publish(); }
    else if (action === 'save-copy') { disarm(); saveCopy(); }
    else if (action === 'del-copy') { disarm(); delCopy(); }
    else if (action === 'restore-draft') { restoreDraft(); }
    else if (action === 'reset') {
      if (!armed) {
        armed = true;
        btn.textContent = '再点一次确认重置';
        btn.classList.add('is-armed');
        toastMsg('再次点击「重置」将用模板初始代码覆盖当前内容');
        clearTimeout(armTimer);
        armTimer = setTimeout(disarm, 3200);
      } else {
        disarm();
        resetToTemplate();
      }
    }
  });

  if (tplSel) {
    tplSel.addEventListener('change', function () {
      var id = tplSel.value;
      if (id === 'custom' || !TEMPLATES[id]) return;
      var cur = collect();
      if (!isTemplateCode(cur) && selectedBaseId(cur) !== id) {
        if (!window.confirm('切换模板会替换编辑器里当前的代码，继续吗？')) { syncSelect(); return; }
      }
      state.tpl = id;
      state.remix = null;
      remixH1 = '';
      var code = templateCode(id);
      lockSave = false;
      applyCode(code);
      state.code = code;
      syncSelect();
      save(true);
      run(false);
      toastMsg('已载入模板：' + TEMPLATES[id].name);
    });
  }
  /* 当前代码若正好等于某个模板，返回那个模板 id，否则返回空 */
  function selectedBaseId(code) {
    for (var i = 0; i < ORDER.length; i++) if (sameCode(code, codeOf(ORDER[i]))) return ORDER[i];
    return '';
  }

  if (savedSel) {
    savedSel.addEventListener('change', function () {
      var id = savedSel.value;
      if (id) openCopy(id); else syncDelBtn();
    });
  }

  /* Tab 键盘：← → 切换标签 */
  tabs.forEach(function (b, i) {
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next.getAttribute('data-pg-tab'), false);
      try { next.focus(); } catch (err) {}
    });
  });
  tabs.forEach(function (b) {
    b.addEventListener('click', function () { selectTab(b.getAttribute('data-pg-tab'), true); });
  });

  /* ---------- 初始化 ---------- */
  function boot() {
    var stored = readStore(KEY);
    var hashCode = null;
    if (window.LSPlayCode) hashCode = window.LSPlayCode.decode(window.location.hash);
    var handoff = null;
    try {
      var raw = localStorage.getItem(HANDOFF);
      if (raw) {
        localStorage.removeItem(HANDOFF);
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          handoff = { html: String(o.html || ''), css: String(o.css || ''), js: String(o.js || '') };
          if (o.remix && typeof o.remix === 'object' && o.remix.title) {
            handoff.remix = {
              id: String(o.remix.id || '').slice(0, 40),
              title: String(o.remix.title || '').slice(0, 40),
              author: String(o.remix.author || '').slice(0, 24),
              category: String(o.remix.category || '').slice(0, 30),
              cover: String(o.remix.cover || '').slice(0, 80)
            };
          }
        }
      }
    } catch (e) { handoff = null; }

    var startLang = 'html';
    if (hashCode) {
      if (stored) {
        prevDraft = stored;
        try { localStorage.setItem(PREV, JSON.stringify(stored)); } catch (e) {}
      }
      remixH1 = '';
      state = { tpl: stored ? stored.tpl : 'card', code: hashCode, runs: stored ? stored.runs : 0, remix: null };
      applyCode(state.code);
      syncSelect();
      if (prevDraft) {
        lockSave = true;
        showNotice('你正在查看分享链接里的代码，原来的草稿已暂存；动手修改或点「运行」后才会保存为你的草稿。', true);
      } else toastMsg('已从分享链接载入代码');
      run(false);
    } else if (handoff && handoff.remix) {
      if (stored) {
        prevDraft = stored;
        try { localStorage.setItem(PREV, JSON.stringify(stored)); } catch (e) {}
      }
      state = { tpl: stored ? stored.tpl : 'card', code: handoff, runs: stored ? stored.runs : 0, remix: handoff.remix };
      var hm0 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(state.code.html || '');
      remixH1 = hm0 ? hm0[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';
      applyCode(state.code);
      syncSelect();
      lockSave = true;
      showNotice('已载入复刻自《' + handoff.remix.title + '》的代码，原作者：' + (handoff.remix.author || 'LinkSeep Team') + '。原来的草稿已暂存；动手修改或点「运行」后自动存为你的改编草稿。', !!prevDraft);
      run(false);
      toastMsg('已载入复刻模板：《' + handoff.remix.title + '》，试着改改配色或文案吧');
    } else if (handoff) {
      remixH1 = '';
      state = { tpl: 'blank', code: handoff, runs: stored ? stored.runs : 0, remix: null };
      applyCode(state.code);
      syncSelect();
      save(true);
      toastMsg('已把课程里的代码带到演练场');
      run(false);
    } else if (stored) {
      state = stored;
      applyCode(state.code);
      syncSelect();
      run(false);
    } else {
      state = { tpl: 'card', code: templateCode('card'), runs: 0 };
      applyCode(state.code);
      syncSelect();
      save(true);
      run(false);
    }
    renderSaved();
    selectTab(startLang, false);
  }

  boot();
})();
