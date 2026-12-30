/* =========================================================
   LinkSeep Team · 结课项目进度 paths.js
   ---------------------------------------------------------
   · 勾选结课大作业的 5 个步骤与 5 条自检清单
   · 进度保存在 linkseep.paths.v1 = { v:1, capstone:{ steps:{0:true}, checks:{0:true} } }
   · 记录页与全量备份都读取这份数据
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'linkseep.paths.v1';
  var steps = [].slice.call(document.querySelectorAll('[data-cap-step]'));
  var checks = [].slice.call(document.querySelectorAll('[data-cap-check]'));
  if (!steps.length && !checks.length) return;

  var textEl = document.getElementById('capProgressText');
  var bar = document.getElementById('capBar');
  var note = document.getElementById('capProgressNote');

  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      var c = s && s.capstone;
      return {
        steps: c && c.steps && typeof c.steps === 'object' ? c.steps : {},
        checks: c && c.checks && typeof c.checks === 'object' ? c.checks : {}
      };
    } catch (e) { return { steps: {}, checks: {} }; }
  }
  function write(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, capstone: state, updatedAt: new Date().toISOString() }));
    } catch (e) {}
  }

  var state = read();
  var total = steps.length + checks.length;
  if (!total) return;

  function paint() {
    var ns = 0, nc = 0;
    steps.forEach(function (el, i) {
      var on = !!(state.steps && state.steps[i]);
      el.checked = on;
      if (on) ns += 1;
      var li = el.closest ? el.closest('.cap-step') : null;
      if (li) li.classList.toggle('is-done', on);
    });
    checks.forEach(function (el, i) {
      var on = !!(state.checks && state.checks[i]);
      el.checked = on;
      if (on) nc += 1;
      var li = el.closest ? el.closest('li') : null;
      if (li) li.classList.toggle('is-done', on);
    });
    var done = ns + nc;
    if (textEl) textEl.textContent = '已完成 ' + done + ' / ' + total + '（步骤 ' + ns + '/' + steps.length + ' · 自检清单 ' + nc + '/' + checks.length + '）';
    if (bar) {
      bar.setAttribute('aria-valuemax', String(total));
      bar.setAttribute('aria-valuenow', String(done));
      bar.setAttribute('aria-valuetext', '已完成 ' + done + ' / ' + total);
      var fill = bar.querySelector('i');
      if (fill) fill.style.width = Math.round((done / total) * 100) + '%';
    }
    if (note) {
      if (done === total) {
        note.textContent = '全部完成！你的结课项目已经达标，去发布页提交作品档案吧。';
        note.classList.add('is-all');
      } else {
        note.textContent = '勾选已完成的步骤与清单项，进度会自动保存在当前浏览器；全部完成后可以到发布页投稿。';
        note.classList.remove('is-all');
      }
    }
    return { steps: ns, checks: nc, done: done, total: total };
  }

  function onChange(e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('cap-check')) return;
    var si = t.getAttribute('data-cap-step');
    var ci = t.getAttribute('data-cap-check');
    if (si != null) {
      state.steps = state.steps || {};
      if (t.checked) state.steps[si] = true; else delete state.steps[si];
    }
    if (ci != null) {
      state.checks = state.checks || {};
      if (t.checked) state.checks[ci] = true; else delete state.checks[ci];
    }
    write(state);
    var p = paint();
    if (window.LSToast) {
      if (t.checked && p.done === p.total) window.LSToast('结课项目已全部完成，去发布页投稿吧');
      else if (t.checked) window.LSToast('进度已保存：' + p.done + ' / ' + p.total);
    }
  }

  steps.concat(checks).forEach(function (el) { el.addEventListener('change', onChange); });

  var resetBtn = document.getElementById('capReset');
  if (resetBtn) resetBtn.addEventListener('click', function () {
    if (!window.confirm('清空结课项目的全部勾选进度？')) return;
    state = { steps: {}, checks: {} };
    write(state);
    paint();
    if (window.LSToast) window.LSToast('已清空结课项目进度');
  });

  window.LSPaths = {
    state: function () { return state; },
    progress: function () { return { steps: steps.length, checks: checks.length, total: total }; }
  };

  paint();
})();
