/* =========================================================
   LinkSeep Team · 每日挑战 challenge.html
   ---------------------------------------------------------
   · 每日挑战：按日期从题库抽 5 题，做完记为当天打卡（同一天只保留更好成绩）
   · 随机模考：随机 10 题，不限次数，只记最佳成绩
   · 错题重练：错题本里的题，答对即移出
   · 连击、计时、14 天打卡日历；数据存 localStorage（window.LSChallenge）
   ---------------------------------------------------------
   题库来自 learn-data.js 的 quizBank（由 build.mjs 从各课随堂测验汇总）
   ========================================================= */
(function () {
  'use strict';

  var P = window.LSProgress;
  var CH = window.LSChallenge;
  var root = document.getElementById('chStage');
  if (!root || !P || !CH) return;

  var catalog = P.catalog || {};
  var bank = catalog.quizBank || [];
  if (!bank.length) return;

  var trackName = {};
  (catalog.tracks || []).forEach(function (t) { trackName[t.id] = t.name; });
  var lessonById = {};
  (catalog.lessons || []).forEach(function (l) { lessonById[l.id] = l; });

  var DAILY_N = 5;
  var MOCK_N = 10;
  var stage = root;
  var live = document.getElementById('chLive');
  var S = null;
  var lastResult = null;
  var timerId = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function announce(msg) { if (live) live.textContent = msg; }

  /* ---------- 抽题：同一天题目固定（日期做种子），跨天换题 ---------- */
  function seedOf(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function dailyList(key) {
    var pool = shuffle(bank, rng(seedOf('linkseep-daily-' + key)));
    var picked = [], seenLesson = {}, trackUse = {};
    var trackTotal = Math.max(1, (catalog.tracks || []).length);
    var cap = Math.ceil(DAILY_N / trackTotal);
    /* 第一遍尽量覆盖每个方向、同一节课不出两题；不够 5 题再放宽限制补齐 */
    for (var pass = 0; pass < 2 && picked.length < DAILY_N; pass++) {
      for (var i = 0; i < pool.length && picked.length < DAILY_N; i++) {
        var q = pool[i];
        if (picked.indexOf(q) !== -1) continue;
        if (pass === 0 && (seenLesson[q.l] || (trackUse[q.tr] || 0) >= cap)) continue;
        picked.push(q);
        seenLesson[q.l] = 1;
        trackUse[q.tr] = (trackUse[q.tr] || 0) + 1;
      }
    }
    return picked;
  }
  function mockList() { return shuffle(bank, Math.random).slice(0, MOCK_N); }
  function wrongList() {
    var w = CH.load().wrong || {};
    return shuffle(bank.filter(function (q) { return !!w[q.k]; }), Math.random).slice(0, MOCK_N);
  }

  /* ---------- 计时 ---------- */
  function fmtMs(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(s / 60);
    s = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function tick() {
    if (!S) return;
    var el = document.getElementById('chTimer');
    if (el) el.textContent = fmtMs(Date.now() - S.t0);
  }
  function startTimer() { stopTimer(); timerId = setInterval(tick, 250); }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  /* ---------- 顶部数据与打卡日历 ---------- */
  function paintCalendar() {
    var ol = document.getElementById('chCal');
    if (!ol) return;
    var days = CH.load().days || {};
    var today = CH.dateKey();
    var now = new Date();
    now.setHours(12, 0, 0, 0);
    var week = ['日', '一', '二', '三', '四', '五', '六'];
    var out = '';
    for (var i = 13; i >= 0; i--) {
      var d = new Date(now.getTime());
      d.setDate(d.getDate() - i);
      var k = CH.dateKey(d);
      var rec = days[k];
      var cls = 'ch-cal-day' + (rec ? ' is-done' : '') + (k === today ? ' is-today' : '');
      out += '<li class="' + cls + '">' +
        '<span class="ch-cal-w" aria-hidden="true">' + week[d.getDay()] + '</span>' +
        '<b>' + d.getDate() + '</b>' +
        '<i class="ch-cal-dot" aria-hidden="true"></i>' +
        '<span class="sr-only">' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日，' + (k === today ? '今天，' : '') + (rec ? '已打卡，答对 ' + rec.c + ' / ' + rec.n : '未打卡') + '</span>' +
      '</li>';
    }
    ol.innerHTML = out;
  }
  function paintStats() {
    var sm = CH.summary();
    var map = { streak: sm.streak, days: sm.totalDays, best: sm.best.combo || 0, wrong: sm.wrongCount };
    Object.keys(map).forEach(function (k) {
      var el = document.querySelector('[data-ch-stat="' + k + '"]');
      if (el) el.textContent = map[k];
    });
    paintCalendar();
  }

  /* ---------- 视图：模式选择 ---------- */
  function idleView() {
    var sm = CH.summary();
    var done = !!sm.todayRec;
    var bestMock = sm.best.mockTotal ? (sm.best.mock + ' / ' + sm.best.mockTotal) : '—';
    return '<div class="ch-idle">' +
      '<div class="sec-head">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Pick a mode</p>' +
        '<h2>选一种开始</h2>' +
      '</div>' +
      '<div class="ch-modes">' +
        '<article class="ch-mode ch-mode-daily">' +
          '<p class="ch-mode-kicker">每日挑战 · 每天换题</p>' +
          '<h3>今日 5 题</h3>' +
          '<p class="ch-mode-desc">按今天的日期从 ' + bank.length + ' 道题里抽 5 道，尽量覆盖不同方向；做完即打卡。</p>' +
          '<p class="ch-mode-state' + (done ? ' is-done' : '') + '">' + (done ? '今日已打卡 · 答对 ' + sm.todayRec.c + ' / ' + sm.todayRec.n : '今日还没做') + '</p>' +
          '<button type="button" class="btn btn-primary btn-sm" data-ch-start="daily">' + (done ? '再练一次今日题' : '开始今日挑战') + ' <span aria-hidden="true">→</span></button>' +
        '</article>' +
        '<article class="ch-mode">' +
          '<p class="ch-mode-kicker">随机模考</p>' +
          '<h3>10 题自测</h3>' +
          '<p class="ch-mode-desc">不限次数，随机抽 10 题，看看最近学的还记得多少。</p>' +
          '<p class="ch-mode-state">最佳成绩：' + bestMock + '</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-ch-start="mock">开始模考</button>' +
        '</article>' +
        '<article class="ch-mode">' +
          '<p class="ch-mode-kicker">错题重练</p>' +
          '<h3>' + (sm.wrongCount ? sm.wrongCount + ' 道错题在等你' : '错题本是空的') + '</h3>' +
          '<p class="ch-mode-desc">答错的题会自动收进来；之后在任何模式答对，它就移出错题本。</p>' +
          '<p class="ch-mode-state">' + (sm.wrongCount ? '最多一次练 10 道' : '先去挑战或模考攒几道') + '</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-ch-start="wrong"' + (sm.wrongCount ? '' : ' disabled') + '>重练错题</button>' +
        '</article>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 视图：答题 ---------- */
  function runView() {
    var q = S.list[S.i];
    var l = lessonById[q.l];
    var dots = S.list.map(function (item, i) {
      var st = i < S.answers.length ? (S.answers[i].ok ? ' is-ok' : ' is-bad') : (i === S.i ? ' is-cur' : '');
      return '<li class="ch-dot' + st + '" aria-hidden="true"></li>';
    }).join('');
    var opts = q.o.map(function (text, i) {
      var cls = 'ch-opt';
      if (S.judged) {
        if (i === q.a) cls += ' is-correct';
        if (i === S.pick && i !== q.a) cls += ' is-wrong';
        if (i === S.pick) cls += ' is-picked';
      }
      return '<button type="button" class="' + cls + '" data-ch-opt="' + i + '"' + (S.judged ? ' disabled' : '') + '>' +
        '<span class="ch-opt-key" aria-hidden="true">' + 'ABCD'.charAt(i) + '</span>' +
        '<span class="ch-opt-text">' + esc(text) + '</span>' +
      '</button>';
    }).join('');
    var fb = '';
    if (S.judged) {
      var ok = S.pick === q.a;
      fb = '<div class="ch-feedback ' + (ok ? 'is-ok' : 'is-bad') + '" id="chFeedback">' +
        '<p class="ch-verdict">' + (ok ? '答对了' + (S.combo > 1 ? '，当前连击 ' + S.combo : '') : '答错了，正确答案是 ' + 'ABCD'.charAt(q.a) + ' · ' + esc(q.o[q.a])) + '</p>' +
        (q.w ? '<p class="ch-why"><b>解析：</b>' + esc(q.w) + '</p>' : '') +
        '<p class="ch-src">出自 <a href="' + (l ? esc(l.href) : '#') + '">' + (l ? '第 ' + l.num + ' 课 · ' + esc(l.title) : '相关课程') + ' <span aria-hidden="true">→</span></a></p>' +
      '</div>';
    }
    var modeLabel = S.mode === 'daily' ? '每日挑战' : (S.mode === 'mock' ? '随机模考' : '错题重练');
    return '<div class="ch-run">' +
      '<div class="ch-run-top">' +
        '<span class="ch-step">' + modeLabel + ' · 第 ' + (S.i + 1) + ' / ' + S.list.length + ' 题</span>' +
        '<span class="ch-run-meta">' +
          '<span class="ch-combo' + (S.combo > 1 ? ' is-hot' : '') + '">连击 x' + S.combo + '</span>' +
          '<span class="ch-timer" id="chTimer">' + fmtMs(Date.now() - S.t0) + '</span>' +
          '<button type="button" class="btn-sm" data-ch-quit>退出</button>' +
        '</span>' +
      '</div>' +
      '<ol class="ch-dots" aria-hidden="true">' + dots + '</ol>' +
      '<p class="ch-q-src">' + esc(trackName[q.tr] || '随堂测验') + ' · 随堂测验</p>' +
      '<h2 class="ch-q" id="chQTitle" tabindex="-1">' + esc(q.q) + '</h2>' +
      '<div class="ch-opts" role="group" aria-labelledby="chQTitle">' + opts + '</div>' +
      fb +
      '<div class="ch-actions">' +
        '<span class="ch-hint">' + (S.judged ? '' : '提示：也可以按键盘 <kbd>1</kbd>–<kbd>4</kbd> 作答') + '</span>' +
        (S.judged ? '<button type="button" class="btn btn-primary" data-ch-next>' + (S.i === S.list.length - 1 ? '查看成绩' : '下一题') + ' <span aria-hidden="true">→</span></button>' : '') +
      '</div>' +
    '</div>';
  }

  /* ---------- 视图：成绩 ---------- */
  function verdictOf(r) {
    var p = r.n ? r.correct / r.n : 0;
    if (p === 1) return '全对！这部分内容你已经拿稳了，明天记得回来接着打卡。';
    if (p >= 0.8) return '非常稳，只差一点点就满分。';
    if (p >= 0.6) return '基础不错，把错题解析看一遍就更牢了。';
    if (p >= 0.4) return '已经有一半印象了，顺手把错题出处那节课再翻一翻。';
    return '别灰心：错题解析里都有出处，点进去看两分钟就是收获。';
  }
  function resultView(r) {
    var modeLabel = r.mode === 'daily' ? '每日挑战' : (r.mode === 'mock' ? '随机模考' : '错题重练');
    var missedHtml;
    if (r.missed.length) {
      missedHtml = '<div class="ch-review">' +
        '<h3>错题回顾（' + r.missed.length + '）</h3>' +
        '<ol>' + r.missed.map(function (q) {
          var l = lessonById[q.l];
          return '<li class="ch-review-item">' +
            '<p class="ch-review-q">' + esc(q.q) + '</p>' +
            '<p class="ch-review-a"><b>正确答案：</b>' + 'ABCD'.charAt(q.a) + ' · ' + esc(q.o[q.a]) + '</p>' +
            (q.w ? '<p class="ch-review-w">' + esc(q.w) + '</p>' : '') +
            (l ? '<a class="ch-review-link" href="' + esc(l.href) + '">去看第 ' + l.num + ' 课 · ' + esc(l.title) + ' <span aria-hidden="true">→</span></a>' : '') +
          '</li>';
        }).join('') + '</ol>' +
      '</div>';
    } else {
      missedHtml = '<p class="ch-review-empty">这一轮没有错题，漂亮。</p>';
    }
    var again = r.mode === 'wrong' ? '' :
      '<button type="button" class="btn btn-ghost btn-sm" data-ch-start="' + r.mode + '">' + (r.mode === 'daily' ? '再练一次今日题' : '再来一组模考') + '</button>';
    return '<div class="ch-result">' +
      '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + modeLabel + ' · 成绩</p>' +
      '<p class="ch-score" aria-hidden="true"><b id="chScore">' + r.correct + '</b><span>/ ' + r.n + '</span></p>' +
      '<h2 class="ch-result-title" tabindex="-1">答对 ' + r.correct + ' / ' + r.n + ' 题 · 用时 ' + fmtMs(r.ms) + ' · 最长连击 ' + r.combo + '</h2>' +
      '<p class="ch-result-note' + (r.newRecord && r.mode !== 'wrong' ? ' is-new' : '') + '">' + esc(r.note) + '</p>' +
      '<p class="ch-result-verdict">' + verdictOf(r) + '</p>' +
      '<div class="btn-row ch-result-actions">' +
        (r.mode === 'daily' ? '<button type="button" class="btn btn-primary btn-sm" data-ch-share>复制成绩晒一晒</button>' : '') +
        (r.mode !== 'daily' ? '<button type="button" class="btn btn-primary btn-sm" data-ch-start="daily">去做今日挑战</button>' : '') +
        again +
        '<button type="button" class="btn btn-ghost btn-sm" data-ch-idle>返回模式选择</button>' +
        '<a class="btn btn-ghost btn-sm" href="record.html">看学习记录</a>' +
      '</div>' +
      missedHtml +
    '</div>';
  }

  /* ---------- 流程 ---------- */
  function focusQ() {
    var h = stage.querySelector('#chQTitle');
    if (h) h.focus();
  }
  function start(mode) {
    var list;
    if (mode === 'daily') list = dailyList(CH.dateKey());
    else if (mode === 'mock') list = mockList();
    else list = wrongList();
    if (!list.length) {
      toast(mode === 'wrong' ? '错题本已经清空了，去挑战或模考吧' : '题库暂时没有题目');
      return;
    }
    stopTimer();
    S = { mode: mode, list: list, i: 0, pick: null, judged: false, correct: 0, combo: 0, bestCombo: 0, answers: [], missed: [], t0: Date.now() };
    startTimer();
    stage.innerHTML = runView();
    announce('开始' + (mode === 'daily' ? '每日挑战' : mode === 'mock' ? '随机模考' : '错题重练') + '，共 ' + list.length + ' 题');
    focusQ();
  }
  function pick(idx) {
    if (!S || S.judged) return;
    var q = S.list[S.i];
    if (idx < 0 || idx >= q.o.length) return;
    var ok = idx === q.a;
    S.pick = idx;
    S.judged = true;
    S.combo = ok ? S.combo + 1 : 0;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    S.answers.push({ k: q.k, ok: ok });
    if (ok) {
      S.correct++;
      CH.markWrong(q.k, false);
    } else {
      CH.markWrong(q.k, true);
      S.missed.push(q);
    }
    paintStats();
    stage.innerHTML = runView();
    announce(ok ? '回答正确' + (S.combo > 1 ? '，连击 ' + S.combo : '') : '回答错误，正确答案是 ' + 'ABCD'.charAt(q.a));
    var nx = stage.querySelector('[data-ch-next]');
    if (nx) nx.focus();
  }
  function next() {
    if (!S || !S.judged) return;
    if (S.i < S.list.length - 1) {
      S.i++;
      S.judged = false;
      S.pick = null;
      stage.innerHTML = runView();
      announce('第 ' + (S.i + 1) + ' 题');
      focusQ();
    } else {
      finish();
    }
  }
  function finish() {
    stopTimer();
    var ms = Date.now() - S.t0;
    var n = S.list.length;
    var rec = { c: S.correct, n: n, ms: ms, combo: S.bestCombo };
    var before = CH.summary();
    var newRecord = false;
    var note = '';
    if (S.mode === 'daily') {
      var prev = before.todayRec;
      CH.recordDay(CH.dateKey(), rec);
      var sm = CH.summary();
      newRecord = !prev || rec.c > prev.c || (rec.c === prev.c && rec.ms < (prev.ms || Infinity));
      note = '今日打卡成功 ✓ 已连续打卡 ' + sm.streak + ' 天（累计 ' + sm.totalDays + ' 天）';
    } else if (S.mode === 'mock') {
      var was = before.best.mock || 0;
      CH.recordMock(rec.c, n, rec.combo);
      newRecord = rec.c > was;
      note = newRecord ? '刷新了模考最佳成绩：' + rec.c + ' / ' + n + '（模考不计入打卡）' : '模考最佳成绩：' + Math.max(was, rec.c) + ' / ' + n + '（模考不计入打卡）';
    } else {
      var left = CH.summary().wrongCount;
      note = '错题重练完成：' + (S.missed.length ? '还有 ' + S.missed.length + ' 道没答对，' : '') + '错题本还剩 ' + left + ' 道';
    }
    lastResult = { mode: S.mode, correct: S.correct, n: n, ms: ms, combo: S.bestCombo, note: note, newRecord: newRecord, missed: S.missed.slice() };
    S = null;
    paintStats();
    stage.innerHTML = resultView(lastResult);
    announce('挑战结束，答对 ' + lastResult.correct + ' 题，共 ' + lastResult.n + ' 题');
    var head = stage.querySelector('.ch-result-title');
    if (head) head.focus();
  }
  function share() {
    if (!lastResult) return;
    var url = window.location.href.split('#')[0];
    var txt = '我在 LinkSeep 每日挑战答对 ' + lastResult.correct + '/' + lastResult.n + ' 题，用时 ' + fmtMs(lastResult.ms) +
      '，最长连击 ' + lastResult.combo + '。已连续打卡 ' + CH.streak() + ' 天，你也来试试：' + url;
    var copy = window.LSCopy;
    if (!copy) { toast('当前浏览器不支持复制，请手动复制地址栏链接'); return; }
    copy(txt).then(function () { toast('成绩已复制，发给同学一起打卡'); })
      .catch(function () { toast('复制失败，请手动复制地址栏链接'); });
  }

  /* ---------- 交互 ---------- */
  stage.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-ch-start],[data-ch-opt],[data-ch-next],[data-ch-quit],[data-ch-idle],[data-ch-share]') : null;
    if (!t || !stage.contains(t)) return;
    if (t.hasAttribute('data-ch-start')) { start(t.getAttribute('data-ch-start')); return; }
    if (t.hasAttribute('data-ch-opt')) { pick(Number(t.getAttribute('data-ch-opt'))); return; }
    if (t.hasAttribute('data-ch-next')) { next(); return; }
    if (t.hasAttribute('data-ch-quit')) {
      stopTimer();
      S = null;
      stage.innerHTML = idleView();
      announce('已退出本次挑战');
      var b = stage.querySelector('[data-ch-start="daily"]');
      if (b) b.focus();
      return;
    }
    if (t.hasAttribute('data-ch-idle')) {
      stage.innerHTML = idleView();
      var b2 = stage.querySelector('[data-ch-start="daily"]');
      if (b2) b2.focus();
      return;
    }
    if (t.hasAttribute('data-ch-share')) { share(); }
  });

  document.addEventListener('keydown', function (e) {
    if (!S || S.judged) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    var n = '1234'.indexOf(e.key);
    if (n !== -1 && n < S.list[S.i].o.length) { e.preventDefault(); pick(n); }
  });

  paintStats();
  stage.innerHTML = idleView();
})();
