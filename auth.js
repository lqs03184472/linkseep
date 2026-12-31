/* =========================================================
   LinkSeep Team · 用户注册 / 登录 / 账号会话（本地账号体系 auth.js）
   ---------------------------------------------------------
   · 登录方式：邮箱 + 密码；注册需要 用户名 + 邮箱 + 密码 + 确认密码（昵称默认取用户名，可在「我的账号」修改）
   · 云端模式：检测到同源 /api/health（LinkSeep Cloud 后端）时，注册 / 登录 / 会话校验 /
     修改昵称 / 绑定或换绑邮箱 / 退出走 /api/auth/*，账号保存在服务端（Neon 或本地文件），密码只在服务端
     以 scrypt 加盐哈希保存；浏览器 localStorage 仅保存随机会话 token 与公开资料快照
   · 本地模式：无后端（file:// 或纯静态托管）时回退到本机账号，保存在
     localStorage['linkseep.auth.users.v1']，仅适合离线演示，换设备需重新注册
   · 历史兼容：云端上线前注册的账号（无邮箱、仅用户名）仍可在「邮箱」框输入原用户名 / 昵称登录
   · 顶栏自动注入「我的收藏」快捷入口与「登录 / 注册」按钮，并挂载登录/注册与账号菜单弹窗
   · 登录后收藏与点赞按账号隔离（interact.js 读取当前登录用户），评论默认使用账号昵称
   ========================================================= */
(function () {
  'use strict';

  var USERS_KEY = 'linkseep.auth.users.v1';
  var SESS_KEY = 'linkseep.auth.session.v1';
  var CLOUD_KEY = 'linkseep.auth.cloud.v1';
  var SESS_SHORT = 24 * 60 * 60 * 1000;      // 1 天
  var SESS_LONG = 7 * 24 * 60 * 60 * 1000;   // 7 天
  var MAX_USERS = 500;

  /* ---------- 云端账号状态（页面启动时乐观读取快照，再向服务端校验） ---------- */
  var isHttp = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
  var cloud = { available: false, checked: false, mode: '', token: '', user: null, until: 0 };
  var cloudResolve = null;
  var cloudReady = new Promise(function (resolve) { cloudResolve = resolve; });
  var onCloudChange = null;
  var booted = false;

  var HEART_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 20.4s-7.6-4.7-9.4-9.3C1.2 7.4 3.4 4.2 7 4.2c2.2 0 3.8 1.2 5 2.9 1.2-1.7 2.8-2.9 5-2.9 3.6 0 5.8 3.2 4.4 6.9-1.8 4.6-9.4 9.3-9.4 9.3z"/></svg>';
  var USER_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 19.6c1.3-3.4 4-5.1 7.2-5.1s5.9 1.7 7.2 5.1"/></svg>';

  /* ---------- 纯 JS SHA-256（兼容 file:// 与非安全上下文，不依赖 crypto.subtle） ---------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256(str) {
    var bytes = new TextEncoder().encode(String(str));
    var len = bytes.length;
    var bitLenHi = Math.floor((len * 8) / 0x100000000);
    var bitLenLo = (len * 8) >>> 0;
    var paddedLen = (((len + 9 + 63) >> 6) << 6);
    var buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[len] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);
    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a,
        h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Int32Array(64);
    for (var off = 0; off < paddedLen; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (var t = 16; t < 64; t++) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var j = 0; j < 64; j++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[j] + w[j]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    var out = [h0, h1, h2, h3, h4, h5, h6, h7].map(function (n) {
      return ('00000000' + (n >>> 0).toString(16)).slice(-8);
    });
    return out.join('');
  }
  function passHash(pass, salt) {
    var h = sha256(salt + '|linkseep-user|' + pass);
    for (var i = 0; i < 600; i++) h = sha256(h + ':' + salt + ':' + i);
    return h;
  }
  function randomSalt() {
    var arr = new Uint8Array(12);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (var i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(arr, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  /* ---------- 小工具 ---------- */
  function str(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, max || 60);
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function keyOf(u) { return String(u || '').trim().toLowerCase(); }
  function validUsername(u) { return /^[a-zA-Z][a-zA-Z0-9_]{3,19}$/.test(u); }
  function normEmail(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function validEmail(e) {
    if (!e || e.length > 254 || e.indexOf('..') >= 0) return false;
    var at = e.indexOf('@');
    if (at <= 0 || at !== e.lastIndexOf('@')) return false;
    var local = e.slice(0, at), domain = e.slice(at + 1);
    if (local.length > 64 || local.charAt(0) === '.' || local.charAt(local.length - 1) === '.') return false;
    return /^[a-z0-9._%+-]+$/.test(local) && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain);
  }
  function emailError(raw) {
    var e = normEmail(raw);
    if (!e) return '请输入邮箱地址。';
    if (!validEmail(e)) return '邮箱格式不正确，请填写类似 name@example.com 的邮箱。';
    return '';
  }
  function toast(msg) { if (window.LSToast) window.LSToast(msg); }
  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); } catch (e) {}
  }

  /* ---------- 存储 ---------- */
  function readStore() {
    var raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(USERS_KEY) || 'null'); } catch (e) { raw = null; }
    var users = {};
    if (raw && raw.users && typeof raw.users === 'object') {
      Object.keys(raw.users).forEach(function (k) {
        var u = raw.users[k];
        if (!u || typeof u !== 'object' || typeof u.pass !== 'string') return;
        users[keyOf(u.username || k)] = {
          username: str(u.username || k, 20),
          name: str(u.name || u.username || k, 16) || str(u.username || k, 20),
          email: normEmail(str(u.email, 254)),
          salt: str(u.salt, 40),
          pass: str(u.pass, 80),
          createdAt: typeof u.createdAt === 'string' ? u.createdAt : '',
          lastLoginAt: typeof u.lastLoginAt === 'string' ? u.lastLoginAt : '',
          blocked: !!u.blocked
        };
      });
    }
    return { v: 1, users: users };
  }
  function writeStore(data) {
    try { window.localStorage.setItem(USERS_KEY, JSON.stringify(data)); return true; }
    catch (e) { return false; }
  }
  function readSession() {
    var s = null;
    try { s = JSON.parse(window.localStorage.getItem(SESS_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s.u !== 'string' || !(Number(s.until) > Date.now())) return null;
    return s;
  }
  function writeSession(ukey, remember) {
    try {
      window.localStorage.setItem(SESS_KEY, JSON.stringify({
        u: ukey, remember: !!remember, until: Date.now() + (remember ? SESS_LONG : SESS_SHORT)
      }));
    } catch (e) {}
  }
  function clearSession() {
    try { window.localStorage.removeItem(SESS_KEY); } catch (e) {}
  }
  function pub(u) {
    if (!u) return null;
    return { id: u.username.toLowerCase(), username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt, blocked: !!u.blocked };
  }

  /* ---------- 本地账号（兼容 file:// 与纯静态部署） ---------- */
  function localCurrent() {
    var s = readSession();
    if (!s) return null;
    var data = readStore();
    var u = data.users[keyOf(s.u)];
    if (!u || u.blocked) {
      if (u && u.blocked) clearSession();
      return null;
    }
    return pub(u);
  }

  function findLocalUser(data, account) {
    var acc = keyOf(account);
    if (!acc) return null;
    if (data.users[acc]) return data.users[acc];
    var ks = Object.keys(data.users);
    for (var i = 0; i < ks.length; i++) {
      var u0 = data.users[ks[i]];
      if (u0.email && u0.email.toLowerCase() === acc) return u0;
    }
    for (var j = 0; j < ks.length; j++) {
      if (data.users[ks[j]].name.toLowerCase() === acc) return data.users[ks[j]];
    }
    return null;
  }

  function localLogin(opts) {
    opts = opts || {};
    var acc = keyOf(opts.account);
    var pass = String(opts.password == null ? '' : opts.password);
    if (!acc || !pass) return { ok: false, error: '请输入邮箱与密码。', field: !acc ? 'account' : 'password' };
    var data = readStore();
    var u = findLocalUser(data, acc);
    if (!u) return { ok: false, error: '没有找到这个邮箱对应的账号，请检查邮箱或先注册。', field: 'account' };
    if (u.blocked) return { ok: false, error: '该账号已被管理员禁用，暂时无法登录。', field: 'account' };
    if (passHash(pass, u.salt) !== u.pass) return { ok: false, error: '邮箱或密码不正确，请重新输入。', field: 'password' };
    u.lastLoginAt = new Date().toISOString();
    writeStore(data);
    writeSession(u.username.toLowerCase(), opts.remember !== false);
    emit('ls-auth-change', { action: 'login', user: pub(u) });
    return { ok: true, user: pub(u) };
  }

  function localRegister(opts) {
    opts = opts || {};
    var rawU = String(opts.username == null ? '' : opts.username).trim();
    var ukey = keyOf(rawU);
    var email = normEmail(opts.email);
    var name = str(opts.name, 16) || rawU.slice(0, 16);
    var pass = String(opts.password == null ? '' : opts.password);
    if (!validUsername(ukey)) return { ok: false, error: '用户名需为 4–20 位，以字母开头，只能包含字母、数字或下划线。', field: 'username' };
    var eErr = emailError(opts.email);
    if (eErr) return { ok: false, error: eErr, field: 'email' };
    if (pass.length < 8) return { ok: false, error: '密码至少需要 8 位字符。', field: 'password' };
    if (pass.length > 64) return { ok: false, error: '密码最多 64 位字符。', field: 'password' };
    if (opts.confirm === undefined) return { ok: false, error: '请再次输入密码以确认。', field: 'confirm' };
    if (pass !== String(opts.confirm)) {
      return { ok: false, error: '两次输入的密码不一致，请重新确认。', field: 'confirm' };
    }
    var data = readStore();
    if (data.users[ukey]) return { ok: false, error: '用户名「' + rawU + '」已被注册，可直接登录或换一个用户名。', field: 'username' };
    var ks0 = Object.keys(data.users);
    for (var i0 = 0; i0 < ks0.length; i0++) {
      if (data.users[ks0[i0]].email && data.users[ks0[i0]].email.toLowerCase() === email) {
        return { ok: false, error: '邮箱「' + email + '」已被注册，可直接登录或换一个邮箱。', field: 'email' };
      }
    }
    if (Object.keys(data.users).length >= MAX_USERS) return { ok: false, error: '本机注册账号数已达上限（' + MAX_USERS + '）。' };
    var now = new Date().toISOString();
    var salt = randomSalt();
    var u = { username: ukey, name: name, email: email, salt: salt, pass: passHash(pass, salt), createdAt: now, lastLoginAt: now, blocked: false };
    data.users[ukey] = u;
    if (!writeStore(data)) return { ok: false, error: '保存账号失败：浏览器本地存储不可用或已满。' };
    writeSession(ukey, opts.remember !== false);
    emit('ls-auth-change', { action: 'register', user: pub(u) });
    return { ok: true, user: pub(u) };
  }

  function localChangeName(newName) {
    var cur = localCurrent();
    if (!cur) return { ok: false, error: '请先登录后再修改昵称。' };
    var v = str(newName, 16);
    if (!v) return { ok: false, error: '昵称不能为空。' };
    var data = readStore();
    if (!data.users[cur.id]) return { ok: false, error: '账号不存在。' };
    data.users[cur.id].name = v;
    if (!writeStore(data)) return { ok: false, error: '保存失败：本地存储不可用。' };
    emit('ls-auth-change', { action: 'profile', user: pub(data.users[cur.id]) });
    return { ok: true, user: pub(data.users[cur.id]) };
  }

  /* ---------- 云端账号（/api/auth/*） ---------- */
  function cloudApiBase() {
    try {
      var c = window.LS_CLOUD_CONFIG;
      if (c && typeof c.apiBase === 'string') return c.apiBase.replace(/\/+$/, '');
    } catch (e) {}
    return '';
  }
  function cloudUrl(path) { return cloudApiBase() + path; }

  function normCloudUser(u) {
    if (!u || typeof u !== 'object') return null;
    var uname = keyOf(u.username || u.id);
    if (!uname) return null;
    return {
      id: uname,
      username: uname,
      name: str(u.name || uname, 16) || uname,
      email: normEmail(u.email),
      createdAt: typeof u.createdAt === 'string' ? u.createdAt : '',
      blocked: false,
      cloud: true
    };
  }
  function pubCloud(u) { return u ? { id: u.id, username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt || '', blocked: false, cloud: true } : null; }

  function readCloudSnap() {
    try {
      var s = JSON.parse(window.localStorage.getItem(CLOUD_KEY) || 'null');
      if (s && typeof s.token === 'string' && s.token.length >= 20 && s.user && Number(s.until) > Date.now()) {
        var u = normCloudUser(s.user);
        if (u) return { token: s.token, user: u, until: Number(s.until) };
      }
    } catch (e) {}
    return null;
  }
  function saveCloudSnap(token, user, until) {
    try {
      window.localStorage.setItem(CLOUD_KEY, JSON.stringify({
        token: token,
        user: { id: user.id, username: user.username, name: user.name, email: user.email || '', createdAt: user.createdAt || '' },
        until: until
      }));
    } catch (e) {}
  }
  function loadCloudSnap() {
    var s = readCloudSnap();
    if (s) {
      cloud.token = s.token;
      cloud.user = s.user;
      cloud.until = s.until;
    } else {
      cloud.token = '';
      cloud.user = null;
      cloud.until = 0;
      try { window.localStorage.removeItem(CLOUD_KEY); } catch (e) {}
    }
  }
  function wipeCloudSession() {
    cloud.token = '';
    cloud.user = null;
    cloud.until = 0;
    try { window.localStorage.removeItem(CLOUD_KEY); } catch (e) {}
  }

  function current() {
    if (cloud.token && cloud.user) {
      if (cloud.until > Date.now()) return pubCloud(cloud.user);
      wipeCloudSession();
    }
    return localCurrent();
  }

  function cloudRequest(path, opts, timeoutMs) {
    opts = opts || {};
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = null;
    if (ctl && timeoutMs) timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, timeoutMs);
    var headers = { 'Accept': 'application/json' };
    if (opts.headers) Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    return fetch(cloudUrl(path), {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = {};
        try { d = t ? JSON.parse(t) : {}; } catch (e) { d = {}; }
        return { ok: r.ok, status: r.status, data: d || {} };
      });
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res;
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  function acceptCloudSession(data, remember) {
    var u = normCloudUser(data && data.user);
    if (!u || !data || typeof data.token !== 'string' || data.token.length < 20) {
      return { ok: false, error: '云端返回的账号信息不完整，请稍后重试。' };
    }
    var parsed = Date.parse(data.expiresAt || '');
    var until = !isNaN(parsed) ? parsed : (Date.now() + (remember === false ? SESS_SHORT : SESS_LONG));
    cloud.token = data.token;
    cloud.user = u;
    cloud.until = until;
    cloud.available = true;
    saveCloudSnap(data.token, u, until);
    clearSession(); /* 云端登录后清除本机旧会话，避免两套身份混淆 */
    return { ok: true, user: pubCloud(u) };
  }

  function cloudRegister(opts) {
    opts = opts || {};
    var rawU = String(opts.username == null ? '' : opts.username).trim();
    var ukey = keyOf(rawU);
    var email = normEmail(opts.email);
    var name = str(opts.name, 16) || rawU.slice(0, 16);
    var pass = String(opts.password == null ? '' : opts.password);
    if (!validUsername(ukey)) return Promise.resolve({ ok: false, error: '用户名需为 4–20 位，以字母开头，只能包含字母、数字或下划线。', field: 'username' });
    var eErr = emailError(opts.email);
    if (eErr) return Promise.resolve({ ok: false, error: eErr, field: 'email' });
    if (pass.length < 8) return Promise.resolve({ ok: false, error: '密码至少需要 8 位字符。', field: 'password' });
    if (pass.length > 64) return Promise.resolve({ ok: false, error: '密码最多 64 位字符。', field: 'password' });
    if (opts.confirm === undefined) return Promise.resolve({ ok: false, error: '请再次输入密码以确认。', field: 'confirm' });
    if (pass !== String(opts.confirm)) {
      return Promise.resolve({ ok: false, error: '两次输入的密码不一致，请重新确认。', field: 'confirm' });
    }
    var remember = opts.remember !== false;
    var body = { username: rawU, email: email, name: name, password: pass, confirm: pass, remember: remember };
    return cloudRequest('/api/auth/register', { method: 'POST', body: body }, 15000).then(function (res) {
      var d = res.data || {};
      if (res.ok && d.ok) {
        var acc = acceptCloudSession(d, remember);
        if (!acc.ok) return acc;
        emit('ls-auth-change', { action: 'register', user: acc.user });
        return { ok: true, user: acc.user };
      }
      return { ok: false, error: d.error || '注册失败，请稍后重试。', field: d.field, code: d.code };
    }).catch(function () {
      return { ok: false, error: '无法连接云端服务，请检查网络后重试。', code: 'NETWORK' };
    });
  }

  function findLocalAccount(account, password) {
    var data = readStore();
    var u = findLocalUser(data, account);
    if (!u || u.blocked) return null;
    if (passHash(password, u.salt) !== u.pass) return null;
    return u;
  }

  function cloudLogin(opts) {
    opts = opts || {};
    var account = String(opts.account == null ? '' : opts.account).trim();
    var pass = String(opts.password == null ? '' : opts.password);
    if (!account || !pass) return Promise.resolve({ ok: false, error: '请输入邮箱与密码。', field: !account ? 'account' : 'password' });
    var remember = opts.remember !== false;
    return cloudRequest('/api/auth/login', { method: 'POST', body: { account: account, password: pass, remember: remember } }, 15000).then(function (res) {
      var d = res.data || {};
      if (res.ok && d.ok) {
        var acc = acceptCloudSession(d, remember);
        if (!acc.ok) return acc;
        emit('ls-auth-change', { action: 'login', user: acc.user });
        return { ok: true, user: acc.user };
      }
      /* 手机等设备上的旧「本机账号」：云端登录失败但本机密码正确时，自动把该账号注册到云端，实现无感升级 */
      if (res.status === 401 && d.code === 'BAD_CREDENTIALS') {
        var local = findLocalAccount(account, pass);
        if (local) {
          if (!local.email) {
            return { ok: false, error: '这个本机账号还没有绑定邮箱，请切换到「注册新账号」用原用户名补充邮箱完成升级。', field: 'account', code: 'LEGACY_NO_EMAIL' };
          }
          return cloudRegister({ username: local.username, email: local.email, name: local.name, password: pass, confirm: pass, remember: remember }).then(function (r2) {
            if (r2 && r2.ok) return r2;
            if (r2 && (r2.code === 'USERNAME_TAKEN' || r2.code === 'EMAIL_TAKEN')) return { ok: false, error: '邮箱或密码不正确。', field: 'password', code: 'BAD_CREDENTIALS' };
            return r2 || { ok: false, error: '同步本机账号失败，请稍后重试。' };
          });
        }
      }
      return { ok: false, error: d.error || '登录失败，请稍后重试。', field: d.field, code: d.code };
    }).catch(function () {
      return { ok: false, error: '无法连接云端服务，请检查网络后重试。', code: 'NETWORK' };
    });
  }

  function cloudChangeName(newName) {
    var v = str(newName, 16);
    if (!v) return Promise.resolve({ ok: false, error: '昵称不能为空。' });
    if (!cloud.token) return Promise.resolve({ ok: false, error: '请先登录后再修改昵称。' });
    return cloudRequest('/api/auth/name', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cloud.token },
      body: { name: v }
    }, 10000).then(function (res) {
      var d = res.data || {};
      if (res.ok && d.ok && d.user) {
        var u = normCloudUser(d.user);
        if (u) {
          cloud.user = u;
          saveCloudSnap(cloud.token, u, cloud.until);
          emit('ls-auth-change', { action: 'profile', user: pubCloud(u) });
          return { ok: true, user: pubCloud(u) };
        }
      }
      if (res.status === 401) {
        wipeCloudSession();
        emit('ls-auth-change', { action: 'logout' });
        return { ok: false, error: '登录状态已失效，请重新登录。' };
      }
      return { ok: false, error: d.error || '保存昵称失败，请稍后重试。' };
    }).catch(function () {
      return { ok: false, error: '无法连接云端服务，请检查网络后重试。' };
    });
  }

  function cloudChangeEmail(email, password) {
    var eErr = emailError(email);
    if (eErr) return Promise.resolve({ ok: false, error: eErr, field: 'email' });
    var pass = String(password == null ? '' : password);
    if (!pass) return Promise.resolve({ ok: false, error: '请输入当前登录密码以确认身份。', field: 'password' });
    if (!cloud.token) return Promise.resolve({ ok: false, error: '请先登录后再修改邮箱。' });
    return cloudRequest('/api/auth/email', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + cloud.token },
      body: { email: normEmail(email), password: pass }
    }, 10000).then(function (res) {
      var d = res.data || {};
      if (res.ok && d.ok && d.user) {
        var u = normCloudUser(d.user);
        if (u) {
          cloud.user = u;
          saveCloudSnap(cloud.token, u, cloud.until);
          emit('ls-auth-change', { action: 'email', user: pubCloud(u) });
          return { ok: true, user: pubCloud(u) };
        }
      }
      if (res.status === 401) {
        wipeCloudSession();
        emit('ls-auth-change', { action: 'logout' });
        return { ok: false, error: '登录状态已失效，请重新登录。', code: 'UNAUTHENTICATED' };
      }
      return { ok: false, error: d.error || '保存邮箱失败，请稍后重试。', field: d.field, code: d.code };
    }).catch(function () {
      return { ok: false, error: '无法连接云端服务，请检查网络后重试。', code: 'NETWORK' };
    });
  }

  function changeEmail(email, password) {
    if (isHttp) {
      return cloudReady.then(function () {
        var cur = current();
        if (cloud.available && cloud.token && cur && cur.cloud) return cloudChangeEmail(email, password);
        return { ok: false, error: '只有已同步到云端的账号才能在这里绑定或换绑邮箱。', code: 'LOCAL_ONLY' };
      });
    }
    return Promise.resolve({ ok: false, error: '本机账号暂不支持修改邮箱，请先同步到云端。', code: 'LOCAL_ONLY' });
  }

  /* ---------- 对外账号 API（HTTP(S) 环境等待云端探测结果后再决定云端或本地） ---------- */
  function login(opts) {
    if (isHttp) return cloudReady.then(function () { return cloud.available ? cloudLogin(opts) : localLogin(opts); });
    return localLogin(opts);
  }

  function register(opts) {
    if (isHttp) return cloudReady.then(function () { return cloud.available ? cloudRegister(opts) : localRegister(opts); });
    return localRegister(opts);
  }

  function logout() {
    var tok = cloud.token;
    wipeCloudSession();
    clearSession();
    if (tok) {
      try {
        fetch(cloudUrl('/api/auth/logout'), {
          method: 'POST', headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store', keepalive: true
        }).catch(function () {});
      } catch (e) {}
    }
    emit('ls-auth-change', { action: 'logout' });
  }

  function listUsers() {
    var data = readStore();
    return Object.keys(data.users).map(function (k) {
      var u = data.users[k];
      return {
        key: k, username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt, blocked: !!u.blocked
      };
    }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }

  function setBlocked(username, blocked) {
    var data = readStore();
    var u = data.users[keyOf(username)];
    if (!u) return false;
    u.blocked = !!blocked;
    writeStore(data);
    if (u.blocked) {
      var cur = localCurrent();
      if (cur && cur.id === u.username.toLowerCase()) clearSession();
    }
    emit('ls-auth-change', { action: 'moderate', user: pub(u) });
    return true;
  }

  function changeName(newName) {
    if (isHttp) {
      return cloudReady.then(function () {
        var cur = current();
        if (cloud.available && cloud.token && cur && cur.cloud) return cloudChangeName(newName);
        return localChangeName(newName);
      });
    }
    return localChangeName(newName);
  }

  function favCount() {
    if (window.LSInteract && window.LSInteract.favIds) return window.LSInteract.favIds().length;
    try {
      var raw = JSON.parse(window.localStorage.getItem('linkseep.interact.v1') || 'null');
      var cur = current();
      var bucket = (cur && raw && raw.byUser && raw.byUser[cur.id]) ? raw.byUser[cur.id].favs : (raw ? raw.favs : null);
      return bucket && typeof bucket === 'object' ? Object.keys(bucket).length : 0;
    } catch (e) { return 0; }
  }

  function startCloudProbe() {
    if (cloud.checked || cloud.probing) return;
    cloud.probing = true;
    if (!isHttp || typeof fetch !== 'function') { finishCloudProbe(false); return; }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } }, 3000);
    fetch(cloudUrl('/api/health'), {
      method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store',
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      clearTimeout(timer);
      if (!d || !d.ok || d.name !== 'linkseep-cloud') { finishCloudProbe(false); return; }
      cloud.mode = d.auth || 'cloud';
      var chain = Promise.resolve();
      if (cloud.token) {
        chain = cloudRequest('/api/auth/me', { headers: { Authorization: 'Bearer ' + cloud.token } }, 5000).then(function (res) {
          if (res.ok && res.data && res.data.user) {
            var u = normCloudUser(res.data.user);
            var parsed = Date.parse(res.data.expiresAt || '');
            var until = !isNaN(parsed) ? parsed : (cloud.until || Date.now() + SESS_SHORT);
            if (u) {
              cloud.user = u;
              cloud.until = until;
              saveCloudSnap(cloud.token, u, until);
            }
          } else if (res.status === 401 || res.status === 403) {
            wipeCloudSession();
            emit('ls-auth-change', { action: 'logout' });
          }
        }).catch(function () { /* 网络抖动时保留本地快照，不强制退出 */ });
      }
      chain.then(function () { finishCloudProbe(true); });
    }).catch(function () {
      clearTimeout(timer);
      finishCloudProbe(false);
    });
  }

  function finishCloudProbe(ok) {
    cloud.probing = false;
    cloud.checked = true;
    cloud.available = !!ok;
    if (cloudResolve) { cloudResolve(cloud.available); cloudResolve = null; }
    if (booted && typeof onCloudChange === 'function') onCloudChange();
  }

  window.LSAuth = {
    USERS_KEY: USERS_KEY,
    SESS_KEY: SESS_KEY,
    CLOUD_KEY: CLOUD_KEY,
    heartSvg: HEART_SVG,
    sha256: sha256,
    register: register,
    login: login,
    logout: logout,
    current: current,
    listUsers: listUsers,
    setBlocked: setBlocked,
    changeName: changeName,
    changeEmail: changeEmail,
    isCloud: function () { return cloud.available; },
    cloudMode: function () { return cloud.available ? 'cloud' : (cloud.checked ? 'local' : 'checking'); },
    ready: cloudReady,
    isBlockedUser: function (ukey) { var d = readStore(); var u = d.users[keyOf(ukey)]; return !!(u && u.blocked); }
  };

  /* ---------- 顶栏与弹窗 UI ---------- */
  function closeOtherDialogs(keep) {
    var ds = document.querySelectorAll('dialog[open]');
    for (var i = 0; i < ds.length; i++) {
      if (ds[i] !== keep && typeof ds[i].close === 'function') { try { ds[i].close(); } catch (e) {} }
    }
  }

  function buildDialogs() {
    if (document.getElementById('authDialog')) return;
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<dialog class="auth-dialog" id="authDialog" aria-labelledby="authDlgTitle">' +
        '<div class="auth-card">' +
          '<div class="auth-head">' +
            '<div><p class="auth-kicker" id="authKicker">Account · 本地账号</p><h2 id="authDlgTitle">登录 LinkSeep</h2></div>' +
            '<button type="button" class="auth-close" id="authDlgClose">关闭</button>' +
          '</div>' +
          '<div class="auth-modes" role="group" aria-label="登录或注册">' +
            '<button type="button" class="auth-mode is-on" data-auth-mode="login" aria-pressed="true">登录</button>' +
            '<button type="button" class="auth-mode" data-auth-mode="register" aria-pressed="false">注册新账号</button>' +
          '</div>' +
          '<form class="auth-form" id="authForm" novalidate>' +
            '<div class="auth-field">' +
              '<label for="authUser" id="authUserLabel">邮箱</label>' +
              '<input id="authUser" type="text" autocomplete="email" maxlength="254" placeholder="name@example.com" required>' +
            '</div>' +
            '<div class="auth-field" id="authEmailWrap" hidden>' +
              '<label for="authEmail">邮箱</label>' +
              '<input id="authEmail" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com">' +
            '</div>' +
            '<div class="auth-field">' +
              '<div class="auth-label-row"><label for="authPass" id="authPassLabel">密码</label>' +
              '<button type="button" class="auth-eye" id="authPassToggle" aria-pressed="false">显示密码</button></div>' +
              '<input id="authPass" type="password" autocomplete="current-password" maxlength="64" placeholder="至少 8 位字符" required>' +
            '</div>' +
            '<div class="auth-field" id="authPass2Wrap" hidden>' +
              '<label for="authPass2">确认密码</label>' +
              '<input id="authPass2" type="password" autocomplete="new-password" maxlength="64" placeholder="再输入一次密码">' +
            '</div>' +
            '<label class="auth-remember" id="authRememberWrap"><input type="checkbox" id="authRemember" checked> 保持登录 7 天（不勾选则保持 24 小时）</label>' +
            '<p class="auth-msg" id="authMsg" role="alert"></p>' +
            '<button type="submit" class="btn btn-primary auth-submit" id="authSubmit">登录</button>' +
          '</form>' +
          '<p class="auth-note" id="authNote">账号数据只保存在当前浏览器本地，密码以加盐哈希存储、不上传服务器。未登录也可以正常收藏与浏览。</p>' +
          '<p class="auth-admin-link"><a href="admin.html">管理员登录入口 →</a></p>' +
        '</div>' +
      '</dialog>' +
      '<dialog class="auth-dialog" id="authMenuDialog" aria-labelledby="authMenuTitle">' +
        '<div class="auth-card auth-menu-card">' +
          '<div class="auth-head">' +
            '<div><p class="auth-kicker">My Account</p><h2 id="authMenuTitle">我的账号</h2></div>' +
            '<button type="button" class="auth-close" id="authMenuClose">关闭</button>' +
          '</div>' +
          '<div class="auth-profile" id="authProfileBox"></div>' +
          '<div class="auth-menu-links">' +
            '<a class="btn btn-primary btn-sm" href="gallery-more.html?fav=1">查看我的收藏</a>' +
            '<a class="btn btn-ghost btn-sm" href="publish.html">发布作品</a>' +
          '</div>' +
          '<form class="auth-nick-form" id="authNickForm">' +
            '<label for="authNickEdit">修改昵称</label>' +
            '<div class="auth-nick-row"><input id="authNickEdit" type="text" maxlength="16"><button type="submit" class="btn btn-ghost btn-sm">保存</button></div>' +
            '<p class="auth-msg" id="authMenuMsg" role="status" aria-live="polite"></p>' +
          '</form>' +
          '<form class="auth-nick-form auth-email-form" id="authEmailForm" novalidate hidden>' +
            '<label for="authEmailEdit" id="authEmailEditLabel">绑定邮箱</label>' +
            '<div class="auth-nick-row"><input id="authEmailEdit" type="email" maxlength="254" autocomplete="email" placeholder="name@example.com"></div>' +
            '<label for="authEmailPass">当前密码</label>' +
            '<div class="auth-nick-row"><input id="authEmailPass" type="password" maxlength="64" autocomplete="current-password" placeholder="输入当前登录密码"><button type="submit" class="btn btn-ghost btn-sm" id="authEmailSubmit">保存</button></div>' +
            '<p class="auth-email-hint" id="authEmailHint"></p>' +
            '<p class="auth-msg" id="authEmailMsg" role="status" aria-live="polite"></p>' +
          '</form>' +
          '<p class="auth-note" id="authCloudNote" hidden></p>' +
          '<button type="button" class="btn btn-ghost auth-sync" id="authSyncBtn" hidden>同步到云端（需重新输入密码）</button>' +
          '<button type="button" class="btn btn-ghost auth-logout" id="authLogoutBtn">退出登录</button>' +
          '<p class="auth-note">退出后回到游客收藏夹；每个登录账号的收藏与点赞分开保存。</p>' +
        '</div>' +
      '</dialog>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

    var dlg = document.getElementById('authDialog');
    var menu = document.getElementById('authMenuDialog');
    var mode = 'login';
    var userIn = document.getElementById('authUser');
    var emailIn = document.getElementById('authEmail');
    var passIn = document.getElementById('authPass');
    var pass2In = document.getElementById('authPass2');
    var msg = document.getElementById('authMsg');
    var submitBtn = document.getElementById('authSubmit');
    var cloudNote = document.getElementById('authCloudNote');
    var syncBtn = document.getElementById('authSyncBtn');
    var submitting = false;
    var pendingName = ''; /* 旧本机账号同步到云端时保留原昵称 */

    function paintModeNote() {
      var kicker = document.getElementById('authKicker');
      var note = document.getElementById('authNote');
      if (kicker) kicker.textContent = cloud.available ? 'Account · 云端账号' : 'Account · 本地账号';
      if (note) {
        note.textContent = cloud.available
          ? '账号保存在云端，密码经服务端加盐哈希后保存，可在手机、电脑等任意设备登录；收藏与点赞仍按账号保存在当前浏览器。未登录也可以正常收藏与浏览。'
          : '账号数据只保存在当前浏览器本地，密码以加盐哈希存储、不上传服务器。未登录也可以正常收藏与浏览。';
      }
    }

    function setMode(next) {
      var prev = mode;
      mode = next === 'register' ? 'register' : 'login';
      var modes = dlg.querySelectorAll('[data-auth-mode]');
      for (var i = 0; i < modes.length; i++) {
        var on = modes[i].getAttribute('data-auth-mode') === mode;
        modes[i].classList.toggle('is-on', on);
        modes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      emailIn.parentNode.hidden = mode !== 'register';
      document.getElementById('authPass2Wrap').hidden = mode !== 'register';
      document.getElementById('authRememberWrap').hidden = mode !== 'login';
      document.getElementById('authDlgTitle').textContent = mode === 'register' ? '注册新账号' : '登录 LinkSeep';
      document.getElementById('authUserLabel').textContent = mode === 'register' ? '用户名（4–20 位字母、数字或下划线）' : '邮箱';
      userIn.setAttribute('placeholder', mode === 'register' ? '4–20 位，字母开头' : 'name@example.com');
      userIn.setAttribute('autocomplete', mode === 'register' ? 'username' : 'email');
      userIn.setAttribute('maxlength', mode === 'register' ? '20' : '254');
      submitBtn.textContent = mode === 'register' ? '注册并登录' : '登录';
      passIn.setAttribute('autocomplete', mode === 'register' ? 'new-password' : 'current-password');
      pass2In.setAttribute('autocomplete', 'new-password');
      /* 在登录 / 注册之间切换时，把已输入的邮箱带到对应输入框 */
      if (mode === 'register' && prev !== 'register') {
        var typed = userIn.value.trim();
        if (typed.indexOf('@') > 0 && !emailIn.value.trim()) { emailIn.value = typed; userIn.value = ''; }
      } else if (mode === 'login' && prev === 'register') {
        var em = emailIn.value.trim();
        if (em && !userIn.value.trim()) userIn.value = em;
      }
      msg.textContent = '';
      paintModeNote();
    }

    function openAuth(nextMode, prefillUser, hint, force, carryName) {
      var cur = current();
      if (cur && !force) { openMenu(); return; }
      closeOtherDialogs(dlg);
      pendingName = carryName || '';
      mode = '';
      setMode(nextMode || 'login');
      userIn.value = prefillUser || '';
      emailIn.value = '';
      passIn.value = '';
      pass2In.value = '';
      if (hint) msg.textContent = hint;
      if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
      var focusEl = userIn;
      if (prefillUser && mode === 'register') focusEl = emailIn;
      else if (prefillUser) focusEl = passIn;
      setTimeout(function () { try { focusEl.focus(); } catch (e) {} }, 40);
    }

    function paintMenu() {
      var cur = current();
      if (!cur) return;
      var synced = !!(cur.cloud && cloud.token);
      var localUser = localCurrent();
      var short = cur.name.length > 8 ? cur.name.slice(0, 8) + '…' : cur.name;
      var status = synced ? '云端账号 · 多设备可登录' : (cloud.available ? '本机账号 · 尚未同步到云端' : '本机账号 · 仅当前浏览器');
      var metaBits = ['@' + esc(cur.username)];
      if (cur.email) metaBits.push(esc(cur.email));
      else if (synced) metaBits.push('未绑定邮箱');
      metaBits.push(status);
      document.getElementById('authProfileBox').innerHTML =
        '<span class="auth-avatar" aria-hidden="true">' + esc(cur.name.slice(0, 1)) + '</span>' +
        '<div class="auth-profile-meta"><b>' + esc(cur.name) + '</b><span>' + metaBits.join(' · ') + '</span></div>';
      document.getElementById('authNickEdit').value = cur.name;
      document.getElementById('authMenuTitle').textContent = '我的账号 · ' + short;
      document.getElementById('authMenuMsg').textContent = '';
      if (cloudNote) {
        if (synced) {
          cloudNote.hidden = false;
          cloudNote.textContent = '已登录云端账号：在手机、电脑等任意设备用邮箱和密码即可登录。';
        } else if (cloud.available && localUser) {
          cloudNote.hidden = false;
          cloudNote.textContent = '这个账号目前只保存在当前浏览器。点下方按钮补全邮箱和密码即可同步到云端（手机上注册的旧账号也能这样升级）。';
        } else {
          cloudNote.hidden = true;
          cloudNote.textContent = '';
        }
      }
      if (syncBtn) syncBtn.hidden = !(cloud.available && !cloud.token && localUser);
      var emailForm = document.getElementById('authEmailForm');
      if (emailForm) {
        emailForm.hidden = !synced;
        document.getElementById('authEmailEditLabel').textContent = cur.email
          ? '换绑邮箱（当前 ' + cur.email + '）'
          : '绑定邮箱';
        document.getElementById('authEmailHint').textContent = cur.email
          ? '输入新邮箱和当前密码即可换绑；换绑后原邮箱立即不能登录。本站暂未接入邮件验证，请填写常用邮箱。'
          : '绑定后可用邮箱 + 密码在任意设备登录；请输入邮箱和当前密码。本站暂未接入邮件验证，请填写常用邮箱。';
      }
    }

    function openMenu() {
      if (!current()) { openAuth('login'); return; }
      closeOtherDialogs(menu);
      var emIn = document.getElementById('authEmailEdit');
      var emPw = document.getElementById('authEmailPass');
      var emMsg = document.getElementById('authEmailMsg');
      if (emIn) emIn.value = '';
      if (emPw) emPw.value = '';
      if (emMsg) emMsg.textContent = '';
      paintMenu();
      if (!menu.open) { if (typeof menu.showModal === 'function') menu.showModal(); else menu.setAttribute('open', ''); }
    }

    window.LSAuth.open = openAuth;
    window.LSAuth.openMenu = openMenu;
    onCloudChange = function () {
      paintModeNote();
      paintHeader();
      if (menu.open) paintMenu();
    };

    dlg.querySelector('.auth-modes').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-auth-mode]') : null;
      if (b) setMode(b.getAttribute('data-auth-mode'));
    });
    document.getElementById('authDlgClose').addEventListener('click', function () { dlg.close(); });
    document.getElementById('authMenuClose').addEventListener('click', function () { menu.close(); });
    document.getElementById('authPassToggle').addEventListener('click', function () {
      var show = passIn.type === 'password';
      passIn.type = show ? 'text' : 'password';
      this.textContent = show ? '隐藏密码' : '显示密码';
      this.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
    if (syncBtn) {
      syncBtn.addEventListener('click', function () {
        var local = localCurrent();
        menu.close();
        if (local && local.email) {
          openAuth('login', local.email, '输入这个本机账号的密码，把它同步到云端。', true);
        } else {
          openAuth('register', local ? local.username : '', '请填写邮箱并设置密码，把本机账号同步到云端（用户名不可修改，密码需重新输入）。', true, local ? local.name : '');
        }
      });
    }

    document.getElementById('authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (submitting) return;
      var modeAtSubmit = mode;
      var call;
      if (modeAtSubmit === 'register') {
        call = register({
          username: userIn.value,
          email: emailIn.value,
          name: pendingName,
          password: passIn.value,
          confirm: pass2In.value
        });
      } else {
        call = login({
          account: userIn.value,
          password: passIn.value,
          remember: document.getElementById('authRemember').checked
        });
      }
      submitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = '请稍候…';
      Promise.resolve(call).then(function (r) {
        submitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = mode === 'register' ? '注册并登录' : '登录';
        if (!r || !r.ok) {
          msg.textContent = (r && r.error) || '操作失败，请检查输入。';
          return;
        }
        pendingName = '';
        if (dlg.open) dlg.close();
        toast(modeAtSubmit === 'register' ? '注册成功，已登录账号「' + r.user.name + '」' : '欢迎回来，' + r.user.name);
      }).catch(function () {
        submitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = mode === 'register' ? '注册并登录' : '登录';
        msg.textContent = '操作失败，请稍后重试。';
      });
    });

    document.getElementById('authNickForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = document.getElementById('authMenuMsg');
      Promise.resolve(changeName(document.getElementById('authNickEdit').value)).then(function (r) {
        m.textContent = r && r.ok ? '昵称已保存' : ((r && r.error) || '保存失败，请稍后重试。');
        if (r && r.ok) paintMenu();
      }).catch(function () {
        m.textContent = '保存失败，请稍后重试。';
      });
    });
    var emailSubmitting = false;
    var emailFormEl = document.getElementById('authEmailForm');
    if (emailFormEl) {
      emailFormEl.addEventListener('submit', function (e) {
        e.preventDefault();
        if (emailSubmitting) return;
        var emIn = document.getElementById('authEmailEdit');
        var pwIn = document.getElementById('authEmailPass');
        var btn = document.getElementById('authEmailSubmit');
        var emMsg = document.getElementById('authEmailMsg');
        emailSubmitting = true;
        btn.disabled = true;
        Promise.resolve(changeEmail(emIn.value, pwIn.value)).then(function (r) {
          emailSubmitting = false;
          btn.disabled = false;
          if (!r || !r.ok) {
            emMsg.textContent = (r && r.error) || '保存邮箱失败，请稍后重试。';
            if (!current()) { menu.close(); paintHeader(); return; }
            if (r && r.field === 'password') { try { pwIn.focus(); } catch (err) {} }
            else if (r && r.field === 'email') { try { emIn.focus(); } catch (err) {} }
            return;
          }
          emIn.value = '';
          pwIn.value = '';
          paintMenu();
          emMsg.textContent = '邮箱已保存为 ' + r.user.email + '，下次请用新邮箱登录。';
          toast('邮箱已更新：' + r.user.email);
        }).catch(function () {
          emailSubmitting = false;
          btn.disabled = false;
          emMsg.textContent = '保存邮箱失败，请稍后重试。';
        });
      });
    }

    document.getElementById('authLogoutBtn').addEventListener('click', function () {
      logout();
      menu.close();
      toast('已退出登录，收藏夹已切换回游客模式');
    });
  }

  function injectHeader() {
    var headIn = document.querySelector('.site-head-in');
    if (!headIn || headIn.querySelector('#headAuthBtn')) return;
    var chip = headIn.querySelector('#hudChip');
    var fav = document.createElement('a');
    fav.className = 'head-fav';
    fav.id = 'headFavLink';
    fav.href = 'gallery-more.html?fav=1';
    fav.title = '我的收藏';
    fav.innerHTML = HEART_SVG + '<span class="head-fav-label">收藏</span><b class="head-fav-n" id="headFavN" aria-hidden="true">0</b>';

    var authBtn = document.createElement('button');
    authBtn.type = 'button';
    authBtn.className = 'head-auth';
    authBtn.id = 'headAuthBtn';
    authBtn.setAttribute('aria-haspopup', 'dialog');
    authBtn.innerHTML = USER_SVG + '<span class="head-auth-label" id="headAuthLabel">登录 / 注册</span>';

    var anchor = chip && chip.parentNode === headIn ? chip : null;
    if (anchor) { headIn.insertBefore(fav, anchor); headIn.insertBefore(authBtn, anchor); }
    else { headIn.appendChild(fav); headIn.appendChild(authBtn); }

    authBtn.addEventListener('click', function () {
      if (current()) window.LSAuth.openMenu();
      else window.LSAuth.open('login');
    });
  }

  function paintHeader() {
    var label = document.getElementById('headAuthLabel');
    var btn = document.getElementById('headAuthBtn');
    var cur = current();
    if (label && btn) {
      label.textContent = cur ? (cur.name.length > 6 ? cur.name.slice(0, 6) + '…' : cur.name) : '登录 / 注册';
      btn.classList.toggle('is-logged', !!cur);
    }
    var n = document.getElementById('headFavN');
    if (n) n.textContent = String(favCount());
  }

  function bindGlobal() {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-auth-open]') : null;
      if (!b) return;
      e.preventDefault();
      if (current()) window.LSAuth.openMenu();
      else window.LSAuth.open(b.getAttribute('data-auth-open') === 'register' ? 'register' : 'login');
    });
    window.addEventListener('ls-auth-change', paintHeader);
    window.addEventListener('ls-fav-change', paintHeader);
    window.addEventListener('storage', function (e) {
      if (e.key === CLOUD_KEY) { loadCloudSnap(); }
      if (!e.key || e.key === USERS_KEY || e.key === SESS_KEY || e.key === CLOUD_KEY || e.key === 'linkseep.interact.v1') {
        paintHeader();
        var menu = document.getElementById('authMenuDialog');
        if (menu && menu.open && current()) paintMenuRefresh();
      }
    });
  }
  function paintMenuRefresh() {
    if (typeof onCloudChange === 'function') onCloudChange();
  }

  function boot() {
    loadCloudSnap();
    injectHeader();
    buildDialogs();
    bindGlobal();
    paintHeader();
    booted = true;
    setTimeout(startCloudProbe, 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
