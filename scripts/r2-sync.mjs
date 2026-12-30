#!/usr/bin/env node
/* =========================================================
   LinkSeep · 把静态前端同步到 Cloudflare R2（Cloudflare R2 放前端静态文件）
   ---------------------------------------------------------
   用法：
     R2_ACCOUNT_ID=xxx R2_BUCKET=linkseep-web \
     R2_ACCESS_KEY_ID=xxx R2_SECRET_ACCESS_KEY=xxx \
     LS_CLOUD_API_BASE=https://linkseep-cloud.onrender.com \
     node scripts/r2-sync.mjs

   环境变量：
     R2_ACCOUNT_ID / R2_ENDPOINT   R2 端点（默认 https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com）
     R2_BUCKET                    桶名（必填）
     R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY    R2 API 令牌（对象读写权限，必填）
     R2_PREFIX                    上传前缀（默认空，即桶根目录；如 web/）
     R2_PUBLIC_BASE_URL           公开访问地址（如 https://www.example.com，仅用于打印验证地址）
     LS_CLOUD_API_BASE            Render 后端地址（如 https://linkseep-cloud.onrender.com）
                                  提供时会生成 cloud-config.js 一并上传，让 R2 上的页面请求 Render 的 /api/*
     DRY_RUN=1 或 --dry-run       只列出将上传的文件，不发起网络请求

   上传内容：根目录下的 *.html / *.js / *.css、feed.xml、robots.txt、sitemap.xml、
             site.webmanifest 以及 assets/ 目录下全部文件；server/、scripts/、node_modules/、
             隐藏目录与 README/package 等开发文件不会上传。
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { S3Driver } = require('../server/lib/storage.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run') || process.env.DRY_RUN === '1';

const ROOT_EXT = /\.(html|js|css)$/i;
const ROOT_EXTRA = new Set(['site.webmanifest', 'feed.xml', 'robots.txt', 'sitemap.xml', 'favicon.ico']);
const SKIP_ROOT = new Set(['README.txt', 'cloud-config.js']);

function collectFiles() {
  const out = [];
  for (const name of fs.readdirSync(ROOT)) {
    const p = path.join(ROOT, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) continue;
    if (SKIP_ROOT.has(name)) continue;
    if (!ROOT_EXT.test(name) && !ROOT_EXTRA.has(name)) continue;
    out.push({ rel: name, file: p });
  }
  const assetsDir = path.join(ROOT, 'assets');
  if (fs.existsSync(assetsDir)) {
    (function walk(dir, relBase) {
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.') || name.startsWith('_')) continue;
        const p = path.join(dir, name);
        const rel = relBase + '/' + name;
        const st = fs.statSync(p);
        if (st.isDirectory()) walk(p, rel);
        else if (st.isFile()) out.push({ rel, file: p });
      }
    })(assetsDir, 'assets');
  }
  out.sort((a, b) => a.rel.localeCompare(b.rel));
  return out;
}

function cloudConfigContent(apiBase) {
  return '/* 自动生成：R2 静态前端 → Render 后端 API 地址 */\n' +
    'window.LS_CLOUD_CONFIG = window.LS_CLOUD_CONFIG || { apiBase: ' + JSON.stringify(apiBase) + ', token: \'\' };\n';
}

function buildEnv() {
  const accountId = String(process.env.R2_ACCOUNT_ID || '').trim();
  let endpoint = String(process.env.R2_ENDPOINT || '').trim();
  if (!endpoint && accountId) endpoint = 'https://' + accountId + '.r2.cloudflarestorage.com';
  let apiBase = String(process.env.LS_CLOUD_API_BASE || '').trim().replace(/\/+$/, '');
  if (apiBase && !/^https?:\/\//i.test(apiBase)) throw new Error('LS_CLOUD_API_BASE 必须是 http(s):// 开头的 Render 服务地址');
  return {
    endpoint,
    bucket: String(process.env.R2_BUCKET || '').trim(),
    accessKeyId: String(process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: String(process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    prefix: String(process.env.R2_PREFIX || '').trim(),
    publicBaseUrl: String(process.env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, ''),
    apiBase
  };
}

async function main() {
  const env = buildEnv();
  const files = collectFiles();
  let total = 0;
  for (const f of files) total += fs.statSync(f.file).size;
  const configContent = env.apiBase ? Buffer.from(cloudConfigContent(env.apiBase), 'utf8') : null;
  const extraBytes = configContent ? configContent.length : 0;

  if (dryRun) {
    console.log('[r2-sync] DRY RUN 共 ' + files.length + ' 个文件，约 ' + ((total + extraBytes) / 1024).toFixed(1) + ' KB');
    if (configContent) console.log('[r2-sync] 将生成 cloud-config.js → apiBase = ' + env.apiBase);
    else console.log('[r2-sync] 未设置 LS_CLOUD_API_BASE：沿用仓库里的 cloud-config.js（apiBase 为空，请求同源 /api）');
    console.log(files.slice(0, 12).map((f) => '  ' + f.rel).join('\n') + (files.length > 12 ? '\n  … 其余 ' + (files.length - 12) + ' 个' : ''));
    return;
  }

  if (!env.endpoint || !env.bucket || !env.accessKeyId || !env.secretAccessKey) {
    console.error('[r2-sync] 缺少 R2 配置：需要 R2_ACCOUNT_ID（或 R2_ENDPOINT）、R2_BUCKET、R2_ACCESS_KEY_ID、R2_SECRET_ACCESS_KEY');
    process.exit(1);
  }
  if (!env.publicBaseUrl) {
    console.warn('[r2-sync] 提示：未设置 R2_PUBLIC_BASE_URL，请确认 R2 桶已开启 Public Access 并绑定自定义域名。');
  }

  const driver = new S3Driver({
    endpoint: env.endpoint,
    region: process.env.R2_REGION || 'auto',
    bucket: env.bucket,
    accessKeyId: env.accessKeyId,
    secretAccessKey: env.secretAccessKey,
    prefix: env.prefix,
    publicBaseUrl: env.publicBaseUrl
  });

  let done = 0;
  for (const f of files) {
    const buf = fs.readFileSync(f.file);
    const isSw = f.rel === 'sw.js';
    const cacheControl = /\.html?$/i.test(f.rel) || isSw ? 'no-cache' : 'public, max-age=3600';
    await driver.putObject(f.rel, buf, { cacheControl });
    done++;
    if (done % 10 === 0 || done === files.length) console.log('[r2-sync] 已上传 ' + done + '/' + files.length + '：' + f.rel);
  }
  const cfg = configContent || fs.readFileSync(path.join(ROOT, 'cloud-config.js'));
  await driver.putObject('cloud-config.js', cfg, { contentType: 'text/javascript; charset=utf-8', cacheControl: 'no-cache' });
  console.log('[r2-sync] 已上传 cloud-config.js' + (configContent ? '（apiBase=' + env.apiBase + '）' : '（同源模式）'));

  const base = env.publicBaseUrl || ('https://' + env.bucket + '.r2.dev');
  console.log('[r2-sync] 完成：共 ' + (files.length + 1) + ' 个文件 → ' + base + '/');
  console.log('[r2-sync] 上传项目的预览文件会写入同桶 ' + (process.env.R2_PROJECTS_PREFIX || 'projects/') + '<id>/ 下，请在 R2 桶 CORS 规则中允许 GET/HEAD 与来源 *。');
}

main().catch((err) => {
  console.error('[r2-sync] 失败：' + (err && err.message ? err.message : err));
  process.exit(1);
});
