/* =========================================================
   轻量代码编辑器增强（零依赖，离线 / file:// 可用）
   ---------------------------------------------------------
   给 <textarea data-code-editor> 补上：
   · 行号栏（与输入区同步滚动，aria-hidden）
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

  function enhance(ta) {
    if (!ta || ta.getAttribute('data-editor-ready') === '1') return null;
    ta.setAttribute('data-editor-ready', '1');
    var wrap = document.createElement('div');
    wrap.className = 'ed-wrap';
    ta.parentNode.insertBefore(wrap, ta);
    var gutter = document.createElement('div');
    gutter.className = 'ed-gutter';
    gutter.setAttribute('aria-hidden', 'true');
    wrap.appendChild(gutter);
    wrap.appendChild(ta);
    GUTTER_OF.set(ta, gutter);

    ta.addEventListener('keydown', onKeydown);
    ta.addEventListener('input', function () { syncGutter(ta); });
    ta.addEventListener('scroll', function () { gutter.scrollTop = ta.scrollTop; }, { passive: true });
    ta.addEventListener('focus', function () { syncGutter(ta); });
    gutter.addEventListener('click', function () { try { ta.focus(); } catch (e) {} });
    syncGutter(ta);
    return gutter;
  }

  function enhanceAll(root) {
    var list = (root || document).querySelectorAll('textarea[data-code-editor]');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
  }

  window.LSEditor = {
    enhance: enhance,
    enhanceAll: enhanceAll,
    refresh: function (ta) { if (ta) syncGutter(ta); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { enhanceAll(document); });
  else enhanceAll(document);
})();
