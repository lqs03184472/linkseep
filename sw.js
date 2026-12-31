/* =========================================================
   Service Worker：离线可用（PWA）
   ---------------------------------------------------------
   · 安装时预缓存全部页面、样式、脚本、OG 图、DSL 模板与展厅素材
   · 运行时按需缓存其余同源资源
   · 修改任何静态资源后，请把 VERSION 加一，旧缓存会在 activate 时清理
   ========================================================= */
const VERSION = 'linkseep-v38';
const CORE = [
  './404.html',
  './about.html',
  './admin.html',
  './challenge.html',
  './finder.html',
  './gallery-hot.html',
  './gallery-more.html',
  './gallery.html',
  './glossary.html',
  './index.html',
  './learn-dify.html',
  './learn-tips.html',
  './learn-web.html',
  './learn.html',
  './lesson-backend-api.html',
  './lesson-css-layout.html',
  './lesson-database-crud.html',
  './lesson-deploy-ai.html',
  './lesson-dify-agent.html',
  './lesson-dify-branch-classify.html',
  './lesson-dify-debug-ops.html',
  './lesson-dify-first-workflow.html',
  './lesson-dify-intro.html',
  './lesson-dify-iterate-loop.html',
  './lesson-dify-knowledge-rag.html',
  './lesson-dify-prompt.html',
  './lesson-dify-publish-api.html',
  './lesson-dify-tools-http.html',
  './lesson-how-web-works.html',
  './lesson-html-structure.html',
  './lesson-js-dom.html',
  './lesson-pseudo-3d.html',
  './lesson-publish-flow.html',
  './lesson-real-api.html',
  './lesson-responsive.html',
  './lesson-tips-api.html',
  './lesson-tips-css-debug.html',
  './lesson-tips-devtools.html',
  './lesson-tips-git.html',
  './lesson-tips-image.html',
  './lesson-tips-prompt.html',
  './lesson-tips-vscode.html',
  './lesson-web-launch.html',
  './me.html',
  './my-publish.html',
  './paths.html',
  './playground.html',
  './projects.html',
  './publish.html',
  './quest.html',
  './record.html',
  './templates.html',
  './tools.html',
  './work.html',
  './site.css',
  './fx.css',
  './gallery.css',
  './styles.css',
  './publish.css',
  './projects.css',
  './learn-data.js',
  './site.js',
  './theme.js',
  './fx.js',
  './learn-hub.js',
  './lesson.js',
  './work.js',
  './publish-page.js',
  './project-files.js',
  './cloud-config.js',
  './project-cloud.js',
  './my-publish.js',
  './record.js',
  './glossary.js',
  './projects.js',
  './projects-more.js',
  './projects-page.js',
  './work-labs.js',
  './community.js',
  './pinyin.js',
  './interact.js',
  './social.js',
  './ranking.js',
  './ranking-page.js',
  './gallery.js',
  './gallery-view.js',
  './challenge.js',
  './finder.js',
  './engage.js',
  './editor.js',
  './playground.js',
  './backup.js',
  './paths.js',
  './quest-data.js',
  './quest.js',
  './admin.js',
  './bounty.js',
  './auth.js',
  './me.js',
  './tools.js',
  './favsets.js',
  './',
  './assets/logo.svg',
  './assets/favicon-32.png',
  './assets/apple-touch-icon.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './site.webmanifest',
  './feed.xml',
  './assets/og/index.jpg',
  './assets/og/learn.jpg',
  './assets/og/lesson-backend-api.jpg',
  './assets/og/lesson-css-layout.jpg',
  './assets/og/lesson-database-crud.jpg',
  './assets/og/lesson-deploy-ai.jpg',
  './assets/og/lesson-dify-agent.jpg',
  './assets/og/lesson-dify-branch-classify.jpg',
  './assets/og/lesson-dify-debug-ops.jpg',
  './assets/og/lesson-dify-first-workflow.jpg',
  './assets/og/lesson-dify-intro.jpg',
  './assets/og/lesson-dify-iterate-loop.jpg',
  './assets/og/lesson-dify-knowledge-rag.jpg',
  './assets/og/lesson-dify-prompt.jpg',
  './assets/og/lesson-dify-publish-api.jpg',
  './assets/og/lesson-dify-tools-http.jpg',
  './assets/og/lesson-how-web-works.jpg',
  './assets/og/lesson-html-structure.jpg',
  './assets/og/lesson-js-dom.jpg',
  './assets/og/lesson-pseudo-3d.jpg',
  './assets/og/lesson-publish-flow.jpg',
  './assets/og/lesson-real-api.jpg',
  './assets/og/lesson-responsive.jpg',
  './assets/og/lesson-tips-api.jpg',
  './assets/og/lesson-tips-css-debug.jpg',
  './assets/og/lesson-tips-devtools.jpg',
  './assets/og/lesson-tips-git.jpg',
  './assets/og/lesson-tips-image.jpg',
  './assets/og/lesson-tips-prompt.jpg',
  './assets/og/lesson-tips-vscode.jpg',
  './assets/og/lesson-web-launch.jpg',
  './assets/og/paths.jpg',
  './assets/og/track-dify.jpg',
  './assets/og/track-tips.jpg',
  './assets/og/track-web.jpg',
  './assets/dify/01-hello-workflow.yml',
  './assets/dify/02-knowledge-qa.yml',
  './assets/dify/03-branch-classify.yml',
  './assets/work-01.webp',
  './assets/work-02.webp',
  './assets/work-03.webp',
  './assets/work-04.webp',
  './assets/work-05.webp',
  './assets/work-06.webp',
  './assets/work-07.webp',
  './assets/work-08.webp',
  './assets/work-09.webp',
  './assets/work-10.webp',
  './assets/demo-flora.mp4',
  './assets/demo-tide.mp4',
  './assets/projects/app-countdown.webp',
  './assets/projects/app-focus.webp',
  './assets/projects/app-habit.webp',
  './assets/projects/app-ledger.webp',
  './assets/projects/astro-notes.webp',
  './assets/projects/dify-minutes.webp',
  './assets/projects/dify-review.webp',
  './assets/projects/dify-support.webp',
  './assets/projects/next-aurora.webp',
  './assets/projects/py-fastapi-oms.webp',
  './assets/projects/py-sales-report.webp',
  './assets/projects/py-sheet-doctor.webp',
  './assets/projects/react-pulse.webp',
  './assets/projects/vue-flowboard.webp',
  './assets/projects/vue-form.webp',
  './demos/astro-notes.html',
  './demos/dify-minutes.html',
  './demos/dify-review.html',
  './demos/dify-support.html',
  './demos/next-aurora.html',
  './demos/python-api.html',
  './demos/python-report.html',
  './demos/python-sheet.html',
  './demos/react-pulse.html',
  './demos/vue-flowboard.html',
  './demos/vue-form.html',
  './vendor/react-dom.production.min.js',
  './vendor/react.production.min.js',
  './vendor/vue.global.prod.js',
  './downloads/dify-content-review.yml',
  './downloads/dify-kb-support.yml',
  './downloads/dify-meeting-minutes.yml',
  './apps/countdown/icon-192.png',
  './apps/countdown/icon-512.png',
  './apps/countdown/icon-maskable-512.png',
  './apps/countdown/index.html',
  './apps/countdown/manifest.webmanifest',
  './apps/focus/icon-192.png',
  './apps/focus/icon-512.png',
  './apps/focus/icon-maskable-512.png',
  './apps/focus/index.html',
  './apps/focus/manifest.webmanifest',
  './apps/habit/icon-192.png',
  './apps/habit/icon-512.png',
  './apps/habit/icon-maskable-512.png',
  './apps/habit/index.html',
  './apps/habit/manifest.webmanifest',
  './apps/ledger/icon-192.png',
  './apps/ledger/icon-512.png',
  './apps/ledger/icon-maskable-512.png',
  './apps/ledger/index.html',
  './apps/ledger/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.all(CORE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* 云端接口与托管预览不走 Service Worker 缓存（避免缓存 API 响应或把大项目文件塞进离线缓存） */
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/p/')) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }
      return new Response('离线状态下暂时无法加载这个资源', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
