/* =========================================================
   LinkSeep Cloud · 云端账号存储与口令哈希（零第三方依赖）
   ---------------------------------------------------------
   · 账号：用户名为 4–20 位字母/数字/下划线（唯一），邮箱必填且唯一（不区分大小写），
     登录以「邮箱 + 密码」为准；历史上没有邮箱的账号仍可按用户名 / 昵称兜底登录
   · 口令：Node crypto.scrypt（N=32768, r=8, p=1, keylen=64）+ 每用户 16 字节随机盐，
     存储格式 scrypt$N$r$p$salt$hash；校验使用 timingSafeEqual
   · 会话：32 字节随机 token（base64url），服务端只保存 SHA-256 哈希，支持过期时间
   · 存储：LocalAuthStore（DATA_DIR/auth.json，单机/测试）或
           NeonAuthStore（Neon Postgres，public.ls_users / public.ls_sessions）
   · 仅提供数据与密码学原语；HTTP 路由、限流与校验文案在 server/index.js
   ========================================================= */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scryptAsync = promisify(crypto.scrypt);

const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,19}$/;
const EMAIL_LOCAL_RE = /^[a-z0-9._%+-]+$/;
const EMAIL_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const MAX_EMAIL = 254;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 64;
const MAX_NAME = 16;
const SCRYPT = { N: 32768, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 };
const MAX_SESSIONS_PER_USER = 20;

function normalizeUsername(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}
function cleanName(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim();
}
function validateUsername(raw) {
  const original = String(raw == null ? '' : raw).trim();
  const username = original.toLowerCase();
  if (!USERNAME_RE.test(original) || username.length < 4 || username.length > 20) {
    return { ok: false, error: '用户名需为 4–20 位，以字母开头，只能包含字母、数字或下划线。', field: 'username' };
  }
  return { ok: true, username };
}
function normalizeEmail(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}
function validateEmail(raw) {
  const original = String(raw == null ? '' : raw).trim();
  const email = original.toLowerCase();
  if (!email) return { ok: false, error: '请输入邮箱地址。', field: 'email' };
  if (email.length > MAX_EMAIL) return { ok: false, error: '邮箱地址过长（最多 ' + MAX_EMAIL + ' 个字符）。', field: 'email' };
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) return { ok: false, error: '邮箱格式不正确，请填写类似 name@example.com 的邮箱。', field: 'email' };
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !EMAIL_LOCAL_RE.test(local) || local.startsWith('.') || local.endsWith('.') || local.indexOf('..') >= 0 || !EMAIL_DOMAIN_RE.test(domain)) {
    return { ok: false, error: '邮箱格式不正确，请填写类似 name@example.com 的邮箱。', field: 'email' };
  }
  return { ok: true, email };
}
function validatePassword(raw) {
  const password = String(raw == null ? '' : raw);
  if (password.length < MIN_PASSWORD) return { ok: false, error: '密码至少需要 ' + MIN_PASSWORD + ' 位字符。', field: 'password' };
  if (password.length > MAX_PASSWORD) return { ok: false, error: '密码最多 ' + MAX_PASSWORD + ' 位字符。', field: 'password' };
  return { ok: true, password };
}
function validateDisplayName(raw) {
  const name = cleanName(raw);
  if (!name) return { ok: false, error: '昵称不能为空。', field: 'name' };
  if (name.length > MAX_NAME) return { ok: false, error: '昵称最多 ' + MAX_NAME + ' 个字。', field: 'name' };
  return { ok: true, name };
}

/* ---------- 口令哈希 ---------- */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scryptAsync(String(password), salt, SCRYPT.keylen, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem
  });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('hex'), key.toString('hex')].join('$');
}
async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
  if (!Number.isInteger(N) || N < 1024 || N > 1048576 || !Number.isInteger(r) || r < 1 || r > 32 || !Number.isInteger(p) || p < 1 || p > 16) return false;
  let salt, expected;
  try {
    salt = Buffer.from(parts[4], 'hex');
    expected = Buffer.from(parts[5], 'hex');
  } catch (e) { return false; }
  if (!salt.length || expected.length < 16 || expected.length > 128) return false;
  try {
    const actual = await scryptAsync(String(password), salt, expected.length, {
      N, r, p, maxmem: Math.max(64 * 1024 * 1024, 256 * N * r)
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (e) { return false; }
}
/* 账号不存在时也执行一次等成本 scrypt，降低按响应时间枚举用户名的风险 */
let dummyHashPromise = null;
async function burnPasswordCheck(password) {
  if (!dummyHashPromise) dummyHashPromise = hashPassword(crypto.randomBytes(18).toString('hex')).catch(() => '');
  const h = await dummyHashPromise;
  if (h) await verifyPassword(password, h);
}

function newSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

/* ---------- 本地认证存储（DATA_DIR/auth.json） ---------- */
class LocalAuthStore {
  constructor(dataDir) {
    this.name = 'local';
    this.file = path.join(dataDir, 'auth.json');
    this._data = { v: 1, users: {}, sessions: {} };
    fs.mkdirSync(dataDir, { recursive: true });
    this._load();
  }
  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (raw && raw.users && typeof raw.users === 'object' && raw.sessions && typeof raw.sessions === 'object') {
        this._data = { v: 1, users: raw.users, sessions: raw.sessions };
      }
    } catch (e) { /* 首次启动或文件损坏时使用空数据 */ }
  }
  _save() {
    const tmp = this.file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this._data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  _pub(u) {
    return { username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || '', blocked: !!u.blocked };
  }
  async getByUsername(username) {
    const u = this._data.users[normalizeUsername(username)];
    return u ? Object.assign({}, u) : null;
  }
  async findByEmail(email) {
    const low = normalizeEmail(email);
    if (!low) return null;
    const hit = Object.values(this._data.users).find((u) => u.email && normalizeEmail(u.email) === low);
    return hit ? Object.assign({}, hit) : null;
  }
  async findByLogin(login) {
    const raw = String(login == null ? '' : login).trim();
    if (!raw) return null;
    const low = raw.toLowerCase();
    const all = Object.values(this._data.users);
    /* 1) 先按邮箱（登录主路径） */
    const byEmail = all.find((u) => u.email && normalizeEmail(u.email) === low);
    if (byEmail) return Object.assign({}, byEmail);
    /* 2) 历史账号：用户名 / 昵称兜底 */
    const direct = this._data.users[normalizeUsername(raw)];
    if (direct) return Object.assign({}, direct);
    const hits = all
      .filter((u) => String(u.name || '').toLowerCase() === low)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return hits[0] ? Object.assign({}, hits[0]) : null;
  }
  async countUsers() {
    return Object.keys(this._data.users).length;
  }
  async createUser(user) {
    const username = normalizeUsername(user.username);
    if (this._data.users[username]) return null;
    const email = normalizeEmail(user.email);
    if (email && Object.values(this._data.users).some((u) => u.email && normalizeEmail(u.email) === email)) return null;
    const row = {
      username,
      name: user.name,
      email,
      passwordHash: user.passwordHash,
      createdAt: user.createdAt || new Date().toISOString(),
      lastLoginAt: '',
      blocked: false
    };
    this._data.users[username] = row;
    this._save();
    return this._pub(row);
  }
  async touchLogin(username) {
    const u = this._data.users[normalizeUsername(username)];
    if (!u) return;
    u.lastLoginAt = new Date().toISOString();
    this._save();
  }
  async updateName(username, name) {
    const u = this._data.users[normalizeUsername(username)];
    if (!u) return null;
    u.name = name;
    this._save();
    return this._pub(u);
  }
  async updateEmail(username, email) {
    const key = normalizeUsername(username);
    const u = this._data.users[key];
    if (!u) return { ok: false, error: 'NOT_FOUND' };
    const next = normalizeEmail(email);
    if (!next) return { ok: false, error: 'BAD_EMAIL' };
    if (Object.values(this._data.users).some((x) => x.username !== key && x.email && normalizeEmail(x.email) === next)) {
      return { ok: false, error: 'EMAIL_TAKEN' };
    }
    u.email = next;
    this._save();
    return { ok: true, user: this._pub(u) };
  }
  async setBlocked(username, blocked) {
    const u = this._data.users[normalizeUsername(username)];
    if (!u) return null;
    u.blocked = !!blocked;
    if (u.blocked) this._dropSessions(u.username);
    this._save();
    return this._pub(u);
  }
  async listUsers() {
    return Object.values(this._data.users)
      .map((u) => this._pub(u))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  _dropSessions(username) {
    for (const k of Object.keys(this._data.sessions)) {
      if (this._data.sessions[k].username === username) delete this._data.sessions[k];
    }
  }
  async createSession(s) {
    const now = Date.now();
    for (const k of Object.keys(this._data.sessions)) {
      if (Date.parse(this._data.sessions[k].expiresAt) <= now) delete this._data.sessions[k];
    }
    const mine = Object.keys(this._data.sessions)
      .filter((k) => this._data.sessions[k].username === s.username)
      .sort((a, b) => String(this._data.sessions[a].createdAt).localeCompare(String(this._data.sessions[b].createdAt)));
    while (mine.length >= MAX_SESSIONS_PER_USER) delete this._data.sessions[mine.shift()];
    this._data.sessions[s.tokenHash] = {
      username: s.username,
      createdAt: new Date().toISOString(),
      expiresAt: s.expiresAt,
      ip: s.ip || '',
      userAgent: String(s.ua || '').slice(0, 200)
    };
    this._save();
  }
  async getSession(tokenHash) {
    const s = this._data.sessions[tokenHash];
    if (!s) return null;
    if (Date.parse(s.expiresAt) <= Date.now()) {
      delete this._data.sessions[tokenHash];
      this._save();
      return null;
    }
    return { username: s.username, expiresAt: s.expiresAt };
  }
  async deleteSession(tokenHash) {
    if (this._data.sessions[tokenHash]) {
      delete this._data.sessions[tokenHash];
      this._save();
    }
  }
  async deleteUserSessions(username) {
    this._dropSessions(normalizeUsername(username));
    this._save();
  }
}

/* ---------- Neon Postgres 认证存储（public.ls_users / public.ls_sessions） ---------- */
class NeonAuthStore {
  constructor(opts) {
    const o = opts || {};
    this.name = 'neon';
    this.connectionString = String(o.connectionString || '').trim();
    this._query = typeof o.query === 'function' ? o.query : null;
    this._sql = null;
    this._ready = null;
    if (!this._query && !this.connectionString) throw new Error('Neon 认证存储需要 DATABASE_URL');
  }
  async _run(text, params) {
    if (this._query) return this._query(text, params || []);
    if (!this._sql) {
      let neon;
      try { neon = require('@neondatabase/serverless').neon; }
      catch (e) { throw new Error('缺少依赖 @neondatabase/serverless，请在 server 目录执行 npm install'); }
      this._sql = neon(this.connectionString);
    }
    return this._sql.query(text, params || []);
  }
  ensure() {
    if (!this._ready) {
      this._ready = (async () => {
        await this._run(
          'CREATE TABLE IF NOT EXISTS public.ls_users (' +
          'username text PRIMARY KEY, name text NOT NULL, email text, password_hash text NOT NULL, ' +
          'created_at timestamptz NOT NULL DEFAULT now(), last_login_at timestamptz, blocked boolean NOT NULL DEFAULT false)',
          []
        );
        /* 旧表迁移：补充邮箱列与大小写不敏感的唯一索引 */
        await this._run('ALTER TABLE public.ls_users ADD COLUMN IF NOT EXISTS email text', []);
        await this._run(
          "CREATE UNIQUE INDEX IF NOT EXISTS ls_users_email_idx ON public.ls_users (lower(email)) WHERE email IS NOT NULL AND email <> ''",
          []
        );
        await this._run(
          'CREATE TABLE IF NOT EXISTS public.ls_sessions (' +
          'token_hash text PRIMARY KEY, username text NOT NULL REFERENCES public.ls_users(username) ON DELETE CASCADE, ' +
          'created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, ip text, user_agent text)',
          []
        );
        await this._run('CREATE INDEX IF NOT EXISTS ls_sessions_username_idx ON public.ls_sessions (username)', []);
        await this._run('CREATE INDEX IF NOT EXISTS ls_sessions_expires_idx ON public.ls_sessions (expires_at)', []);
      })().catch((e) => { this._ready = null; throw e; });
    }
    return this._ready;
  }
  _iso(v) {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'string' && v) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? v : d.toISOString();
    }
    return '';
  }
  _user(row) {
    if (!row) return null;
    return {
      username: row.username,
      name: row.name,
      email: row.email || '',
      passwordHash: row.password_hash,
      createdAt: this._iso(row.created_at),
      lastLoginAt: this._iso(row.last_login_at),
      blocked: !!row.blocked
    };
  }
  _pub(u) {
    return { username: u.username, name: u.name, email: u.email || '', createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || '', blocked: !!u.blocked };
  }
  async getByUsername(username) {
    await this.ensure();
    const rows = await this._run(
      'SELECT username, name, email, password_hash, created_at, last_login_at, blocked FROM public.ls_users WHERE username = $1',
      [normalizeUsername(username)]
    );
    return rows && rows[0] ? this._user(rows[0]) : null;
  }
  async findByEmail(email) {
    await this.ensure();
    const low = normalizeEmail(email);
    if (!low) return null;
    const rows = await this._run(
      'SELECT username, name, email, password_hash, created_at, last_login_at, blocked FROM public.ls_users ' +
      'WHERE lower(email) = $1 LIMIT 1',
      [low]
    );
    return rows && rows[0] ? this._user(rows[0]) : null;
  }
  async findByLogin(login) {
    await this.ensure();
    const raw = String(login == null ? '' : login).trim();
    if (!raw) return null;
    const low = raw.toLowerCase();
    /* 1) 邮箱优先（新账号统一用邮箱登录） */
    const byEmail = await this._run(
      'SELECT username, name, email, password_hash, created_at, last_login_at, blocked FROM public.ls_users ' +
      'WHERE lower(email) = $1 LIMIT 1',
      [low]
    );
    if (byEmail && byEmail[0]) return this._user(byEmail[0]);
    /* 2) 历史账号：用户名 / 昵称兜底 */
    const rows = await this._run(
      'SELECT username, name, email, password_hash, created_at, last_login_at, blocked FROM public.ls_users WHERE username = $1',
      [normalizeUsername(raw)]
    );
    if (rows && rows[0]) return this._user(rows[0]);
    const byName = await this._run(
      'SELECT username, name, email, password_hash, created_at, last_login_at, blocked FROM public.ls_users ' +
      'WHERE lower(name) = lower($1) ORDER BY created_at ASC LIMIT 1',
      [raw]
    );
    return byName && byName[0] ? this._user(byName[0]) : null;
  }
  async countUsers() {
    await this.ensure();
    const rows = await this._run('SELECT count(*)::int AS c FROM public.ls_users', []);
    return rows && rows[0] ? Number(rows[0].c) || 0 : 0;
  }
  async createUser(user) {
    await this.ensure();
    const rows = await this._run(
      'INSERT INTO public.ls_users (username, name, email, password_hash, created_at) VALUES ($1, $2, $3, $4, $5::timestamptz) ' +
      'ON CONFLICT (username) DO NOTHING RETURNING username, name, email, created_at, last_login_at, blocked',
      [normalizeUsername(user.username), user.name, normalizeEmail(user.email) || null, user.passwordHash, user.createdAt || new Date().toISOString()]
    );
    return rows && rows[0] ? this._pub(this._user(rows[0])) : null;
  }
  async touchLogin(username) {
    await this.ensure();
    await this._run('UPDATE public.ls_users SET last_login_at = now() WHERE username = $1', [normalizeUsername(username)]);
  }
  async updateName(username, name) {
    await this.ensure();
    const rows = await this._run(
      'UPDATE public.ls_users SET name = $2 WHERE username = $1 RETURNING username, name, email, created_at, last_login_at, blocked',
      [normalizeUsername(username), name]
    );
    return rows && rows[0] ? this._pub(this._user(rows[0])) : null;
  }
  async updateEmail(username, email) {
    await this.ensure();
    const next = normalizeEmail(email);
    if (!next) return { ok: false, error: 'BAD_EMAIL' };
    try {
      const rows = await this._run(
        'UPDATE public.ls_users SET email = $2 WHERE username = $1 RETURNING username, name, email, created_at, last_login_at, blocked',
        [normalizeUsername(username), next]
      );
      if (!rows || !rows[0]) return { ok: false, error: 'NOT_FOUND' };
      return { ok: true, user: this._pub(this._user(rows[0])) };
    } catch (e) {
      const constraint = String((e && (e.constraint || e.message)) || '');
      if (e && (e.code === '23505' || /duplicate key|unique/i.test(constraint))) return { ok: false, error: 'EMAIL_TAKEN' };
      throw e;
    }
  }
  async setBlocked(username, blocked) {
    await this.ensure();
    const uname = normalizeUsername(username);
    const rows = await this._run(
      'UPDATE public.ls_users SET blocked = $2 WHERE username = $1 RETURNING username, name, email, created_at, last_login_at, blocked',
      [uname, !!blocked]
    );
    if (blocked) await this._run('DELETE FROM public.ls_sessions WHERE username = $1', [uname]);
    return rows && rows[0] ? this._pub(this._user(rows[0])) : null;
  }
  async listUsers() {
    await this.ensure();
    const rows = await this._run(
      'SELECT username, name, email, created_at, last_login_at, blocked FROM public.ls_users ORDER BY created_at DESC LIMIT 1000',
      []
    );
    return (rows || []).map((r) => this._pub(this._user(r)));
  }
  async createSession(s) {
    await this.ensure();
    await this._run('DELETE FROM public.ls_sessions WHERE expires_at < now()', []);
    await this._run(
      'DELETE FROM public.ls_sessions WHERE username = $1 AND token_hash NOT IN (' +
      'SELECT token_hash FROM public.ls_sessions WHERE username = $1 ORDER BY created_at DESC LIMIT ' + (MAX_SESSIONS_PER_USER - 1) + ')',
      [s.username]
    );
    await this._run(
      'INSERT INTO public.ls_sessions (token_hash, username, expires_at, ip, user_agent) VALUES ($1, $2, $3::timestamptz, $4, $5)',
      [s.tokenHash, s.username, s.expiresAt, s.ip || '', String(s.ua || '').slice(0, 200)]
    );
  }
  async getSession(tokenHash) {
    await this.ensure();
    const rows = await this._run(
      'SELECT username, expires_at FROM public.ls_sessions WHERE token_hash = $1',
      [tokenHash]
    );
    if (!rows || !rows[0]) return null;
    const expiresAt = this._iso(rows[0].expires_at);
    if (!expiresAt || Date.parse(expiresAt) <= Date.now()) {
      await this._run('DELETE FROM public.ls_sessions WHERE token_hash = $1', [tokenHash]);
      return null;
    }
    return { username: rows[0].username, expiresAt };
  }
  async deleteSession(tokenHash) {
    await this.ensure();
    await this._run('DELETE FROM public.ls_sessions WHERE token_hash = $1', [tokenHash]);
  }
  async deleteUserSessions(username) {
    await this.ensure();
    await this._run('DELETE FROM public.ls_sessions WHERE username = $1', [normalizeUsername(username)]);
  }
}

function createAuthStore(env, dataDir, metaStore) {
  const e = env || {};
  const cs = String(e.NEON_DATABASE_URL || e.DATABASE_URL || (metaStore && metaStore.connectionString) || '').trim();
  if (cs) return new NeonAuthStore({ connectionString: cs });
  return new LocalAuthStore(dataDir);
}

module.exports = {
  USERNAME_RE,
  MAX_EMAIL,
  MIN_PASSWORD,
  MAX_PASSWORD,
  MAX_NAME,
  normalizeUsername,
  normalizeEmail,
  cleanName,
  validateUsername,
  validateEmail,
  validatePassword,
  validateDisplayName,
  hashPassword,
  verifyPassword,
  burnPasswordCheck,
  newSessionToken,
  hashToken,
  LocalAuthStore,
  NeonAuthStore,
  createAuthStore
};
