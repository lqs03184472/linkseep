/* =========================================================
   周榜统计（每周重新排序的依据）
   ---------------------------------------------------------
   · 按自然周（周一 00:00 UTC+8 起算）分桶，跨周自动把上一周归档并清零
   · 计数维度：浏览 views / 点赞 likes / 收藏 favs / 下载 downloads
   · 热度分：收藏 × 4 + 点赞 × 3 + 下载 × 5 + 浏览 × 1（与前端 ranking.js 一致）
   · 去重：浏览 / 下载按访客每周去重一次；点赞 / 收藏按访客状态加减（可取消）
   · 持久化：复用 metaStore.getKv/setKv（本地文件 meta/kv-stats.json 或 Neon ls_kv 表）
   ========================================================= */
'use strict';
const crypto = require('node:crypto');

const KV_KEY = 'stats';
const TZ_OFFSET = 8 * 3600 * 1000; /* 统一按 UTC+8 自然周切分 */
const WEIGHTS = { favs: 4, likes: 3, downloads: 5, views: 1 };
const TYPES = ['view', 'like', 'unlike', 'fav', 'unfav', 'download'];
const MAX_VISITOR_KEYS = 300;   /* 每件作品每种行为最多记录的去重访客数 */
const MAX_ITEMS = 300;          /* 每周最多统计的作品数 */
const MAX_ARCHIVE = 16;         /* 保留最近 16 周往期榜单 */
const ARCHIVE_TOP = 50;

function pad2(n) { return n < 10 ? '0' + n : String(n); }

function isoWeekKeyOf(ms) {
  /* 任意时刻 → 对齐到当地（UTC+8）自然周一，再按 ISO-8601 取周年与周序号 */
  const loc = new Date(ms + TZ_OFFSET);
  const locDow = loc.getUTCDay();
  const locSinceMon = locDow === 0 ? 6 : locDow - 1;
  const d = new Date(Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate() - locSinceMon));
  const thu = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3));
  const isoYear = thu.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7;
  const week1Mon = Date.UTC(isoYear, 0, 4 - jan4Day);
  const week = Math.round((Date.UTC(thu.getUTCFullYear(), thu.getUTCMonth(), thu.getUTCDate()) - week1Mon) / (7 * 86400000)) + 1;
  return isoYear + '-W' + pad2(week);
}

/* 返回某时刻所在自然周的 key / 起止时间（ISO 字符串） */
function weekInfo(date) {
  const now = date ? new Date(date).getTime() : Date.now();
  const local = new Date(now + TZ_OFFSET);
  const day = local.getUTCDay(); /* 0 周日 .. 6 周六 */
  const sinceMon = day === 0 ? 6 : day - 1;
  const mondayUtcMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceMon);
  const startMs = mondayUtcMidnight - TZ_OFFSET;
  const endMs = startMs + 7 * 86400000;
  return {
    key: isoWeekKeyOf(mondayUtcMidnight - TZ_OFFSET),
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
    nextAt: endMs
  };
}

function scoreOf(it) {
  if (!it) return 0;
  return (Number(it.favs) || 0) * WEIGHTS.favs + (Number(it.likes) || 0) * WEIGHTS.likes +
    (Number(it.downloads) || 0) * WEIGHTS.downloads + (Number(it.views) || 0) * WEIGHTS.views;
}

function blankItem() {
  return { views: 0, likes: 0, favs: 0, downloads: 0, v: {}, l: {}, f: {}, d: {} };
}

function cleanMap(m, cap) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  const keys = Object.keys(m).slice(0, cap || MAX_VISITOR_KEYS);
  keys.forEach((k) => { out[k] = 1; });
  return out;
}

function normalizeItem(raw) {
  const it = blankItem();
  if (!raw || typeof raw !== 'object') return it;
  it.views = Math.max(0, Math.floor(Number(raw.views) || 0));
  it.likes = Math.max(0, Math.floor(Number(raw.likes) || 0));
  it.favs = Math.max(0, Math.floor(Number(raw.favs) || 0));
  it.downloads = Math.max(0, Math.floor(Number(raw.downloads) || 0));
  it.v = cleanMap(raw.v);
  it.l = cleanMap(raw.l);
  it.f = cleanMap(raw.f);
  it.d = cleanMap(raw.d);
  return it;
}

function normalizeDoc(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const doc = {
    v: 1,
    week: typeof raw.week === 'string' ? raw.week.slice(0, 16) : '',
    start: typeof raw.start === 'string' ? raw.start : '',
    end: typeof raw.end === 'string' ? raw.end : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    items: {},
    archive: []
  };
  if (raw.items && typeof raw.items === 'object') {
    Object.keys(raw.items).slice(0, MAX_ITEMS).forEach((id) => {
      if (!/^[a-z0-9_-]{1,40}$/i.test(id)) return;
      doc.items[id] = normalizeItem(raw.items[id]);
    });
  }
  if (Array.isArray(raw.archive)) {
    doc.archive = raw.archive.filter((a) => a && typeof a === 'object' && typeof a.week === 'string').slice(0, MAX_ARCHIVE);
  }
  return doc;
}

function publicCounts(doc) {
  const out = {};
  Object.keys(doc.items || {}).forEach((id) => {
    const it = doc.items[id];
    out[id] = { views: it.views, likes: it.likes, favs: it.favs, downloads: it.downloads, score: scoreOf(it) };
  });
  return out;
}

function summarizeWeek(doc) {
  const ranked = Object.keys(doc.items || {}).map((id) => {
    const it = doc.items[id];
    return { id, views: it.views, likes: it.likes, favs: it.favs, downloads: it.downloads, score: scoreOf(it) };
  }).filter((x) => x.score > 0 || x.views || x.likes || x.favs || x.downloads).sort((a, b) =>
    b.score - a.score || b.downloads - a.downloads || b.views - a.views || a.id.localeCompare(b.id)
  ).slice(0, ARCHIVE_TOP);
  return { week: doc.week, start: doc.start, end: doc.end, archivedAt: new Date().toISOString(), ranked };
}

function hashVisitor(visitor, ip) {
  const raw = String(visitor || '').trim().slice(0, 64) || ('ip:' + String(ip || 'unknown'));
  return crypto.createHash('sha256').update(raw + '|' + String(ip || '')).digest('hex').slice(0, 16);
}

/* 把 key 加入去重表；已存在返回 false；表中已满也返回 false（不再重复计数） */
function markOnce(map, key) {
  if (map[key]) return false;
  if (Object.keys(map).length >= MAX_VISITOR_KEYS) return false;
  map[key] = 1;
  return true;
}

class WeeklyStats {
  constructor(metaStore) {
    this.metaStore = metaStore;
    this._queue = Promise.resolve();
  }

  async _readRaw() {
    if (!this.metaStore || typeof this.metaStore.getKv !== 'function') return null;
    try { return await this.metaStore.getKv(KV_KEY); } catch (e) { return null; }
  }
  async _write(doc) {
    if (!this.metaStore || typeof this.metaStore.setKv !== 'function') return;
    await this.metaStore.setKv(KV_KEY, doc);
  }

  async _load() {
    const info = weekInfo();
    let doc = normalizeDoc(await this._readRaw());
    if (!doc || doc.week !== info.key) {
      const archive = [];
      if (doc && doc.week) {
        const last = summarizeWeek(doc);
        if (last.ranked.length) archive.push(last);
      }
      if (doc && Array.isArray(doc.archive)) archive.push.apply(archive, doc.archive);
      doc = {
        v: 1, week: info.key, start: info.start, end: info.end,
        updatedAt: new Date().toISOString(), items: {},
        archive: archive.slice(0, MAX_ARCHIVE)
      };
      try { await this._write(doc); } catch (e) { /* 写入失败时仍返回内存中的本周空榜 */ }
    }
    return doc;
  }

  /* 串行化读改写，避免并发请求互相覆盖 */
  _run(fn) {
    const next = this._queue.then(fn, fn);
    this._queue = next.catch(() => {});
    return next;
  }

  async read() {
    return this._run(async () => {
      const doc = await this._load();
      const info = weekInfo();
      return {
        v: 1,
        week: doc.week,
        start: doc.start || info.start,
        end: doc.end || info.end,
        nextAt: new Date(doc.end || info.end).getTime(),
        updatedAt: doc.updatedAt || '',
        items: publicCounts(doc),
        archive: doc.archive || []
      };
    });
  }

  async record(id, type, visitor, ip) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(String(id || ''))) throw new Error('非法作品编号');
    if (TYPES.indexOf(type) < 0) throw new Error('不支持的统计类型');
    return this._run(async () => {
      const doc = await this._load();
      const key = String(id);
      let it = doc.items[key];
      if (!it) {
        if (Object.keys(doc.items).length >= MAX_ITEMS) {
          return { week: doc.week, item: { views: 0, likes: 0, favs: 0, downloads: 0 }, score: 0 };
        }
        it = blankItem();
        doc.items[key] = it;
      }
      const vk = hashVisitor(visitor, ip);
      if (type === 'view') { if (markOnce(it.v, vk)) it.views++; }
      else if (type === 'download') { if (markOnce(it.d, vk)) it.downloads++; }
      else if (type === 'like') { if (markOnce(it.l, vk)) it.likes++; }
      else if (type === 'unlike') { if (it.l[vk]) { delete it.l[vk]; it.likes = Math.max(0, it.likes - 1); } }
      else if (type === 'fav') { if (markOnce(it.f, vk)) it.favs++; }
      else if (type === 'unfav') { if (it.f[vk]) { delete it.f[vk]; it.favs = Math.max(0, it.favs - 1); } }
      doc.updatedAt = new Date().toISOString();
      await this._write(doc);
      return {
        week: doc.week,
        item: { views: it.views, likes: it.likes, favs: it.favs, downloads: it.downloads },
        score: scoreOf(it)
      };
    });
  }
}

function createWeeklyStats(metaStore) {
  return new WeeklyStats(metaStore);
}

module.exports = { createWeeklyStats, WeeklyStats, weekInfo, isoWeekKeyOf, scoreOf, WEIGHTS, TYPES, KV_KEY };
