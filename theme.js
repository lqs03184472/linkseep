/* =========================================================
   LinkSeep Team · 主题初始化（在 <head> 中同步加载，避免闪屏）
   ---------------------------------------------------------
   · 偏好保存在 localStorage['linkseep.theme']（light | dark）
   · 没有手动选择时跟随系统 prefers-color-scheme（默认暗色）
   · 展厅 gallery.html 固定在暗色剧场，通过 <html data-fixed-theme="dark"> 声明；
     发布页 publish.html 与关于页 about.html 跟主页一致，跟随用户主题偏好
   · 对外暴露 window.LSTheme：get() / set(mode) / toggle()
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'linkseep.theme';
  var root = document.documentElement;
  var fixed = root.getAttribute('data-fixed-theme') === 'dark';

  function stored() {
    try {
      var v = window.localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : '';
    } catch (e) { return ''; }
  }

  function systemMode() {
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch (e) { return 'dark'; }
  }

  function apply(mode, persist) {
    if (fixed) mode = 'dark';
    root.setAttribute('data-theme', mode);
    root.style.colorScheme = mode;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#f2f6fc' : '#05070d');
    if (persist) {
      try { window.localStorage.setItem(KEY, mode); } catch (e) {}
    }
    try { document.dispatchEvent(new CustomEvent('ls:theme', { detail: { theme: mode } })); } catch (e) {}
    return mode;
  }

  var current = fixed ? 'dark' : (stored() || systemMode());
  apply(current, false);

  try {
    var mq = window.matchMedia('(prefers-color-scheme: light)');
    var onChange = function () {
      if (!fixed && !stored()) apply(systemMode(), false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}

  window.LSTheme = {
    fixed: fixed,
    get: function () { return root.getAttribute('data-theme') || 'dark'; },
    set: function (mode) { return apply(mode === 'light' ? 'light' : 'dark', true); },
    toggle: function () { return apply(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light', true); }
  };
})();
