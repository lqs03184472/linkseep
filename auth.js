/* =========================================================
   LinkSeep Team · 用户注册 / 登录 / 账号会话（本地账号体系 auth.js）
   ---------------------------------------------------------
   · 账号保存在 localStorage['linkseep.auth.users.v1']，密码只存「随机盐 + 多轮 SHA-256 哈希」，
     绝不保存明文密码；会话保存在 linkseep.auth.session.v1
   · 纯静态无后端实现：适合本机多账号演示、收藏隔离与后台用户管理；换设备需重新注册
   · 顶栏自动注入「我的收藏」快捷入口与「登录 / 注册」按钮，并挂载登录/注册与账号菜单弹窗
   · 登录后收藏与点赞按账号隔离（interact.js 读取当前登录用户），评论默认使用账号昵称
   ========================================================= */
(function () {
  'use strict';

  var USERS_KEY = 'linkseep.auth.users.v1';
  var SESS_KEY = 'linkseep.auth.session.v1';
  var SESS_SHORT = 24 * 60 * 60 * 1000;      // 1 天
  var SESS_LONG = 7 * 24 * 60 * 60 * 1000;   // 7 天
  var MAX_USERS = 500;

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
    return { id: u.username.toLowerCase(), username: u.username, name: u.name, createdAt: u.createdAt, blocked: !!u.blocked };
  }

  /* ---------- 对外账号 API ---------- */
  function current() {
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

  function login(opts) {
    opts = opts || {};
    var acc = keyOf(opts.account);
    var pass = String(opts.password == null ? '' : opts.password);
    if (!acc || !pass) return { ok: false, error: '请输入账号与密码。', field: !acc ? 'account' : 'password' };
    var data = readStore();
    var u = data.users[acc];
    if (!u) {
      var ks = Object.keys(data.users);
      for (var i = 0; i < ks.length; i++) {
        if (data.users[ks[i]].name.toLowerCase() === acc) { u = data.users[ks[i]]; break; }
      }
    }
    if (!u) return { ok: false, error: '没有找到这个账号，请检查用户名或先注册。', field: 'account' };
    if (u.blocked) return { ok: false, error: '该账号已被管理员禁用，暂时无法登录。', field: 'account' };
    if (passHash(pass, u.salt) !== u.pass) return { ok: false, error: '密码不正确，请重新输入。', field: 'password' };
    u.lastLoginAt = new Date().toISOString();
    writeStore(data);
    writeSession(u.username.toLowerCase(), opts.remember !== false);
    emit('ls-auth-change', { action: 'login', user: pub(u) });
    return { ok: true, user: pub(u) };
  }

  function register(opts) {
    opts = opts || {};
    var rawU = String(opts.username == null ? '' : opts.username).trim();
    var ukey = keyOf(rawU);
    var name = str(opts.name, 16) || rawU;
    var pass = String(opts.password == null ? '' : opts.password);
    if (!validUsername(ukey)) return { ok: false, error: '用户名需为 4–20 位，以字母开头，只能包含字母、数字或下划线。', field: 'username' };
    if (!name || name.length > 16) return { ok: false, error: '昵称请填写 1–16 个字。', field: 'name' };
    if (pass.length < 6) return { ok: false, error: '密码至少需要 6 位字符。', field: 'password' };
    if (pass.length > 64) return { ok: false, error: '密码最多 64 位字符。', field: 'password' };
    if (opts.confirm !== undefined && pass !== String(opts.confirm)) {
      return { ok: false, error: '两次输入的密码不一致，请重新确认。', field: 'confirm' };
    }
    var data = readStore();
    if (data.users[ukey]) return { ok: false, error: '用户名「' + rawU + '」已被注册，可直接登录或换一个用户名。', field: 'username' };
    if (Object.keys(data.users).length >= MAX_USERS) return { ok: false, error: '本机注册账号数已达上限（' + MAX_USERS + '）。' };
    var now = new Date().toISOString();
    var salt = randomSalt();
    var u = { username: ukey, name: name, salt: salt, pass: passHash(pass, salt), createdAt: now, lastLoginAt: now, blocked: false };
    data.users[ukey] = u;
    if (!writeStore(data)) return { ok: false, error: '保存账号失败：浏览器本地存储不可用或已满。' };
    writeSession(ukey, opts.remember !== false);
    emit('ls-auth-change', { action: 'register', user: pub(u) });
    return { ok: true, user: pub(u) };
  }

  function logout() {
    clearSession();
    emit('ls-auth-change', { action: 'logout' });
  }

  function listUsers() {
    var data = readStore();
    return Object.keys(data.users).map(function (k) {
      var u = data.users[k];
      return {
        key: k, username: u.username, name: u.name, createdAt: u.createdAt,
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
    if (u.blocked && current() && current().id === u.username.toLowerCase()) clearSession();
    emit('ls-auth-change', { action: 'moderate', user: pub(u) });
    return true;
  }

  function changeName(newName) {
    var cur = current();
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

  function favCount() {
    if (window.LSInteract && window.LSInteract.favIds) return window.LSInteract.favIds().length;
    try {
      var raw = JSON.parse(window.localStorage.getItem('linkseep.interact.v1') || 'null');
      var cur = current();
      var bucket = (cur && raw && raw.byUser && raw.byUser[cur.id]) ? raw.byUser[cur.id].favs : (raw ? raw.favs : null);
      return bucket && typeof bucket === 'object' ? Object.keys(bucket).length : 0;
    } catch (e) { return 0; }
  }

  window.LSAuth = {
    USERS_KEY: USERS_KEY,
    SESS_KEY: SESS_KEY,
    heartSvg: HEART_SVG,
    sha256: sha256,
    register: register,
    login: login,
    logout: logout,
    current: current,
    listUsers: listUsers,
    setBlocked: setBlocked,
    changeName: changeName,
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
            '<div><p class="auth-kicker">Account · 本地账号</p><h2 id="authDlgTitle">登录 LinkSeep</h2></div>' +
            '<button type="button" class="auth-close" id="authDlgClose">关闭</button>' +
          '</div>' +
          '<div class="auth-modes" role="group" aria-label="登录或注册">' +
            '<button type="button" class="auth-mode is-on" data-auth-mode="login" aria-pressed="true">登录</button>' +
            '<button type="button" class="auth-mode" data-auth-mode="register" aria-pressed="false">注册新账号</button>' +
          '</div>' +
          '<form class="auth-form" id="authForm" novalidate>' +
            '<div class="auth-field">' +
              '<label for="authUser" id="authUserLabel">用户名或昵称</label>' +
              '<input id="authUser" type="text" autocomplete="username" maxlength="20" placeholder="输入用户名" required>' +
            '</div>' +
            '<div class="auth-field" id="authNickWrap" hidden>' +
              '<label for="authNick">昵称（选填，默认同用户名）</label>' +
              '<input id="authNick" type="text" autocomplete="nickname" maxlength="16" placeholder="怎么称呼你">' +
            '</div>' +
            '<div class="auth-field">' +
              '<div class="auth-label-row"><label for="authPass" id="authPassLabel">密码</label>' +
              '<button type="button" class="auth-eye" id="authPassToggle" aria-pressed="false">显示密码</button></div>' +
              '<input id="authPass" type="password" autocomplete="current-password" maxlength="64" placeholder="至少 6 位字符" required>' +
            '</div>' +
            '<div class="auth-field" id="authPass2Wrap" hidden>' +
              '<label for="authPass2">确认密码</label>' +
              '<input id="authPass2" type="password" autocomplete="new-password" maxlength="64" placeholder="再输入一次密码">' +
            '</div>' +
            '<label class="auth-remember" id="authRememberWrap"><input type="checkbox" id="authRemember" checked> 保持登录 7 天（不勾选则保持 24 小时）</label>' +
            '<p class="auth-msg" id="authMsg" role="alert"></p>' +
            '<button type="submit" class="btn btn-primary auth-submit" id="authSubmit">登录</button>' +
          '</form>' +
          '<p class="auth-note">账号数据只保存在当前浏览器本地，密码以加盐哈希存储、不上传服务器。未登录也可以正常收藏与浏览。</p>' +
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
          '<button type="button" class="btn btn-ghost auth-logout" id="authLogoutBtn">退出登录</button>' +
          '<p class="auth-note">退出后本机回到游客收藏夹；每个登录账号的收藏与点赞分开保存。</p>' +
        '</div>' +
      '</dialog>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

    var dlg = document.getElementById('authDialog');
    var menu = document.getElementById('authMenuDialog');
    var mode = 'login';
    var userIn = document.getElementById('authUser');
    var passIn = document.getElementById('authPass');
    var msg = document.getElementById('authMsg');

    function setMode(next) {
      mode = next === 'register' ? 'register' : 'login';
      var modes = dlg.querySelectorAll('[data-auth-mode]');
      for (var i = 0; i < modes.length; i++) {
        var on = modes[i].getAttribute('data-auth-mode') === mode;
        modes[i].classList.toggle('is-on', on);
        modes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      document.getElementById('authNickWrap').hidden = mode !== 'register';
      document.getElementById('authPass2Wrap').hidden = mode !== 'register';
      document.getElementById('authRememberWrap').hidden = mode !== 'login';
      document.getElementById('authDlgTitle').textContent = mode === 'register' ? '注册新账号' : '登录 LinkSeep';
      document.getElementById('authUserLabel').textContent = mode === 'register' ? '用户名（4–20 位字母、数字或下划线）' : '用户名或昵称';
      document.getElementById('authSubmit').textContent = mode === 'register' ? '注册并登录' : '登录';
      passIn.setAttribute('autocomplete', mode === 'register' ? 'new-password' : 'current-password');
      msg.textContent = '';
    }

    function openAuth(nextMode) {
      var cur = current();
      if (cur) { openMenu(); return; }
      closeOtherDialogs(dlg);
      setMode(nextMode || 'login');
      userIn.value = '';
      passIn.value = '';
      document.getElementById('authPass2').value = '';
      document.getElementById('authNick').value = '';
      if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
      setTimeout(function () { try { userIn.focus(); } catch (e) {} }, 40);
    }

    function paintMenu() {
      var cur = current();
      if (!cur) return;
      var short = cur.name.length > 8 ? cur.name.slice(0, 8) + '…' : cur.name;
      document.getElementById('authProfileBox').innerHTML =
        '<span class="auth-avatar" aria-hidden="true">' + esc(cur.name.slice(0, 1)) + '</span>' +
        '<div class="auth-profile-meta"><b>' + esc(cur.name) + '</b><span>@' + esc(cur.username) + ' · 账号已登录</span></div>';
      document.getElementById('authNickEdit').value = cur.name;
      document.getElementById('authMenuTitle').textContent = '我的账号 · ' + short;
      document.getElementById('authMenuMsg').textContent = '';
    }

    function openMenu() {
      if (!current()) { openAuth('login'); return; }
      closeOtherDialogs(menu);
      paintMenu();
      if (!menu.open) { if (typeof menu.showModal === 'function') menu.showModal(); else menu.setAttribute('open', ''); }
    }

    window.LSAuth.open = openAuth;
    window.LSAuth.openMenu = openMenu;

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

    document.getElementById('authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var r;
      if (mode === 'register') {
        r = register({
          username: userIn.value,
          name: document.getElementById('authNick').value,
          password: passIn.value,
          confirm: document.getElementById('authPass2').value
        });
      } else {
        r = login({
          account: userIn.value,
          password: passIn.value,
          remember: document.getElementById('authRemember').checked
        });
      }
      if (!r.ok) {
        msg.textContent = r.error || '操作失败，请检查输入。';
        return;
      }
      dlg.close();
      toast(mode === 'register' ? '注册成功，已登录账号「' + r.user.name + '」' : '欢迎回来，' + r.user.name);
    });

    document.getElementById('authNickForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var r = changeName(document.getElementById('authNickEdit').value);
      var m = document.getElementById('authMenuMsg');
      m.textContent = r.ok ? '昵称已保存' : r.error;
      if (r.ok) paintMenu();
    });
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
      if (!e.key || e.key === USERS_KEY || e.key === SESS_KEY || e.key === 'linkseep.interact.v1') paintHeader();
    });
  }

  function boot() {
    injectHeader();
    buildDialogs();
    bindGlobal();
    paintHeader();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
