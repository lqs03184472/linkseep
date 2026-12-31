/* =========================================================
   托管存储驱动（零第三方依赖）
   ---------------------------------------------------------
   · LocalDriver：文件写入本机 DATA_DIR/projects/<id>/（默认，开箱即用）
   · S3Driver   ：S3 兼容对象存储（Filebase / 阿里云 OSS / 腾讯云 COS / AWS S3 / Cloudflare R2 / MinIO）
                  仅用 node:crypto 实现 SigV4 签名 + 全局 fetch，无需安装 SDK
                  Filebase（端点 s3.filebase.io）：自动路径风格；                  私有桶（默认）不设公开地址、由本服务 /p/<id>/ 代理；仅当桶为公开时配置 S3_PUBLIC_BASE_URL
                  （形如 https://<bucket>.s3.filebase.io）才直连 CDN，可选 S3_ACL=public-read。
                  免费版禁止 HTML（.html 键、text/html 类型或内容被嗅探为 HTML 文档都会 403）：
                  私有桶下所有项目对象统一 gzip 压缩并以 <原路径>.gz 存储，读取时解压并按原路径还原 MIME
   · MetaStore     ：项目元数据与云端发布作品列表（本地 JSON 原子写入）
   · NeonMetaStore ：同上的 Neon Postgres 驱动（表 ls_kv，key/value jsonb），适配 Render 等无状态部署
   ========================================================= */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { mimeOf } = require('./mime');

const ID_RE = /^[a-z0-9][a-z0-9_-]{4,39}$/i;

/* ---------- SigV4 ---------- */
function sha256Hex(data) {
  return crypto.createHash('sha256').update(data || '').digest('hex');
}
function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}
function signingKey(secret, date, region, service) {
  return hmac(hmac(hmac(hmac('AWS4' + secret, date), region), service), 'aws4_request');
}
function rfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
function canonicalPath(pathname) {
  return pathname.split('/').map((seg) => rfc3986(decodeURIComponent(seg))).join('/') || '/';
}
function signedHeadersFor({ method, url, headers, payloadHash, region, accessKeyId, secretAccessKey, now }) {
  const u = new URL(url);
  const d = now || new Date();
  const amzDate = d.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const allHeaders = Object.assign({}, headers, {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate
  });
  /* 签名头：host + 所有传入头（转小写、合并空白） */
  const norm = {};
  const hostVal = allHeaders.host || u.host;
  norm['host'] = hostVal;
  Object.keys(allHeaders).forEach((k) => {
    if (k.toLowerCase() === 'host') return;
    norm[k.toLowerCase()] = String(allHeaders[k]).trim().replace(/\s+/g, ' ');
  });
  const names = Object.keys(norm).sort();
  const canonHeaders = names.map((k) => k + ':' + norm[k] + '\n').join('');
  const signedHeaders = names.join(';');
  const qs = [];
  u.searchParams.forEach((v, k) => qs.push([k, v]));
  qs.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : (a[0] < b[0] ? -1 : 1)));
  const canonQuery = qs.map(([k, v]) => rfc3986(k) + '=' + rfc3986(v)).join('&');
  const canonReq = [method, canonicalPath(u.pathname), canonQuery, canonHeaders, signedHeaders, payloadHash].join('\n');
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonReq)].join('\n');
  const sig = crypto.createHmac('sha256', signingKey(secretAccessKey, dateStamp, region, 's3'))
    .update(stringToSign).digest('hex');
  const out = {};
  Object.keys(allHeaders).forEach((k) => { out[k] = allHeaders[k]; });
  out.authorization = 'AWS4-HMAC-SHA256 Credential=' + accessKeyId + '/' + scope +
    ', SignedHeaders=' + signedHeaders + ', Signature=' + sig;
  return out;
}

/* ---------- 本地磁盘驱动 ---------- */
class LocalDriver {
  constructor(opts) {
    this.name = 'local';
    this.dir = path.join(opts.dataDir, 'projects');
    fs.mkdirSync(this.dir, { recursive: true });
  }
  projectDir(id) {
    if (!ID_RE.test(id)) throw new Error('非法项目编号');
    return path.join(this.dir, id);
  }
  async putFiles(id, files) {
    const root = this.projectDir(id);
    fs.mkdirSync(root, { recursive: true });
    for (const f of files) {
      const dest = path.resolve(root, f.path);
      if (!dest.startsWith(path.resolve(root) + path.sep)) throw new Error('非法文件路径');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.buffer);
    }
  }
  async readFile(id, relPath) {
    const root = path.resolve(this.projectDir(id));
    const dest = path.resolve(root, relPath);
    if (dest !== root && !dest.startsWith(root + path.sep)) return null;
    try {
      const st = fs.statSync(dest);
      if (!st.isFile()) return null;
      return { filePath: dest, size: st.size, contentType: mimeOf(relPath) };
    } catch (e) { return null; }
  }
  async deleteProject(id) {
    const root = this.projectDir(id);
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/* ---------- S3 兼容驱动（Filebase / OSS / COS / S3 / R2 / MinIO） ---------- */
class S3Driver {
  constructor(opts) {
    this.name = 's3';
    this.endpoint = String(opts.endpoint || '').replace(/\/+$/, '');
    this.region = opts.region || 'us-east-1';
    this.bucket = opts.bucket || '';
    this.accessKeyId = opts.accessKeyId || '';
    this.secretAccessKey = opts.secretAccessKey || '';
    this.prefix = String(opts.prefix == null ? 'projects/' : opts.prefix).replace(/^\/+/, '');
    if (this.prefix && !this.prefix.endsWith('/')) this.prefix += '/';
    this.publicBase = String(opts.publicBaseUrl || '').replace(/\/+$/, '');
    if (!this.endpoint || !this.bucket || !this.accessKeyId || !this.secretAccessKey) {
      throw new Error('S3 配置不完整：需要 S3_ENDPOINT / S3_BUCKET / S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY');
    }
    const host = new URL(this.endpoint).hostname;
    this.isFilebase = /(^|\.)filebase\.(io|com)$/i.test(host);
    /* 私有桶不要自动推导公开地址：未显式配置 S3_PUBLIC_BASE_URL 时走本服务 /p/<id>/ 代理 */
    this.acl = String(opts.acl || '').trim();
    /* Filebase 免费版禁止 HTML：私有桶模式（未设 publicBase）下所有对象 gzip + .gz 后缀存储 */
    this.gzipStore = this.isFilebase && !this.publicBase;
    const explicit = String(opts.forcePathStyle || '');
    this.pathStyle = explicit === '1' || explicit === 'true' || this.isFilebase || /\.r2\.cloudflarestorage\.com$/i.test(host) || !!new URL(this.endpoint).port;
  }
  /* 对象键映射：Filebase 免费版会拦截 .html 键、text/html 类型与 HTML 文档内容的 PUT，
     因此私有桶模式下所有文件统一 gzip 后以 <rel>.gz + application/octet-stream 落盘 */
  storeName(relPath) {
    const rel = String(relPath || '').replace(/^\/+/, '');
    if (this.gzipStore) return { key: rel + '.gz', gzipped: true };
    return { key: rel, gzipped: false };
  }
  keyOf(id, relPath) {
    const name = this.storeName(relPath);
    return this.prefix + id + '/' + name.key;
  }
  projectBaseUrl(id) {
    if (!this.publicBase) return '';
    return this.publicBase + '/' + this.prefix.split('/').filter(Boolean).map(rfc3986).join('/') + (this.prefix ? '/' : '') + id + '/';
  }
  objectUrl(key) {
    const u = new URL(this.endpoint);
    if (this.pathStyle) {
      u.pathname = '/' + rfc3986(this.bucket) + '/' + key.split('/').map(rfc3986).join('/');
    } else {
      u.hostname = this.bucket + '.' + u.hostname;
      u.pathname = '/' + key.split('/').map(rfc3986).join('/');
    }
    return u.toString();
  }
  signed(method, url, headers, body) {
    const payload = body || Buffer.alloc(0);
    const payloadHash = sha256Hex(payload);
    const signed = signedHeadersFor({
      method, url, headers: headers || {}, payloadHash,
      region: this.region, accessKeyId: this.accessKeyId, secretAccessKey: this.secretAccessKey
    });
    return signed;
  }
  /* 通用单对象写入：key = prefix + relPath（不带项目 id，用于 Filebase 静态站等） */
  async putObject(relPath, buffer, opts) {
    const o = opts || {};
    const rel = String(relPath || '').replace(/^\/+/, '');
    const key = this.prefix + rel;
    const url = this.objectUrl(key);
    const headers = {
      'content-type': o.contentType || mimeOf(rel),
      'cache-control': o.cacheControl || (/\.html?$/i.test(rel) ? 'no-cache' : 'public, max-age=3600')
    };
    if (this.acl) headers['x-amz-acl'] = this.acl;
    const signed = this.signed('PUT', url, headers, buffer);
    const res = await fetch(url, { method: 'PUT', headers: signed, body: buffer });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error('对象存储写入失败（' + res.status + '）：' + (txt || rel).slice(0, 200));
    }
    return { key, url: this.publicBase ? this.publicBase + '/' + key.split('/').map(rfc3986).join('/') : url };
  }
  async putFiles(id, files) {
    const self = this;
    let idx = 0;
    async function worker() {
      while (idx < files.length) {
        const f = files[idx++];
        const name = self.storeName(f.path);
        const body = name.gzipped ? zlib.gzipSync(f.buffer) : f.buffer;
        const url = self.objectUrl(self.prefix + id + '/' + name.key);
        const headers = {
          'content-type': name.gzipped ? 'application/octet-stream' : mimeOf(f.path),
          'cache-control': /\.html?$/i.test(f.path) ? 'no-cache' : 'public, max-age=3600'
        };
        if (self.acl) headers['x-amz-acl'] = self.acl;
        const signed = self.signed('PUT', url, headers, body);
        const res = await fetch(url, { method: 'PUT', headers: signed, body });
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error('对象存储写入失败（' + res.status + '）：' + (txt || f.path).slice(0, 200));
        }
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(6, files.length); i++) workers.push(worker());
    await Promise.all(workers);
  }
  async readFile(id, relPath) {
    const name = this.storeName(relPath);
    const fallbackType = mimeOf(relPath);
    /* 公开桶/CDN 场景直接读公网地址；失败（如桶为私有）回退 SigV4 签名 GET */
    if (this.publicBase) {
      const baseDir = this.projectBaseUrl(id);
      const pub = baseDir + name.key.split('/').map(rfc3986).join('/');
      const r = await fetch(pub).catch(() => null);
      if (r && r.ok) {
        return { buffer: Buffer.from(await r.arrayBuffer()), size: Number(r.headers.get('content-length') || 0), contentType: name.gzipped ? fallbackType : (r.headers.get('content-type') || fallbackType) };
      }
    }
    const url = this.objectUrl(this.prefix + id + '/' + name.key);
    const signed = this.signed('GET', url, {}, null);
    const res = await fetch(url, { method: 'GET', headers: signed });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    let buf = Buffer.from(await res.arrayBuffer());
    if (name.gzipped) {
      try { buf = zlib.gunzipSync(buf); } catch (e) { return null; }
    }
    return { buffer: buf, size: buf.length, contentType: name.gzipped ? fallbackType : (res.headers.get('content-type') || fallbackType) };
  }
  async deleteProject(id, pathsOverride) {
    const meta = this._filesLookup ? await this._filesLookup(id) : null;
    /* 通过 meta 记录的清单逐个删除；上传中途失败时可由调用方直接传入路径清单 */
    const paths = Array.isArray(pathsOverride) ? pathsOverride : (meta && Array.isArray(meta.files) ? meta.files.map((f) => f.path) : ['index.html']);
    let idx = 0;
    const self = this;
    async function worker() {
      while (idx < paths.length) {
        const rel = paths[idx++];
        const name = self.storeName(rel);
        const url = self.objectUrl(self.prefix + id + '/' + name.key);
        const signed = self.signed('DELETE', url, {}, null);
        await fetch(url, { method: 'DELETE', headers: signed }).catch(() => null);
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(6, paths.length); i++) workers.push(worker());
    await Promise.all(workers);
  }
}

/* ---------- 本地元数据存储 ---------- */
class MetaStore {
  constructor(dataDir) {
    this.name = 'local';
    this.dir = path.join(dataDir, 'meta');
    this.worksFile = path.join(dataDir, 'works.json');
    fs.mkdirSync(this.dir, { recursive: true });
  }
  projectFile(id) {
    if (!ID_RE.test(id)) throw new Error('非法项目编号');
    return path.join(this.dir, id + '.json');
  }
  getProject(id) {
    try { return JSON.parse(fs.readFileSync(this.projectFile(id), 'utf8')); } catch (e) { return null; }
  }
  saveProject(meta) {
    const file = this.projectFile(meta.id);
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(meta));
    fs.renameSync(tmp, file);
  }
  deleteProject(id) {
    try { fs.unlinkSync(this.projectFile(id)); } catch (e) {}
  }
  listWorks() {
    try {
      const d = JSON.parse(fs.readFileSync(this.worksFile, 'utf8'));
      return Array.isArray(d) ? d : (Array.isArray(d.works) ? d.works : []);
    } catch (e) { return []; }
  }
  saveWorks(list) {
    const tmp = this.worksFile + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ works: list }));
    fs.renameSync(tmp, this.worksFile);
  }
  /* 通用键值存储（周榜统计等）：key 仅允许字母数字与 _ : -，文件放在 meta/kv-<key>.json */
  kvFile(key) {
    const k = String(key || '');
    if (!/^[a-z0-9_:-]{1,80}$/i.test(k)) throw new Error('非法键名');
    return path.join(this.dir, 'kv-' + k.replace(/[^a-z0-9_-]/gi, '_') + '.json');
  }
  getKv(key) {
    try { return JSON.parse(fs.readFileSync(this.kvFile(key), 'utf8')); } catch (e) { return null; }
  }
  setKv(key, value) {
    const file = this.kvFile(key);
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value == null ? null : value));
    fs.renameSync(tmp, file);
  }
}

/* ---------- Neon Postgres 元数据存储 ----------
   · 表结构：public.ls_kv(key text primary key, value jsonb not null, updated_at timestamptz)
   · key = 'works' 存 { works: [...] }；'project:<id>' 存项目 meta
   · 首次访问自动 CREATE TABLE IF NOT EXISTS（幂等），Render 免费实例无持久磁盘也能工作
   · 使用 @neondatabase/serverless 的 HTTP 查询，仅需 DATABASE_URL
   ------------------------------------------------ */
const KV_TABLE_RE = /^[a-z_][a-z0-9_]{0,62}$/i;

class NeonMetaStore {
  constructor(opts) {
    const o = opts || {};
    this.name = 'neon';
    this.table = KV_TABLE_RE.test(String(o.table || '')) ? String(o.table) : 'ls_kv';
    this.connectionString = String(o.connectionString || '').trim();
    this._query = typeof o.query === 'function' ? o.query : null;
    this._sql = null;
    this._ready = null;
    if (!this._query && !this.connectionString) throw new Error('Neon 元数据存储需要 DATABASE_URL');
  }
  async _run(query, params) {
    if (this._query) return this._query(query, params || []);
    if (!this._sql) {
      let neon;
      try { neon = require('@neondatabase/serverless').neon; }
      catch (e) { throw new Error('缺少依赖 @neondatabase/serverless，请在 server 目录执行 npm install'); }
      this._sql = neon(this.connectionString);
    }
    return this._sql.query(query, params || []);
  }
  ensure() {
    if (!this._ready) {
      this._ready = this._run(
        'CREATE TABLE IF NOT EXISTS public.' + this.table +
        ' (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())',
        []
      ).catch((e) => { this._ready = null; throw e; });
    }
    return this._ready;
  }
  _parse(v) {
    if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } }
    return v == null ? null : v;
  }
  _upsert(key, value) {
    return this._run(
      'INSERT INTO public.' + this.table + ' (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ' +
      'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()',
      [key, JSON.stringify(value)]
    );
  }
  async getProject(id) {
    if (!ID_RE.test(String(id || ''))) return null;
    await this.ensure();
    const rows = await this._run('SELECT value FROM public.' + this.table + ' WHERE key = $1', ['project:' + id]);
    const v = rows && rows[0] ? this._parse(rows[0].value) : null;
    return v && typeof v === 'object' ? v : null;
  }
  async saveProject(meta) {
    if (!meta || !ID_RE.test(meta.id || '')) throw new Error('非法项目编号');
    await this.ensure();
    await this._upsert('project:' + meta.id, meta);
  }
  async deleteProject(id) {
    if (!ID_RE.test(String(id || ''))) return;
    await this.ensure();
    await this._run('DELETE FROM public.' + this.table + ' WHERE key = $1', ['project:' + id]);
  }
  async listWorks() {
    await this.ensure();
    const rows = await this._run('SELECT value FROM public.' + this.table + ' WHERE key = $1', ['works']);
    const v = rows && rows[0] ? this._parse(rows[0].value) : null;
    if (Array.isArray(v)) return v;
    if (v && Array.isArray(v.works)) return v.works;
    return [];
  }
  async saveWorks(list) {
    await this.ensure();
    await this._upsert('works', { works: Array.isArray(list) ? list : [] });
  }
  /* 通用键值存储：与项目 / works 共用 ls_kv 表，key 保持纯文本（如 stats） */
  async getKv(key) {
    const k = String(key || '');
    if (!/^[a-z0-9_:-]{1,80}$/i.test(k)) return null;
    await this.ensure();
    const rows = await this._run('SELECT value FROM public.' + this.table + ' WHERE key = $1', [k]);
    const v = rows && rows[0] ? this._parse(rows[0].value) : null;
    return v == null ? null : v;
  }
  async setKv(key, value) {
    const k = String(key || '');
    if (!/^[a-z0-9_:-]{1,80}$/i.test(k)) throw new Error('非法键名');
    await this.ensure();
    await this._upsert(k, value == null ? null : value);
  }
}

function createMetaStore(env, dataDir) {
  const e = env || {};
  const connectionString = String(e.NEON_DATABASE_URL || e.DATABASE_URL || '').trim();
  if (connectionString) {
    return new NeonMetaStore({ connectionString, table: e.LS_KV_TABLE });
  }
  return new MetaStore(dataDir);
}

function createStorage(env, dataDir) {
  const driver = String(env.STORAGE_DRIVER || 'local').toLowerCase();
  if (driver === 's3') {
    const s3 = new S3Driver({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION || 'us-east-1',
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      prefix: env.S3_PREFIX,
      publicBaseUrl: env.S3_PUBLIC_BASE_URL,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      acl: env.S3_ACL
    });
    return { driver: s3, name: 's3', publicBase: s3.publicBase };
  }
  const local = new LocalDriver({ dataDir });
  return { driver: local, name: 'local', publicBase: '' };
}

module.exports = { createStorage, createMetaStore, LocalDriver, S3Driver, MetaStore, NeonMetaStore, signedHeadersFor, ID_RE };
