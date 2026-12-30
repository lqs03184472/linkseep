/* =========================================================
   LinkSeep Team · 方向测评 finder.html
   ---------------------------------------------------------
   · 6 道情境题，每题选项给 4 个方向（web / dify / full / tips）加权
   · 得分最高的方向对应一条学习路线（catalog.paths），给出前三节起步课
   · 结果保存在 localStorage['linkseep.finder.v1']，下次打开可直接看
   ========================================================= */
(function () {
  'use strict';

  var P = window.LSProgress;
  var root = document.getElementById('finderApp');
  if (!root || !P) return;
  var catalog = P.catalog || {};
  var paths = catalog.paths || [];
  var lessons = catalog.lessons || [];
  if (!paths.length) return;

  var KEY = 'linkseep.finder.v1';
  var ORDER = ['web', 'dify', 'full', 'tips'];
  var PATH_OF = { web: 'first-site', dify: 'ai-workflow', full: 'full-chain', tips: 'efficiency' };

  var QUESTIONS = [
    {
      q: '你现在最想解决的问题是什么？',
      opts: [
        { t: '做出自己的第一个网站，能发给别人打开看', s: { web: 3, full: 1 } },
        { t: '让 AI 帮我处理真实业务，比如客服问答、资料查询', s: { dify: 3, full: 1 } },
        { t: '把每天写代码、查错、写提示词的效率提上去', s: { tips: 3 } },
        { t: '把页面、接口、数据、模型全部串成一条链路', s: { full: 3 } }
      ]
    },
    {
      q: '你目前的编程基础更接近哪一种？',
      opts: [
        { t: '几乎零基础，只会上网和用常见软件', s: { web: 2, tips: 1 } },
        { t: '会写一点 HTML / CSS 或简单的脚本', s: { web: 1, full: 1, tips: 1 } },
        { t: '做过小项目，想补上 AI 这一层', s: { dify: 2, full: 2 } },
        { t: '经常写代码，也经常帮人排错', s: { tips: 2, full: 1 } }
      ]
    },
    {
      q: '你每天能拿出多少时间学？',
      opts: [
        { t: '10 分钟以内，想随时查随时用', s: { tips: 3 } },
        { t: '20–30 分钟，可以按顺序走完一条线', s: { web: 1, dify: 1 } },
        { t: '1 小时以上，想一次学透', s: { full: 2, dify: 1 } },
        { t: '只有周末有空，想集中做完一个东西', s: { web: 1, full: 1 } }
      ]
    },
    {
      q: '你更喜欢哪种「做出来」的成果？',
      opts: [
        { t: '一个能发给朋友看的网页或个人主页', s: { web: 3 } },
        { t: '一个能自动回答问题的 AI 助手', s: { dify: 3 } },
        { t: '一套顺手的工具和排错方法', s: { tips: 3 } },
        { t: '一个前后端数据都自己搭的应用', s: { full: 3 } }
      ]
    },
    {
      q: '遇到报错时，你通常会怎么做？',
      opts: [
        { t: '先打开浏览器开发者工具，看报错和网络请求', s: { tips: 3 } },
        { t: '先查文档、搜相关问题', s: { web: 1, tips: 1 } },
        { t: '直接问 AI，让它解释原因并改代码', s: { dify: 2 } },
        { t: '从前端请求一路查到后端日志和数据库', s: { full: 3 } }
      ]
    },
    {
      q: '学完之后，你最想先拿到什么？',
      opts: [
        { t: '一个已经上线的作品，和展厅里的一份项目档案', s: { web: 2, full: 1 } },
        { t: '一个能写进简历、能被网页调用的 AI 应用', s: { dify: 3 } },
        { t: '每天都能用上的效率和排错习惯', s: { tips: 3 } },
        { t: '一份从页面到 AI 都能讲清楚的完整项目', s: { full: 3 } }
      ]
    }
  ];

  var state = { step: 0, answers: [], result: null, fromSaved: false };
  var live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  root.parentNode.insertBefore(live, root.nextSibling);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function announce(msg) { live.textContent = msg; }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function pathById(id) { for (var i = 0; i < paths.length; i++) if (paths[i].id === id) return paths[i]; return null; }
  function lessonById(id) { for (var i = 0; i < lessons.length; i++) if (lessons[i].id === id) return lessons[i]; return null; }

  function scoresOf(answers) {
    var sc = { web: 0, dify: 0, full: 0, tips: 0 };
    answers.forEach(function (ai, qi) {
      var opt = QUESTIONS[qi] && QUESTIONS[qi].opts[ai];
      if (!opt) return;
      Object.keys(opt.s).forEach(function (k) { sc[k] += opt.s[k]; });
    });
    return sc;
  }
  function rank(sc) {
    return ORDER.slice().sort(function (a, b) {
      if (sc[b] !== sc[a]) return sc[b] - sc[a];
      return ORDER.indexOf(a) - ORDER.indexOf(b);
    });
  }
  function save(result) {
    try { window.localStorage.setItem(KEY, JSON.stringify(result)); } catch (e) {}
  }
  function load() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (raw && raw.key && raw.scores && pathById(PATH_OF[raw.key])) return raw;
    } catch (e) {}
    return null;
  }

  /* ---------- 题目视图 ---------- */
  function quizView() {
    var qi = state.step;
    var Q = QUESTIONS[qi];
    var picked = state.answers[qi];
    var pct = Math.round((qi) / QUESTIONS.length * 100);
    var opts = Q.opts.map(function (o, i) {
      return '<label class="find-opt' + (picked === i ? ' is-picked' : '') + '" data-find-opt="' + i + '">' +
        '<input type="radio" name="findQ" value="' + i + '"' + (picked === i ? ' checked' : '') + '>' +
        '<span class="find-opt-mark" aria-hidden="true">' + 'ABCD'.charAt(i) + '</span>' +
        '<span class="find-opt-text">' + esc(o.t) + '</span>' +
      '</label>';
    }).join('');
    return '<form class="find-quiz" id="findForm" novalidate>' +
      '<div class="find-progress">' +
        '<span class="find-step">第 ' + (qi + 1) + ' / ' + QUESTIONS.length + ' 题</span>' +
        '<div class="track-bar" role="progressbar" aria-label="测评进度" aria-valuemin="0" aria-valuemax="' + QUESTIONS.length + '" aria-valuenow="' + qi + '"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      '<fieldset class="find-qset">' +
        '<legend class="find-q" id="findQ" tabindex="-1">' + esc(Q.q) + '</legend>' +
        '<div class="find-opts">' + opts + '</div>' +
      '</fieldset>' +
      '<div class="find-nav">' +
        (qi > 0 ? '<button type="button" class="btn btn-ghost btn-sm" data-find-prev><span aria-hidden="true">←</span> 上一题</button>' : '<span></span>') +
        '<button type="submit" class="btn btn-primary btn-sm" data-find-next' + (picked == null ? ' disabled' : '') + '>' + (qi === QUESTIONS.length - 1 ? '查看结果' : '下一题') + ' <span aria-hidden="true">→</span></button>' +
      '</div>' +
    '</form>';
  }

  /* ---------- 结果视图 ---------- */
  function resultView(res) {
    var key = res.key;
    var pathId = PATH_OF[key];
    var p = pathById(pathId);
    if (!p) return '<p>没有找到对应路线。</p>';
    var order = rank(res.scores);
    var top = Math.max(1, res.scores[order[0]] || 0);
    var bars = order.map(function (k) {
      var pp = pathById(PATH_OF[k]);
      if (!pp) return '';
      var pct = Math.round((res.scores[k] || 0) / top * 100);
      var isTop = k === key;
      return '<li class="find-bar-item' + (isTop ? ' is-top' : '') + '">' +
        '<span class="find-bar-name">' + esc(pp.name) + '</span>' +
        '<span class="track-bar" role="progressbar" aria-label="' + esc(pp.name) + '匹配度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-valuetext="' + pct + '%"><i style="width:' + pct + '%"></i></span>' +
        '<b>' + pct + '%</b>' +
      '</li>';
    }).join('');
    var startIds = p.start || [];
    var starters = startIds.map(function (id) {
      var l = lessonById(id);
      if (!l) return '';
      return '<li class="find-lesson">' +
        '<a href="' + esc(l.href) + '">' +
          '<span class="fl-num" aria-hidden="true">' + esc(l.num) + '</span>' +
          '<span class="fl-main"><b>' + esc(l.title) + '</b><small>' + esc(l.en) + ' · ' + l.minutes + ' 分钟</small></span>' +
          '<span class="fl-go" aria-hidden="true">→</span>' +
        '</a>' +
      '</li>';
    }).join('');
    var first = startIds.length ? lessonById(startIds[0]) : null;
    var altKey = order[1];
    var alt = altKey && altKey !== key ? pathById(PATH_OF[altKey]) : null;
    var when = '';
    if (res.at) {
      var d = new Date(res.at);
      if (!isNaN(d.getTime())) when = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    return '<div class="find-result" style="--c:' + esc(p.accent || '#7fe2ff') + ';--crgb:' + esc(p.rgb || '127,226,255') + '">' +
      '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Path Finder · ' + (state.fromSaved ? '上次的测评结果' + (when ? '（' + when + '）' : '') : '测评结果') + '</p>' +
      '<p class="find-badge">最适合你的路线 · ' + esc(p.level) + '</p>' +
      '<h2 class="find-path-name" tabindex="-1">' + esc(p.name) + '</h2>' +
      '<p class="find-path-en" lang="en">' + esc(p.en) + '</p>' +
      '<p class="find-goal">' + esc(p.goal) + '</p>' +
      (p.outcome ? '<p class="find-outcome"><b>学完你能：</b>' + esc(p.outcome) + '</p>' : '') +
      '<div class="find-start">' +
        '<h3>前三节起步课</h3>' +
        '<ol class="find-lessons">' + starters + '</ol>' +
      '</div>' +
      '<div class="btn-row">' +
        (first ? '<a class="btn btn-primary" href="' + esc(first.href) + '">从第 ' + esc(first.num) + ' 课开始 <span aria-hidden="true">→</span></a>' : '') +
        '<a class="btn btn-ghost" href="paths.html#path-' + esc(p.id) + '">看完整路线（' + p.lessons + ' 节课 · ' + p.minutes + ' 分钟）</a>' +
      '</div>' +
      '<div class="find-bars-wrap">' +
        '<h3>四条路线的匹配度</h3>' +
        '<ul class="find-bars">' + bars + '</ul>' +
      '</div>' +
      (alt ? '<p class="find-alt">另一个可能适合你的方向：<b>' + esc(alt.name) + '</b>（' + esc(alt.level) + '）· <a href="paths.html#path-' + esc(alt.id) + '">看看这条路线 <span aria-hidden="true">→</span></a></p>' : '') +
      '<div class="btn-row find-result-actions">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-find-share>复制结果</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-find-retry>重新测一次</button>' +
        '<a class="btn btn-ghost btn-sm" href="challenge.html">先做今日 5 题</a>' +
      '</div>' +
    '</div>';
  }

  function render() {
    if (state.result) {
      root.innerHTML = resultView(state.result);
      var h = root.querySelector('.find-path-name');
      if (h) h.focus();
    } else {
      root.innerHTML = quizView();
      var q = root.querySelector('#findQ');
      if (q) q.focus();
    }
  }

  function submit() {
    var ans = state.answers;
    for (var i = 0; i < QUESTIONS.length; i++) if (ans[i] == null) return;
    var sc = scoresOf(ans);
    var key = rank(sc)[0];
    var res = { key: key, scores: sc, at: new Date().toISOString() };
    state.result = res;
    state.fromSaved = false;
    save({ key: res.key, scores: res.scores, at: res.at });
    render();
    var p = pathById(PATH_OF[key]);
    announce('测评完成，推荐路线：' + (p ? p.name : ''));
  }

  root.addEventListener('change', function (e) {
    var input = e.target;
    if (!input || input.name !== 'findQ') return;
    state.answers[state.step] = Number(input.value);
    var labels = root.querySelectorAll('.find-opt');
    for (var i = 0; i < labels.length; i++) labels[i].classList.toggle('is-picked', labels[i].getAttribute('data-find-opt') === input.value);
    var next = root.querySelector('[data-find-next]');
    if (next) next.disabled = false;
  });

  root.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.answers[state.step] == null) return;
    if (state.step < QUESTIONS.length - 1) {
      state.step++;
      render();
      announce('第 ' + (state.step + 1) + ' 题');
    } else {
      submit();
    }
  });

  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-find-prev],[data-find-retry],[data-find-share]') : null;
    if (!t) return;
    if (t.hasAttribute('data-find-prev')) {
      if (state.step > 0) { state.step--; render(); }
      return;
    }
    if (t.hasAttribute('data-find-retry')) {
      state = { step: 0, answers: [], result: null, fromSaved: false };
      render();
      return;
    }
    if (t.hasAttribute('data-find-share')) {
      var res = state.result;
      if (!res) return;
      var p = pathById(PATH_OF[res.key]);
      var txt = '我做了 LinkSeep 方向测评，推荐我的学习路线是「' + (p ? p.name : '') + '」。你也来测测：' + window.location.href.split('#')[0];
      if (!window.LSCopy) { toast('当前浏览器不支持复制'); return; }
      window.LSCopy(txt).then(function () { toast('测评结果已复制，发给同学一起测'); })
        .catch(function () { toast('复制失败，请手动复制地址栏链接'); });
    }
  });

  /* 初始化：有历史结果先展示历史结果（可一键重测） */
  var saved = load();
  if (saved) {
    state.result = saved;
    state.fromSaved = true;
    state.answers = [];
  } else {
    for (var i = 0; i < QUESTIONS.length; i++) state.answers[i] = null;
  }
  render();
})();
