/* =========================================================
   LinkSeep Team · 首页「今日学习台」 engage.js
   ---------------------------------------------------------
   · 继续学习：按本地进度显示上一节 / 下一节未完成课程与完成度
   · 每日挑战：今日是否已打卡、连续打卡天数、一键进入
   · 方向测评：显示上次测评推荐的路线
   全部只读 localStorage，不写任何进度；没有数据时保留静态文案
   ========================================================= */
(function () {
  'use strict';

  var P = window.LSProgress;
  var CH = window.LSChallenge;
  var root = document.querySelector('.home-engage');
  if (!root || !P) return;
  var catalog = P.catalog || {};

  /* ---------- 继续学习 ---------- */
  var resume = root.querySelector('[data-engage="resume"]');
  if (resume) {
    var st = P.stats();
    var total = st.total || (catalog.lessons || []).length || 0;
    var done = st.done || 0;
    var title = resume.querySelector('.engage-title');
    var text = resume.querySelector('[data-engage-resume-text]');
    var meta = resume.querySelector('[data-engage-resume-meta]');
    var bar = resume.querySelector('[data-engage-resume-bar]');
    var barFill = bar ? bar.querySelector('i') : null;
    var cta = resume.querySelector('[data-engage-resume-cta]');
    var last = P.state.last ? P.lessonById(P.state.last) : null;
    var target = null;
    if (last && !P.state.done[last.id]) target = last;
    else if (st.nextLesson) target = st.nextLesson;
    var pct = total ? Math.round(done / total * 100) : 0;

    var trackOf = null;
    (catalog.tracks || []).forEach(function (t) { if (target && t.id === target.track) trackOf = t; });
    if (trackOf) resume.style.setProperty('--c', trackOf.accent || '#7fe2ff');

    if (bar) {
      bar.setAttribute('aria-valuenow', String(pct));
      bar.setAttribute('aria-valuetext', '已完成 ' + done + ' / ' + total + ' 节，' + pct + '%');
      bar.style.setProperty('--c', trackOf ? (trackOf.accent || '#7fe2ff') : '#7fe2ff');
    }
    if (barFill) barFill.style.width = pct + '%';

    if (!done) {
      if (text) text.textContent = '还没有学习记录：打开任意一节课，读完或做完练习就会自动记在这里。';
      if (meta) meta.textContent = '已完成 0 / ' + total + ' 节 · 从任意一节开始都行';
      if (cta) { cta.setAttribute('href', 'learn-web.html'); cta.innerHTML = '从第 1 课开始 <span aria-hidden="true">→</span>'; }
    } else if (!target) {
      if (title) title.textContent = total + ' 节课全部学完了';
      if (text) text.textContent = '厉害！学习记录里已经可以打印结业记录，或者去做结课大作业把作品放进展厅。';
      if (meta) meta.textContent = '已完成 ' + done + ' / ' + total + ' 节 · Lv.' + st.level + ' ' + st.levelTitle;
      if (cta) { cta.setAttribute('href', 'record.html'); cta.innerHTML = '查看结业记录 <span aria-hidden="true">→</span>'; }
    } else {
      var resumed = last && target === last;
      if (title) title.textContent = resumed ? '继续上次没学完的那一节' : '接着上次的进度往下学';
      if (text) text.textContent = (resumed ? '上次学到：' : '下一节：') + '第 ' + target.num + ' 课 · ' + target.title + '（约 ' + target.minutes + ' 分钟）';
      if (meta) meta.textContent = '已完成 ' + done + ' / ' + total + ' 节 · Lv.' + st.level + ' ' + st.levelTitle;
      if (cta) { cta.setAttribute('href', target.href); cta.innerHTML = (resumed ? '继续第 ' : '开始第 ') + target.num + ' 课 <span aria-hidden="true">→</span>'; }
    }
  }

  /* ---------- 每日挑战 ---------- */
  var daily = root.querySelector('[data-engage="daily"]');
  if (daily && CH) {
    var sm = CH.summary();
    var streakEl = daily.querySelector('[data-engage-streak]');
    var stateEl = daily.querySelector('[data-engage-daily-state]');
    var dailyText = daily.querySelector('[data-engage-daily-text]');
    var dailyCta = daily.querySelector('[data-engage-daily-cta]');
    var doneToday = !!sm.todayRec;
    daily.classList.toggle('is-done', doneToday);
    if (streakEl) streakEl.textContent = sm.streak;
    if (doneToday) {
      if (stateEl) stateEl.textContent = '今日已打卡 · 答对 ' + sm.todayRec.c + ' / ' + sm.todayRec.n;
      if (dailyCta) dailyCta.innerHTML = '再练一次今日题 <span aria-hidden="true">→</span>';
    } else if (sm.streak > 0) {
      if (stateEl) stateEl.textContent = '已连续 ' + sm.streak + ' 天，今天别断了';
    }
    if (dailyText && sm.wrongCount > 0) {
      dailyText.textContent = '题库里还有 ' + sm.wrongCount + ' 道错题没消化，做完今日 5 题再顺手重练一下。';
    }
  }

  /* ---------- 方向测评 ---------- */
  var finder = root.querySelector('[data-engage="finder"]');
  if (finder) {
    var saved = null;
    try { saved = JSON.parse(window.localStorage.getItem('linkseep.finder.v1') || 'null'); } catch (e) {}
    var MAP = { web: 'first-site', dify: 'ai-workflow', full: 'full-chain', tips: 'efficiency' };
    if (saved && saved.key && MAP[saved.key]) {
      var p = null;
      (catalog.paths || []).forEach(function (x) { if (x.id === MAP[saved.key]) p = x; });
      if (p) {
        if (p.accent) finder.style.setProperty('--c', p.accent);
        var fText = finder.querySelector('[data-engage-finder-text]');
        var fCta = finder.querySelector('[data-engage-finder-cta]');
        var fTitle = finder.querySelector('.engage-title');
        if (fTitle) fTitle.textContent = '上次推荐：' + p.name;
        if (fText) fText.textContent = '匹配起点：' + p.level + ' · ' + p.lessons + ' 节课 · ' + p.minutes + ' 分钟。目标没变就照这条走，变了就重测。';
        if (fCta) { fCta.setAttribute('href', 'finder.html'); fCta.innerHTML = '看我的测评结果 <span aria-hidden="true">→</span>'; }
      }
    }
  }
})();
