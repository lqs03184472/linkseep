/* =========================================================
   LinkSeep Cloud · 路线 B 前端适配器（window.LSCloud）
   ---------------------------------------------------------
   · 自动探测同源 / 配置的云端服务 GET /api/health
   · 有云端服务：构建产物或 ZIP 直接 FormData 流式上传到服务器
     （不在浏览器里解压、不塞 IndexedDB，支持进度回调），
     由服务端解压校验后托管，返回独立预览地址 previewUrl
   · 无云端服务（纯静态预览 / file://）：resolve(false)，调用方回退本地模式
   · 云端作品元数据 GET/POST /api/works，自动合并进 window.EXHIBITION.projects
     并派发 ls-cloud-works 事件，让其他访客也能在展厅与档案页看到作品
   配置方式（任选）：
     <meta name="ls-cloud-api" content="https://api.example.com">   （可选，默认同源）
     <meta name="ls-upload-token" content="口令">                    （可选）
     window.LS_CLOUD_CONFIG = { apiBase: '...', token: '...' }
   ========================================================= */
(function () {
  'use strict';

  var TOKEN_KEY = 'linkseep.cloud.token';

  function storageGet(k) {
    try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; }
  }
  function storageSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (e) {}
  }

  function cfg() {
    var c = (window.LS_CLOUD_CONFIG && typeof window.LS_CLOUD_CONFIG === 'object') ? window.LS_CLOUD_CONFIG : {};
    var meta = document.querySelector ? document.querySelector('meta[name="ls-cloud-api"]') : null;
    var tokMeta = document.querySelector ? document.querySelector('meta[name="ls-upload-token"]') : null;
    var apiBase = c.apiBase != null ? c.apiBase : (meta ? meta.getAttribute('content') : (window.LS_CLOUD_API_BASE || ''));
    apiBase = String(apiBase || '').trim().replace(/\/+$/, '');
    var token = c.token || (tokMeta && tokMeta.getAttribute('content')) || storageGet(TOKEN_KEY) || '';
    return { apiBase: apiBase, token: String(token || '').trim() };
  }

  function url(path) {
    return cfg().apiBase + path;
  }

  function authHeaders() {
    var t = cfg().token;
    return t ? { 'X-Ls-Token': t } : {};
  }

  function askToken() {
    if (typeof window.prompt !== 'function') return '';
    var t = window.prompt('该站点启用了云端上传口令，请输入口令（仅保存在当前浏览器）：', '');
    if (t && t.trim()) {
      storageSet(TOKEN_KEY, t.trim());
      return t.trim();
    }
    return '';
  }

  /* ---------- 探测云端服务 ---------- */
  var healthPromise = null;
  function health(force) {
    if (healthPromise && !force) return healthPromise;
    if (typeof fetch !== 'function') { healthPromise = Promise.resolve(null); return healthPromise; }
    if (window.location && window.location.protocol === 'file:' && !cfg().apiBase) {
      healthPromise = Promise.resolve(null);
      return healthPromise;
    }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } }, 2500);
    healthPromise = fetch(url('/api/health'), {
      method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store',
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (d) {
      return (d && d.ok && d.name === 'linkseep-cloud') ? d : null;
    }).catch(function () { return null; }).then(function (d) {
      clearTimeout(timer);
      return d;
    });
    return healthPromise;
  }

  function isAvailable() {
    return health().then(function (h) { return !!h; });
  }

  /* ---------- 上传构建产物 / ZIP ---------- */
  function relPathOf(f) {
    return f._lsRelPath || f.webkitRelativePath || f.relativePath || f.name || 'file';
  }

  function uploadOnce(files, opts, tokenOverride) {
    opts = opts || {};
    var list = Array.prototype.slice.call(files || []).filter(Boolean);
    if (!list.length) return Promise.reject(Object.assign(new Error('没有可上传的文件'), { code: 'EMPTY' }));
    var fd = new FormData();
    var isZip = list.length === 1 && /\.zip$/i.test(list[0].name || '');
    if (isZip) {
      fd.append('archive', list[0], list[0].name || 'project.zip');
    } else {
      for (var i = 0; i < list.length; i++) {
        fd.append('files', list[i], relPathOf(list[i]));
      }
    }
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url('/api/projects'), true);
      var h = authHeaders();
      if (tokenOverride) h['X-Ls-Token'] = tokenOverride;
      Object.keys(h).forEach(function (k) { xhr.setRequestHeader(k, h[k]); });
      if (xhr.upload && typeof opts.onProgress === 'function') {
        xhr.upload.onprogress = function (ev) {
          if (ev.lengthComputable) opts.onProgress(ev.loaded, ev.total);
        };
        xhr.upload.onload = function () {
          if (typeof opts.onServer === 'function') opts.onServer();
        };
      }
      function fail(status, msg, code) {
        var e = new Error(msg || '上传失败，请稍后重试');
        e.status = status || 0;
        e.code = code || 'UPLOAD_FAILED';
        reject(e);
      }
      xhr.onerror = function () { fail(0, '无法连接云端托管服务，请检查网络或稍后重试', 'NETWORK'); };
      xhr.ontimeout = function () { fail(0, '上传超时，请检查网络后重试', 'TIMEOUT'); };
      xhr.onabort = function () { fail(0, '上传已取消', 'ABORTED'); };
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText || '{}'); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && data && data.ok && data.project) {
          resolve(data.project);
          return;
        }
        fail(xhr.status, (data && data.error) || ('上传失败（HTTP ' + xhr.status + '）'), (data && data.code) || 'UPLOAD_FAILED');
      };
      xhr.send(fd);
    });
  }

  function uploadProject(files, opts) {
    opts = opts || {};
    return health().then(function (h) {
      if (!h) {
        var e = new Error('当前未检测到云端托管服务');
        e.code = 'NO_CLOUD';
        throw e;
      }
      var list = Array.prototype.slice.call(files || []).filter(Boolean);
      var total = list.reduce(function (a, f) { return a + (f.size || 0); }, 0);
      if (h.maxUploadBytes && total > h.maxUploadBytes && !(list.length === 1 && /\.zip$/i.test(list[0].name || ''))) {
        var e2 = new Error('项目总体积约 ' + (total / 1048576).toFixed(1) + 'MB，超过云端单次上传上限 ' + Math.round(h.maxUploadBytes / 1048576) + 'MB');
        e2.code = 'TOO_LARGE';
        throw e2;
      }
      return uploadOnce(list, opts).catch(function (err) {
        if (err && err.code === 'AUTH_REQUIRED') {
          var tok = askToken();
          if (tok) return uploadOnce(list, opts, tok);
        }
        throw err;
      });
    });
  }

  /* ---------- 云端发布作品元数据 ---------- */
  function publishWork(work, isRetry) {
    var body = JSON.stringify(work || {});
    return fetch(url('/api/works'), {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'Accept': 'application/json' }, authHeaders()),
      body: body
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.ok && d && d.ok) return d.work;
        var e = new Error((d && d.error) || '云端保存失败');
        e.status = r.status;
        e.code = (d && d.code) || 'CLOUD_FAILED';
        if (e.code === 'AUTH_REQUIRED' && !isRetry) {
          var tok = askToken();
          if (tok) return publishWork(work, true);
        }
        throw e;
      });
    });
  }

  function deleteWork(id) {
    return fetch(url('/api/works/' + encodeURIComponent(id)), {
      method: 'DELETE', headers: authHeaders()
    }).then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); });
  }

  function fetchWorks() {
    return fetch(url('/api/works'), { headers: { 'Accept': 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { ok: false, works: [] }; })
      .then(function (d) { return (d && Array.isArray(d.works)) ? d.works : []; })
      .catch(function () { return []; });
  }

  /* 合并云端作品到 window.EXHIBITION.projects 并通知页面重绘 */
  var syncPromise = null;
  function syncWorks() {
    if (syncPromise) return syncPromise;
    var EX = window.EXHIBITION;
    if (!EX || !Array.isArray(EX.projects)) return Promise.resolve([]);
    syncPromise = health().then(function (h) {
      if (!h) return [];
      return fetchWorks().then(function (works) {
        if (!works.length) return [];
        var norm = (window.LSCommunity && typeof window.LSCommunity.normalize === 'function')
          ? window.LSCommunity.normalize
          : function (x) { return x; };
        var added = [];
        works.forEach(function (w) {
          if (!w || !w.id) return;
          var exists = EX.projects.some(function (p) { return p && p.id === w.id; });
          if (exists) return;
          var clean = norm(w);
          EX.projects.push(clean);
          added.push(clean);
        });
        if (added.length || works.length) {
          try {
            window.dispatchEvent(new CustomEvent('ls-cloud-works', { detail: { works: works, added: added } }));
          } catch (e) {
            var ev = document.createEvent('CustomEvent');
            ev.initCustomEvent('ls-cloud-works', false, false, { works: works, added: added });
            window.dispatchEvent(ev);
          }
        }
        return works;
      });
    }).catch(function () { return []; });
    return syncPromise;
  }

  window.LSCloud = {
    cfg: cfg,
    health: health,
    isAvailable: isAvailable,
    uploadProject: uploadProject,
    publishWork: publishWork,
    deleteWork: deleteWork,
    fetchWorks: fetchWorks,
    syncWorks: syncWorks,
    resetCache: function () { healthPromise = null; syncPromise = null; }
  };

  /* 带 EXHIBITION 的页面（work.html / 展厅等）启动即自动同步云端作品 */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { syncWorks(); });
  } else {
    syncWorks();
  }
})();
