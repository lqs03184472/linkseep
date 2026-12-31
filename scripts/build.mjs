/* =========================================================
   LinkSeep Team · 多页站点生成脚本
   ---------------------------------------------------------
   运行：node scripts/build.mjs  （或 npm run build）
   读取 content/tracks.mjs（含 web / dify / tips 三个方向课程），生成：
     · index.html            主页
     · learn.html            教程中心（学习档案 + 搜索 + 方向入口）
     · learn-<track>.html    各方向课程目录页
     · lesson-<id>.html      每节课一个独立页面
     · learn-data.js         课程索引（供学习档案 / 搜索 / 进度使用）
     · sitemap.xml           站点地图
   页面里的站内跳转全部是真实的 <a href>，不依赖单页路由。
   ========================================================= */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { tracks } from '../content/tracks.mjs';
import { glossaryCategories, glossaryTerms } from '../content/glossary.mjs';
import { learningPaths, capstone } from '../content/paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_NAME = 'LinkSeep Team';
const SITE_SUB = '链路渗透工作室';
const SITE_EMAIL = 'hello@linkseep.team';
const SITE_URL = (process.env.SITE_URL || 'https://linkseep.team').replace(/\/+$/, ''); // 占位域名：部署时用环境变量 SITE_URL 覆盖
const TODAY = process.env.BUILD_DATE || '2026-12-29';

/* 站点页面清单：总览浮层（fx.js）与 sitemap 共用同一份来源 */
const PAGES = [
  { title: '主页', href: 'index.html', loc: '/', p: '1.0', index: true },
  { title: '沉浸式展厅', href: 'gallery.html', loc: '/gallery.html', p: '0.9', index: true },
  { title: '项目矩阵', href: 'projects.html', loc: '/projects.html', p: '0.9', index: true },
  { title: '热门作品', href: 'gallery-hot.html', loc: '/gallery-hot.html', p: '0.8', index: true },
  { title: '更多作品', href: 'gallery-more.html', loc: '/gallery-more.html', p: '0.8', index: true },
  { title: '项目档案', href: 'work.html', loc: '/work.html', p: '0.5', index: false },
  { title: '教程中心', href: 'learn.html', loc: '/learn.html', p: '0.9', index: true },
  { title: '学习路线', href: 'paths.html', loc: '/paths.html', p: '0.8', index: true },
  { title: '方向测评', href: 'finder.html', loc: '/finder.html', p: '0.7', index: true },
  { title: '每日挑战', href: 'challenge.html', loc: '/challenge.html', p: '0.7', index: true },
  { title: '代码演练场', href: 'playground.html', loc: '/playground.html', p: '0.8', index: true },
  { title: '代码闯关', href: 'quest.html', loc: '/quest.html', p: '0.8', index: true },
  { title: '速查模板', href: 'templates.html', loc: '/templates.html', p: '0.7', index: true },
  { title: '在线工具箱', href: 'tools.html', loc: '/tools.html', p: '0.7', index: true },
  { title: '术语表', href: 'glossary.html', loc: '/glossary.html', p: '0.7', index: true },
  { title: '学习记录', href: 'record.html', loc: '/record.html', p: '0.3', index: false },
  { title: '我的（学习档案与任务悬赏）', href: 'me.html', loc: '/me.html', p: '0.5', index: false },
  { title: '发布作品', href: 'publish.html', loc: '/publish.html', p: '0.7', index: true },
  { title: '我的发布', href: 'my-publish.html', loc: '/my-publish.html', p: '0.5', index: false },
  { title: '关于我们', href: 'about.html', loc: '/about.html', p: '0.6', index: true }
];

/* 教程中心「最近更新」区块（内容变了就改这里，日期用 TODAY 保持与 sitemap / feed 一致） */
const UPDATES = [
  {
    date: TODAY,
    items: [
      '新增「在线工具箱」（tools.html）：六合一纯本地实用工具（JSON 格式化校验、五色配色与 WCAG 对比度生成器、正则表达式实时测试、番茄专注钟与雨声白噪、CSS 渐变与阴影生成器、Markdown 安全预览与导出），支持 hash 直达、草稿自动记忆与一键复制/下载，主页新增工具箱入口横幅。',
      '主流社区浏览体验升级：更多作品页筛选条件（关键词 / 类型 / 功能）实时同步到地址栏并支持一键「复制筛选链接」；新增「最近浏览」足迹模块与「收藏夹分组管理」（自定义灵感夹，按账号隔离）；作品档案页新增「分享作品」与底部「相关作品推荐」。',
      '成就墙从 24 枚扩充到 32 枚：新增上传文件包发布、复刻改编发布、平台精选认证、灵感收藏 5 件、点赞 5 件、热心评论 5 条、工具箱实用操作与番茄专注完成 8 枚徽章，全部由本机真实行为数据驱动。',
      '项目上传扩容与智能瘦身：上传项目文件上限提升至 60MB（ZIP ≤ 40MB、最多 300 个文件），自动忽略 node_modules、lock 与 source map 文件；超限时无需手动重打包，可在上传页一键「压缩大图并导入」或「剔除大视频 / 超大素材」直接运行。',
      '发布作品大减负：支持直接上传单个 HTML、多个项目文件、整个文件夹或 ZIP 压缩包并在线运行（IndexedDB 保存原始文件包，自动识别入口并内联本地 CSS/JS/图片）；保留基本信息、封面、在线 Demo 与视频和关于你，项目故事精简为「项目摘要、项目背景」两项。',
      '「我的发布」独立成作品数据中心（my-publish.html）：发布页底部超链接直达，集中展示每件作品的浏览量、点赞量、收藏量、评论数、平均评分、平台精选与上下架状态（含下架原因），保留编辑、在线运行、下载 ZIP、删除与 JSON 导入导出。点赞与收藏总数升级为跨本机账号汇总口径。',
      '收藏升级与「我的收藏」：收藏按钮改为爱心图标，点击后红心填满；顶栏新增「收藏」快捷入口，更多作品页右侧常驻「我的收藏」面板（窄屏移至上方）并可一键进入「我的收藏专页」视图（gallery-more.html?fav=1），作品网格卡片右上角也能直接点爱心收藏。',
      '本地用户注册登录与管理后台升级：新增全站账号注册 / 登录 / 退出（密码加盐哈希存储，未登录仍保留游客模式，每个账号独立保存收藏与点赞）；管理员后台支持口令显隐、连续输错 5 次锁定 60 秒，新增「网站总览」（注册用户、作品上下架、浏览与评论统计、最新发布一键下架/恢复并记录原因）和「注册用户」管理（禁用账号立即生效并同步限制昵称发言），后台标签扩展为 7 个。',
      '精选作品不再用示例假链接：5 件精选作品全部配有内置实时互动 Demo 与完整可复刻源码，作品档案页直接内嵌运行，展厅点 Demo 即弹真实沙箱体验，一键复刻进演练场并自动保留原作署名与「改编自」关系。',
      '首页首屏升级为「60 秒动手体验台」：无需注册、打开即改代码看实时效果，可切换个人名片、计数器或任一精选 Demo 并带入演练场；「我的」页新增学习成果分享名片，一键生成高清 PNG 海报并分享好友。',
      
      '全站搜索框统一与代码功能迭代：发布作品、关于、展厅三页的页头「全站搜索」按钮与弹出浮层完全对齐主页样式与交互（三页补齐 theme.js 主题初始化、拼音检索库与脚本 defer 加载，把 .head-search 与 .qs-dialog 样式收归全站必载的 site.css，修复这三页点开搜索浮层无样式裸框、窄屏胶囊不折叠的问题）；全站快速搜索升级为真正全站检索，可同时搜作品（含本机投稿，自动过滤后台下架作品）、站点页面、课程、学习路线与术语，新增类型徽标、相关度排序、清空按钮与中文输入法候选保护，支持 Alt+S 随时唤起；修复展厅页按 / 或 Ctrl+K 会同时弹出全站搜索与展厅搜索两个弹窗的快捷键冲突。',
      '学习档案独立为「我的」页面（me.html，主导航新增「我的」、顶栏等级胶囊直达）：页面内含学习档案（等级 XP、三个方向进度、学习数据概览、14 天活跃热力、进度导入导出与全量备份）、24 枚成就展示墙（支持按分类筛选）与任务悬赏板块（每日 6 项 + 每周 6 项：分享网站、每天练习代码、每日挑战、学课程、术语闪卡、闯关、发布作品等，自动统计进度、手动领取赏金、全勤宝箱与赏金兑换专属称号）。',
      '展厅新增「热门作品」与「更多作品」两个页面：热门作品按综合热度（点赞 × 3 + 收藏 × 4 + 评论 × 5 + 评分人数 × 2 + 平均分 × 10）实时排序，展示封面、作者、类型、功能、技术与互动数据；更多作品以网格展示全部团队项目与访客投稿，带按功能与类型搜索的搜索框（支持关键词搜索、类型筛选、功能筛选与组合条件），封面、作者、类型、功能、技术栈一目了然。',
      '展厅项目档案修复与升级：修正档案头部标签错配，03「结果」与 04「Demo 与视频」不再重叠；「Demo 与视频」标题在任意视口宽度（含缩放）下保持单行、不再压到正文；04 板块改为横向滑动展示，可左右滑动（或点箭头 / 圆点、鼠标按住拖动、方向键）看完 Demo 与过程视频的全部内容。',
      '统一全站搜索框：课程搜索、术语筛选、404 页搜索、后台作品与客户搜索、一键总览筛选和展厅搜索，都改用主页顶栏搜索框的胶囊样式（同款圆角、描边、放大镜与聚焦光环）；展厅搜索面板也对齐主页快速搜索浮层，并新增搜索框统一性回归测试。',
      '新增「管理后台」（admin.html，本机管理模式）：默认口令 linkseep-admin 登录后，可在一处管理全部作品与客户——查看每件作品的评分、点赞、收藏与评论数，设为精选、隐藏下架 / 恢复展示、删除访客投稿；按作品作者与评论昵称自动汇总客户档案，支持登记客户、设为 VIP、写备注、禁用 / 恢复（禁用后无法发布作品与评论）；跨作品管理评论（隐藏 / 恢复 / 删除）；带操作日志、口令修改与管理配置导出。',
      '作品档案页新增「评分与互动」与「讨论」：每件作品支持 1–5 分评分（显示平均分、评分人数与星级分布，可随时改分），一键收藏与点赞，评论区可发表评论、给评论点赞、删除自己的评论并按最新 / 最热排序；展厅档案弹层同步显示评分并直达「评分 · 评论」。',
      '代码闯关的关卡目录支持逐关跳转：左侧每一关都是真实链接（quest.html#q01 … #q32），点一下即切换并同步地址栏，刷新、收藏或把链接发给别人都会直达该关；答题区新增「复制本关链接」。',
      '新增「代码闯关」页：4 章 32 关从语法基础、数组与字符串、函数与对象一路到算法思维（哈希、栈、二分、动态规划）。每关在浏览器内运行全部测试用例并逐条给出期望值与实际返回值，通过即 +20 XP，支持章节筛选、提示、参考答案与草稿记忆，进度保存在本机。',
      '教程中心新增「专题导航」：按方向与关卡查看每门课的完成进度、学习状态，并提供「未完成 / 已完成」筛选与「去闯关」入口；方向目录页可按完成状态筛选课程。',
      '新增「速查模板」页：HTML 页面骨架、CSS 布局与响应式片段、JavaScript 常用写法、Dify 工作流骨架与提示词模板，可复制或一键带入演练场运行。',
      '演练场新增「多份命名草稿副本」与「发布这个作品」：可以保存、切换、删除不同版本的草稿；写好后一键把 HTML / CSS / JS 带进投稿表单，标题自动填好。',
      '学习记录页与学习档案新增「全量数据备份与恢复」：一键导出 linkseep-backup-日期.json，包含学习进度、每日挑战、闪卡、演练场、闯关、测评、收藏与发布的作品和源代码；导入时可选「合并」或「覆盖」。',
      '学习路线页的结课大作业支持勾选：5 个步骤与 5 条自检清单都可以打勾并保存，顶部进度条实时显示完成度，记录页也会同步显示结课项目进度。',
      '发布作品新增「作品源代码」：可以贴入 HTML / CSS / JS（带行号、Tab 缩进、括号配对、Ctrl + / 注释），也能一键带入代码演练场里写好的草稿；发布后项目档案页会展示「源代码」，按文件切换、复制，或在演练场打开继续运行。',
      '「我的发布」新增「编辑」：随时修改已发布作品的信息和源代码并保存，作品编号与首次发布时间不变；项目档案页也有「编辑这个作品」入口，改完回到档案页即可看到最新代码。',
      '新增「代码演练场」页：在浏览器里直接写 HTML / CSS / JS，右侧实时预览并显示控制台输出；内置 5 个模板，草稿自动保存在本机，可下载成单个 HTML 文件或生成分享链接。',
      '课程里的代码练习区新增「在演练场打开」，可以把当前练习代码带到演练场继续改；部分正文代码块新增「在演练场运行」，点一下就看到效果。',
      '课程练习与演练场的输入框升级为轻量编辑器：行号、Tab / Shift+Tab 缩进、回车自动缩进、括号引号自动配对，Ctrl + Enter 运行、Ctrl + S 保存、JS 里 Ctrl + / 注释。',
      '新增「每日挑战」页：每天 5 题（按日期换题）、10 题随机模考、错题重练，带连击、计时与 14 天打卡日历，做完即打卡并记录连续天数。',
      '新增「方向测评」页：6 道情境题，30 秒从 4 条学习路线里推荐适合你的起点与前三节课。',
      '术语表新增「闪卡背一背」模式：正面看词、翻面看解释，认识 / 不认识两键循环，掌握进度会保存到本机。',
      '首页新增「今日学习台」：接着上次的课继续学、一键进入今日挑战，并显示连续打卡天数。',
      '术语表新增 SVG、JPEG、AVIF、MDN Web Docs、W3C 五条，现共 ' + glossaryTerms.length + ' 条，并链接到对应课程。',
      '全站快速搜索（页头「搜索」或 Ctrl + K）现在同时检索课程、学习路线与术语。',
      '新增「学习记录」页：完成任意课程后可生成结业记录，支持打印 / 保存 PDF，并给出结课作品投稿入口。',
      '「复制本课链接」会保留当前所在小节的锚点（例如 #sec-2），打开即回到同一段。'
    ]
  }
];

/* ---------- 小工具 ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, rel), text, 'utf8');
};

/* ---------- 项目数据（用于主页「精选作品」与数量统计） ---------- */
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'projects.js'), 'utf8'), sandbox);
const EXHIBITION = sandbox.window.EXHIBITION || {};
const PROJECTS = Array.isArray(EXHIBITION.projects) ? EXHIBITION.projects.filter((p) => p && !p.community) : [];
const TEAM_TOTAL = PROJECTS.length;

/* ---------- 项目矩阵数据（projects-more.js：Vue / React / Next / Python / Dify / 手机 App） ---------- */
const matrixBox = { window: {} };
vm.createContext(matrixBox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'projects-more.js'), 'utf8'), matrixBox);
const MATRIX_RAW = matrixBox.window.LS_PROJECT_MATRIX || {};
const MATRIX = {
  updated: MATRIX_RAW.updated || TODAY,
  categories: Array.isArray(MATRIX_RAW.categories) ? MATRIX_RAW.categories : [],
  projects: Array.isArray(MATRIX_RAW.projects) ? MATRIX_RAW.projects : []
};
const MATRIX_CAT_COLORS = {
  frontend: { c: '#42b883', rgb: '66,184,131' },
  python: { c: '#23a094', rgb: '35,160,148' },
  dify: { c: '#4f7cff', rgb: '79,124,255' },
  mobile: { c: '#ff8a5b', rgb: '255,138,91' }
};
const MATRIX_KIND_LABEL = { live: '真实应用', preview: '静态预览', mock: '交互演示' };

/* ---------- 代码闯关题库（quest-data.js 在浏览器里挂到 window.LS_QUEST） ---------- */
const questBox = { window: {} };
vm.createContext(questBox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'quest-data.js'), 'utf8'), questBox);
const QUEST = questBox.window.LS_QUEST || { chapters: [], levels: [] };

/* ---------- 课程数据整理 ---------- */
const trackById = {};
tracks.forEach((t, ti) => {
  t.page = `learn-${t.id}.html`;
  t.index = ti + 1;
  trackById[t.id] = t;
  t.lessons.forEach((l, li) => {
    l.track = t.id;
    l.num = pad2(li + 1);
    l.ordinal = li;
    l.href = `lesson-${l.id}.html`;
    l.kind = l.practice ? 'code' : 'worklist';
    l.trackRef = t;
    l.totalInTrack = t.lessons.length;
  });
});
const ALL = tracks.flatMap((t) => t.lessons);
const LESSON_BY_ID = {};
ALL.forEach((l) => { LESSON_BY_ID[l.id] = l; });
const TOTAL_LESSONS = ALL.length;
const TOTAL_MINUTES = ALL.reduce((a, l) => a + (l.minutes || 0), 0);
const TOTAL_QUIZ = ALL.reduce((a, l) => a + l.quiz.length, 0);
const TOTAL_XP = TOTAL_LESSONS * 10 + TOTAL_QUIZ * 2;
const idSet = new Set();
ALL.forEach((l) => {
  if (idSet.has(l.id)) throw new Error('课程 id 重复：' + l.id);
  idSet.add(l.id);
});

/* ---------- 学习路线 / 术语表引用的课程必须存在 ---------- */
[...learningPaths.flatMap((p) => p.lessons), ...glossaryTerms.map((g) => g.lesson).filter(Boolean)].forEach((id) => {
  if (!LESSON_BY_ID[id]) throw new Error('content 引用了不存在的课程 id：' + id);
});

/* ---------- 富文本：[[code lang]]…[[/code]] → 带复制按钮的代码块；[[code html run]] 额外带「在演练场运行」 ---------- */
function rich(text) {
  return String(text == null ? '' : text).replace(/\[\[code(?:\s+([\w-]+))?(?:\s+(run))?\]\]([\s\S]*?)\[\[\/code\]\]/g, (_, lang, run, code) => {
    code = code.replace(/^\n+|\n+$/g, '');
    const label = esc(lang || 'text');
    const canRun = !!run && ['html', 'css', 'js'].includes(lang);
    return '<figure class="codeblock">' +
      '<figcaption><span class="cb-lang">' + label + '</span>' +
      '<span class="cb-tools">' +
      (canRun ? '<button type="button" class="copy-btn cb-run" data-open-play="' + label + '">在演练场运行</button>' : '') +
      '<button type="button" class="copy-btn" data-copy>复制代码</button>' +
      '</span></figcaption>' +
      '<pre tabindex="0"><code>' + esc(code) + '</code></pre>' +
    '</figure>';
  });
}

/* ---------- 页面外壳 ---------- */
const NAV_ITEMS = [
  { key: 'home', href: 'index.html', label: '主页' },
  { key: 'gallery', href: 'gallery.html', label: '展厅' },
  { key: 'projects', href: 'projects.html', label: '项目' },
  { key: 'learn', href: 'learn.html', label: '教程' },
  { key: 'publish', href: 'publish.html', label: '发布作品' },
  { key: 'about', href: 'about.html', label: '关于' },
  { key: 'me', href: 'me.html', label: '我的' }
];

function siteHeader(active) {
  const links = NAV_ITEMS.map((it) =>
    '<a href="' + it.href + '"' + (active === it.key ? ' aria-current="page"' : '') + '>' + it.label + '</a>'
  ).join('');
  return '<header class="site-head">' +
    '<div class="site-head-in">' +
      '<a class="brand" href="index.html">' +
        '<span class="brand-mark" aria-hidden="true"><img src="assets/logo.svg" alt="" width="36" height="36"></span>' +
        '<span class="brand-text"><strong>LINKSEEP TEAM</strong><span>链路渗透工作室</span></span>' +
      '</a>' +
      '<nav class="site-nav" aria-label="主导航">' + links + '</nav>' +
      '<button type="button" class="head-ov" data-fx-overview aria-haspopup="dialog" title="全站总览（快速跳到任意页面或课程）"><svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="11" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="11" width="6" height="6" rx="1.4"/><rect x="11" y="11" width="6" height="6" rx="1.4"/></svg><span class="head-ov-label">总览</span></button>' +
      '<a class="hud-chip" id="hudChip" href="me.html"><span class="sr-only">我的学习档案：</span><span data-hud-text>Lv.1 · 0/' + TOTAL_LESSONS + '</span></a>' +
    '</div>' +
  '</header>';
}

function siteFooter() {
  const footLinks = NAV_ITEMS.map((it) => it.key === 'projects' ? { href: it.href, label: '项目矩阵' } : it).concat([
    { href: 'gallery-hot.html', label: '热门作品' },
    { href: 'gallery-more.html', label: '更多作品' },
    { href: 'paths.html', label: '学习路线' },
    { href: 'finder.html', label: '方向测评' },
    { href: 'challenge.html', label: '每日挑战' },
    { href: 'playground.html', label: '代码演练场' },
    { href: 'quest.html', label: '代码闯关' },
    { href: 'templates.html', label: '速查模板' },
    { href: 'tools.html', label: '在线工具箱' },
    { href: 'glossary.html', label: '术语表' },
    { href: 'record.html', label: '学习记录' },
    { href: 'admin.html', label: '管理后台' },
    { href: 'feed.xml', label: 'RSS 订阅' }
  ]);
  const links = footLinks.map((it) => '<li><a href="' + it.href + '">' + it.label + '</a></li>').join('');
  return '<footer class="site-foot">' +
    '<div class="site-foot-in">' +
      '<div class="foot-brand">' +
        '<a class="brand" href="index.html">' +
          '<span class="brand-mark" aria-hidden="true"><img src="assets/logo.svg" alt="" width="36" height="36"></span>' +
          '<span class="brand-text"><strong>LINKSEEP TEAM</strong><span>沿链路深入，打通每一层</span></span>' +
        '</a>' +
        '<p>AI + Web / PHP / Node.js 全栈团队。前端、后端、数据与智能模型，一条链路打通。</p>' +
      '</div>' +
      '<nav class="foot-col" aria-labelledby="footNavTitle">' +
        '<h2 id="footNavTitle">探索</h2>' +
        '<ul>' + links + '</ul>' +
      '</nav>' +
      '<div class="foot-col">' +
        '<h2>联系</h2>' +
        '<ul>' +
          '<li><a href="mailto:' + SITE_EMAIL + '">' + SITE_EMAIL + '</a></li>' +
          '<li><span>合作咨询 · 技术交流</span></li>' +
          '<li><span>本地版：学习进度与投稿仅存当前浏览器</span></li>' +
        '</ul>' +
      '</div>' +
    '</div>' +
    '<div class="site-foot-base">' +
      '<span>© 2026 LinkSeep Team · 链路渗透工作室</span>' +
      '<span>HTML / CSS / JavaScript 手写构建 · 支持离线访问</span>' +
    '</div>' +
  '</footer>';
}

function head({ title, desc, bodyClass = '', ogImage = 'assets/og-cover.jpg', canonical = '', jsonld = null, noindex = false, css = [] }) {
  const fullTitle = title.includes(SITE_NAME) ? title : title + ' · ' + SITE_NAME;
  const ogAbs = /^https?:/.test(ogImage) ? ogImage : SITE_URL + '/' + ogImage.replace(/^\//, '');
  const ld = jsonld
    ? '<script type="application/ld+json">' + JSON.stringify(jsonld).replace(/</g, '\\u003c') + '</script>\n'
    : '';
  return '<!DOCTYPE html>\n' +
    '<html lang="zh-CN">\n' +
    '<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<script src="theme.js"></script>\n' +
    '<title>' + esc(fullTitle) + '</title>\n' +
    '<meta name="description" content="' + esc(desc) + '">\n' +
    (noindex ? '<meta name="robots" content="noindex">\n' : '') +
    (canonical ? '<link rel="canonical" href="' + SITE_URL + '/' + canonical.replace(/^\//, '') + '">\n' : '') +
    '<meta name="theme-color" content="#05070d">\n' +
    '<meta name="color-scheme" content="dark light">\n' +
    '<meta property="og:type" content="website">\n' +
    '<meta property="og:site_name" content="' + SITE_NAME + '">\n' +
    '<meta property="og:locale" content="zh_CN">\n' +
    '<meta property="og:title" content="' + esc(fullTitle) + '">\n' +
    '<meta property="og:description" content="' + esc(desc) + '">\n' +
    '<meta property="og:image" content="' + esc(ogAbs) + '">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<meta name="twitter:image" content="' + esc(ogAbs) + '">\n' +
    '<link rel="alternate" type="application/rss+xml" title="LinkSeep 教程更新" href="feed.xml">\n' +
    '<link rel="icon" type="image/svg+xml" href="assets/logo.svg">\n' +
    '<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32.png">\n' +
    '<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">\n' +
    '<link rel="manifest" href="site.webmanifest">\n' +
    '<link rel="stylesheet" href="site.css">\n' +
    '<link rel="stylesheet" href="fx.css">\n' +
    css.map((f) => '<link rel="stylesheet" href="' + f + '">\n').join('') +
    ld +
    '</head>\n' +
    '<body class="' + bodyClass + '">\n' +
    '<a class="skip-link" href="#main">跳到主要内容</a>\n';
}

function tail(scripts) {
  const list = ['learn-data.js', 'pinyin.js', 'site.js', 'bounty.js', 'auth.js'].concat(scripts, ['fx.js']);
  const uniq = list.filter((s, i) => list.indexOf(s) === i);
  return '<div class="toast" id="toast" role="status" aria-live="polite" aria-atomic="true"></div>\n' +
    uniq.map((s) => '<script src="' + s + '" defer></script>').join('\n') + '\n' +
    '</body>\n</html>\n';
}

function shell({ title, desc, active, bodyClass, main, scripts = [], ogImage = '', canonical = '', jsonld = null, noindex = false, css = [] }) {
  return head({ title, desc, bodyClass, ogImage: ogImage || 'assets/og-cover.jpg', canonical, jsonld, noindex, css }) +
    siteHeader(active) +
    main +
    siteFooter() +
    tail(scripts);
}

/* ---------- 课程卡片 / 索引数据 ---------- */
function lessonMeta(l) {
  const bits = ['约 ' + l.minutes + ' 分钟'];
  if (l.practice) bits.push('代码练习 · ' + l.practice.checks.length + ' 项检查');
  else bits.push('动手清单 · ' + l.worklist.items.length + ' 步');
  bits.push(l.quiz.length + ' 道测验');
  return bits;
}

function trackCard(t) {
  return '<article class="track-card" data-track-card="' + t.id + '" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
    '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(t.kicker) + ' · <span lang="en">' + esc(t.en) + '</span></p>' +
    '<h3><a href="' + t.page + '">' + esc(t.name) + '</a></h3>' +
    '<p class="track-desc">' + esc(t.desc) + '</p>' +
    '<dl class="track-facts">' +
      '<div><dt>课程</dt><dd>' + t.lessons.length + ' 课</dd></div>' +
      '<div><dt>时长</dt><dd>' + t.lessons.reduce((a, l) => a + l.minutes, 0) + ' 分钟</dd></div>' +
      '<div><dt>进度</dt><dd><span data-track-progress="' + t.id + '">0 / ' + t.lessons.length + '</span></dd></div>' +
    '</dl>' +
    '<div class="track-bar"><i data-track-bar="' + t.id + '"></i></div>' +
    '<ul class="track-points">' + t.lessons.slice(0, 4).map((l) =>
      '<li><a href="' + l.href + '"><span>' + l.num + '</span>' + esc(l.title) + '</a></li>'
    ).join('') + '</ul>' +
    '<a class="textlink" href="' + t.page + '">查看全部 ' + t.lessons.length + ' 课 <span aria-hidden="true">→</span></a>' +
  '</article>';
}

/* =========================================================
   主页
   ========================================================= */
function buildHome() {
  const works = PROJECTS.map((p, i) => {
    const idx = p.index || pad2(i + 1);
    return '<li>' +
      '<a class="work-card" href="work.html#' + encodeURIComponent(p.id) + '" style="--c:' + esc(p.accent || '#4fd8ff') + ';--crgb:' + esc(p.rgb || '79,216,255') + '">' +
        '<span class="work-cover"><img src="' + esc(p.cover) + '" alt="" width="480" height="640" loading="lazy" decoding="async"></span>' +
        '<span class="work-body">' +
          '<span class="work-meta">' + esc(idx) + ' · ' + esc(p.category) + ' · ' + esc(p.year) + '</span>' +
          '<span class="work-demo-pill">互动 Demo · 一键复刻</span>' +
          '<strong class="work-title">' + esc(p.title) + '</strong>' +
          '<span class="work-sum">' + esc(p.summary) + '</span>' +
          '<span class="work-tags">' + (p.tags || []).slice(0, 3).map((t) => '<em>' + esc(t) + '</em>').join('') + '</span>' +
        '</span>' +
      '</a>' +
    '</li>';
  }).join('');

  const slides = PROJECTS.map((p, i) => {
    const idx = p.index || pad2(i + 1);
    return '<li class="fx-slide" style="--c:' + esc(p.accent || '#4fd8ff') + ';--crgb:' + esc(p.rgb || '79,216,255') + '">' +
      '<a class="fx-slide-link" href="work.html#' + encodeURIComponent(p.id) + '">' +
        '<img src="' + esc(p.cover) + '" alt="" width="480" height="640"' + (i === 0 ? '' : ' loading="lazy"') + ' decoding="async">' +
        '<span class="fx-slide-body">' +
          '<span class="fx-slide-kicker">' + esc(idx) + ' · ' + esc(p.category) + ' · ' + esc(p.year) + '</span>' +
          '<strong class="fx-slide-title">' + esc(p.title) + '</strong>' +
          '<span class="fx-slide-en" lang="en">' + esc(p.en || '') + '</span>' +
          '<span class="fx-slide-sum">' + esc(p.summary) + '</span>' +
        '</span>' +
      '</a>' +
    '</li>';
  }).join('');

  const dots = PROJECTS.map((p, i) =>
    '<button type="button" class="fx-car-dot" data-car-dot="' + i + '" aria-label="第 ' + (i + 1) + ' 件：' + esc(p.title) + '"' + (i === 0 ? ' aria-current="true"' : '') + '></button>'
  ).join('');

  const carousel =
    '<div class="fx-carousel" data-carousel role="group" aria-roledescription="轮播" aria-label="精选作品 3D 展示柜">' +
      '<div class="fx-carousel-glow" aria-hidden="true"></div>' +
      '<div class="fx-carousel-stage">' +
        '<ul class="fx-carousel-track">' + slides + '</ul>' +
      '</div>' +
      '<div class="fx-carousel-ui">' +
        '<button type="button" class="fx-car-btn" data-fx-prev aria-label="上一件作品"><span aria-hidden="true">←</span></button>' +
        '<div class="fx-car-dots" role="group" aria-label="选择作品">' + dots + '</div>' +
        '<button type="button" class="fx-car-btn" data-fx-next aria-label="下一件作品"><span aria-hidden="true">→</span></button>' +
      '</div>' +
      '<p class="sr-only fx-car-live" id="fxCarStatus" role="status" aria-live="polite"></p>' +
    '</div>';

  const layers = [
    { c: '#4fd8ff', rgb: '79,216,255', n: '01', name: '前端体验', en: 'Front-end', desc: '沉浸式展厅、细腻动效与无障碍细节，把内容讲清楚，也让人愿意多停留。', tags: ['HTML / CSS / JS', '动效', '响应式'] },
    { c: '#5b9bff', rgb: '91,155,255', n: '02', name: '接口与后端', en: 'Back-end', desc: 'PHP / Node.js 接口、鉴权与校验，业务规则稳稳落在服务端。', tags: ['Node.js', 'PHP', 'REST API'] },
    { c: '#9a7bff', rgb: '154,123,255', n: '03', name: '数据链路', en: 'Data', desc: '从数据建模、读写到缓存与检索，让数据在页面与模型之间可靠流动。', tags: ['SQL / 存储', '检索'] },
    { c: '#3fe0c8', rgb: '63,224,200', n: '04', name: '智能模型', en: 'AI', desc: '把大模型与工作流接进真实业务：提示、知识库、工具调用与结果校验。', tags: ['LLM', 'Dify 工作流', 'RAG'] }
  ].map((x) =>
    '<li class="layer-card" style="--c:' + x.c + ';--crgb:' + x.rgb + '">' +
      '<span class="layer-num" aria-hidden="true">' + x.n + '</span>' +
      '<h3>' + x.name + ' <span lang="en">' + x.en + '</span></h3>' +
      '<p>' + x.desc + '</p>' +
      '<p class="layer-tags">' + x.tags.map((t) => '<span>' + t + '</span>').join('') + '</p>' +
    '</li>'
  ).join('');

  const matrixCards = MATRIX.categories.map((c, i) => {
    const list = MATRIX.projects.filter((p) => p.cat === c.id);
    const col = MATRIX_CAT_COLORS[c.id] || { c: '#7fe2ff', rgb: '127,226,255' };
    return '<li>' +
      '<a class="hm-card" href="projects.html#cat-' + c.id + '" style="--c:' + col.c + ';--crgb:' + col.rgb + '">' +
        '<span class="hm-top"><em>' + pad2(i + 1) + '</em><span lang="en">' + esc(c.en) + '</span></span>' +
        '<h3>' + esc(c.name) + ' <small>' + list.length + ' 个项目</small></h3>' +
        '<p class="hm-desc">' + esc(c.desc) + '</p>' +
        '<ul class="hm-names">' + list.map((p) => '<li>' + esc(p.title) + '</li>').join('') + '</ul>' +
        '<span class="hm-go">查看方向 <span aria-hidden="true">→</span></span>' +
      '</a>' +
    '</li>';
  }).join('');

  const main =
    '<main id="main" class="site-main home-main" tabindex="-1">' +
      '<section class="home-hero" aria-labelledby="homeTitle">' +
        '<div class="home-hero-copy">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>LINKSEEP TEAM · 链路渗透工作室</p>' +
          '<h1 id="homeTitle">沿链路深入，<br><span class="grad">让智能渗入每一层。</span></h1>' +
          '<p class="lead">零基础也能做出会动的网页：打开浏览器就能写代码、看效果，从 29 节实战短课一路学到作品发布。全部免费、免注册、免安装，展厅里的精选作品都能在线玩、一键复刻。</p>' +
          '<div class="btn-row">' +
            '<a class="btn btn-primary" id="heroTryBtn" href="#homeLive">现在就试写一行代码 <span aria-hidden="true">↓</span></a>' +
            '<a class="btn btn-ghost" href="learn.html">开始学习教程 <span aria-hidden="true">→</span></a>' +
          '</div>' +
          '<p class="hero-extra-links"><a href="gallery.html">进入展厅玩作品 <span aria-hidden="true">→</span></a><span aria-hidden="true">·</span><a href="about.html#contactTitle">项目合作咨询 <span aria-hidden="true">→</span></a><span class="hero-free-note">免注册 · 数据只存本机</span></p>' +
          '<ul class="home-stats" aria-label="站点数据">' +
            '<li><b>' + pad2(PROJECTS.length) + '</b><span>精选项目</span></li>' +
            '<li><b>' + pad2(tracks.length) + '</b><span>学习方向</span></li>' +
            '<li><b>' + pad2(TOTAL_LESSONS) + '</b><span>节实战短课</span></li>' +
            '<li><b>' + TOTAL_MINUTES + '</b><span>分钟总时长</span></li>' +
          '</ul>' +
        '</div>' +
        '<div class="home-hero-art home-hero-live" id="homeLive">' +
          '<div class="hl-shell">' +
            '<div class="hl-head">' +
              '<div><p class="hl-kicker"><span class="hl-dot" aria-hidden="true"></span>60 秒动手体验 · 免注册</p><p class="hl-sub">改左边代码，右边立刻变</p></div>' +
              '<label class="hl-select-wrap"><span class="sr-only">载入精选作品 Demo</span><select id="hlLabSelect" aria-label="载入精选作品 Demo"><option value="">载入精选 Demo…</option></select></label>' +
            '</div>' +
            '<div class="hl-presets" role="group" aria-label="示例代码模板">' +
              '<button type="button" data-hl-preset="card" class="is-on" aria-pressed="true">个人名片</button>' +
              '<button type="button" data-hl-preset="counter" aria-pressed="false">计数器</button>' +
            '</div>' +
            '<div class="hl-work">' +
              '<div class="hl-editor">' +
                '<div class="hl-tabs" role="group" aria-label="代码语言">' +
                  '<button type="button" data-hl-tab="html" aria-pressed="true" class="is-on">HTML</button>' +
                  '<button type="button" data-hl-tab="css" aria-pressed="false">CSS</button>' +
                  '<button type="button" data-hl-tab="js" aria-pressed="false">JS</button>' +
                  '<button type="button" class="hl-run" id="hlRun">运行</button>' +
                '</div>' +
                '<label class="sr-only" for="hlEditor">编辑体验代码</label>' +
                '<textarea id="hlEditor" spellcheck="false" rows="8" aria-describedby="hlStatus"></textarea>' +
              '</div>' +
              '<div class="hl-preview">' +
                '<div class="hl-preview-bar"><span>实时效果</span><i aria-hidden="true"></i></div>' +
                '<iframe id="hlFrame" title="首屏代码实时预览" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>' +
              '</div>' +
            '</div>' +
            '<div class="hl-foot">' +
              '<p id="hlStatus" role="status" aria-live="polite">预览已就绪</p>' +
              '<button type="button" class="hl-more" id="hlOpenPlay">在演练场继续改 →</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="home-sec home-engage" aria-labelledby="engageTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Study Desk</p>' +
            '<h2 id="engageTitle">今日学习台</h2>' +
          '</div>' +
          '<div class="sec-links">' +
            '<a class="textlink" href="me.html#bounty">任务悬赏领赏金 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="playground.html">代码演练场 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="quest.html">代码闯关 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="challenge.html">每日挑战 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="finder.html">30 秒选方向 <span aria-hidden="true">→</span></a>' +
          '</div>' +
        '</div>' +
        '<div class="engage-grid">' +
          '<article class="engage-card engage-resume" data-engage="resume">' +
            '<p class="engage-kicker">继续学习</p>' +
            '<h3 class="engage-title">接着上次的进度往下学</h3>' +
            '<p class="engage-desc" data-engage-resume-text>打开任意一节课，进度会自动记在当前浏览器里；回来时从这里接着走。</p>' +
            '<p class="engage-meta" data-engage-resume-meta>还没有开始 · 0 / ' + TOTAL_LESSONS + ' 节</p>' +
            '<div class="track-bar" role="progressbar" aria-label="课程完成进度" aria-valuemin="0" aria-valuemax="' + TOTAL_LESSONS + '" aria-valuenow="0" data-engage-resume-bar><i></i></div>' +
            '<div class="engage-actions">' +
              '<a class="btn btn-primary btn-sm" href="learn-web.html" data-engage-resume-cta>从第 1 课开始 <span aria-hidden="true">→</span></a>' +
              '<a class="btn btn-ghost btn-sm" href="paths.html">看学习路线</a>' +
            '</div>' +
          '</article>' +
          '<article class="engage-card engage-daily" data-engage="daily">' +
            '<p class="engage-kicker">每日挑战</p>' +
            '<h3 class="engage-title">每天 5 题，2 分钟打卡</h3>' +
            '<p class="engage-desc" data-engage-daily-text>从 ' + TOTAL_QUIZ + ' 道随堂测验里按日期抽题，答完立刻看解析与出处；做完就算打卡。</p>' +
            '<p class="engage-flame"><b data-engage-streak>0</b><span>天连续打卡</span><em class="engage-daily-state" data-engage-daily-state>今日还没做</em></p>' +
            '<div class="engage-actions">' +
              '<a class="btn btn-primary btn-sm" href="challenge.html" data-engage-daily-cta>开始今日挑战 <span aria-hidden="true">→</span></a>' +
              '<a class="btn btn-ghost btn-sm" href="challenge.html">随机模考 10 题</a>' +
            '</div>' +
          '</article>' +
          '<article class="engage-card engage-finder" data-engage="finder" style="--c:#9a7bff;--crgb:154,123,255">' +
            '<p class="engage-kicker">方向测评</p>' +
            '<h3 class="engage-title">30 秒，找到你的起点</h3>' +
            '<p class="engage-desc" data-engage-finder-text>6 道小题：从 4 条学习路线里推荐适合你现在的一条，并给出前三节起步课。</p>' +
            '<div class="engage-actions">' +
              '<a class="btn btn-ghost btn-sm" href="finder.html" data-engage-finder-cta>开始测评 <span aria-hidden="true">→</span></a>' +
            '</div>' +
          '</article>' +
        '</div>' +
      '</section>' +

      '<section class="home-sec" aria-labelledby="startTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Start Here</p>' +
          '<h2 id="startTitle">三个入口，去你想去的地方</h2>' +
        '</div>' +
        '<div class="entry-grid">' +
          '<a class="entry-card entry-gallery" href="gallery.html" style="--c:#4fd8ff;--crgb:79,216,255">' +
            '<span class="entry-kicker">01 · Exhibition</span>' +
            '<h3>走进沉浸式展厅</h3>' +
            '<p>' + PROJECTS.length + ' 件精选作品，伪 3D 舞台按序号陈列；每一件都能点进独立的项目档案，看背景、过程与结果。</p>' +
            '<span class="entry-go">进入展厅 <span aria-hidden="true">→</span></span>' +
          '</a>' +
          '<a class="entry-card" href="learn.html" style="--c:#9a7bff;--crgb:154,123,255">' +
            '<span class="entry-kicker">02 · Tutorial</span>' +
            '<h3>从 0 到上线学做网站</h3>' +
            '<p>网站开发、Dify 工作流、实用小技巧三个方向共 ' + TOTAL_LESSONS + ' 节课。每节课一个独立页面，有讲解、有练习、有测验。</p>' +
            '<span class="entry-go">打开教程中心 <span aria-hidden="true">→</span></span>' +
          '</a>' +
          '<a class="entry-card" href="publish.html" style="--c:#3fe0c8;--crgb:63,224,200">' +
            '<span class="entry-kicker">03 · Open Stage</span>' +
            '<h3>把你的作品也放进展厅</h3>' +
            '<p>填一份项目档案，上传封面与过程配图，作品会立刻出现在展厅里，也能被搜索和打开档案页。</p>' +
            '<span class="entry-go">去发布作品 <span aria-hidden="true">→</span></span>' +
          '</a>' +
        '</div>' +
      '</section>' +

      '<section class="home-sec" aria-labelledby="worksTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Selected Works</p>' +
            '<h2 id="worksTitle">精选作品</h2>' +
          '</div>' +
          '<div class="sec-links">' +
            '<a class="textlink" href="gallery-hot.html">热门作品榜单 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="gallery-more.html">更多作品与筛选 <span aria-hidden="true">→</span></a>' +
            '<a class="textlink" href="gallery.html">进展厅按序号慢慢看 <span aria-hidden="true">→</span></a>' +
          '</div>' +
        '</div>' +
        carousel +
        '<ul class="work-grid">' + works + '</ul>' +
      '</section>' +

      '<section class="home-sec" aria-labelledby="matrixTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Project Matrix</p>' +
            '<h2 id="matrixTitle">项目矩阵 · 更多元的一手项目</h2>' +
            '<p class="sec-desc">除了团队作品，这里还有 ' + MATRIX.projects.length + ' 个多元项目：Vue 3 / React 18 / Next.js 15 / Astro、Python FastAPI 与 pandas、Dify 知识库客服 / 内容审核 / 会议纪要工作流，以及能直接装进手机离线使用的 App。全部提供在线体验与可下载源码。</p>' +
          '</div>' +
          '<a class="textlink" href="projects.html">查看全部 ' + MATRIX.projects.length + ' 个项目 <span aria-hidden="true">→</span></a>' +
        '</div>' +
        '<ul class="home-matrix-grid">' + matrixCards + '</ul>' +
      '</section>' +

      '<section class="home-sec home-tools" aria-labelledby="homeToolsTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Toolbox</p>' +
            '<h2 id="homeToolsTitle">在线工具箱 · 打开即用</h2>' +
            '<p class="sec-desc">六个开发者与创作者每天都在用的小工具：纯浏览器本地运行，免登录、不上传数据、自动记忆草稿。</p>' +
          '</div>' +
          '<a class="textlink" href="tools.html">进入在线工具箱 <span aria-hidden="true">→</span></a>' +
        '</div>' +
        '<ul class="home-tools-grid">' +
          '<li><a class="home-tool-card" href="tools.html#json"><span aria-hidden="true">{ }</span><b>JSON 格式化</b><small>校验报错行列定位</small></a></li>' +
          '<li><a class="home-tool-card" href="tools.html#palette"><span aria-hidden="true">◐</span><b>配色方案生成</b><small>色卡对比度与 CSS 导出</small></a></li>' +
          '<li><a class="home-tool-card" href="tools.html#regex"><span aria-hidden="true">.*</span><b>正则测试器</b><small>实时高亮与分组结果</small></a></li>' +
          '<li><a class="home-tool-card" href="tools.html#focus"><span aria-hidden="true">◷</span><b>番茄专注钟</b><small>雨声白噪与专注统计</small></a></li>' +
          '<li><a class="home-tool-card" href="tools.html#css"><span aria-hidden="true">◨</span><b>CSS 视觉生成</b><small>渐变阴影一键复制</small></a></li>' +
          '<li><a class="home-tool-card" href="tools.html#md"><span aria-hidden="true">M↓</span><b>Markdown 预览</b><small>安全渲染与文件导出</small></a></li>' +
        '</ul>' +
      '</section>' +

      '<section class="home-sec" aria-labelledby="tracksTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Learn</p>' +
            '<h2 id="tracksTitle">三个学习方向</h2>' +
          '</div>' +
          '<a class="textlink" href="learn.html">进入教程中心 <span aria-hidden="true">→</span></a>' +
        '</div>' +
        '<div class="track-grid">' + tracks.map(trackCard).join('') + '</div>' +
      '</section>' +

      '<section class="home-sec" aria-labelledby="chainTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Our Chain</p>' +
          '<h2 id="chainTitle">一条链路，四层打通</h2>' +
          '<p class="sec-desc">不止做页面，也不止调模型。我们把每一层接起来，让数据从界面流到模型，再带着结果流回来。</p>' +
        '</div>' +
        '<ol class="layer-grid">' + layers + '</ol>' +
      '</section>' +

      '<section class="home-cta" aria-labelledby="ctaTitle">' +
        '<div>' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Keep Going</p>' +
          '<h2 id="ctaTitle">选一条链路，现在就动手。</h2>' +
          '<p class="sec-desc">不需要安装任何东西：打开一节课，读一节、写一段、测一题，进度会自动保存在当前浏览器。</p>' +
        '</div>' +
        '<div class="btn-row">' +
          '<a class="btn btn-primary" href="learn-web.html">从网站开发第 1 课开始 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost" href="learn-dify.html">直接看 Dify 工作流</a>' +
        '</div>' +
      '</section>' +
    '</main>';

  const homeLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': SITE_URL + '/#website',
        url: SITE_URL + '/',
        name: SITE_NAME + ' · ' + SITE_SUB,
        inLanguage: 'zh-CN',
        description: 'LinkSeep Team 链路渗透工作室：沉浸式作品展厅与网站开发、Dify 工作流、实用小技巧教程。',
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: SITE_URL + '/learn.html?q={search_term_string}' },
          'query-input': 'required name=search_term_string'
        }
      },
      {
        '@type': 'Organization',
        '@id': SITE_URL + '/#org',
        name: SITE_NAME,
        alternateName: SITE_SUB,
        url: SITE_URL + '/',
        logo: SITE_URL + '/assets/icon-512.png',
        email: SITE_EMAIL,
        description: 'AI + Web / PHP / Node.js 全栈团队，沿链路深入，打通前端、后端、数据与智能模型。'
      }
    ]
  };

  return shell({
    title: 'LinkSeep Team · 链路渗透工作室',
    desc: 'LinkSeep Team 链路渗透工作室：沉浸式作品展厅、项目档案、访客投稿，以及网站开发、Dify 工作流与实用技巧教程。',
    active: 'home',
    bodyClass: 'page-home',
    main,
    scripts: ['projects.js', 'work-labs.js', 'engage.js'],
    canonical: '',
    jsonld: homeLd
  });
}

/* =========================================================
   教程中心 learn.html
   ========================================================= */
function buildLearnHub() {
  const pathSteps = tracks.map((t, i) =>
    '<li class="path-step" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
      '<span class="path-num" aria-hidden="true">' + pad2(i + 1) + '</span>' +
      '<div>' +
        '<h3><a href="' + t.page + '">' + esc(t.name) + '</a></h3>' +
        '<p>' + (i === 0
          ? '先打底：知道网页怎么跑起来、HTML / CSS / JS 各管什么、接口和数据怎么接。'
          : i === 1
            ? '再上手 AI：把模型、知识库、分支、HTTP 接口串成能用的工作流，并发布成 API。'
            : '随身工具箱：开发者工具、编辑器、Git、提示词与排错技巧，遇到问题随时回来翻。') + '</p>' +
      '</div>' +
    '</li>'
  ).join('');


  const topicTracks = tracks.map((t, i) =>
    '<article class="topic-card" data-topic="' + t.id + '" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
      '<p class="topic-kicker"><span class="topic-no" aria-hidden="true">' + pad2(i + 1) + '</span>' + esc(t.kicker) + ' · <span lang="en">' + esc(t.en) + '</span></p>' +
      '<h3><a href="' + t.page + '">' + esc(t.name) + '</a></h3>' +
      '<p class="topic-desc">' + esc(t.desc) + '</p>' +
      '<p class="topic-meta"><span>' + t.lessons.length + ' 课</span><span>' + t.lessons.reduce((a, l) => a + l.minutes, 0) + ' 分钟</span><span>已完成 <b data-track-progress="' + t.id + '">0 / ' + t.lessons.length + '</b></span></p>' +
      '<div class="track-bar"><i data-track-bar="' + t.id + '"></i></div>' +
      '<a class="textlink" href="' + t.page + '">进入方向 <span aria-hidden="true">→</span></a>' +
    '</article>'
  ).join('');

  const topicPractice = [
    { href: 'quest.html', kicker: 'Practice 01', name: '代码闯关', desc: '4 章 ' + (QUEST.levels ? QUEST.levels.length : 32) + ' 关，从写对一个函数到哈希、栈、二分与动态规划，写完就能跑测试。', meta: '已通关 <b id="topicQuestDone">0 / ' + (QUEST.levels ? QUEST.levels.length : 32) + '</b>' },
    { href: 'challenge.html', kicker: 'Practice 02', name: '每日挑战', desc: '每天 5 题按日期换题，10 题随机模考与错题重练，带连击和 14 天打卡日历。', meta: '连续打卡 <b id="topicStreak">0</b> 天' },
    { href: 'glossary.html#cards', kicker: 'Practice 03', name: '术语闪卡', desc: glossaryTerms.length + ' 个术语翻面记忆，认识 / 不认识两键循环，掌握进度保存到本机。', meta: '已掌握 <b id="topicCards">0</b> / ' + glossaryTerms.length + ' 个' },
    { href: 'templates.html', kicker: 'Practice 04', name: '速查模板', desc: 'HTML 骨架、CSS 布局、JavaScript 常用写法与 Dify 提示词模板，复制即用。', meta: '可复制 · 可带入演练场' }
  ].map((x) =>
    '<article class="topic-card topic-practice">' +
      '<p class="topic-kicker">' + esc(x.kicker) + '</p>' +
      '<h3><a href="' + x.href + '">' + esc(x.name) + '</a></h3>' +
      '<p class="topic-desc">' + esc(x.desc) + '</p>' +
      '<p class="topic-meta"><span>' + x.meta + '</span></p>' +
      '<a class="textlink" href="' + x.href + '">马上开始 <span aria-hidden="true">→</span></a>' +
    '</article>'
  ).join('');

  const topicsHtml =
    '<section class="learn-topics" id="topics" aria-labelledby="topicsTitle">' +
      '<div class="sec-head">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Topic Map</p>' +
        '<h2 id="topicsTitle">专题导航</h2>' +
        '<p class="sec-desc">按方向与练习模块直达：每一块都标出课程数、时长与当前完成进度。第一次来，建议先去「代码闯关」写几关找找手感，再回到课程里系统学。</p>' +
      '</div>' +
      '<div class="topic-grid">' + topicTracks + topicPractice + '</div>' +
    '</section>';

  const main =
    '<main id="main" class="site-main learn-main" tabindex="-1">' +
      '<section class="learn-hero" aria-labelledby="learnTitle">' +
        '<div>' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>LinkSeep Tutorial · 从 0 到上线</p>' +
          '<h1 id="learnTitle">教程中心</h1>' +
          '<p class="lead">' + tracks.length + ' 个方向、' + TOTAL_LESSONS + ' 节短课、约 ' + TOTAL_MINUTES + ' 分钟。每节课都是一个独立页面：读完一节，点「下一课」继续；进度与练习代码保存在当前浏览器。</p>' +
          '<div class="btn-row">' +
            '<a class="btn btn-primary" id="learnContinue" href="lesson-how-web-works.html">从第 1 课开始 <span aria-hidden="true">→</span></a>' +
            '<a class="btn btn-ghost" href="me.html">我的学习档案 <span aria-hidden="true">→</span></a>' +
            '<a class="btn btn-ghost" href="me.html#bounty">任务悬赏领赏金</a>' +
            '<a class="btn btn-ghost" href="paths.html">按学习路线走</a>' +
          '</div>' +
        '</div>' +
        '<div class="learn-hero-art" aria-hidden="true">' +
          '<span class="hero-ring"></span><span class="hero-ring hero-ring-b"></span>' +
          '<p class="hero-count"><b>' + TOTAL_LESSONS + '</b><span>LESSONS</span></p>' +
        '</div>' +
      '</section>' +

      topicsHtml +

      '<section class="hud hud-moved" id="hud" aria-labelledby="hudMovedTitle">' +
        '<div class="hud-moved-copy">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>My LinkSeep</p>' +
          '<h2 id="hudMovedTitle">学习档案已独立到「我的」页面</h2>' +
          '<p>等级、XP、三个方向进度、32 枚成就墙、每日与每周悬赏任务、赏金兑换称号，现在都在「我的」里。顶栏右侧的等级胶囊也随时直达。</p>' +
        '</div>' +
        '<div class="hud-moved-actions">' +
          '<a class="btn btn-primary" href="me.html">进入「我的」 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost btn-sm" href="me.html#achievements">成就展示</a>' +
          '<a class="btn btn-ghost btn-sm" href="me.html#bounty">任务悬赏</a>' +
        '</div>' +
      '</section>' +

      '<section class="learn-search" id="search" aria-labelledby="searchTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Search</p>' +
          '<h2 id="searchTitle">搜索课程</h2>' +
        '</div>' +
        '<form class="search-form" id="learnSearchForm" role="search" action="learn.html" method="get">' +
          '<label class="sr-only" for="learnSearch">搜索课程</label>' +
          '<div class="ls-search">' +
            '<svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="18" height="18"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
            '<input id="learnSearch" name="q" type="search" placeholder="搜索课程，例如 html、Dify、提示词、buju（支持拼音）" autocomplete="off" spellcheck="false" aria-describedby="searchHint">' +
            '<button type="button" class="ls-search-clear" id="learnSearchClear" hidden>清除</button>' +
            '<button type="submit" class="ls-search-btn">搜索</button>' +
          '</div>' +
          '<p class="search-hint" id="searchHint">按标题、目标、标签或拼音匹配，例如输入 <code>buju</code> 可以找到「布局」相关课程。</p>' +
        '</form>' +
        '<p class="search-count" id="searchCount" role="status" aria-live="polite"></p>' +
        '<ul class="search-results" id="searchResults" hidden></ul>' +
      '</section>' +

      '<section class="learn-tracks" aria-labelledby="tracksTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Tracks</p>' +
          '<h2 id="tracksTitle">三个方向，按你的目标选</h2>' +
        '</div>' +
        '<div class="track-grid">' + tracks.map(trackCard).join('') + '</div>' +
      '</section>' +

      '<section class="learn-updates" aria-labelledby="updatesTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Changelog</p>' +
          '<h2 id="updatesTitle">最近更新</h2>' +
        '</div>' +
        '<ol class="update-list">' +
          UPDATES.map((u) =>
            '<li class="update-item">' +
              '<time datetime="' + u.date + '">' + u.date + '</time>' +
              '<ul>' + u.items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
            '</li>'
          ).join('') +
        '</ol>' +
      '</section>' +

      '<section class="learn-path" aria-labelledby="pathTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Learning Path</p>' +
          '<h2 id="pathTitle">推荐学习路径</h2>' +
          '<p class="sec-desc">时间紧就按顺序走；已经有基础，可以直接挑感兴趣的方向开始。每一课都能单独打开，不会锁住。</p>' +
        '</div>' +
        '<ol class="path-list">' + pathSteps + '</ol>' +
      '</section>' +
    '</main>';

  const learnLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: SITE_NAME + ' · 教程中心',
    url: SITE_URL + '/learn.html',
    inLanguage: 'zh-CN',
    description: '网站开发、Dify 工作流、实用小技巧三个方向共 ' + TOTAL_LESSONS + ' 节短课，支持搜索、学习档案与进度记录。',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: tracks.length,
      itemListElement: tracks.map((t, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: t.name,
        url: SITE_URL + '/' + t.page
      }))
    }
  };

  return shell({
    title: '教程中心',
    desc: 'LinkSeep 教程中心：网站开发、Dify 工作流、实用小技巧三个方向共 ' + TOTAL_LESSONS + ' 节短课，支持搜索、学习档案与进度记录。',
    active: 'learn',
    bodyClass: 'page-learn',
    main,
    scripts: ['backup.js', 'learn-hub.js'],
    canonical: 'learn.html',
    jsonld: learnLd
  });
}

/* =========================================================
   我的 me.html（学习档案 + 成就展示 + 每日/每周任务悬赏 + 称号兑换）
   ========================================================= */
function buildMePage() {
  const trackCards = tracks.map((t) =>
    '<li><a class="me-track-card" href="' + t.page + '">' +
      '<span class="me-track-name">' + esc(t.name) + '</span>' +
      '<span class="me-track-num" data-track-progress="' + t.id + '">0 / ' + t.lessons.length + '</span>' +
      '<span class="track-bar" aria-hidden="true"><i data-track-bar="' + t.id + '"></i></span>' +
      '<span class="me-track-go">进入方向 <span aria-hidden="true">→</span></span>' +
    '</a></li>'
  ).join('');

  const achFilters = [
    ['all', '全部'], ['course', '课程学习'], ['practice', '练习闯关'], ['streak', '打卡坚持'], ['create', '创作分享'], ['bounty', '悬赏称号']
  ].map(([id, name], i) =>
    '<button type="button" class="me-filter-chip' + (i === 0 ? ' is-on' : '') + '" data-me-ach-filter="' + id + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + name + '</button>'
  ).join('');

  const main =
    '<main id="main" class="site-main me-main" tabindex="-1">' +
      '<div id="meApp" class="me-app">' +
        '<nav class="crumb" aria-label="面包屑"><ol>' +
          '<li><a href="index.html">主页</a></li>' +
          '<li aria-current="page">我的</li>' +
        '</ol></nav>' +

        '<section class="me-hero" aria-labelledby="meTitle">' +
          '<div class="me-hero-id">' +
            '<div class="me-id-row">' +
              '<span class="me-avatar" id="meAvatar" aria-hidden="true">L</span>' +
              '<div class="me-id-text">' +
                '<p class="me-kicker">My LinkSeep · 个人学习主页</p>' +
                '<h1 id="meTitle">我的</h1>' +
                '<p class="me-name-line"><strong id="meDisplayName">LinkSeep 学习者</strong><span class="me-title-pill">称号：<b id="meEquippedTitle">链路新秀</b></span></p>' +
              '</div>' +
            '</div>' +
            '<form class="me-name-form" id="meNameForm" aria-label="修改学习昵称">' +
              '<label class="sr-only" for="meNameInput">学习昵称（同步到结业记录）</label>' +
              '<input type="text" id="meNameInput" maxlength="24" autocomplete="off" placeholder="设置昵称（同步到结业记录）">' +
              '<button type="submit" class="btn-sm">保存昵称</button>' +
            '</form>' +
            '<p class="me-hero-desc">你的课程进度、成就徽章与任务赏金都保存在当前浏览器里。每天来练一点代码、分享一次网站，就能攒赏金换专属称号。</p>' +
            '<p class="me-hero-links"><a href="#achievements" class="textlink">成就展示</a><a href="#bounty" class="textlink">任务悬赏</a><a href="record.html" class="textlink">结业记录</a></p>' +
          '</div>' +
          '<div class="me-hero-side">' +
            '<div class="me-hero-wallet">' +
              '<span class="me-wallet-k">可用赏金</span>' +
              '<p class="me-coin-big"><span aria-hidden="true">◈</span> <b data-me-coins>0</b></p>' +
              '<p class="me-wallet-sub"><span id="meHeroAch">已点亮 0 / 32 枚成就</span></p>' +
            '</div>' +
            '<div class="me-hero-today">' +
              '<div class="me-hero-bar-row"><span id="meHeroDayText">今日悬赏已达成 0 / 6</span><a href="#bounty">去领赏 →</a></div>' +
              '<div class="me-bar" id="meHeroDayBar" role="progressbar" aria-label="今日悬赏达成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>' +
              '<p class="me-hero-week" id="meHeroWeekText">本周悬赏已达成 0 / 6</p>' +
              '<button type="button" class="btn btn-ghost btn-sm me-hero-share" data-me-share>分享网站给好友 ↗</button>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<nav class="me-subnav" aria-label="我的页面分区">' +
          '<a href="#profile">01 学习档案</a>' +
          '<a href="#achievements">02 成就展示</a>' +
          '<a href="#bounty">03 任务悬赏</a>' +
          '<a href="#exchange">04 赏金兑换</a>' +
        '</nav>' +

        '<section class="me-sec" id="profile" aria-labelledby="meProfileTitle">' +
          '<div class="sec-head sec-head-row">' +
            '<div>' +
              '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>01 · Learning Profile</p>' +
              '<h2 id="meProfileTitle">学习档案</h2>' +
            '</div>' +
            '<p class="hud-note">完成课程 +10 XP，测验答对 +2 XP · 仅保存在当前浏览器；换设备或清缓存前，先点下面的「导出学习进度」，或到 <a href="record.html">学习记录</a> 打印留档。</p>' +
          '</div>' +

          '<div class="hud me-hud">' +
            '<div class="hud-grid">' +
              '<div class="hud-level">' +
                '<p class="hud-lv" aria-hidden="true"><span id="hudLv">Lv.1</span></p>' +
                '<p class="hud-title" id="hudLevelTitle">初来乍到</p>' +
                '<p class="hud-xp" id="hudXpText">完成课程与测验来积累 XP</p>' +
              '</div>' +
              '<div class="hud-mid">' +
                '<div class="hud-bar-row"><span>等级进度</span><b id="hudPct">0%</b></div>' +
                '<div class="hud-bar" id="hudBar" role="progressbar" aria-label="等级进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="等级进度 0%"><i id="hudBarFill"></i></div>' +
                '<p class="hud-next" id="hudNext">距离下一级还需要 80 XP</p>' +
                '<p class="hud-quest" id="hudQuest">当前任务：第 01 课《网站是怎么跑起来的》</p>' +
              '</div>' +
            '</div>' +
            '<h3 class="hud-sub">三个方向进度</h3>' +
            '<ul class="me-track-grid">' + trackCards + '</ul>' +
            '<div class="hud-actions">' +
              '<a class="btn btn-primary btn-sm" id="learnContinue" href="lesson-how-web-works.html">从第 1 课开始 →</a>' +
              '<button type="button" class="btn-sm" id="hudExport">导出学习进度</button>' +
              '<button type="button" class="btn-sm" id="hudImportBtn">导入学习进度</button>' +
              '<button type="button" class="btn-sm" id="hudBackup">备份全部数据</button>' +
              '<input type="file" id="hudImportFile" accept=".json,application/json" class="sr-only" tabindex="-1" aria-label="选择要导入的进度文件">' +
              '<a class="btn-sm" href="record.html">查看结业记录</a>' +
              '<a class="btn-sm" href="quest.html">代码闯关</a>' +
              '<a class="btn-sm" href="templates.html">速查模板</a>' +
            '</div>' +
            '<p class="hud-io-msg" id="hudIOMsg" role="status" aria-live="polite"></p>' +
          '</div>' +

          '<ul class="me-stat-grid" aria-label="学习数据概览">' +
            '<li><span class="me-stat-k">已完成课程</span><b id="meStDone">0 / 29</b><small>课程学习</small></li>' +
            '<li><span class="me-stat-k">测验累计答对</span><b id="meStQuiz">0</b><small>随堂测验</small></li>' +
            '<li><span class="me-stat-k">挑战连续打卡</span><b id="meStStreak">0 天</b><small>每日挑战</small></li>' +
            '<li><span class="me-stat-k">代码闯关通关</span><b id="meStQuest">0 / 32</b><small>代码闯关</small></li>' +
            '<li><span class="me-stat-k">已掌握术语</span><b id="meStCards">0</b><small>术语闪卡</small></li>' +
            '<li><span class="me-stat-k">已发布作品</span><b id="meStPub">0</b><small>访客投稿</small></li>' +
          '</ul>' +

          '<div class="me-heat-card">' +
            '<div class="me-heat-head"><h3>最近 14 天活跃记录</h3><span>完成课程、练习代码、挑战打卡、闪卡、闯关与分享都会记一笔</span></div>' +
            '<ul class="me-heatmap" id="meHeatmap" aria-label="最近 14 天活跃热力"></ul>' +
          '</div>' +
          '<div class="me-sharecard" id="meShareCard">' +
            '<div class="me-sharecard-copy">' +
              '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Share Card</p>' +
              '<h3>生成我的学习名片</h3>' +
              '<p>把等级、完课、闯关与作品成果画成一张 1200×630 的高清海报，下载发到朋友圈或群聊，喊朋友一起来 LinkSeep 练代码。</p>' +
              '<div class="btn-row">' +
                '<button type="button" class="btn btn-primary btn-sm" id="meCardOpen">预览并生成名片 <span aria-hidden="true">→</span></button>' +
                '<button type="button" class="btn btn-ghost btn-sm" id="meCardQuickDl">直接下载 PNG</button>' +
              '</div>' +
            '</div>' +
            '<div class="me-sharecard-preview" aria-hidden="true">' +
              '<div class="me-mini-card">' +
                '<span class="me-mini-brand">LINKSEEP TEAM · 学习名片</span>' +
                '<b class="me-mini-name" id="meCardPrevName">LinkSeep 学习者</b>' +
                '<span class="me-mini-title" id="meCardPrevTitle">链路新秀</span>' +
                '<div class="me-mini-stats" id="meCardPrevStats">Lv.1 · 完课 0 · 闯关 0 · 作品 0</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<dialog class="me-card-dialog" id="meCardDialog" aria-labelledby="meCardDialogTitle">' +
          '<div class="me-card-box">' +
            '<div class="me-card-dhead"><h2 id="meCardDialogTitle">我的学习成果名片</h2><button type="button" class="btn-sm" id="meCardClose">关闭 Esc</button></div>' +
            '<canvas id="meCardCanvas" width="1200" height="630" role="img" aria-label="学习成果分享名片图片预览"></canvas>' +
            '<div class="me-card-controls">' +
              '<label for="meCardMotto">名片寄语</label><input id="meCardMotto" type="text" maxlength="36" placeholder="例如：每天练一点，把想法做成作品。">' +
            '</div>' +
            '<div class="me-card-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" id="meCardDownload">下载 PNG 图片</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="meCardShare">分享名片给好友 ↗</button>' +
            '</div>' +
            '<p class="me-card-note" id="meCardNote" role="status" aria-live="polite">支持下载高清 PNG；浏览器支持图片分享时会直接调起系统分享，否则自动复制分享文案并计入分享任务。</p>' +
          '</div>' +
        '</dialog>' +

        '<section class="me-sec" id="achievements" aria-labelledby="meAchTitle">' +
          '<div class="sec-head sec-head-row">' +
            '<div>' +
              '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>02 · Achievements</p>' +
              '<h2 id="meAchTitle">成就展示</h2>' +
            '</div>' +
            '<p class="me-sec-meta">已点亮 <b id="meAchOn">0</b> / <span id="meAchTotal">32</span> · <span id="meAchShown">当前显示 32 枚</span></p>' +
          '</div>' +
          '<div class="me-ach-bar me-bar" id="meAchBar" role="progressbar" aria-label="成就点亮总进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="meAchFill"></i></div>' +
          '<div class="me-filters" id="meAchFilters" role="group" aria-label="成就分类筛选">' + achFilters + '</div>' +
          '<noscript><p class="me-noscript">成就列表与悬赏任务需要启用 JavaScript 才能显示。</p></noscript>' +
          '<ul class="me-ach-grid" id="meAchGrid"></ul>' +
        '</section>' +

        '<section class="me-sec" id="bounty" aria-labelledby="meBountyTitle">' +
          '<div class="sec-head">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>03 · Bounty Board</p>' +
            '<h2 id="meBountyTitle">任务悬赏</h2>' +
            '<p class="sec-desc">完成每日 / 每周任务后点击「领取赏金」入账；赏金可以兑换永久专属称号（虚拟积分，不可提现，仅保存在当前浏览器）。</p>' +
          '</div>' +

          '<div class="me-wallet">' +
            '<div class="me-wallet-main">' +
              '<span class="me-wallet-k">赏金钱包 · 当前可用</span>' +
              '<p class="me-wallet-num"><span aria-hidden="true">◈</span> <b id="meCoins" data-me-coins>0</b></p>' +
              '<p class="me-wallet-meta">累计获得 <b id="meEarned">0</b> · 累计兑换 <b id="meSpent">0</b></p>' +
            '</div>' +
            '<div class="me-wallet-act">' +
              '<p><b id="meReadyCount">0</b> 项任务赏金现在可领取</p>' +
              '<button type="button" class="btn btn-primary btn-sm" id="meClaimAll" disabled>一键领取全部可领赏金</button>' +
            '</div>' +
          '</div>' +

          '<section class="me-bgroup" aria-labelledby="meDailyTitle">' +
            '<div class="me-bg-head">' +
              '<div><h3 id="meDailyTitle">每日悬赏</h3><p class="me-bg-sub">每天 00:00 重置进度与领奖机会 · <span id="meDailyCountdown" class="me-cd">距重置 24:00:00</span></p></div>' +
              '<div class="me-bg-prog"><span id="meDailyProg">0 / 6 已达成</span><div class="me-bar" id="meDailyBar" role="progressbar" aria-label="每日悬赏达成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="meDailyFill"></i></div></div>' +
            '</div>' +
            '<div class="me-chest" id="meDailyChest"></div>' +
            '<ul class="me-task-grid" id="meDailyList"></ul>' +
          '</section>' +

          '<section class="me-bgroup" aria-labelledby="meWeeklyTitle">' +
            '<div class="me-bg-head">' +
              '<div><h3 id="meWeeklyTitle">每周悬赏</h3><p class="me-bg-sub">每周一 00:00 重置进度与领奖机会 · <span id="meWeeklyCountdown" class="me-cd">距下周一重置</span></p></div>' +
              '<div class="me-bg-prog"><span id="meWeeklyProg">0 / 6 已达成</span><div class="me-bar" id="meWeeklyBar" role="progressbar" aria-label="每周悬赏达成率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="meWeeklyFill"></i></div></div>' +
            '</div>' +
            '<div class="me-chest" id="meWeeklyChest"></div>' +
            '<ul class="me-task-grid" id="meWeeklyList"></ul>' +
          '</section>' +
        '</section>' +

        '<section class="me-sec" id="exchange" aria-labelledby="meExchangeTitle">' +
          '<div class="sec-head">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>04 · Title Shop</p>' +
            '<h2 id="meExchangeTitle">赏金兑换 · 专属称号</h2>' +
            '<p class="sec-desc">用赏金兑换永久称号，兑换后自动佩戴并显示在上方学习名片上；也可以随时切换已拥有的称号。</p>' +
          '</div>' +
          '<ul class="me-shop-grid" id="meShopList"></ul>' +
          '<div class="me-log-card">' +
            '<h3>最近赏金流水</h3>' +
            '<ul class="me-log-list" id="meBountyLog"></ul>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<p class="sr-only" id="meLive" role="status" aria-live="polite"></p>' +
    '</main>';

  return shell({
    title: '我的',
    desc: '我的 LinkSeep 个人学习主页：学习档案、32 枚成就展示，以及每日 / 每周任务悬赏（分享网站、练代码、每日挑战、发布作品等）与赏金兑换称号。',
    active: 'me',
    bodyClass: 'page-me',
    main,
    scripts: ['backup.js', 'learn-hub.js', 'social.js', 'interact.js', 'bounty.js', 'me.js'],
    noindex: true
  });
}

/* =========================================================
   方向目录页 learn-<track>.html
   ========================================================= */
function buildTrackPage(t) {
  const minutes = t.lessons.reduce((a, l) => a + l.minutes, 0);
  const cards = t.lessons.map((l, i) =>
    '<li data-lesson-item="' + l.id + '">' +
      '<article class="lcard" data-lesson="' + l.id + '" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
        '<a class="lcard-link" href="' + l.href + '">' +
          '<span class="lcard-num" aria-hidden="true">' + l.num + '</span>' +
          '<span class="lcard-main">' +
            '<span class="lcard-top">' +
              '<span class="lcard-title">' + esc(l.title) + '</span>' +
              '<span class="lcard-state" data-lesson-state></span>' +
            '</span>' +
            '<span class="lcard-en" lang="en">' + esc(l.en) + '</span>' +
            '<span class="lcard-goal">' + esc(l.goal) + '</span>' +
            '<span class="lcard-meta">' + lessonMeta(l).map((m) => '<span>' + m + '</span>').join('') + '</span>' +
          '</span>' +
          '<span class="lcard-arrow" aria-hidden="true">→</span>' +
        '</a>' +
      '</article>' +
    '</li>'
  ).join('');

  const prevTrack = tracks[(t.index - 1 + tracks.length) % tracks.length];
  const nextTrack = trackById[t.next] || tracks[(t.index + 1) % tracks.length];

  const others = tracks.filter((x) => x.id !== t.id).map((x) =>
    '<a class="side-track" href="' + x.page + '" style="--c:' + x.accent + ';--crgb:' + x.rgb + '">' +
      '<span class="side-track-kicker">' + esc(x.kicker) + '</span>' +
      '<b>' + esc(x.name) + '</b>' +
      '<span>' + x.lessons.length + ' 课 · ' + x.lessons.reduce((a, l) => a + l.minutes, 0) + ' 分钟</span>' +
    '</a>'
  ).join('');

  const dslHtml = t.id === 'dify'
    ? (() => {
        const items = [
          { file: '01-hello-workflow.yml', name: '01 你好，工作流', desc: '开始 → LLM → 直接回复。最小可运行的对话流，用来熟悉节点、连线、变量与运行。', lesson: 'dify-first-workflow' },
          { file: '02-knowledge-qa.yml', name: '02 知识库问答 RAG', desc: '开始 → 知识检索 → LLM → 直接回复。导入后选上自己的知识库，提示词已内置「资料里没有就拒答」。', lesson: 'dify-knowledge-rag' },
          { file: '03-branch-classify.yml', name: '03 问题分类分流助手', desc: '问题分类器 → 售前 / 售后 / 兜底三条分支 → 变量聚合 → 结束。可以直接拿来做客服分流。', lesson: 'dify-branch-classify' }
        ];
        return '<section class="track-dsl" aria-labelledby="dslTitle">' +
          '<div class="sec-head">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>DSL Templates</p>' +
            '<h2 id="dslTitle">可导入的 DSL 模板</h2>' +
            '<p class="sec-desc">不用从空白画布开始：下载下面的模板，在 Dify 里按「工作室 → 导入 DSL 文件」导入，再把模型与知识库换成你自己的，就能直接运行。模板按 Dify DSL 0.1.5 格式编写，不同版本稍有差异时按控制台提示选择自己的模型即可。</p>' +
          '</div>' +
          '<div class="dsl-grid">' +
            items.map((x) =>
              '<article class="dsl-card">' +
                '<p class="dsl-kicker">Dify DSL 0.1.5 · <code>.yml</code></p>' +
                '<h3>' + esc(x.name) + '</h3>' +
                '<p>' + esc(x.desc) + '</p>' +
                '<p class="dsl-actions">' +
                  '<a class="btn-sm btn-accent" href="assets/dify/' + x.file + '" download>下载 DSL 文件</a>' +
                  '<a class="textlink" href="' + LESSON_BY_ID[x.lesson].href + '">配套课程 <span aria-hidden="true">→</span></a>' +
                '</p>' +
              '</article>'
            ).join('') +
          '</div>' +
          '<details class="dsl-how"><summary>导入后需要改什么？</summary>' +
            '<ol>' +
              '<li>在「工作室 → 导入 DSL 文件」里选择刚下载的 <code>.yml</code> 文件，确认导入。</li>' +
              '<li>打开 LLM 节点（以及分类节点），把模型换成你已配置好模型的供应商与型号。</li>' +
              '<li>如果模板里有「知识检索」节点（02 模板），在节点里选择你自己的知识库；没有知识库就先按第 04 课建一个。</li>' +
              '<li>点击「预览」或「运行」测试几条输入，确认输出符合预期后再发布。</li>' +
            '</ol>' +
          '</details>' +
        '</section>';
      })()
    : '';

  const main =
    '<main id="main" class="site-main track-main" tabindex="-1" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
      '<nav class="crumb" aria-label="面包屑">' +
        '<ol>' +
          '<li><a href="index.html">主页</a></li>' +
          '<li><a href="learn.html">教程中心</a></li>' +
          '<li aria-current="page">' + esc(t.name) + '</li>' +
        '</ol>' +
      '</nav>' +

      '<header class="track-head">' +
        '<div class="track-head-copy">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Track ' + pad2(t.index) + ' · <span lang="en">' + esc(t.en) + '</span></p>' +
          '<h1>' + esc(t.name) + '</h1>' +
          '<p class="lead">' + esc(t.desc) + '</p>' +
          '<ul class="track-stats">' +
            '<li><b>' + t.lessons.length + '</b><span>节课</span></li>' +
            '<li><b>' + minutes + '</b><span>分钟</span></li>' +
            '<li><b data-track-progress="' + t.id + '">0 / ' + t.lessons.length + '</b><span>已完成</span></li>' +
          '</ul>' +
        '</div>' +
        '<div class="track-head-art" aria-hidden="true">' +
          '<span class="track-ring"></span>' +
          '<p class="track-big">' + pad2(t.index) + '</p>' +
        '</div>' +
      '</header>' +

      '<div class="track-bar track-bar-lg" aria-hidden="true"><i data-track-bar="' + t.id + '"></i></div>' +

      '<section class="track-list-wrap" aria-labelledby="listTitle">' +
        '<div class="sec-head sec-head-row">' +
          '<h2 id="listTitle">课程目录</h2>' +
          '<div class="track-filter" role="group" aria-label="按完成状态筛选课程" data-track-filter="' + t.id + '">' +
            '<button type="button" class="tf-chip is-active" data-tf="all" aria-pressed="true">全部 <span>' + t.lessons.length + '</span></button>' +
            '<button type="button" class="tf-chip" data-tf="todo" aria-pressed="false">未完成 <span data-tf-count="todo">' + t.lessons.length + '</span></button>' +
            '<button type="button" class="tf-chip" data-tf="done" aria-pressed="false">已完成 <span data-tf-count="done">0</span></button>' +
          '</div>' +
          '<a class="textlink" href="learn.html">返回教程中心 <span aria-hidden="true">→</span></a>' +
        '</div>' +
        '<p class="track-filter-empty" data-track-empty hidden>这个筛选下暂时没有课程，换一个看看。</p>' +
        '<ol class="lesson-list">' + cards + '</ol>' +
      '</section>' +

      dslHtml +

      '<nav class="pager" aria-label="相邻学习方向">' +
        '<a class="pager-prev" href="' + prevTrack.page + '"><span class="pager-dir">← 上一个方向</span><b>' + esc(prevTrack.name) + '</b></a>' +
        '<a class="pager-next" href="' + nextTrack.page + '"><span class="pager-dir">下一个方向 →</span><b>' + esc(nextTrack.name) + '</b></a>' +
      '</nav>' +

      '<section class="track-others" aria-labelledby="othersTitle">' +
        '<h2 id="othersTitle" class="h-sm">换个方向看看</h2>' +
        '<div class="side-track-list">' + others + '</div>' +
      '</section>' +
    '</main>';

  const trackLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: t.name + '课程',
    description: t.desc,
    inLanguage: 'zh-CN',
    url: SITE_URL + '/' + t.page,
    provider: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL + '/' },
    hasPart: t.lessons.map((l) => ({
      '@type': 'LearningResource',
      name: l.title,
      url: SITE_URL + '/' + l.href,
      timeRequired: 'PT' + l.minutes + 'M'
    }))
  };

  return shell({
    title: t.name + '课程目录',
    desc: 'LinkSeep 教程 · ' + t.name + '：' + t.desc,
    active: 'learn',
    bodyClass: 'page-track page-track-' + t.id,
    main,
    scripts: ['learn-hub.js'],
    ogImage: 'assets/og/track-' + t.id + '.jpg',
    canonical: t.page,
    jsonld: trackLd
  });
}

/* =========================================================
   课程页 lesson-<id>.html
   ========================================================= */
const TAB_LABEL = { html: 'HTML', css: 'CSS', js: 'JS' };

function buildPractice(l) {
  const p = l.practice;
  if (!p) {
    const w = l.worklist;
    return '<section class="lesson-sec lesson-practice" id="practice" aria-labelledby="practiceTitle" data-practice="worklist">' +
      '<h2 id="practiceTitle"><span class="sec-num" aria-hidden="true">练</span>' + esc(w.title || '动手任务') + '</h2>' +
      rich(w.intro || '') +
      '<ul class="worklist" id="lsWorklist">' +
        w.items.map((it, k) =>
          '<li class="work-item">' +
            '<label class="work-label">' +
              '<input type="checkbox" data-work="' + k + '" value="' + k + '">' +
              '<span class="work-text">' + it.text + '</span>' +
            '</label>' +
            (it.tip ? '<p class="work-tip">' + it.tip + '</p>' : '') +
          '</li>'
        ).join('') +
      '</ul>' +
      '<p class="work-status" id="lsWorkStatus" role="status" aria-live="polite">全部勾选后，本课会自动标记为已完成。</p>' +
    '</section>';
  }

  const single = p.tabs.length === 1 && p.tabs[0] === 'js';
  const tabsHtml = p.tabs.map((t, k) =>
    '<button type="button" role="tab" class="sb-tab" id="lsTab-' + t + '" aria-selected="' + (k === 0 ? 'true' : 'false') + '" aria-controls="lsPanel-' + t + '" tabindex="' + (k === 0 ? '0' : '-1') + '" data-tab="' + t + '">' + (TAB_LABEL[t] || t.toUpperCase()) + '</button>'
  ).join('');
  const panelsHtml = p.tabs.map((t, k) =>
    '<div class="sb-panel" id="lsPanel-' + t + '" role="tabpanel" aria-labelledby="lsTab-' + t + '" data-panel="' + t + '"' + (k === 0 ? '' : ' hidden') + '>' +
      '<label class="sr-only" for="lsEditor-' + t + '">' + (TAB_LABEL[t] || t.toUpperCase()) + ' 代码输入区</label>' +
      '<textarea class="sb-code" id="lsEditor-' + t + '" data-editor="' + t + '" data-code-editor data-lang="' + t + '"' + (t === 'js' ? ' data-comment="line"' : '') + ' spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"' + (k === 0 ? '' : ' hidden') + '></textarea>' +
    '</div>'
  ).join('');

  return '<section class="lesson-sec lesson-practice" id="practice" aria-labelledby="practiceTitle" data-practice="code">' +
    '<h2 id="practiceTitle"><span class="sec-num" aria-hidden="true">练</span>动手练习</h2>' +
    '<p class="practice-task">' + esc(p.task) + '</p>' +
    '<div class="sandbox" id="lsSandbox">' +
      '<div class="sb-top">' +
        '<div class="sb-tabs" role="tablist" aria-label="代码编辑器切换">' + tabsHtml + '</div>' +
        '<div class="sb-actions">' +
          '<button type="button" class="btn-sm" data-action="reset-code">重置</button>' +
          '<button type="button" class="btn-sm" data-action="solution">参考实现</button>' +
          '<button type="button" class="btn-sm" data-action="download-code">下载代码</button>' +
          '<button type="button" class="btn-sm" data-action="open-play">在演练场打开</button>' +
          '<button type="button" class="btn-sm" data-action="run">▶ 运行</button>' +
          '<button type="button" class="btn-sm btn-accent" id="lsCheckBtn" data-action="check">检查任务</button>' +
        '</div>' +
      '</div>' +
      '<div class="sb-grid' + (single ? ' is-single' : '') + '">' +
        '<div class="sb-editors">' + panelsHtml + '</div>' +
        '<div class="sb-preview">' +
          '<div class="sb-preview-bar">' +
            '<span class="sb-preview-label">实时预览</span>' +
            '<span class="sb-status" id="lsStatus" role="status" aria-live="polite">准备就绪</span>' +
          '</div>' +
          '<div class="sb-frame-wrap"><iframe class="sb-frame" id="lsFrame" title="代码运行预览" sandbox="allow-scripts allow-modals allow-forms"></iframe></div>' +
          '<div class="sb-console" id="lsConsole" hidden><b>控制台输出</b><div class="sb-console-body" id="lsConsoleBody" role="log" aria-live="polite"></div></div>' +
        '</div>' +
      '</div>' +
      (p.hint ? '<details class="sb-hint"><summary>小提示</summary><p>' + esc(p.hint) + '</p></details>' : '') +
      '<div class="sb-checks">' +
        '<h3 id="lsCheckTitle">任务清单</h3>' +
        '<ul class="checklist" id="lsCheckList" aria-labelledby="lsCheckTitle">' +
          p.checks.map((c, k) => '<li data-check="' + k + '"><span class="chk-ico" aria-hidden="true">○</span><span>' + esc(c.label) + '</span></li>').join('') +
        '</ul>' +
      '</div>' +
    '</div>' +
    '<noscript><p class="note">代码编辑器与自动判题需要启用 JavaScript。</p></noscript>' +
  '</section>';
}

function buildLesson(l) {
  const t = l.trackRef;
  const idx = l.ordinal;
  const prev = t.lessons[idx - 1] || null;
  const next = t.lessons[idx + 1] || null;
  const nextTrack = next ? null : tracks[(t.index) % tracks.length];

  const tocItems = l.sections.map((s, k) => ({ id: 'sec-' + (k + 1), label: pad2(k + 1) + ' ' + s.h }));
  if (l.pitfall) tocItems.push({ id: 'pitfall', label: '常见坑' });
  tocItems.push({ id: 'practice', label: l.practice ? '动手练习' : '动手任务' });
  tocItems.push({ id: 'quiz', label: '随堂测验' });
  if (l.faq && l.faq.length) tocItems.push({ id: 'faq', label: '常见问题' });
  if (l.reads && l.reads.length) tocItems.push({ id: 'reads', label: '延伸阅读' });

  const sections = l.sections.map((s, k) =>
    '<section class="lesson-sec" id="sec-' + (k + 1) + '" aria-labelledby="sec-' + (k + 1) + '-h">' +
      '<h2 id="sec-' + (k + 1) + '-h"><span class="sec-num" aria-hidden="true">' + pad2(k + 1) + '</span>' + esc(s.h) + '</h2>' +
      rich(s.html) +
    '</section>'
  ).join('');

  const pitfall = l.pitfall
    ? '<aside class="lesson-pitfall" id="pitfall" aria-labelledby="pitfallTitle">' +
        '<h2 id="pitfallTitle"><span class="pitfall-ico" aria-hidden="true">!</span>常见坑</h2>' +
        rich(l.pitfall) +
      '</aside>'
    : '';

  const quiz = '<section class="lesson-sec lesson-quiz" id="quiz" aria-labelledby="quizTitle" data-quiz>' +
    '<h2 id="quizTitle"><span class="sec-num" aria-hidden="true">测</span>随堂测验</h2>' +
    l.quiz.map((q, qi) =>
      '<fieldset class="quiz-q" data-q="' + qi + '" data-answer="' + q.a + '" data-why="' + esc(q.why || '') + '">' +
        '<legend><span class="q-tag" aria-hidden="true">Q' + (qi + 1) + '</span>' + esc(q.q) + '</legend>' +
        '<div class="q-opts">' +
          q.options.map((o, oi) =>
            '<label class="q-opt"><input type="radio" name="q-' + l.id + '-' + qi + '" value="' + oi + '"><span>' + esc(o) + '</span></label>'
          ).join('') +
        '</div>' +
        '<p class="q-why" role="status" aria-live="polite" hidden></p>' +
        '<button type="button" class="btn-sm" data-quiz-submit>提交答案</button>' +
      '</fieldset>'
    ).join('') +
    '<p class="quiz-note">答对会记录成绩并增加 2 XP；答错可以重新选择再提交。</p>' +
  '</section>';

  const faq = l.faq && l.faq.length
    ? '<section class="lesson-sec lesson-faq" id="faq" aria-labelledby="faqTitle">' +
        '<h2 id="faqTitle"><span class="sec-num" aria-hidden="true">?</span>常见问题</h2>' +
        '<div class="faq-list">' +
          l.faq.map((f) => '<details class="faq-item"><summary>' + esc(f.q) + '</summary><div class="faq-a">' + rich(f.a) + '</div></details>').join('') +
        '</div>' +
      '</section>'
    : '';

  const reads = l.reads && l.reads.length
    ? '<section class="lesson-sec lesson-reads" id="reads" aria-labelledby="readsTitle">' +
        '<h2 id="readsTitle"><span class="sec-num" aria-hidden="true">↗</span>延伸阅读</h2>' +
        '<ul class="reads-list">' +
          l.reads.map((r) =>
            '<li>' +
              (r.href
                ? '<a href="' + esc(r.href) + '" target="_blank" rel="noopener noreferrer">' + esc(r.label) + ' <span aria-hidden="true">↗</span><span class="sr-only">（在新标签页中打开）</span></a>'
                : '<span>' + esc(r.label) + '</span>') +
              (r.note ? '<em>' + esc(r.note) + '</em>' : '') +
            '</li>'
          ).join('') +
        '</ul>' +
      '</section>'
    : '';

  const pager = '<nav class="lesson-pager" aria-label="课程翻页">' +
    (prev
      ? '<a class="pager-prev" href="' + prev.href + '"><span class="pager-dir">← 上一课</span><b>' + prev.num + ' ' + esc(prev.title) + '</b></a>'
      : '<a class="pager-prev" href="' + t.page + '"><span class="pager-dir">← 返回目录</span><b>' + esc(t.name) + ' · 共 ' + t.lessons.length + ' 课</b></a>') +
    (next
      ? '<a class="pager-next" href="' + next.href + '"><span class="pager-dir">下一课 →</span><b>' + next.num + ' ' + esc(next.title) + '</b></a>'
      : '<a class="pager-next" href="' + nextTrack.page + '"><span class="pager-dir">下一个方向 →</span><b>' + esc(nextTrack.name) + '</b></a>') +
  '</nav>';

  const railItems = t.lessons.map((x) =>
    '<li><a href="' + x.href + '"' + (x.id === l.id ? ' aria-current="page"' : '') + ' data-rail-lesson="' + x.id + '">' +
      '<span class="rail-num" aria-hidden="true">' + x.num + '</span>' +
      '<span class="rail-title">' + esc(x.title) + '</span>' +
      '<span class="rail-tick" aria-hidden="true"></span>' +
    '</a></li>'
  ).join('');

  const otherTracks = tracks.filter((x) => x.id !== t.id).map((x) =>
    '<li><a href="' + x.page + '" style="--c:' + x.accent + ';--crgb:' + x.rgb + '"><b>' + esc(x.name) + '</b><span>' + x.lessons.length + ' 课</span></a></li>'
  ).join('');

  const metaBits = ['约 ' + l.minutes + ' 分钟'].concat(lessonMeta(l).slice(1).filter((m) => !/^约 /.test(m)));

  const feedback = '<section class="lesson-feedback" aria-labelledby="fbTitle">' +
    '<h2 id="fbTitle">这一课有帮助吗？</h2>' +
    '<p>发现错误、有地方没讲清，或者想要更多练习？直接告诉我们，也可以去术语表查概念、按学习路线继续走。</p>' +
    '<div class="btn-row">' +
      '<a class="btn-sm" href="mailto:' + SITE_EMAIL + '?subject=' + encodeURIComponent('课程纠错：第 ' + l.num + ' 课《' + l.title + '》') + '">发现错误 / 没讲清</a>' +
      '<a class="btn-sm" href="glossary.html">查术语表</a>' +
      '<a class="btn-sm" href="paths.html">看学习路线</a>' +
    '</div>' +
  '</section>';

  const main =
    '<main id="main" class="site-main lesson-main" tabindex="-1" data-lesson-page data-lesson="' + l.id + '" data-track="' + t.id + '" style="--c:' + t.accent + ';--crgb:' + t.rgb + '">' +
      '<div class="read-progress" aria-hidden="true"><i id="readProgress"></i></div>' +
      '<nav class="crumb" aria-label="面包屑">' +
        '<ol>' +
          '<li><a href="index.html">主页</a></li>' +
          '<li><a href="learn.html">教程中心</a></li>' +
          '<li><a href="' + t.page + '">' + esc(t.name) + '</a></li>' +
          '<li aria-current="page">第 ' + l.num + ' 课</li>' +
        '</ol>' +
      '</nav>' +
      '<div class="lesson-layout">' +
        '<aside class="lesson-rail" aria-label="课程目录">' +
          '<details class="rail-box" id="railDetails" open>' +
            '<summary><span class="rail-head-name">' + esc(t.name) + '</span><span class="rail-head-pos">第 ' + l.num + ' / ' + t.lessons.length + ' 课</span></summary>' +
            '<ol class="rail-list">' + railItems + '</ol>' +
          '</details>' +
          '<div class="rail-other">' +
            '<p class="rail-other-title">其他方向</p>' +
            '<ul>' + otherTracks + '</ul>' +
          '</div>' +
        '</aside>' +

        '<article class="lesson-article">' +
          '<header class="lesson-head">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(t.name) + ' · 第 ' + l.num + ' 课 / 共 ' + t.lessons.length + ' 课</p>' +
            '<h1 id="lessonTitle">' + esc(l.title) + '</h1>' +
            '<p class="lesson-en" lang="en">' + esc(l.en) + '</p>' +
            '<p class="lesson-goal"><b>本课目标</b>' + esc(l.goal) + '</p>' +
            '<ul class="lesson-meta">' +
              metaBits.map((m) => '<li>' + esc(m) + '</li>').join('') +
              '<li><span class="done-chip" id="lessonDoneChip">未完成</span></li>' +
              '<li><button type="button" class="btn-sm" id="lessonCopyLink">复制本课链接</button></li>' +
            '</ul>' +
          '</header>' +

          '<nav class="lesson-toc" aria-labelledby="tocTitle">' +
            '<h2 id="tocTitle">本页目录</h2>' +
            '<ol>' + tocItems.map((it) => '<li><a href="#' + it.id + '">' + esc(it.label) + '</a></li>').join('') + '</ol>' +
          '</nav>' +

          sections +
          pitfall +
          buildPractice(l) +
          quiz +
          faq +
          reads +
          '<section class="lesson-quest" aria-labelledby="lessonQuestTitle">' +
            '<div>' +
              '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Code Quest · 代码闯关</p>' +
              '<h2 id="lessonQuestTitle">学完这一课，去闯关巩固一下</h2>' +
              '<p>把「写对一个函数」拆成 ' + (QUEST.levels ? QUEST.levels.length : 32) + ' 关，从语法基础一路走到算法思维；每关在浏览器里直接运行测试用例，全部通过就通关。</p>' +
            '</div>' +
            '<a class="btn btn-primary btn-sm" href="quest.html">去代码闯关 <span aria-hidden="true">→</span></a>' +
          '</section>' +
          pager +
          '<p class="lesson-kbd-hint">快捷键：<kbd>Alt</kbd> + <kbd>←</kbd> 上一课 · <kbd>Alt</kbd> + <kbd>→</kbd> 下一课</p>' +
          feedback +
        '</article>' +
      '</div>' +
    '</main>';

  const cfg = {
    id: l.id,
    track: t.id,
    practice: l.practice
      ? {
          tabs: l.practice.tabs,
          mockFetch: !!l.practice.mockFetch,
          starter: l.practice.starter,
          solution: l.practice.solution,
          checks: l.practice.checks.map((c) => ({ label: c.label, code: c.code }))
        }
      : null
  };

  const cfgJson = JSON.stringify(cfg).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

  const lessonLd = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: l.title,
    description: l.goal,
    inLanguage: 'zh-CN',
    url: SITE_URL + '/' + l.href,
    educationalLevel: t.name + ' · 第 ' + l.num + ' 课',
    learningResourceType: l.practice ? '代码练习课' : '图文 + 动手清单课',
    timeRequired: 'PT' + l.minutes + 'M',
    teaches: l.tags || [],
    isPartOf: { '@type': 'Course', name: t.name + '课程', url: SITE_URL + '/' + t.page },
    provider: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL + '/' }
  };

  return shell({
    title: l.num + ' ' + l.title,
    desc: l.goal,
    active: 'learn',
    bodyClass: 'page-lesson page-lesson-' + t.id,
    main,
    scripts: ['editor.js', 'lesson.js'],
    ogImage: 'assets/og/lesson-' + l.id + '.jpg',
    canonical: l.href,
    jsonld: lessonLd
  }).replace('<script src="lesson.js" defer></script>', '<script type="application/json" id="lessonConfig">' + cfgJson + '</script>\n<script src="lesson.js" defer></script>');
}

/* =========================================================
   learn-data.js / sitemap.xml
   ========================================================= */
/* =========================================================
   项目档案页 work.html（内容由 work.js 根据地址栏 #<id> 渲染）
   ========================================================= */
function buildWorkPage() {
  const main = '<main id="main" tabindex="-1" class="site-main work-main">' +
    '<nav class="crumb" aria-label="面包屑"><ol>' +
      '<li><a href="index.html">主页</a></li>' +
      '<li><a href="gallery.html">展厅</a></li>' +
      '<li><span aria-current="page" id="workCrumb">项目档案</span></li>' +
    '</ol></nav>' +
    '<div id="workApp" class="work-app"><p class="work-loading">正在打开项目档案…</p></div>' +
    '<noscript><p class="work-loading">项目档案需要启用 JavaScript 才能显示，请返回 <a href="gallery.html">展厅</a> 浏览。</p></noscript>' +
  '</main>';
  return shell({
    title: '项目档案',
    desc: 'LinkSeep Team 项目档案：背景、过程、结果、图集与短片，了解每件作品背后的完整链路。',
    active: 'gallery',
    bodyClass: 'page-work',
    main,
    scripts: ['projects.js', 'work-labs.js', 'community.js', 'interact.js', 'social.js', 'project-files.js', 'cloud-config.js', 'project-cloud.js', 'ranking.js', 'work.js'],
    noindex: true
  });
}

/* =========================================================
   展厅分页：热门作品 gallery-hot.html / 更多作品 gallery-more.html
   （数据由 gallery-view.js 根据 projects.js + 本地投稿实时渲染）
   ========================================================= */
function gxTabs(current) {
  const items = [
    { key: 'gallery', href: 'gallery.html', label: '沉浸展厅' },
    { key: 'hot', href: 'gallery-hot.html', label: '热门作品' },
    { key: 'more', href: 'gallery-more.html', label: '更多作品' }
  ];
  return '<nav class="gx-tabs" aria-label="展厅页面">' + items.map((it) =>
    '<a href="' + it.href + '"' + (it.key === current ? ' aria-current="page"' : '') + '>' + it.label + '</a>'
  ).join('') + '</nav>';
}

function gxCrumb(label) {
  return '<nav class="crumb" aria-label="面包屑"><ol>' +
    '<li><a href="index.html">主页</a></li>' +
    '<li><a href="gallery.html">展厅</a></li>' +
    '<li><span aria-current="page">' + label + '</span></li>' +
  '</ol></nav>';
}

function buildGalleryHotPage() {
  const main =
    '<main id="main" class="site-main gx-main" tabindex="-1">' +
      gxCrumb('本周热度榜') +
      gxTabs('hot') +
      '<header class="gx-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Weekly Ranking · 本周热度榜</p>' +
        '<h1>本周热度榜</h1>' +
        '<p class="lead">整站全部作品（Vue / React / Next.js / Python / Dify / 手机 App 多元项目、团队精选作品与用户投稿）按本周的收藏、点赞、下载量与浏览量综合评分排名。每周一 00:00 重新排序并清零，<b>前 10 名进入沉浸展厅展览</b>；全部作品、在线体验与下载入口都在 <a class="textlink" href="projects.html">项目页</a>。</p>' +
        '<p class="gx-formula" id="gxHotFormula"><b>热度算法</b>：收藏 × 4 + 点赞 × 3 + 下载量 × 5 + 浏览量 × 1；浏览与下载按访客每周去重一次，点赞 / 收藏可取消。每周一 00:00（UTC+8）清零，并把上一周榜单自动归档。</p>' +
        '<p class="gx-week-meta" id="gxWeekMeta">正在读取本周榜单周期…</p>' +
        '<ul class="gx-hero-stats" aria-label="榜单概览">' +
          '<li><b id="gxHotCount">—</b><span>参与排名作品</span></li>' +
          '<li><b id="gxHotMax">—</b><span>本周最高热度</span></li>' +
          '<li class="gx-hero-top"><b id="gxHotTop">—</b><span>当前榜首</span></li>' +
        '</ul>' +
      '</header>' +
      '<div id="galleryHot" class="gx-hot">' +
        '<p class="gx-loading" id="gxHotLoading">正在计算本周热度榜…</p>' +
        '<ol class="gx-rank" id="gxHotList" aria-label="本周热度榜"></ol>' +
      '</div>' +
      '<section class="gx-archive" aria-labelledby="gxArchiveTitle">' +
        '<div class="gx-archive-head"><h2 id="gxArchiveTitle">往期周榜归档</h2><p>每周一 00:00 自动把上一周的前 50 名归档，云端模式保留最近 16 周；本机模式只统计当前浏览器，不保留历史归档。</p></div>' +
        '<ol class="gx-arch-list" id="gxArchiveList"><li class="gx-arch-empty">正在读取归档…</li></ol>' +
      '</section>' +
      '<noscript><p class="gx-loading">本周热度榜需要启用 JavaScript 才能显示，请直接前往 <a href="gallery.html">沉浸展厅</a>、<a href="projects.html">项目页</a> 或 <a href="gallery-more.html">更多作品</a> 浏览。</p></noscript>' +
      '<nav class="gx-cta" aria-label="继续浏览">' +
        '<a class="btn btn-primary btn-sm" href="projects.html">去项目页查看全部作品与下载 <span aria-hidden="true">→</span></a>' +
        '<a class="btn btn-ghost btn-sm" href="gallery.html">回到沉浸展厅</a>' +
      '</nav>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: SITE_NAME + ' · 本周热度榜',
    url: SITE_URL + '/gallery-hot.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: 'LinkSeep 本周热度榜：全部多元项目、团队作品与用户投稿按本周收藏、点赞、下载量与浏览量综合排序，每周一重新排名，前 10 名进入沉浸展厅。'
  };

  return shell({
    title: '本周热度榜 · 每周重新排名',
    desc: 'LinkSeep 本周热度榜：全部多元项目、团队作品与用户投稿按本周收藏 × 4、点赞 × 3、下载量 × 5、浏览量 × 1 综合排序，前 10 名进入沉浸展厅，每周一 00:00 重新排名并归档往期榜单。',
    active: 'gallery',
    bodyClass: 'page-gallery-hot',
    main,
    scripts: ['projects.js', 'work-labs.js', 'projects-more.js', 'community.js', 'project-files.js', 'interact.js', 'social.js', 'cloud-config.js', 'project-cloud.js', 'ranking.js', 'ranking-page.js'],
    canonical: 'gallery-hot.html',
    jsonld: ld
  });
}

function buildGalleryMorePage() {
  const main =
    '<main id="main" class="site-main gx-main" tabindex="-1">' +
      gxCrumb('更多作品') +
      gxTabs('more') +
      '<header class="gx-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Gallery · All Works</p>' +
        '<h1>更多作品</h1>' +
        '<p class="lead">展厅里的团队项目与访客投稿全部收录在这里，以网格排开：封面、作者、类型、功能与技术栈一目了然。输入功能或类型关键词，或者直接点下面的筛选标签，就能快速缩小范围。</p>' +
        '<ul class="gx-hero-stats" aria-label="作品概览">' +
          '<li><b id="gxTotal">—</b><span>件作品</span></li>' +
          '<li><b id="gxTypeCount">—</b><span>个类型</span></li>' +
          '<li><b id="gxFuncCount">—</b><span>项功能</span></li>' +
          '<li><b id="gxGuestCount">—</b><span>件访客投稿</span></li>' +
        '</ul>' +
      '</header>' +
      '<section class="gx-toolbar" aria-label="搜索与筛选作品">' +
        '<form class="gx-search" id="gxSearchForm" role="search" action="gallery-more.html" method="get">' +
          '<label class="sr-only" for="gxSearch">按功能或类型搜索作品</label>' +
          '<div class="ls-search gx-search-box">' +
            '<svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="18" height="18"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
            '<input id="gxSearch" name="q" type="search" placeholder="搜索功能或类型，例如：数据可视化、Three.js、小程序" autocomplete="off" spellcheck="false" aria-describedby="gxSearchHint">' +
            '<button type="button" class="ls-search-clear" id="gxClear" hidden>清除</button>' +
            '<button type="submit" class="ls-search-btn">搜索</button>' +
          '</div>' +
        '</form>' +
        '<p class="gx-search-hint" id="gxSearchHint">支持按功能（功能标签与技术栈）、类型、作者、标题与年份搜索；多个关键词用空格分开，会同时生效。</p>' +
        '<div class="gx-filter">' +
          '<div class="gx-filter-row">' +
            '<span class="gx-filter-k" id="gxTypeLabel">类型</span>' +
            '<div class="gx-chips" id="gxTypeChips" role="group" aria-labelledby="gxTypeLabel"></div>' +
          '</div>' +
          '<div class="gx-filter-row">' +
            '<span class="gx-filter-k" id="gxFuncLabel">功能</span>' +
            '<div class="gx-chips" id="gxFuncChips" role="group" aria-labelledby="gxFuncLabel"></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<div class="gx-more-layout">' +
        '<div id="galleryMore" class="gx-more gx-more-main">' +
          '<div class="gx-viewbar">' +
            '<div class="gx-view-switch" role="group" aria-label="作品列表视图">' +
              '<button type="button" class="gx-view-btn is-on" data-gx-view="all" aria-pressed="true">全部作品</button>' +
              '<button type="button" class="gx-view-btn" data-gx-view="fav" aria-pressed="false"><span aria-hidden="true">♥</span> 我的收藏 <b id="gxFavTabN">0</b></button>' +
            '</div>' +
          '</div>' +
          '<div class="gx-tools">' +
            '<p class="gx-status" id="gxStatus" role="status" aria-live="polite">正在加载作品…</p>' +
            '<button type="button" class="gx-reset gx-share-filter" id="gxShareFilter">复制筛选链接</button>' +
            '<button type="button" class="gx-reset" id="gxReset" hidden>清空筛选</button>' +
          '</div>' +
          '<ul class="gx-grid" id="gxGrid" aria-label="作品网格"></ul>' +
          '<div class="gx-empty" id="gxEmpty" hidden>' +
            '<b id="gxEmptyTitle">没有找到匹配的作品</b>' +
            '<p id="gxEmptyDesc">试试换一个功能或类型关键词，或者清空当前搜索与筛选条件，查看全部作品。</p>' +
            '<button type="button" class="btn btn-primary btn-sm" id="gxEmptyReset">清空筛选条件</button>' +
          '</div>' +
        '</div>' +
        '<aside class="gx-favside" id="gxFavSide" aria-labelledby="gxFavSideTitle">' +
          '<div class="gx-favside-head">' +
            '<span class="gx-favside-ico" aria-hidden="true">♥</span>' +
            '<h2 id="gxFavSideTitle">我的收藏</h2>' +
            '<b class="gx-favside-count" id="gxFavSideCount">0</b>' +
          '</div>' +
          '<p class="gx-favside-who" id="gxFavSideWho">正在读取收藏夹…</p>' +
          '<ul class="gx-favlist" id="gxFavSideList" aria-label="我收藏的作品列表"></ul>' +
          '<div class="gx-favside-empty" id="gxFavSideEmpty" hidden>' +
            '<p class="gx-favside-heart" aria-hidden="true">♡</p>' +
            '<b>还没有收藏任何作品</b>' +
            '<p>点作品卡片右上角的爱心，或进入作品档案点「收藏」，喜欢的作品就会出现在这里。</p>' +
          '</div>' +
          '<div class="gx-favside-foot">' +
            '<button type="button" class="btn btn-primary btn-sm gx-favside-open" id="gxFavOpenView">进入我的收藏专页 →</button>' +
            '<a class="gx-favside-hot" href="gallery-hot.html">去热门作品逛逛 →</a>' +
          '</div>' +
          '<details class="gx-favsets-fold" id="gxFavSetsFold">' +
            '<summary>收藏夹分组管理 <span class="gx-fold-sub">自定义灵感夹</span></summary>' +
            '<div class="gx-favsets-body" id="gxFavSetsBody"></div>' +
          '</details>' +
          '<section class="gx-recent" id="gxRecentBox" aria-labelledby="gxRecentTitle" hidden>' +
            '<div class="gx-recent-head"><h3 id="gxRecentTitle">最近浏览</h3><button type="button" id="gxRecentClear">清空</button></div>' +
            '<ul class="gx-recent-list" id="gxRecentList"></ul>' +
          '</section>' +
        '</aside>' +
      '</div>' +
      '<noscript><p class="gx-loading">作品网格需要启用 JavaScript 才能显示，请直接前往 <a href="gallery.html">沉浸展厅</a> 或 <a href="gallery-hot.html">热门作品</a>。</p></noscript>' +
      '<nav class="gx-cta" aria-label="继续浏览">' +
        '<a class="btn btn-primary btn-sm" href="gallery-hot.html">看看大家都在看什么：热门作品 <span aria-hidden="true">→</span></a>' +
        '<a class="btn btn-ghost btn-sm" href="gallery.html">回到沉浸展厅</a>' +
      '</nav>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: SITE_NAME + ' · 更多作品',
    url: SITE_URL + '/gallery-more.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: 'LinkSeep Team 展厅全部作品网格：可按作品功能与类型搜索，查看封面、作者、类型、功能与技术栈。'
  };

  return shell({
    title: '更多作品',
    desc: 'LinkSeep Team 展厅更多作品：团队项目与访客投稿以网格展示封面、作者、类型、功能与技术栈，支持按作品功能与类型搜索和筛选。',
    active: 'gallery',
    bodyClass: 'page-gallery-more',
    main,
    scripts: ['projects.js', 'work-labs.js', 'community.js', 'interact.js', 'social.js', 'favsets.js', 'gallery-view.js'],
    canonical: 'gallery-more.html',
    jsonld: ld
  });
}

/* =========================================================
   学习路线 + 结课大作业 paths.html
   ========================================================= */
function buildPathsPage() {
  const cards = learningPaths.map((p, pi) => {
    const lessons = p.lessons.map((id) => LESSON_BY_ID[id]);
    const mins = lessons.reduce((a, l) => a + l.minutes, 0);
    const steps = lessons.map((l, i) =>
      '<li class="path-lesson">' +
        '<a href="' + l.href + '">' +
          '<span class="pl-num" aria-hidden="true">' + pad2(i + 1) + '</span>' +
          '<span class="pl-main"><b>' + esc(l.title) + '</b><small>' + esc(l.trackRef.name) + ' · 第 ' + l.num + ' 课 · ' + l.minutes + ' 分钟</small></span>' +
          '<span class="pl-go" aria-hidden="true">→</span>' +
        '</a>' +
      '</li>'
    ).join('');
    return '<article class="path-card" id="path-' + p.id + '" data-fx-href="paths.html#path-' + p.id + '" style="--c:' + p.accent + ';--crgb:' + p.rgb + '">' +
      '<header class="path-card-head">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Path ' + pad2(pi + 1) + ' · ' + esc(p.level) + '</p>' +
        '<h2>' + esc(p.name) + '</h2>' +
        '<p class="path-en" lang="en">' + esc(p.en) + '</p>' +
        '<p class="path-goal">' + esc(p.goal) + '</p>' +
        '<ul class="path-facts">' +
          '<li><b>' + lessons.length + '</b><span>节课</span></li>' +
          '<li><b>' + mins + '</b><span>分钟</span></li>' +
          '<li><b>' + pad2(pi + 1) + '</b><span>路线编号</span></li>' +
        '</ul>' +
      '</header>' +
      '<ol class="path-lessons" aria-label="路线课程顺序">' + steps + '</ol>' +
      '<p class="path-outcome"><b>学完能做到</b>' + esc(p.outcome) + '</p>' +
      (p.note ? '<p class="path-note">' + esc(p.note) + '</p>' : '') +
      '<p class="path-cta"><a class="btn btn-primary" href="' + lessons[0].href + '">从第一课开始 <span aria-hidden="true">→</span></a></p>' +
    '</article>';
  }).join('');

  const capSteps = capstone.steps.map((s, i) =>
    '<li class="cap-step">' +
      '<input type="checkbox" class="cap-check" id="capStep' + i + '" data-cap-step="' + i + '">' +
      '<div class="cap-step-body"><h3><label for="capStep' + i + '">' + esc(s.title) + '</label></h3><p>' + esc(s.text) + '</p></div>' +
    '</li>'
  ).join('');
  const capCheck = capstone.checklist.map((c, i) =>
    '<li><input type="checkbox" class="cap-check" id="capCheck' + i + '" data-cap-check="' + i + '"><label for="capCheck' + i + '"><span class="chk-ico" aria-hidden="true">✓</span><span>' + esc(c) + '</span></label></li>'
  ).join('');

  const main =
    '<main id="main" class="site-main paths-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">学习路线</span></li>' +
      '</ol></nav>' +
      '<header class="paths-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Learning Paths · 学习路线</p>' +
        '<h1>按目标走，而不是按目录走</h1>' +
        '<p class="lead">同样的 ' + TOTAL_LESSONS + ' 节课，按不同的目标重新排了 ' + learningPaths.length + ' 条路线：想先做出第一个网站、想把 AI 接进业务、想打通全栈链路，或者只是想随时补效率工具，都能找到起点。课程序号仍指向原方向里的位置，随时可以跳回目录。</p>' +
        '<div class="btn-row">' +
          '<a class="btn btn-primary" href="#capstone">看结课大作业 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost" href="glossary.html">查术语表</a>' +
          '<a class="btn btn-ghost" href="learn.html">返回教程中心</a>' +
        '</div>' +
      '</header>' +

      '<section class="paths-list" aria-labelledby="pathsTitle">' +
        '<div class="sec-head"><p class="eyebrow"><span class="dot" aria-hidden="true"></span>Pick a Path</p><h2 id="pathsTitle">四条路线</h2></div>' +
        '<div class="path-cards">' + cards + '</div>' +
      '</section>' +

      '<section class="capstone" id="capstone" aria-labelledby="capTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(capstone.en) + '</p>' +
          '<h2 id="capTitle">' + esc(capstone.title) + '</h2>' +
          '<p class="sec-desc">' + esc(capstone.brief) + '</p>' +
        '</div>' +
        '<div class="cap-progress" id="capProgress">' +
          '<div class="cap-progress-head">' +
            '<b class="cap-progress-title">我的完成度</b>' +
            '<span id="capProgressText" aria-live="polite">已完成 0 / 10</span>' +
            '<button type="button" class="btn-sm" id="capReset">清空勾选</button>' +
          '</div>' +
          '<div class="track-bar" id="capBar" role="progressbar" aria-label="结课项目完成进度" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0" aria-valuetext="已完成 0 / 10"><i></i></div>' +
          '<p class="cap-progress-note" id="capProgressNote">勾选已完成的步骤与清单项，进度会自动保存在当前浏览器；全部完成后可以到发布页投稿。</p>' +
        '</div>' +
        '<ol class="cap-steps">' + capSteps + '</ol>' +
        '<div class="cap-check-wrap">' +
          '<h3 id="capCheckTitle">提交前的自检清单</h3>' +
          '<ul class="checklist cap-check" aria-labelledby="capCheckTitle">' + capCheck + '</ul>' +
        '</div>' +
        '<div class="btn-row">' +
          '<a class="btn btn-primary" href="publish.html">去发布作品页投稿 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost" href="learn-dify.html">从 Dify 工作流开始</a>' +
        '</div>' +
      '</section>' +

      '<nav class="pager" aria-label="相关页面">' +
        '<a class="pager-prev" href="glossary.html"><span class="pager-dir">← 遇到不懂的词</span><b>术语表速查</b></a>' +
        '<a class="pager-next" href="learn.html"><span class="pager-dir">回到全部课程 →</span><b>教程中心</b></a>' +
      '</nav>' +
    '</main>';

  const pathsLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: SITE_NAME + ' · 学习路线',
    url: SITE_URL + '/paths.html',
    inLanguage: 'zh-CN',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: learningPaths.length,
      itemListElement: learningPaths.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.name,
        description: p.goal,
        url: SITE_URL + '/paths.html#path-' + p.id
      }))
    }
  };

  return shell({
    title: '学习路线',
    desc: '按目标重新组合课程：7 天做出第一个网站、Dify 工作流实战、全栈链路打通、效率加速包，外加一个结课大作业把学到的用起来。',
    active: 'learn',
    bodyClass: 'page-paths',
    main,
    scripts: ['paths.js'],
    canonical: 'paths.html',
    ogImage: 'assets/og/paths.jpg',
    jsonld: pathsLd
  });
}

/* =========================================================
   术语表 glossary.html（由 content/glossary.mjs 生成，glossary.js 负责过滤）
   ========================================================= */
function buildGlossaryPage() {
  const navLinks = glossaryCategories.map((cat, i) =>
    '<li><a href="#cat-' + (i + 1) + '">' + esc(cat) + '</a></li>'
  ).join('');

  const groups = glossaryCategories.map((cat, i) => {
    const terms = glossaryTerms.filter((g) => g.cat === cat);
    if (!terms.length) return '';
    return '<section class="glossary-group" id="cat-' + (i + 1) + '" data-glossary-group aria-labelledby="gcat-' + (i + 1) + '">' +
      '<h2 id="gcat-' + (i + 1) + '">' + esc(cat) + ' <span class="g-count">' + terms.length + ' 条</span></h2>' +
      '<ul class="glossary-list">' +
        terms.map((g) => {
          const l = g.lesson ? LESSON_BY_ID[g.lesson] : null;
          const hay = [g.term, g.en || '', g.def, g.cat].join(' ').toLowerCase();
          return '<li class="term-card" id="term-' + g.id + '" data-glossary-item data-search="' + esc(hay) + '">' +
            '<h3>' + esc(g.term) + (g.en ? ' <span class="term-en" lang="en">' + esc(g.en) + '</span>' : '') + '</h3>' +
            '<p>' + esc(g.def) + '</p>' +
            (l ? '<a class="term-link" href="' + l.href + '">相关课程：' + l.num + ' ' + esc(l.title) + ' <span aria-hidden="true">→</span></a>' : '') +
          '</li>';
        }).join('') +
      '</ul>' +
    '</section>';
  }).join('');

  const main =
    '<main id="main" class="site-main glossary-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">术语表</span></li>' +
      '</ol></nav>' +
      '<header class="glossary-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Glossary · 术语表</p>' +
        '<h1>听不懂的词，先来这里查</h1>' +
        '<p class="lead">' + glossaryTerms.length + ' 个常用名词，覆盖基础、前端、后端与数据、AI 与 Dify、效率与工程五类。每条一句话解释，并链接到对应的课程；可以按分类查，也可以切到「闪卡」一张张背。</p>' +
      '</header>' +

      '<div class="glossary-modes" role="group" aria-label="术语表的两种看法">' +
        '<button type="button" class="gm-btn is-on" data-gmode="list" aria-pressed="true">列表浏览</button>' +
        '<button type="button" class="gm-btn" data-gmode="cards" aria-pressed="false">闪卡背一背</button>' +
        '<span class="gm-note" id="glossaryModeNote">列表：按分类筛选；闪卡：一张张过，认识 / 还不熟两键循环</span>' +
      '</div>' +

      '<form class="glossary-form" id="glossaryForm" role="search">' +
        '<label class="sr-only" for="glossaryFilter">筛选术语</label>' +
        '<div class="ls-search">' +
          '<svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="18" height="18"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
          '<input id="glossaryFilter" name="q" type="search" placeholder="筛选术语，例如 RAG、CORS、Grid、token" autocomplete="off" spellcheck="false">' +
          '<button type="submit" class="ls-search-btn" id="glossarySubmit">搜索</button><button type="button" class="ls-search-clear" id="glossaryClear" hidden>清除</button>' +
        '</div>' +
      '</form>' +
      '<p class="glossary-count" id="glossaryCount" role="status" aria-live="polite">共 ' + glossaryTerms.length + ' 个术语</p>' +

      '<nav class="glossary-nav" aria-label="术语分类">' +
        '<ul>' + navLinks + '</ul>' +
      '</nav>' +

      '<div id="glossaryBody">' + groups + '</div>' +
      '<p class="glossary-empty" id="glossaryEmpty" hidden>没有找到匹配的术语，换个关键词试试，或到 <a href="learn.html#search">教程中心搜索课程</a>。</p>' +

      '<section class="cards-wrap" id="glossaryCards" aria-labelledby="cardsTitle" hidden>' +
        '<div class="cards-head">' +
          '<div>' +
            '<h2 id="cardsTitle">闪卡背一背</h2>' +
            '<p class="cards-sub">先自己想它的意思，再翻面对答案；点「认识」记为掌握，点「还不熟」会留在牌堆里下一轮再来。</p>' +
          '</div>' +
          '<div class="cards-progress">' +
            '<p id="cardsProgress" role="status" aria-live="polite">已掌握 0 / ' + glossaryTerms.length + '</p>' +
            '<div class="track-bar" role="progressbar" aria-label="术语掌握进度" aria-valuemin="0" aria-valuemax="' + glossaryTerms.length + '" aria-valuenow="0" id="cardsBarWrap"><i id="cardsBar"></i></div>' +
          '</div>' +
        '</div>' +
        '<div class="flashcard" id="flashcard" data-face="front"><p class="fc-loading">正在准备闪卡…</p></div>' +
        '<p class="sr-only" id="flashcardLive" aria-live="polite"></p>' +
        '<div class="cards-tools">' +
          '<button type="button" class="btn-sm" id="cardsShuffle">重新洗牌</button>' +
          '<button type="button" class="btn-sm" id="cardsReset">清空掌握记录</button>' +
          '<a class="textlink" href="challenge.html">去每日挑战检验一下 <span aria-hidden="true">→</span></a>' +
        '</div>' +
      '</section>' +
    '</main>';

  const termsLd = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: SITE_NAME + ' · 术语表',
    url: SITE_URL + '/glossary.html',
    inLanguage: 'zh-CN',
    hasDefinedTerm: glossaryTerms.map((g) => ({
      '@type': 'DefinedTerm',
      name: g.term,
      description: g.def,
      inDefinedTermSet: SITE_URL + '/glossary.html'
    }))
  };

  return shell({
    title: '术语表',
    desc: 'LinkSeep 教程术语表：HTML、CSS、DOM、API、RAG、工作流、Token 等 ' + glossaryTerms.length + ' 个常用名词的一句话解释，附相关课程链接。',
    active: 'learn',
    bodyClass: 'page-glossary',
    main,
    scripts: ['glossary.js'],
    canonical: 'glossary.html',
    jsonld: termsLd
  });
}

/* =========================================================
   学习结业记录 record.html（内容由 record.js 从本地进度渲染；不收录）
   ========================================================= */
function buildRecordPage() {
  const main =
    '<main id="main" class="site-main record-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">学习记录</span></li>' +
      '</ol></nav>' +
      '<div id="recordApp" class="record-app" data-record-page><p class="work-loading">正在整理你的学习记录…</p></div>' +
      '<noscript><p class="work-loading">学习记录需要启用 JavaScript 才能生成，请返回 <a href="learn.html">教程中心</a> 继续学习。</p></noscript>' +
    '</main>';
  return shell({
    title: '学习结业记录',
    desc: '根据当前浏览器里保存的学习进度，生成可打印的学习结业记录：等级、XP、已完成课程、徽章与各方向进度。',
    active: 'learn',
    bodyClass: 'page-record',
    main,
    scripts: ['backup.js', 'record.js'],
    noindex: true
  });
}

/* =========================================================
   404.html（部署到静态托管后生效）
   ========================================================= */
function build404Page() {
  const popular = ['how-web-works', 'dify-intro', 'dify-first-workflow', 'tips-devtools'].map((id) => LESSON_BY_ID[id]);
  const main =
    '<main id="main" class="site-main nf-main" tabindex="-1">' +
      '<section class="nf-wrap" aria-labelledby="nfTitle">' +
        '<p class="nf-code" aria-hidden="true">404</p>' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Link Not Found · 链路断开</p>' +
        '<h1 id="nfTitle">这条链路暂时没有接通</h1>' +
        '<p class="lead">你访问的页面可能已经改名、被移走，或者链接里少了一段。可以直接搜索课程，或从下面几个入口重新出发。</p>' +
        '<form class="search-form" role="search" action="learn.html" method="get">' +
          '<label class="sr-only" for="nfSearch">搜索课程</label>' +
          '<div class="ls-search">' +
            '<svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="18" height="18"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg>' +
            '<input id="nfSearch" name="q" type="search" placeholder="搜索课程，例如 html、Dify、提示词" autocomplete="off" spellcheck="false">' +
            '<button type="submit" class="ls-search-btn">搜索</button>' +
          '</div>' +
        '</form>' +
        '<ul class="nf-links">' +
          '<li><a class="btn btn-primary" href="index.html">回到主页</a></li>' +
          '<li><a class="btn btn-ghost" href="gallery.html">去展厅</a></li>' +
          '<li><a class="btn btn-ghost" href="learn.html">教程中心</a></li>' +
          '<li><a class="btn btn-ghost" href="paths.html">学习路线</a></li>' +
          '<li><a class="btn btn-ghost" href="publish.html">发布作品</a></li>' +
        '</ul>' +
        '<div class="nf-popular">' +
          '<h2>或者从这几节课开始</h2>' +
          '<ul>' + popular.map((l) => '<li><a href="' + l.href + '"><span>' + l.num + '</span>' + esc(l.title) + '</a></li>').join('') + '</ul>' +
        '</div>' +
      '</section>' +
    '</main>';
  return shell({
    title: '页面没有找到（404）',
    desc: '404：你访问的页面不存在或已经移动。可以搜索课程，或返回主页、展厅与教程中心。',
    active: '',
    bodyClass: 'page-404',
    main,
    noindex: true
  });
}

/* =========================================================
   每日挑战 challenge.html（题目、选项、打卡日历由 challenge.js 按本地存储渲染）
   ========================================================= */
function buildChallengePage() {
  const main =
    '<main id="main" class="site-main challenge-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">每日挑战</span></li>' +
      '</ol></nav>' +
      '<header class="ch-hero">' +
        '<div>' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Daily Challenge · 每日一练</p>' +
          '<h1>每天 5 题，<br><span class="grad">把学过的变成记得住的</span></h1>' +
          '<p class="lead">题目全部来自 ' + TOTAL_LESSONS + ' 节课的随堂测验（共 ' + TOTAL_QUIZ + ' 道），按日期每天换一组 5 题。答完立刻看解析与出处，做完就算打卡——不需要注册，记录只存在当前浏览器。</p>' +
        '</div>' +
        '<ul class="ch-stats" aria-label="我的挑战数据">' +
          '<li><b data-ch-stat="streak">0</b><span>天连续打卡</span></li>' +
          '<li><b data-ch-stat="days">0</b><span>天累计打卡</span></li>' +
          '<li><b data-ch-stat="best">0</b><span>最高连击</span></li>' +
          '<li><b data-ch-stat="wrong">0</b><span>错题本（题）</span></li>' +
        '</ul>' +
      '</header>' +
      '<div class="ch-layout">' +
        '<section class="ch-stage" id="chStage" aria-label="答题区">' +
          '<div class="ch-loading"><p class="eyebrow"><span class="dot" aria-hidden="true"></span>Loading</p><h2>正在准备今天的题目…</h2><p>如果一直停在这里，请确认浏览器已启用 JavaScript，或刷新页面重试。</p></div>' +
        '</section>' +
        '<aside class="ch-side">' +
          '<section class="ch-panel" aria-labelledby="chCalTitle">' +
            '<h2 id="chCalTitle">最近 14 天打卡</h2>' +
            '<ol class="ch-cal" id="chCal"></ol>' +
            '<p class="ch-cal-legend"><span><i class="is-done"></i>已打卡</span><span><i class="is-today"></i>今天</span></p>' +
          '</section>' +
          '<section class="ch-panel ch-rules" aria-labelledby="chRulesTitle">' +
            '<h2 id="chRulesTitle">怎么玩</h2>' +
            '<ul>' +
              '<li><b>每日挑战</b>：5 题，按日期从题库抽题；做完就记为当天打卡，同一天再练只保留更好的成绩。</li>' +
              '<li><b>随机模考</b>：10 题，不限次数，只记录最佳成绩。</li>' +
              '<li><b>错题重练</b>：答错的题会进错题本；之后在任何模式答对，它就移出错题本。</li>' +
              '<li><b>连击</b>：连续答对不中断的次数；每天完成 5 题即保住连续打卡。</li>' +
            '</ul>' +
            '<p class="ch-rules-more">想系统性学？回 <a href="learn.html">教程中心</a> 或看 <a href="paths.html">学习路线</a>；每道题都能在解析里找到对应课程。</p>' +
          '</section>' +
        '</aside>' +
      '</div>' +
      '<p class="sr-only" id="chLive" role="status" aria-live="polite"></p>' +
      '<noscript><p class="ch-loading">每日挑战需要启用 JavaScript 才能答题，请返回 <a href="learn.html">教程中心</a>。</p></noscript>' +
    '</main>';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: SITE_NAME + ' · 每日挑战',
    url: SITE_URL + '/challenge.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: '每天 5 道随堂测验题：连击、计时、打卡日历、错题本与 10 题随机模考。'
  };
  return shell({
    title: '每日挑战',
    desc: 'LinkSeep 每日挑战：每天 5 道随堂测验题，答完看解析与出处，带连击、计时、14 天打卡日历，还有 10 题随机模考与错题重练。',
    active: 'learn',
    bodyClass: 'page-challenge',
    main,
    scripts: ['challenge.js'],
    canonical: 'challenge.html',
    jsonld: ld
  });
}

/* =========================================================
   方向测评 finder.html（题目、计分与结果由 finder.js 渲染）
   ========================================================= */
function buildFinderPage() {
  const pathList = learningPaths.map((p) =>
    '<li style="--c:' + p.accent + ';--crgb:' + p.rgb + '">' +
      '<a href="paths.html#path-' + p.id + '"><b>' + esc(p.name) + '</b><span>' + esc(p.level) + ' · ' + p.lessons.length + ' 节课</span></a>' +
    '</li>'
  ).join('');
  const main =
    '<main id="main" class="site-main finder-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="paths.html">学习路线</a></li>' +
        '<li><span aria-current="page">方向测评</span></li>' +
      '</ol></nav>' +
      '<header class="find-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Path Finder · 方向测评</p>' +
        '<h1>30 秒，找到适合你的<span class="grad">学习起点</span></h1>' +
        '<p class="lead">6 道情境小题，不用填表也不用注册。根据你的目标和基础，从 ' + learningPaths.length + ' 条学习路线里推荐一条，并给出前三节可以直接打开的起步课。</p>' +
      '</header>' +
      '<div class="find-layout">' +
        '<section class="find-stage" id="finderApp" aria-label="方向测评题目与结果">' +
          '<div class="find-loading"><h2>正在准备题目…</h2><p>如果一直停在这里，请确认浏览器已启用 JavaScript。</p></div>' +
        '</section>' +
        '<aside class="find-side">' +
          '<section class="find-side-card" aria-labelledby="findWhatTitle">' +
            '<h2 id="findWhatTitle">测完会得到</h2>' +
            '<ul>' +
              '<li>一条最适合当前目标的<b>学习路线</b></li>' +
              '<li>可以直接点开的<b>前三节起步课</b></li>' +
              '<li>一个「另一个可能适合」的方向，供你对照</li>' +
            '</ul>' +
            '<p class="find-side-note">结果只存在当前浏览器；随时可以重测。</p>' +
          '</section>' +
          '<section class="find-side-card" aria-labelledby="findPathsTitle">' +
            '<h2 id="findPathsTitle">四条路线一览</h2>' +
            '<ul class="find-paths">' + pathList + '</ul>' +
            '<a class="textlink" href="paths.html">对比全部路线 <span aria-hidden="true">→</span></a>' +
          '</section>' +
        '</aside>' +
      '</div>' +
      '<noscript><p class="find-loading">方向测评需要启用 JavaScript；也可以直接打开 <a href="paths.html">学习路线</a> 自己挑。</p></noscript>' +
    '</main>';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: SITE_NAME + ' · 方向测评',
    url: SITE_URL + '/finder.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: '6 道情境题，推荐适合你的学习路线与前三节起步课。'
  };
  return shell({
    title: '方向测评',
    desc: 'LinkSeep 方向测评：用 6 道情境小题，30 秒从 4 条学习路线里找到适合你的起点，并给出前三节可以直接开始的课程。',
    active: 'learn',
    bodyClass: 'page-finder',
    main,
    scripts: ['finder.js'],
    canonical: 'finder.html',
    jsonld: ld
  });
}

/* =========================================================
   代码演练场 playground.html（静态骨架；模板与运行逻辑在 playground.js / editor.js）
   ========================================================= */
function buildPlaygroundPage() {
  const tplOptions = [
    ['card', '个人名片'],
    ['counter', '计数器'],
    ['todo', '待办清单'],
    ['picker', '取色器'],
    ['blank', '空白画布']
  ].map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join('');

  const tplList = [
    ['个人名片', '一张会「回应」的卡片：点按钮，JavaScript 改文字、计数。'],
    ['计数器', '最直观的变量练习：加一、减一、清零，达到目标会变色。'],
    ['待办清单', '用数组保存数据，动态生成列表、点击划掉。'],
    ['取色器', '拖动选色，实时读出 HEX 与 RGB，练习事件与字符串处理。'],
    ['空白画布', '只有最小骨架，适合从零写自己的练习。']
  ].map(([n, d]) => '<li><b>' + n + '</b>' + d + '</li>').join('');

  const tabBtn = (lang, label, on) =>
    '<button type="button" role="tab" class="sb-tab" id="pgTab-' + lang + '" aria-controls="pgPanel-' + lang + '" aria-selected="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" data-pg-tab="' + lang + '">' + label + '</button>';

  const panel = (lang, label, on) =>
    '<div class="sb-panel" id="pgPanel-' + lang + '" role="tabpanel" aria-labelledby="pgTab-' + lang + '" data-pg-panel="' + lang + '"' + (on ? '' : ' hidden') + '>' +
      '<label class="sr-only" for="pgEditor-' + lang + '">' + label + ' 代码输入区</label>' +
      '<textarea class="sb-code" id="pgEditor-' + lang + '" data-pg-editor="' + lang + '" data-code-editor data-lang="' + lang + '"' + (lang === 'js' ? ' data-comment="line"' : '') + ' spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea>' +
    '</div>';

  const main =
    '<main id="main" class="site-main pg-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">代码演练场</span></li>' +
      '</ol></nav>' +
      '<header class="pg-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Playground · 代码演练场</p>' +
        '<h1>打开就写，<span class="grad">边写边看效果</span></h1>' +
        '<p class="lead">不用安装任何软件：在这里写 HTML、CSS、JavaScript，点「运行」或按 Ctrl + Enter，右侧立刻显示页面效果；也可以先挑一个模板改着玩。代码只在你当前浏览器里运行，不会离开这台设备。</p>' +
        '<ul class="pg-points">' +
          '<li>5 个模板一键载入</li>' +
          '<li>编辑区可拖动放大 · Ctrl + 滚轮缩放字号</li>' +
          '<li>自动保存 + 多份命名草稿副本</li>' +
          '<li>可下载成单个 HTML 文件</li>' +
          '<li>可生成分享链接</li>' +
          '<li>写好的作品可一键发布到展厅</li>' +
        '</ul>' +
      '</header>' +
      '<div class="pg-layout">' +
        '<section class="pg-stage" aria-label="代码编辑与运行">' +
          '<div class="sandbox pg-shell" id="pgShell">' +
            '<div class="sb-top pg-top">' +
              '<div class="sb-tabs pg-tabs" role="tablist" aria-label="代码编辑器切换">' +
                tabBtn('html', 'HTML', true) + tabBtn('css', 'CSS', false) + tabBtn('js', 'JS', false) +
              '</div>' +
              '<div class="sb-actions pg-actions">' +
                '<label class="pg-tpl-label" for="pgTpl">模板</label>' +
                '<select id="pgTpl" class="pg-tpl">' + tplOptions + '</select>' +
                '<button type="button" class="btn-sm btn-accent" data-pg-action="run">▶ 运行</button>' +
                '<button type="button" class="btn-sm" data-pg-action="download">下载 HTML</button>' +
                '<button type="button" class="btn-sm" data-pg-action="share">分享链接</button>' +
                '<button type="button" class="btn-sm btn-accent" data-pg-action="publish">发布这个作品</button>' +
                '<button type="button" class="btn-sm" data-pg-action="reset">重置</button>' +
              '</div>' +
            '</div>' +
            '<div class="pg-drafts">' +
              '<label class="pg-tpl-label" for="pgSaved">我的草稿</label>' +
              '<select id="pgSaved" class="pg-tpl"><option value="">还没有保存的副本</option></select>' +
              '<button type="button" class="btn-sm" data-pg-action="save-copy">保存副本</button>' +
              '<button type="button" class="btn-sm" data-pg-action="del-copy" disabled>删除副本</button>' +
              '<span class="pg-drafts-note">工作区会自动保存；「保存副本」可给不同版本命名，随时切回。</span>' +
            '</div>' +
            '<div class="pg-notice" id="pgNotice" hidden>' +
              '<p id="pgNoticeText"></p>' +
              '<button type="button" class="btn-sm" data-pg-action="restore-draft">恢复我的草稿</button>' +
            '</div>' +
            '<div class="sb-grid">' +
              '<div class="sb-editors">' + panel('html', 'HTML', true) + panel('css', 'CSS', false) + panel('js', 'JS', false) + '</div>' +
              '<div class="sb-preview">' +
                '<div class="sb-preview-bar">' +
                  '<span class="sb-preview-label">实时预览</span>' +
                  '<span class="sb-status" id="pgStatus" role="status" aria-live="polite">准备就绪</span>' +
                '</div>' +
                '<div class="sb-frame-wrap"><iframe class="sb-frame" id="pgFrame" title="代码运行预览" sandbox="allow-scripts allow-forms"></iframe></div>' +
                '<div class="sb-console" id="pgConsole" hidden><b>控制台输出</b><div class="sb-console-body" id="pgConsoleBody" role="log" aria-live="polite"></div></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="pg-hintline">快捷键：<kbd>Tab</kbd> 缩进 · <kbd>Shift</kbd> + <kbd>Tab</kbd> 反缩进 · <kbd>Ctrl</kbd> + <kbd>Enter</kbd> 运行 · <kbd>Ctrl</kbd> + <kbd>S</kbd> 保存 · <kbd>Ctrl</kbd> + <kbd>/</kbd> 注释（JS） · <kbd>Ctrl</kbd> + <kbd>滚轮</kbd> / <kbd>+</kbd> / <kbd>−</kbd> 缩放字号 · <kbd>Ctrl</kbd> + <kbd>0</kbd> 重置 · 拖动编辑区底边或中间分隔条调整大小（双击恢复）</p>' +
        '</section>' +
        '<aside class="pg-side">' +
          '<section class="pg-card" aria-labelledby="pgHowTitle">' +
            '<h2 id="pgHowTitle">怎么用</h2>' +
            '<ol class="pg-steps">' +
              '<li>在左边选一个模板，或从空白画布开始写。</li>' +
              '<li>点「运行」或按 Ctrl + Enter，右侧马上显示效果；停手 1 秒也会自动更新。</li>' +
              '<li>JS 里 <code>console.log()</code> 的输出会显示在预览下方。</li>' +
              '<li>满意后下载成 HTML 文件，或复制分享链接发给别人。</li>' +
              '<li>想保留两个版本就点「保存副本」起个名字；写好了点「发布这个作品」，代码会直接带进投稿表单。</li>' +
            '</ol>' +
          '</section>' +
          '<section class="pg-card" aria-labelledby="pgTplTitle">' +
            '<h2 id="pgTplTitle">模板里有什么</h2>' +
            '<ul class="pg-tpl-list">' + tplList + '</ul>' +
          '</section>' +
          '<section class="pg-card" aria-labelledby="pgSafeTitle">' +
            '<h2 id="pgSafeTitle">安全与隐私</h2>' +
            '<p>代码运行在隔离的沙箱里，读不到本站的学习记录与登录态，也无法向外发请求；草稿只保存在当前浏览器，分享链接把代码编码在 <code>#</code> 后面，不会上传服务器。</p>' +
            '<a class="textlink" href="learn-web.html">回到 Web 开发课程 <span aria-hidden="true">→</span></a>' +
          '</section>' +
        '</aside>' +
      '</div>' +
      '<noscript><p class="pg-hintline">代码演练场需要启用 JavaScript 才能运行；你仍然可以阅读 <a href="learn-web.html">Web 开发课程</a> 里的代码示例。</p></noscript>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: SITE_NAME + ' · 代码演练场',
    url: SITE_URL + '/playground.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: '在浏览器里直接编写并运行 HTML、CSS、JavaScript，实时预览效果，支持模板、自动保存、下载与分享。'
  };

  return shell({
    title: '代码演练场',
    desc: 'LinkSeep 代码演练场：无需安装任何软件，在浏览器里直接写 HTML / CSS / JS 并实时运行看效果；内置个人名片、计数器、待办清单等模板，草稿自动保存，可下载或分享链接。',
    active: 'learn',
    bodyClass: 'page-playground',
    main,
    scripts: ['editor.js', 'playground.js'],
    canonical: 'playground.html',
    jsonld: ld
  });
}


/* =========================================================
   代码闯关 quest.html（题库见 quest-data.js，逻辑见 quest.js）
   ========================================================= */
function buildQuestPage() {
  const levels = QUEST.levels || [];
  const chapters = QUEST.chapters || [];
  const diffName = { 1: '入门', 2: '基础', 3: '进阶', 4: '挑战' };
  const diffCount = { 1: 0, 2: 0, 3: 0, 4: 0 };
  levels.forEach((l) => { diffCount[l.diff] = (diffCount[l.diff] || 0) + 1; });
  const diffText = [1, 2, 3, 4].map((d) => diffName[d] + ' ' + diffCount[d]).join(' · ');
  const chain = chapters.map((c) => c.short).join(' → ');

  /* 关卡目录静态渲染：每关都是 <a href="#qNN">，不依赖脚本也能看到全部 32 关并跳转（脚本负责切题并同步地址栏） */
  const sideList = chapters.map((c) => {
    const items = levels.filter((l) => l.ch === c.id);
    if (!items.length) return '';
    return '<section class="q-ch" aria-label="' + esc(c.name) + '">' +
      '<h3 class="q-ch-title"><span class="q-ch-dot" style="--qc:' + c.accent + '" aria-hidden="true"></span>' + esc(c.name) + '<em>' + esc(c.tag) + '</em></h3>' +
      '<ol class="q-items">' +
      items.map((l) => {
        const idx = levels.indexOf(l) + 1;
        return '<li><a class="q-item" href="#' + l.id + '" data-qs-level="' + l.id + '">' +
          '<span class="q-item-num" aria-hidden="true">' + String(idx).padStart(2, '0') + '</span>' +
          '<span class="q-item-name">' + esc(l.title) + '</span>' +
          '<span class="q-item-mark" aria-hidden="true">·</span>' +
          '<span class="sr-only">未通关，' + diffName[l.diff] + '</span>' +
        '</a></li>';
      }).join('') +
      '</ol></section>';
  }).join('');

  const main =
    '<main id="main" class="site-main q-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">代码闯关</span></li>' +
      '</ol></nav>' +
      '<header class="q-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Code Quest · 代码闯关</p>' +
        '<h1>写一关，<span class="grad">过一关</span></h1>' +
        '<p class="lead">' + levels.length + ' 道小题，从「写对一个函数」开始，一路走到哈希、栈、二分与动态规划。每关在浏览器里直接运行测试用例——不需要注册，代码不会上传；全部用例通过就点亮这一关，进度自动保存在当前浏览器。</p>' +
        '<ul class="q-stats">' +
          '<li><b id="qsDone">0</b><span>已通关 / ' + levels.length + '</span></li>' +
          '<li><b id="qsXp">0</b><span>累计 XP（每关 20）</span></li>' +
          '<li><b id="qsRate">0%</b><span>完成度</span></li>' +
        '</ul>' +
        '<div class="track-bar q-bar" id="qsBar" role="progressbar" aria-label="闯关进度" aria-valuemin="0" aria-valuemax="' + levels.length + '" aria-valuenow="0" aria-valuetext="已通关 0 / ' + levels.length + '"><i id="qsFill"></i></div>' +
        '<div class="btn-row">' +
          '<a class="btn btn-ghost btn-sm" href="playground.html">去演练场自由创作</a>' +
          '<a class="btn btn-ghost btn-sm" href="challenge.html">每日 5 题挑战</a>' +
          '<a class="btn btn-ghost btn-sm" href="learn-web.html">回 Web 开发课程</a>' +
        '</div>' +
      '</header>' +

      '<div class="q-layout" id="qsApp">' +
        '<aside class="q-side" aria-label="关卡目录">' +
          '<h2 class="q-side-title">关卡目录</h2>' +
          '<div class="q-chips" id="qsChips" role="group" aria-label="按章节筛选关卡"></div>' +
          '<div class="q-list" id="qsList">' + sideList + '</div>' +
        '</aside>' +
        '<section class="q-stage" aria-label="答题区">' +
          '<div class="q-head">' +
            '<div class="q-head-main"><p class="q-kicker" id="qsKicker"></p><h2 id="qsTitle">—</h2></div>' +
            '<div class="q-badges"><span class="q-diff" id="qsDiff">入门</span><span class="q-state" id="qsState">未通关</span></div>' +
          '</div>' +
          '<p class="q-brief" id="qsBrief"></p>' +
          '<p class="q-task" id="qsTask"></p>' +
          '<div class="q-examples" id="qsExamples"></div>' +
          '<details class="q-hint" id="qsHintBox"><summary>需要一点提示？</summary><p id="qsHint"></p></details>' +
          '<div class="q-editor">' +
            '<div class="q-editor-bar"><label for="qsCode">你的代码（JavaScript）</label><span class="q-editor-tip">Ctrl + Enter 运行测试 · Tab 缩进</span></div>' +
            '<textarea id="qsCode" class="q-code" data-code-editor data-lang="js" data-comment="line" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-describedby="qsTask"></textarea>' +
          '</div>' +
          '<div class="q-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="qsRun">▶ 运行测试</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="qsNext" hidden>下一关 →</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="qsPrev">← 上一关</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="qsShowSolution">查看参考答案</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="qsResetCode">还原初始代码</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="qsCopyLink">复制本关链接</button>' +
            '<span class="q-runstate" id="qsRunState" role="status" aria-live="polite"></span>' +
          '</div>' +
          '<div class="q-result" id="qsResult" hidden>' +
            '<div class="q-result-head"><b id="qsResultTitle"></b><span id="qsResultMeta"></span></div>' +
            '<ul class="q-cases" id="qsCases"></ul>' +
          '</div>' +
          '<div class="q-explain" id="qsExplain" hidden>' +
            '<h3>解题思路</h3>' +
            '<p id="qsExplainText"></p>' +
            '<pre class="q-solution"><code id="qsSolution"></code></pre>' +
          '</div>' +
          '<iframe id="qsFrame" class="q-frame" title="闯关代码运行沙箱" sandbox="allow-scripts" hidden></iframe>' +
        '</section>' +
      '</div>' +

      '<section class="q-about" aria-labelledby="qsAboutTitle">' +
        '<div class="sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>How it works</p>' +
          '<h2 id="qsAboutTitle">怎么闯关</h2>' +
        '</div>' +
        '<ol class="q-steps">' +
          '<li><b>选一关</b><span>' + chapters.length + ' 个章节按难度递进：' + esc(chain) + '；共 ' + levels.length + ' 关（' + esc(diffText) + '）。</span></li>' +
          '<li><b>补全函数</b><span>在编辑器里写 JavaScript，每关都会记住你写到哪一行；想不出来可以先展开提示，或看参考答案的解题思路。</span></li>' +
          '<li><b>运行测试</b><span>点「运行测试」或按 Ctrl + Enter，代码在隔离的沙箱 iframe 里运行全部用例，逐条列出期望值与实际返回值。</span></li>' +
          '<li><b>通关记录</b><span>全部用例通过即通关并 +20 XP；进度保存在当前浏览器，学习记录页可以看到已通关数，也会随「备份全部数据」一起导出。</span></li>' +
        '</ol>' +
      '</section>' +
      '<noscript><p class="q-loading">代码闯关需要启用 JavaScript 才能运行；你仍然可以阅读 <a href="learn-web.html">Web 开发课程</a>。</p></noscript>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: SITE_NAME + ' · 代码闯关',
    url: SITE_URL + '/quest.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: '从语法基础到算法思维的 ' + levels.length + ' 关 JavaScript 代码闯关练习，浏览器内直接运行测试用例，进度保存在本机。',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: chapters.length,
      itemListElement: chapters.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.name,
        description: c.desc
      }))
    }
  };

  return shell({
    title: '代码闯关',
    desc: 'LinkSeep 代码闯关：' + levels.length + ' 关从语法基础、数组与字符串、函数与对象到算法思维的 JavaScript 练习。写代码、跑测试、看反馈，全部用例通过即通关，进度保存在当前浏览器，无需注册。',
    active: 'learn',
    bodyClass: 'page-quest',
    main,
    scripts: ['editor.js', 'quest-data.js', 'quest.js'],
    canonical: 'quest.html',
    jsonld: ld
  });
}


/* =========================================================
   速查模板 templates.html（对应 algo.codefather.cn 的「语言模板」结构）
   ========================================================= */
function buildTemplatesPage() {
  const groups = [
    {
      id: 'tpl-html', name: 'HTML 骨架', en: 'HTML', lang: 'html', accent: '#4fd8ff',
      desc: '页面从最小可运行骨架开始：语义化标签、语言与视口、可访问的导航与主内容区。',
      items: [
        { t: '最小页面骨架', note: '每个页面都从这个骨架开始：charset、viewport、title、description 缺一不可。', run: 'html',
          code: '<!doctype html>\n<html lang="zh-CN">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>我的第一个页面</title>\n  <meta name="description" content="用一句话说明这个页面是做什么的">\n</head>\n<body>\n  <header>\n    <h1>你好，LinkSeep</h1>\n  </header>\n  <main>\n    <p>把这里换成你的内容。</p>\n  </main>\n  <footer>\n    <p>© 2026 我的作品</p>\n  </footer>\n</body>\n</html>' },
        { t: '语义化卡片列表', note: 'section + article + h2/h3，标题层级不跳级；每个 article 是一个完整的内容单元。', run: 'html',
          code: '<main>\n  <h1>我的作品</h1>\n  <section aria-labelledby="worksTitle">\n    <h2 id="worksTitle">前端练习</h2>\n    <article>\n      <h3>个人名片页</h3>\n      <p>用 HTML 与 CSS 做的第一张会回应的卡片。</p>\n    </article>\n    <article>\n      <h3>待办清单</h3>\n      <p>用 JavaScript 数组保存数据，点击即可划掉。</p>\n    </article>\n  </section>\n</main>' }
      ]
    },
    {
      id: 'tpl-css', name: 'CSS 布局与响应式', en: 'CSS', lang: 'html', accent: '#5b9bff',
      desc: '最常用的四条布局骨架：居中、网格自适应、移动端单列、CSS 变量主题。每条都配了最小 HTML 演示，可以直接运行。',
      items: [
        { t: 'Flex 三行居中', note: '页面内容横竖都居中，最稳的写法是 body 用 grid + place-items。', run: 'html',
          code: '<style>\nbody {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n}\n.box {\n  padding: 20px 28px;\n  border-radius: 14px;\n  background: #e0edff;\n  color: #1d4ed8;\n  font-weight: 600;\n}\n</style>\n\n<main class="box">我在页面正中间</main>' },
        { t: 'Grid 自适应卡片', note: 'minmax + auto-fit：一行放得下就多列，放不下自动折行，不用写多个媒体查询。', run: 'html',
          code: '<style>\n.cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));\n  gap: 12px;\n}\n.cards article {\n  padding: 18px;\n  border-radius: 12px;\n  background: #eef4ff;\n  border: 1px solid #cfe0ff;\n}\n</style>\n\n<section class="cards">\n  <article>卡片一</article>\n  <article>卡片二</article>\n  <article>卡片三</article>\n  <article>卡片四</article>\n</section>' },
        { t: '移动端单列媒体查询', note: '断点常用 640px / 960px：小屏时把多列改成单列，并检查没有横向滚动。把窗口拉窄就能看到变化。', run: 'html',
          code: '<style>\n.layout {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 12px;\n}\n.layout div {\n  padding: 18px;\n  border-radius: 12px;\n  background: #f2f6ff;\n}\n@media (max-width: 640px) {\n  .layout {\n    grid-template-columns: 1fr;\n  }\n}\n</style>\n\n<div class="layout">\n  <div>左边内容</div>\n  <div>右边内容（变窄时换到下一行）</div>\n</div>' },
        { t: 'CSS 变量主题', note: '把颜色与圆角集中到 :root 变量里，换主题只需要替换变量值。', run: 'html',
          code: '<style>\n:root {\n  --bg: #0b1220;\n  --ink: #e8f0ff;\n  --accent: #4fd8ff;\n  --radius: 14px;\n}\nbody {\n  margin: 0;\n  padding: 24px;\n  background: var(--bg);\n  color: var(--ink);\n  font-family: system-ui, sans-serif;\n}\n.card {\n  padding: 18px 20px;\n  border-radius: var(--radius);\n  border: 1px solid var(--accent);\n}\n.card h2 {\n  margin: 0 0 8px;\n  font-size: 18px;\n  color: var(--accent);\n}\n</style>\n\n<main class="card">\n  <h2>用变量换主题</h2>\n  <p>改一改 :root 里的 --accent，整块颜色就跟着变。</p>\n</main>' }
      ]
    },
    {
      id: 'tpl-js', name: 'JavaScript 常用写法', en: 'JavaScript', lang: 'js', accent: '#9a7bff',
      desc: '数组三件套、事件监听、本地存储与 fetch：写小工具时反复用到的几段骨架。',
      items: [
        { t: '数组 map / filter / reduce', note: 'map 变形、filter 筛选、reduce 汇总，三个方法都不改原数组。', run: 'js',
          code: 'var nums = [1, 2, 3, 4, 5];\nvar doubled = nums.map(function (n) { return n * 2; });\nvar evens = nums.filter(function (n) { return n % 2 === 0; });\nvar total = nums.reduce(function (sum, n) { return sum + n; }, 0);\nconsole.log(doubled, evens, total);' },
        { t: '点击事件与 classList 切换', note: 'addEventListener 绑定点击，classList.toggle 切换状态类，样式交给 CSS。', run: 'js',
          code: 'var btn = document.querySelector("#themeBtn");\nif (btn) {\n  btn.addEventListener("click", function () {\n    document.documentElement.classList.toggle("is-light");\n    btn.textContent = document.documentElement.classList.contains("is-light") ? "切到暗色" : "切到浅色";\n  });\n} else {\n  console.log("当前页面没有 #themeBtn，这段代码用于演示写法");\n}' },
        { t: 'localStorage 读写 JSON', note: '存之前 JSON.stringify、取的时候 JSON.parse，并给 parse 套上 try/catch。', run: '',
          code: 'function save(key, value) {\n  localStorage.setItem(key, JSON.stringify(value));\n}\nfunction load(key, fallback) {\n  try {\n    var raw = localStorage.getItem(key);\n    return raw ? JSON.parse(raw) : fallback;\n  } catch (e) {\n    return fallback;\n  }\n}\n\nsave("demo.items", ["读书", "写代码"]);\nconsole.log(load("demo.items", []));' },
        { t: 'fetch 请求与错误处理', note: '记住 res.ok 检查：HTTP 404/500 不会让 fetch 抛错，需要自己判断。', run: '',
          code: 'async function getJSON(url) {\n  var res = await fetch(url);\n  if (!res.ok) throw new Error("请求失败：" + res.status);\n  return res.json();\n}\n\n// 用法：getJSON("/api/items").then(list => console.log(list)).catch(console.error);' }
      ]
    },
    {
      id: 'tpl-dify', name: 'Dify 工作流与提示词', en: 'Dify', lang: 'text', accent: '#3fe0c8',
      desc: '搭工作流时最常用的两段骨架：知识库问答的提示词写法，以及发布成 API 后的调用方式。',
      items: [
        { t: '知识库问答提示词骨架', note: '明确身份、只依据资料回答、资料没有就说不知道、给出来源——这四句能挡掉大部分胡说。', run: '',
          code: '你是一名严谨的资料助手。请只根据下面提供的知识库内容回答问题。\n\n规则：\n1. 如果资料里没有答案，请直接回答「资料中没有相关内容，无法确认」，不要编造。\n2. 回答尽量用短句，分点不超过 3 条。\n3. 每个结论后面用括号标注引用的资料片段。\n\n知识库内容：\n{{#context#}}\n\n用户问题：\n{{#sys.query#}}' },
        { t: '调用 Dify 发布 API（JavaScript）', note: '密钥只能放在服务端或本地脚本里，千万不要写进前端页面的公开代码。', run: '',
          code: 'async function askDify(query) {\n  var res = await fetch("https://api.dify.ai/v1/chat-messages", {\n    method: "POST",\n    headers: {\n      "Authorization": "Bearer app-你的密钥",\n      "Content-Type": "application/json"\n    },\n    body: JSON.stringify({\n      inputs: {},\n      query: query,\n      response_mode: "blocking",\n      user: "linkseep-learner"\n    })\n  });\n  if (!res.ok) throw new Error("Dify 调用失败：" + res.status);\n  var data = await res.json();\n  return data.answer;\n}' }
      ]
    }
  ];

  const jumps = groups.map((g) =>
    '<a class="tpl-jump" href="#' + g.id + '" style="--c:' + g.accent + '"><b>' + esc(g.name) + '</b><span>' + esc(g.en) + ' · ' + g.items.length + ' 条</span></a>'
  ).join('');

  const sections = groups.map((g) =>
    '<section class="tpl-group" id="' + g.id + '" aria-labelledby="' + g.id + 'Title">' +
      '<div class="tpl-group-head">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(g.en) + '</p>' +
        '<h2 id="' + g.id + 'Title">' + esc(g.name) + '</h2>' +
        '<p class="tpl-group-desc">' + esc(g.desc) + '</p>' +
      '</div>' +
      '<div class="tpl-items">' +
        g.items.map((it, i) =>
          '<article class="tpl-item">' +
            '<div class="tpl-item-head"><h3>' + esc(it.t) + '</h3><p>' + esc(it.note) + '</p></div>' +
            rich('[[code ' + (it.lang || g.lang) + (it.run ? ' run' : '') + ']]\n' + it.code + '\n[[/code]]') +
          '</article>'
        ).join('') +
      '</div>' +
    '</section>'
  ).join('');

  const main =
    '<main id="main" class="site-main tpl-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="learn.html">教程中心</a></li>' +
        '<li><span aria-current="page">速查模板</span></li>' +
      '</ol></nav>' +
      '<header class="tpl-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Templates · 速查模板</p>' +
        '<h1>写代码不用从零开始，<span class="grad">先抄骨架再改</span></h1>' +
        '<p class="lead">把最常用的 HTML、CSS、JavaScript 与 Dify 提示词骨架整理成一份速查手册：每一条都能直接复制，标着「在演练场运行」的还能点一下就看到效果。模板是帮你省掉查语法的时间，不是替你思考——抄完记得改成自己的内容。</p>' +
        '<nav class="tpl-jumps" aria-label="分类跳转">' + jumps + '</nav>' +
        '<div class="btn-row">' +
          '<a class="btn btn-primary btn-sm" href="playground.html">打开代码演练场 <span aria-hidden="true">→</span></a>' +
          '<a class="btn btn-ghost btn-sm" href="quest.html">去代码闯关</a>' +
          '<a class="btn btn-ghost btn-sm" href="glossary.html">查术语表</a>' +
        '</div>' +
      '</header>' +
      sections +
      '<nav class="pager" aria-label="相关页面">' +
        '<a class="pager-prev" href="learn.html"><span class="pager-dir">← 回到全部课程</span><b>教程中心</b></a>' +
        '<a class="pager-next" href="quest.html"><span class="pager-dir">动手练一练 →</span><b>代码闯关</b></a>' +
      '</nav>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: SITE_NAME + ' · 速查模板',
    url: SITE_URL + '/templates.html',
    inLanguage: 'zh-CN',
    isPartOf: { '@type': 'WebSite', url: SITE_URL + '/', name: SITE_NAME },
    description: 'HTML 页面骨架、CSS 布局与响应式、JavaScript 常用写法与 Dify 提示词模板速查，可复制或带入演练场运行。'
  };

  return shell({
    title: '速查模板',
    desc: 'LinkSeep 速查模板：HTML 页面骨架、CSS 居中与 Grid 自适应布局、响应式媒体查询、JavaScript 数组与事件写法、localStorage 与 fetch、Dify 知识库问答提示词与 API 调用，复制即用，部分可一键带入演练场运行。',
    active: 'learn',
    bodyClass: 'page-templates',
    main,
    scripts: [],
    canonical: 'templates.html',
    jsonld: ld
  });
}

/* =========================================================
   管理后台 admin.html（本机管理模式，内容由 admin.js 渲染）
   ========================================================= */
function buildMyPublishPage() {
  const main =
    '<main id="main" tabindex="-1" class="site-main mp-main">' +
      '<nav class="crumb" aria-label="面包屑"><ol>' +
        '<li><a href="index.html">主页</a></li>' +
        '<li><a href="publish.html">发布作品</a></li>' +
        '<li><span aria-current="page">我的发布</span></li>' +
      '</ol></nav>' +
      '<header class="mp-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>My Works · 作品数据中心</p>' +
        '<h1>我的发布</h1>' +
        '<p class="mp-hero-lead">这里集中管理你在当前浏览器发布的全部作品，并查看每件作品的后台数据：<b>浏览量、点赞量、收藏量、评论数、平均评分、是否被平台推荐为精选</b>以及上下架状态。数据来自本机互动、评分、评论与管理员审核记录。</p>' +
        '<div class="mp-hero-act">' +
          '<a class="btn btn-primary" href="publish.html">+ 上传发布新作品</a>' +
          '<button class="btn btn-ghost" type="button" id="mpRefresh">刷新数据</button>' +
          '<button class="btn btn-ghost" type="button" id="pmExport">导出 JSON</button>' +
          '<button class="btn btn-ghost" type="button" id="pmImportBtn">导入 JSON</button>' +
          '<input type="file" id="pmImportFile" accept="application/json,.json" hidden>' +
          '<a class="btn btn-ghost" href="admin.html">管理员审核 / 设精选 →</a>' +
        '</div>' +
        '<p class="mp-boundary-note">说明：当前为纯静态本地版，作品与统计数据保存在这台设备的浏览器里。点赞与收藏按所有本机账号汇总；上传的项目文件保存在 IndexedDB 中，不会随换浏览器自动同步（可用「下载 ZIP」备份）。</p>' +
      '</header>' +
      '<section class="mp-overview" id="mpOverview" aria-label="全部作品数据总览"></section>' +
      '<section class="mp-board" aria-labelledby="mpListTitle">' +
        '<div class="mp-board-head">' +
          '<h2 id="mpListTitle">作品明细 <span class="mp-count-pill">共 <b id="pmMineCount">0</b> 件</span><span class="mp-filter-count" id="mpFilterCount"></span></h2>' +
          '<p class="mp-tip">想修改作品文案、换封面、重新上传项目文件或改代码？点作品卡片上的「编辑」回到发布页编辑模式即可。</p>' +
        '</div>' +
        '<div class="mp-toolbar">' +
          '<div class="mp-field mp-field-grow">' +
            '<label class="sr-only" for="mpSearch">搜索我的作品</label>' +
            '<input type="search" class="mp-input" id="mpSearch" placeholder="搜索作品标题、分类、标签或署名…" autocomplete="off">' +
          '</div>' +
          '<div class="mp-field">' +
            '<label class="sr-only" for="mpStatusFilter">按状态筛选</label>' +
            '<select class="mp-input" id="mpStatusFilter">' +
              '<option value="all">全部状态</option>' +
              '<option value="live">正常展出中</option>' +
              '<option value="featured">已获平台精选</option>' +
              '<option value="hidden">已被平台下架</option>' +
              '<option value="file">上传文件包作品</option>' +
            '</select>' +
          '</div>' +
          '<div class="mp-field">' +
            '<label class="sr-only" for="mpSort">排序方式</label>' +
            '<select class="mp-input" id="mpSort">' +
              '<option value="new">最新发布优先</option>' +
              '<option value="views">浏览量最高</option>' +
              '<option value="favs">收藏量最高</option>' +
              '<option value="likes">点赞量最高</option>' +
              '<option value="rating">评分最高</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="mp-list" id="pmMineList" aria-live="polite"></div>' +
      '</section>' +
      '<p class="mp-back-row"><a class="btn btn-ghost" href="publish.html">← 返回发布作品页</a> <a class="textlink" href="gallery-more.html">去展厅看看我的作品是否已展出 →</a></p>' +
    '</main>';
  return shell({
    title: '我的发布 · 作品数据中心',
    desc: '查看本机发布的全部作品后台数据：浏览量、点赞量、收藏量、评论与评分、平台精选和上下架状态，并管理作品文件与源代码。',
    active: 'publish',
    bodyClass: 'page-my-publish',
    main,
    scripts: ['projects.js', 'work-labs.js', 'community.js', 'interact.js', 'social.js', 'project-files.js', 'my-publish.js'],
    noindex: true
  });
}

function buildAdminPage() {
  const stat = (label, id, subId, sub) =>
    '<div class="adm-stat"><dt>' + label + '</dt><dd><b id="' + id + '">0</b><span id="' + subId + '">' + sub + '</span></dd></div>';
  const main = '<main id="main" tabindex="-1" class="site-main admin-main">' +
    '<section class="adm-gate" id="admGate" aria-label="管理员登录">' +
      '<p class="adm-kicker">Admin Console</p>' +
      '<h1 id="admGateTitle">管理后台</h1>' +
      '<p class="adm-lead">管理站内的作品、客户与评论。当前为<strong>本机管理模式</strong>：口令与数据只保存在这台设备的浏览器里，适合单机演示、验收与内容整理；接入云端后端后可扩展为多人协作审核。</p>' +
      '<form class="adm-login" id="admLoginForm" aria-label="管理员登录" novalidate>' +
        '<label for="admPass">管理口令</label>' +
        '<div class="adm-login-row">' +
          '<input id="admPass" name="admPass" type="password" autocomplete="current-password" maxlength="64" placeholder="输入管理口令" aria-describedby="admGateHint admGateMsg" required>' +
          '<button type="button" class="btn btn-ghost btn-sm adm-eye-btn" id="admPassToggle" aria-pressed="false">显示</button>' +
          '<button type="submit" class="btn btn-primary" id="admLogin">进入后台</button>' +
        '</div>' +
        '<p class="adm-msg" id="admGateMsg" role="alert"></p>' +
        '<p class="adm-hint" id="admGateHint">首次使用默认口令：<code>linkseep-admin</code>，登录后请到「设置」里修改。</p>' +
      '</form>' +
      '<ul class="adm-gate-list">' +
        '<li><b>网站总览与作品下架</b><span>总览全站用户、作品与互动数据，对不合格已发布作品一键下架（记录原因）或恢复展示</span></li>' +
        '<li><b>客户管理</b><span>汇总创作者与评论用户档案，打 VIP、写备注、禁用或恢复</span></li>' +
        '<li><b>评论管理</b><span>跨作品查看全部评论，隐藏或删除不当内容</span></li>' +
      '</ul>' +
      '<p class="adm-back"><a class="textlink" href="index.html">← 返回主页</a></p>' +
    '</section>' +

    '<section class="adm-app" id="admApp" hidden aria-label="管理后台工作区">' +
      '<header class="adm-top">' +
        '<div>' +
          '<p class="adm-kicker">Admin Console</p>' +
          '<h1 id="admAppTitle">管理后台</h1>' +
          '<p class="adm-sub">本机管理模式 · 管理作品、客户、评论与评分</p>' +
        '</div>' +
        '<div class="adm-top-act">' +
          '<span class="adm-sess-pill" id="admSessLeft" role="status">会话有效</span>' +
          '<a class="btn btn-ghost btn-sm" href="publish.html">去发布页</a>' +
          '<a class="btn btn-ghost btn-sm" href="gallery.html">查看展厅</a>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="admLock">退出登录</button>' +
        '</div>' +
      '</header>' +
      '<dl class="adm-stats" id="admStats">' +
        stat('作品总数', 'admStWorks', 'admStWorksSub', '团队 0 · 访客 0') +
        stat('客户档案', 'admStCust', 'admStCustSub', '已禁用 0') +
        stat('平均评分', 'admStAvg', 'admStAvgSub', '共 0 人评分') +
        stat('评论总数', 'admStCmt', 'admStCmtSub', '已隐藏 0') +
        stat('收藏总数', 'admStFav', 'admStFavSub', '累计收藏') +
        stat('点赞总数', 'admStLike', 'admStLikeSub', '累计点赞') +
      '</dl>' +
      '<div class="adm-tabs" id="admTabs" role="tablist" aria-label="后台管理模块">' +
        '<button type="button" class="adm-tab is-active" role="tab" id="admTab-works" aria-controls="admPanel-works" aria-selected="true" data-adm-tab="works">作品管理</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-customers" aria-controls="admPanel-customers" aria-selected="false" tabindex="-1" data-adm-tab="customers">客户管理</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-comments" aria-controls="admPanel-comments" aria-selected="false" tabindex="-1" data-adm-tab="comments">评论管理</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-overview" aria-controls="admPanel-overview" aria-selected="false" tabindex="-1" data-adm-tab="overview">网站总览</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-users" aria-controls="admPanel-users" aria-selected="false" tabindex="-1" data-adm-tab="users">注册用户</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-log" aria-controls="admPanel-log" aria-selected="false" tabindex="-1" data-adm-tab="log">操作日志</button>' +
        '<button type="button" class="adm-tab" role="tab" id="admTab-settings" aria-controls="admPanel-settings" aria-selected="false" tabindex="-1" data-adm-tab="settings">设置</button>' +
      '</div>' +

      '<section class="adm-panel" id="admPanel-works" role="tabpanel" aria-labelledby="admTab-works" tabindex="0">' +
        '<div class="adm-toolbar">' +
          '<div class="adm-field"><label for="admWorkSearch">搜索作品</label><div class="ls-search ls-search-sm"><svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg><input id="admWorkSearch" type="search" placeholder="标题 / 作者 / 编号" autocomplete="off"></div></div>' +
          '<div class="adm-field"><label for="admWorkFilter">筛选</label><select id="admWorkFilter"><option value="all">全部作品</option><option value="team">团队作品</option><option value="guest">访客投稿</option><option value="featured">已精选</option><option value="hidden">已隐藏</option><option value="online">上架展示中</option></select></div>' +
          '<div class="adm-field"><label for="admWorkReason">下架原因</label><select id="admWorkReason"><option value="内容不符合社区规范">内容不符合社区规范</option><option value="作品质量或完成度不足">作品质量或完成度不足</option><option value="含广告或推广信息">含广告或推广信息</option><option value="涉嫌抄袭或侵权">涉嫌抄袭或侵权</option></select></div>' +
          '<p class="adm-count" id="admWorkCount" role="status"></p>' +
        '</div>' +
        '<ul class="adm-list" id="admWorkList"></ul>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-customers" role="tabpanel" aria-labelledby="admTab-customers" tabindex="0" hidden>' +
        '<div class="adm-toolbar">' +
          '<div class="adm-field"><label for="admCustSearch">搜索客户</label><div class="ls-search ls-search-sm"><svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg><input id="admCustSearch" type="search" placeholder="昵称 / 备注" autocomplete="off"></div></div>' +
          '<div class="adm-field"><label for="admCustFilter">筛选</label><select id="admCustFilter"><option value="all">全部客户</option><option value="creator">创作者</option><option value="commenter">评论用户</option><option value="vip">VIP</option><option value="blocked">已禁用</option></select></div>' +
          '<button type="button" class="btn btn-ghost btn-sm adm-add" id="admAddCust">＋ 登记客户</button>' +
          '<p class="adm-count" id="admCustCount" role="status"></p>' +
        '</div>' +
        '<p class="adm-tip">客户档案由作品作者、评论昵称、本机访客与手动登记自动汇总；「禁用」只在本机生效，禁用后该昵称无法发布作品与评论。</p>' +
        '<ul class="adm-list" id="admCustList"></ul>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-comments" role="tabpanel" aria-labelledby="admTab-comments" tabindex="0" hidden>' +
        '<div class="adm-toolbar">' +
          '<div class="adm-field"><label for="admCmtFilter">筛选评论</label><select id="admCmtFilter"><option value="all">全部评论</option><option value="visible">展示中</option><option value="hidden">已隐藏</option><option value="local">本机发表</option><option value="seed">预置评论</option></select></div>' +
          '<p class="adm-count" id="admCmtCount" role="status"></p>' +
        '</div>' +
        '<ul class="adm-list" id="admCmtList"></ul>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-overview" role="tabpanel" aria-labelledby="admTab-overview" tabindex="0" hidden>' +
        '<div id="admOvCards" class="adm-ov-cards"></div>' +
        '<div class="adm-ov-grid">' +
          '<div class="adm-ov-box">' +
            '<div class="adm-ov-head"><h2>最新发布作品 · 快速审核</h2><button type="button" class="btn btn-ghost btn-sm" data-adm-goto-works>进入完整作品管理 →</button></div>' +
            '<p class="adm-tip">管理员可将内容不合格、违规或低质量的已发布作品立即下架。下架后前台展厅、网格、全站搜索与直达链接同步隐藏，可随时恢复上架。</p>' +
            '<ul class="adm-list adm-ov-works" id="admOvWorks"></ul>' +
          '</div>' +
          '<div class="adm-ov-box">' +
            '<h2>互动热度 TOP 5</h2>' +
            '<p class="adm-tip">按评分人数、点赞、收藏与评论综合统计，帮助你发现最受欢迎或最需关注的作品。</p>' +
            '<ol class="adm-ov-top" id="admOvTop"></ol>' +
            '<h2 class="adm-ov-sub">最近管理动态</h2>' +
            '<ol class="adm-log adm-ov-log" id="admOvLog"></ol>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-users" role="tabpanel" aria-labelledby="admTab-users" tabindex="0" hidden>' +
        '<div class="adm-toolbar">' +
          '<div class="adm-field"><label for="admUserSearch">搜索注册用户</label><div class="ls-search ls-search-sm"><svg class="ls-search-ico" viewBox="0 0 20 20" aria-hidden="true" width="16" height="16"><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.8 12.8 17 17"/></svg><input id="admUserSearch" type="search" placeholder="用户名 / 昵称" autocomplete="off"></div></div>' +
          '<div class="adm-field"><label for="admUserFilter">筛选账号</label><select id="admUserFilter"><option value="all">全部账号</option><option value="active">正常账号</option><option value="blocked">已禁用账号</option></select></div>' +
          '<p class="adm-count" id="admUserCount" role="status"></p>' +
        '</div>' +
        '<p class="adm-tip">这里展示在本机「注册 / 登录」功能中创建的所有用户账号（密码哈希不出现在此处）。禁用账号后该用户立即退出且无法再次登录，同时无法以该昵称匿名评论或发布作品。</p>' +
        '<ul class="adm-list" id="admUserList"></ul>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-log" role="tabpanel" aria-labelledby="admTab-log" tabindex="0" hidden>' +
        '<div class="adm-toolbar">' +
          '<p class="adm-tip adm-tip-inline">最近 80 条管理动作，最新的在最上面。</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="admLogClear">清空日志</button>' +
        '</div>' +
        '<ol class="adm-log" id="admLogList"></ol>' +
      '</section>' +

      '<section class="adm-panel" id="admPanel-settings" role="tabpanel" aria-labelledby="admTab-settings" tabindex="0" hidden>' +
        '<div class="adm-settings">' +
          '<h2>修改管理口令</h2>' +
          '<form class="adm-passform" id="admPassForm" aria-label="修改管理口令" novalidate>' +
            '<div class="adm-field"><label for="admOld">当前口令</label><input id="admOld" type="password" autocomplete="current-password" maxlength="64"></div>' +
            '<div class="adm-field"><label for="admNew">新口令（至少 6 位）</label><input id="admNew" type="password" autocomplete="new-password" maxlength="64"></div>' +
            '<div class="adm-field"><label for="admNew2">确认新口令</label><input id="admNew2" type="password" autocomplete="new-password" maxlength="64"></div>' +
            '<button type="submit" class="btn btn-primary btn-sm" id="admPassSave">保存新口令</button>' +
            '<p class="adm-msg" id="admSetMsg" role="status" aria-live="polite"></p>' +
          '</form>' +
          '<p class="adm-tip">口令以哈希形式保存在本机浏览器，仅用于防止误入后台，不能替代服务器端鉴权；请勿使用你的重要密码。</p>' +
        '</div>' +
        '<div class="adm-settings">' +
          '<h2>导出管理配置</h2>' +
          '<p class="adm-tip">导出精选、隐藏、客户备注、禁用状态与操作日志（不含口令），方便迁移或留档。</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="admExport">下载管理配置 JSON</button>' +
        '</div>' +
      '</section>' +
    '</section>' +
  '</main>';

  return shell({
    title: '管理后台',
    desc: 'LinkSeep 管理后台（本机管理模式）：管理作品、客户、评论、评分与精选，支持隐藏下架、客户禁用与操作日志。',
    active: '',
    bodyClass: 'page-admin',
    main,
    scripts: ['projects.js', 'community.js', 'interact.js', 'social.js', 'admin.js'],
    noindex: true
  });
}

/* =========================================================
   RSS 订阅源 feed.xml
   ========================================================= */
/* 把 YYYY-MM-DD 转成 RFC 822 时间（按北京时间 09:00），避免手写星期几出错 */
function rfc822(dateStr, hour = 9, min = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hour - 8, min));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return days[dt.getUTCDay()] + ', ' + pad2(d) + ' ' + mons[m - 1] + ' ' + y + ' ' + pad2(hour) + ':' + pad2(min) + ':00 +0800';
}

function buildFeed() {
  const rfc = rfc822(TODAY);
  const items = ALL.map((l) => ({
    title: '第 ' + l.num + ' 课 · ' + l.title + '（' + l.trackRef.name + '）',
    link: SITE_URL + '/' + l.href,
    cat: l.trackRef.name,
    desc: l.goal
  }));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n' +
    '<channel>\n' +
    '  <title>LinkSeep 教程更新</title>\n' +
    '  <link>' + SITE_URL + '/learn.html</link>\n' +
    '  <atom:link href="' + SITE_URL + '/feed.xml" rel="self" type="application/rss+xml"/>\n' +
    '  <description>LinkSeep Team 教程中心：网站开发、Dify 工作流、实用小技巧。</description>\n' +
    '  <language>zh-CN</language>\n' +
    '  <lastBuildDate>' + rfc + '</lastBuildDate>\n' +
    items.map((it) =>
      '  <item>\n' +
      '    <title>' + esc(it.title) + '</title>\n' +
      '    <link>' + esc(it.link) + '</link>\n' +
      '    <guid isPermaLink="true">' + esc(it.link) + '</guid>\n' +
      '    <category>' + esc(it.cat) + '</category>\n' +
      '    <description>' + esc(it.desc) + '</description>\n' +
      '    <pubDate>' + rfc + '</pubDate>\n' +
      '  </item>'
    ).join('\n') +
    '\n</channel>\n</rss>\n';
}

function buildLearnData() {
  const catalog = {
    totals: { lessons: TOTAL_LESSONS, minutes: TOTAL_MINUTES, questions: TOTAL_QUIZ, xpMax: TOTAL_XP, levelStep: 80, levels: ['初来乍到', '前端学徒', '链路行者', '全栈新星', '链路打通'] },
    pages: PAGES.map((x) => ({ title: x.title, href: x.href })),
    paths: learningPaths.map((p) => ({
      id: p.id, name: p.name, en: p.en, level: p.level, goal: p.goal, outcome: p.outcome || '', note: p.note || '',
      accent: p.accent || '#7fe2ff', rgb: p.rgb || '127,226,255',
      lessons: p.lessons.length, minutes: p.lessons.reduce((a, id) => a + (LESSON_BY_ID[id] ? LESSON_BY_ID[id].minutes : 0), 0),
      start: p.lessons.slice(0, 3) /* 方向测评 finder.js 用前三节做「起步课」 */
    })),
    glossary: glossaryTerms.map((g) => ({ id: g.id, term: g.term, en: g.en || '', cat: g.cat, def: g.def })),
    /* 全站快速搜索的精选作品索引（纯文本小字段，本机投稿在 site.js 运行时按浏览器数据实时并入） */
    works: PROJECTS.map((p, i) => ({
      id: p.id, title: p.title, en: p.en || '', category: p.category || '', summary: p.summary || '',
      tags: (p.tags || []).slice(0, 6), tech: (p.tech || []).slice(0, 6),
      href: 'work.html#' + encodeURIComponent(p.id), num: p.index || pad2(i + 1)
    })),
    /* 项目矩阵索引（projects.html：Vue / React / Next / Python / Dify / 手机 App） */
    matrix: MATRIX.projects.map((p) => ({
      id: p.id, title: p.title, en: p.en || '', cat: p.cat || '', catName: (MATRIX.categories.filter((c) => c.id === p.cat)[0] || {}).name || '项目',
      badge: p.badge || '', summary: p.summary || '', stack: (p.stack || []).slice(0, 6),
      href: 'projects.html#' + encodeURIComponent(p.id)
    })),
    tracks: tracks.map((t) => ({
      id: t.id, name: t.name, en: t.en, kicker: t.kicker, desc: t.desc, accent: t.accent, rgb: t.rgb,
      page: t.page, lessonIds: t.lessons.map((l) => l.id)
    })),
    lessons: ALL.map((l) => ({
      id: l.id, track: l.track, num: l.num, title: l.title, en: l.en, goal: l.goal, minutes: l.minutes,
      tags: l.tags || [], quiz: l.quiz.length, answers: l.quiz.map((q) => q.a), kind: l.kind, href: l.href,
      search: [l.title, l.en, l.goal, l.trackRef.name, (l.tags || []).join(' ')].join(' ').toLowerCase()
    })),
    /* 题库：每日挑战 / 随机模考 / 错题重练共用（challenge.js） */
    quizBank: ALL.flatMap((l) => l.quiz.map((q, qi) => ({
      k: l.id + ':' + qi, l: l.id, n: l.num, t: l.title, tr: l.track, q: q.q, o: q.options.slice(), a: q.a, w: q.why || ''
    })))
  };
  return '/* 自动生成：由 scripts/build.mjs 根据 content/tracks.mjs 输出，请勿手改。 */\n' +
    'window.LS_CATALOG = ' + JSON.stringify(catalog) + ';\n';
}

function buildSitemap() {
  /* 与页面一致性策略：noindex 的页面（record / work / 404）不进 sitemap，其余全部收录 */
  const pages = PAGES.filter((x) => x.index)
    .map((x) => ({ loc: x.loc, p: x.p }))
    .concat(
      tracks.map((t) => ({ loc: '/' + t.page, p: '0.8' })),
      ALL.map((l) => ({ loc: '/' + l.href, p: '0.7' }))
    );
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!-- 部署上线后，请用环境变量 SITE_URL 生成真实域名（npm run build 时传入） -->\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((x) =>
      '  <url>\n    <loc>' + SITE_URL + x.loc + '</loc>\n    <lastmod>' + TODAY + '</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>' + x.p + '</priority>\n  </url>'
    ).join('\n') + '\n</urlset>\n';
}

/* =========================================================
   项目矩阵 projects.html（Vue / React / Next / Python / Dify / 手机 App）
   ========================================================= */
function buildProjectsPage() {
  const kindLabel = (k) => MATRIX_KIND_LABEL[k] || '在线体验';
  const dlType = (href, download) => {
    const s = String(download || href || '');
    if (/\.zip($|[?#])/i.test(s)) return 'ZIP';
    if (/\.ya?ml($|[?#])/i.test(s)) return 'YML';
    if (/\.html($|[?#])/i.test(s)) return 'HTML';
    return '文件';
  };
  const fileKb = (href) => {
    try {
      const st = fs.statSync(path.join(ROOT, String(href).split(/[?#]/)[0]));
      return Math.max(1, Math.round(st.size / 1024)) + ' KB';
    } catch (e) { return ''; }
  };
  const allDl = [];

  const cards = MATRIX.projects.map((p, i) => {
    const demo = p.demo || {};
    const kind = kindLabel(demo.kind);
    const catName = (MATRIX.categories.filter((c) => c.id === p.cat)[0] || {}).name || '项目';
    const stack = (p.stack || []).slice(0, 4).map((s) => '<li>' + esc(s) + '</li>').join('');
    const demoHref = demo.url || ('projects.html#' + encodeURIComponent(p.id));
    const dls = (p.downloads || []).filter(Boolean);
    dls.forEach((d) => {
      if (!d || !d.href) return;
      const isFile = !!(d.download || /^downloads\//.test(d.href));
      if (!isFile) return;
      allDl.push({ p, d, type: dlType(d.href, d.download), kb: fileKb(d.href) });
    });
    const primaryDl = dls.find((d) => d && d.href && (d.download || /^downloads\//.test(d.href))) || null;
    const cover = p.cover || ('assets/projects/' + p.id + '.webp');
    return '<li data-pm-card="' + esc(p.id) + '" data-cat="' + esc(p.cat || '') + '">' +
      '<article class="pm-card" style="--c:' + esc(p.accent || '#7fe2ff') + ';--crgb:' + esc(p.rgb || '127,226,255') + '">' +
        '<a class="pm-cover" href="' + esc(demoHref) + '" target="_blank" rel="noopener" aria-label="' + esc((demo.label || '在线体验') + '：' + p.title + '（新窗口打开）') + '">' +
          '<img src="' + esc(cover) + '" alt="" width="720" height="960" loading="' + (i < 3 ? 'eager' : 'lazy') + '" decoding="async">' +
          '<span class="pm-cover-tag"><i aria-hidden="true"></i>' + esc(p.badge || catName) + '</span>' +
          '<span class="pm-cover-kind">' + esc(kind) + '</span>' +
        '</a>' +
        '<div class="pm-body">' +
          '<p class="pm-kicker"><span class="pm-cat">' + esc(catName) + '</span><span>' + esc(p.year || '') + '</span><span aria-hidden="true">·</span><span>' + esc(kind) + '</span></p>' +
          '<h3><a href="projects.html#' + encodeURIComponent(p.id) + '" data-pm-open="' + esc(p.id) + '">' + esc(p.title) + '</a></h3>' +
          '<p class="pm-en" lang="en">' + esc(p.en || '') + '</p>' +
          '<p class="pm-sum">' + esc(p.summary || '') + '</p>' +
          '<ul class="pm-stack" aria-label="技术栈">' + stack + '</ul>' +
          '<div class="pm-eng" data-pm-eng="' + esc(p.id) + '" role="group" aria-label="本周互动数据">' +
            '<span class="pm-eng-stat"><em>浏览</em><b data-pm-stat="views">0</b></span>' +
            '<span class="pm-eng-stat"><em>喜欢</em><b data-pm-stat="likes">0</b></span>' +
            '<span class="pm-eng-stat"><em>收藏</em><b data-pm-stat="favs">0</b></span>' +
            '<span class="pm-eng-stat"><em>下载</em><b data-pm-stat="downloads">0</b></span>' +
          '</div>' +
          '<div class="pm-react">' +
            '<button type="button" class="pm-react-btn" data-pm-like="' + esc(p.id) + '" aria-pressed="false" aria-label="喜欢 ' + esc(p.title) + '"><span aria-hidden="true">♥</span><b>喜欢</b></button>' +
            '<button type="button" class="pm-react-btn pm-react-fav" data-pm-fav="' + esc(p.id) + '" aria-pressed="false" aria-label="收藏 ' + esc(p.title) + '"><span aria-hidden="true">☆</span><b>收藏</b></button>' +
          '</div>' +
          '<div class="pm-actions">' +
            '<a class="pm-btn pm-btn-main" href="' + esc(demoHref) + '" target="_blank" rel="noopener">' + esc(demo.label || '在线体验') + '</a>' +
            '<button type="button" class="pm-btn" data-pm-open="' + esc(p.id) + '" aria-haspopup="dialog">详情与下载' + (dls.length ? '（' + dls.length + '）' : '') + '</button>' +
            (primaryDl ? '<a class="pm-btn pm-btn-dl" href="' + esc(primaryDl.href) + '"' + (primaryDl.download ? ' download="' + esc(primaryDl.download) + '"' : (/^downloads\//.test(primaryDl.href) ? ' download' : ' target="_blank" rel="noopener"')) + ' data-pm-card-dl="' + esc(p.id) + '">下载</a>' : '') +
          '</div>' +
        '</div>' +
      '</article>' +
    '</li>';
  }).join('');

  const chips = ['<button type="button" class="pm-chip" data-pm-cat="all" aria-pressed="true">全部 <em>' + MATRIX.projects.length + '</em></button>'].concat(
    MATRIX.categories.map((c) => {
      const n = MATRIX.projects.filter((p) => p.cat === c.id).length;
      return '<button type="button" class="pm-chip" data-pm-cat="' + esc(c.id) + '" aria-pressed="false">' + esc(c.name) + ' <em>' + n + '</em></button>';
    })
  ).join('');

  const dlList = allDl.map((x) => {
    const attrs = ' href="' + esc(x.d.href) + '" data-pm-dl="' + esc(x.p.id) + '" download' + (x.d.download ? '="' + esc(x.d.download) + '"' : '');
    return '<li class="pm-dl-item" style="--crgb:' + esc(x.p.rgb || '127,226,255') + '">' +
      '<span class="pm-dl-type" aria-hidden="true">' + x.type + '</span>' +
      '<span class="pm-dl-text"><b>' + esc(x.p.title) + ' · ' + esc(x.d.label || '下载') + '</b><span>' + esc(x.d.note || x.p.badge || '') + (x.kb ? ' · ' + x.kb : '') + '</span></span>' +
      '<a class="pm-dl-link"' + attrs + ' aria-label="下载 ' + esc(x.p.title + ' ' + (x.d.label || '')) + '">下载</a>' +
    '</li>';
  }).join('');

  const appCount = MATRIX.projects.filter((p) => p.cat === 'mobile').length;
  const dslCount = allDl.filter((x) => /\.ya?ml$/i.test(x.d.href)).length;
  const demoCount = MATRIX.projects.filter((p) => p.demo && p.demo.url).length;

  const main =
    '<main id="main" class="site-main pm-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol><li><a href="index.html">主页</a></li><li><span aria-current="page">项目矩阵</span></li></ol></nav>' +
      '<header class="pm-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>All Works · 全部项目与作品</p>' +
        '<h1>全部项目与作品：<br><span class="grad">在线体验、直接下载，每周热度榜前 10 名进展厅。</span></h1>' +
        '<p class="lead">这里收录了整站的全部作品：' + MATRIX.projects.length + ' 个多元项目（Vue 3 / React 18 / Next.js 15 / Astro 前端工程、Python FastAPI 与 pandas 自动化、Dify 知识库客服 / 内容审核 / 会议纪要工作流、可安装到手机的离线 App）、' + TEAM_TOTAL + ' 件团队作品，以及访客发布上传的用户作品。每个项目都能在线体验或下载源码；用户上传的作品在这里也能被其他访客直接下载。</p>' +
        '<ul class="pm-hero-pills" aria-label="项目矩阵特点">' +
          '<li>Vue 3 · React 18 · Next.js 15 · Astro</li>' +
          '<li>Python · FastAPI · pandas</li>' +
          '<li>Dify DSL 可导入控制台</li>' +
          '<li>手机 App 可安装 · 离线可用</li>' +
          '<li>用户上传作品可下载</li>' +
        '</ul>' +
        '<ul class="pm-stats" aria-label="项目矩阵统计">' +
          '<li><b>' + MATRIX.projects.length + '</b><span>个多元项目</span></li>' +
          '<li><b>' + MATRIX.categories.length + '</b><span>个技术方向</span></li>' +
          '<li><b>' + demoCount + '</b><span>个在线体验入口</span></li>' +
          '<li><b>' + allDl.length + '</b><span>个可下载文件</span></li>' +
        '</ul>' +
        '<p class="pm-hero-total">全部作品 <b id="pmAllTotal">' + (MATRIX.projects.length + TEAM_TOTAL) + '</b> 件起（含 ' + TEAM_TOTAL + ' 件团队作品与访客投稿），全部参与每周热度榜排名。</p>' +
      '</header>' +

      '<section class="pm-week" id="pmWeekly" aria-labelledby="pmWeekTitle">' +
        '<div class="pm-week-head">' +
          '<div>' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Weekly Ranking · 本周热度榜</p>' +
            '<h2 id="pmWeekTitle">本周热度榜 · 前 10 名进入沉浸展厅</h2>' +
            '<p class="sec-desc">按本周的收藏、点赞、下载量与浏览量综合评分：<b>收藏 × 4 + 点赞 × 3 + 下载量 × 5 + 浏览量 × 1</b>。每周一 00:00 重新排序并清零，前 10 名自动进入 <a class="textlink" href="gallery.html">沉浸展厅</a> 展览；全部项目、团队作品与用户投稿一起参与排名。</p>' +
            '<p class="pm-week-meta"><span id="pmWeekLabel">正在读取本周榜单周期…</span><span id="pmWeekNext"></span><a class="textlink" href="gallery-hot.html">完整榜单与往期归档 →</a></p>' +
          '</div>' +
        '</div>' +
        '<ol class="pm-rank" id="pmRankList" aria-label="本周热度榜前 10 名"><li class="pm-rank-loading">正在计算本周热度…</li></ol>' +
        '<noscript><p class="pm-note">本周热度榜需要启用 JavaScript 才能显示。</p></noscript>' +
      '</section>' +

      '<div class="pm-filter-wrap">' +
        '<div class="pm-filter" role="group" aria-label="按方向筛选项目">' + chips + '</div>' +
        '<p class="pm-filter-note" id="pmFilterNote" role="status" aria-live="polite">全部项目：' + MATRIX.projects.length + ' 个，覆盖前端框架、Python、Dify 工作流与可安装到手机的应用。</p>' +
        '<p class="sr-only" id="pmCount" role="status" aria-live="polite">共 ' + MATRIX.projects.length + ' 个项目</p>' +
        '<div class="pm-tools" id="pmTools">' +
          '<div class="pm-src" role="group" aria-label="按作品来源筛选">' +
            '<span class="pm-tools-k">来源</span>' +
            '<button type="button" class="pm-chip is-on" data-pm-src="all" aria-pressed="true">全部作品 <em id="pmSrcAllN">' + (MATRIX.projects.length + TEAM_TOTAL) + '</em></button>' +
            '<button type="button" class="pm-chip" data-pm-src="matrix" aria-pressed="false">多元项目 <em>' + MATRIX.projects.length + '</em></button>' +
            '<button type="button" class="pm-chip" data-pm-src="team" aria-pressed="false">团队作品 <em>' + TEAM_TOTAL + '</em></button>' +
            '<button type="button" class="pm-chip" data-pm-src="guest" aria-pressed="false">用户投稿 <em id="pmGuestN">0</em></button>' +
          '</div>' +
          '<div class="pm-sort-wrap"><span class="pm-tools-k">排序</span>' +
            '<select id="pmSort" class="pm-sort" aria-label="排序方式">' +
              '<option value="hot">本周热度</option>' +
              '<option value="new">最新发布</option>' +
              '<option value="downloads">下载最多</option>' +
              '<option value="views">浏览最多</option>' +
              '<option value="likes">点赞最多</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<ul class="pm-grid" id="pmGrid">' + cards + '</ul>' +

      '<section class="pm-sec pm-upload-cta" aria-labelledby="pmUploadTitle">' +
        '<div class="pm-sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Upload Your Work</p>' +
          '<h2 id="pmUploadTitle">你上传的作品，也会出现在这里供所有人下载</h2>' +
          '<p class="sec-desc">在「发布作品」页上传 HTML / CSS / JS 源代码或项目压缩包，发布后作品会同步到云端，出现在这个项目的「用户投稿」里；其他访客可以直接在线体验、点赞收藏，也可以一键下载作品文件包。每周热度前 10 名还会被请进展厅展览。</p>' +
        '</div>' +
        '<div class="pm-upload-actions">' +
          '<a class="pm-btn pm-btn-main" href="publish.html">上传我的作品 <span aria-hidden="true">↗</span></a>' +
          '<a class="pm-btn" href="my-publish.html">查看我发布的作品</a>' +
        '</div>' +
      '</section>' +

      '<section class="pm-sec" aria-labelledby="pmDlTitle">' +
        '<div class="pm-sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Downloads</p>' +
          '<h2 id="pmDlTitle">下载中心 · 源码包、Dify DSL 与手机 App</h2>' +
          '<p class="sec-desc">共 ' + allDl.length + ' 个文件：前端与 Python 源码 ZIP、' + dslCount + ' 份可导入 Dify 的 DSL 文件、' + appCount + ' 个手机 App 的单文件 HTML 与完整安装包 ZIP。全部为静态文件，下载后离线可用。</p>' +
        '</div>' +
        '<ul class="pm-dl-list">' + dlList + '</ul>' +
        '<p class="pm-note">源码包内均含 README 与运行步骤：前端执行 <code>npm install &amp;&amp; npm run dev</code>，Python 执行 <code>pip install -r requirements.txt</code> 后按说明启动；Dify DSL 在 Dify 控制台「工作室 → 导入 DSL 文件」导入，再选择自己的知识库与模型。</p>' +
      '</section>' +

      '<section class="pm-sec" aria-labelledby="pmInstallTitle">' +
        '<div class="pm-sec-head">' +
          '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Install to Phone</p>' +
          '<h2 id="pmInstallTitle">把手机 App 装到桌面，像原生应用一样打开</h2>' +
          '<p class="sec-desc">' + appCount + ' 个手机 App 都是 PWA：不需要应用商店，不用注册，数据只保存在你自己的手机浏览器里。下面三种方式任选。</p>' +
        '</div>' +
        '<ol class="pm-install-grid">' +
          '<li class="pm-install-card">' +
            '<span class="pm-step-no" aria-hidden="true">01</span>' +
            '<h3>iPhone / iPad（Safari）</h3>' +
            '<ol class="pm-install-steps">' +
              '<li>用 Safari 打开任意一个手机 App 的「手机预览」。</li>' +
              '<li>点底部工具栏的「分享」按钮。</li>' +
              '<li>在菜单里选「添加到主屏幕」，再点右上角「添加」。</li>' +
            '</ol>' +
            '<p class="pm-note">主屏幕会出现专属图标，点开即全屏运行，断网也能用。</p>' +
          '</li>' +
          '<li class="pm-install-card">' +
            '<span class="pm-step-no" aria-hidden="true">02</span>' +
            '<h3>Android（Chrome / Edge）</h3>' +
            '<ol class="pm-install-steps">' +
              '<li>用 Chrome 或 Edge 打开手机 App 页面。</li>' +
              '<li>点右上角菜单 <kbd>⋮</kbd>，选「安装应用」或「添加到主屏幕」。</li>' +
              '<li>确认安装后，桌面会多出一个独立 App 图标。</li>' +
            '</ol>' +
            '<p class="pm-note">也可以直接用手机浏览器打开，功能完全一致。</p>' +
          '</li>' +
          '<li class="pm-install-card">' +
            '<span class="pm-step-no" aria-hidden="true">03</span>' +
            '<h3>离线单文件 / 安装包 ZIP</h3>' +
            '<ol class="pm-install-steps">' +
              '<li>在项目详情或下载中心点「下载单文件 HTML」，发到手机用浏览器打开即可使用。</li>' +
              '<li>需要自己部署时，下载「完整安装包 ZIP」：解压后含 <code>index.html</code>、<code>manifest.webmanifest</code> 与图标。</li>' +
              '<li>把解压后的文件夹放到任意静态空间，即可通过链接访问与安装。</li>' +
            '</ol>' +
            '<p class="pm-note">所有 App 都不依赖服务器：记账、习惯、倒数日与专注番茄钟的数据保存在浏览器 localStorage。</p>' +
          '</li>' +
        '</ol>' +
      '</section>' +

      '<p class="pm-note">有想做的项目？可以到 <a class="textlink" href="about.html">关于页</a> 了解我们的协作方式，或把你的作品 <a class="textlink" href="publish.html">发布到展厅</a>。</p>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: '项目矩阵 · ' + SITE_NAME,
    url: SITE_URL + '/projects.html',
    inLanguage: 'zh-CN',
    description: 'LinkSeep Team 项目矩阵：Vue 3 / React 18 / Next.js 15 / Astro、Python FastAPI 与 pandas、Dify 知识库客服 / 内容审核 / 会议纪要工作流与可安装到手机的应用。',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: MATRIX.projects.length,
      itemListElement: MATRIX.projects.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.title,
        url: SITE_URL + '/projects.html#' + encodeURIComponent(p.id),
        image: SITE_URL + '/' + (p.cover || ('assets/projects/' + p.id + '.webp')),
        description: p.summary || ''
      }))
    }
  };

  return shell({
    title: '全部项目与作品 · Vue / React / Next / Python / Dify / 手机 App',
    desc: 'LinkSeep 全部项目与作品：Vue 3、React 18、Next.js 15、Astro 前端项目，Python FastAPI 与 pandas 项目，Dify 知识库客服 / 内容审核 / 会议纪要工作流，可安装到手机离线使用的 App，以及团队作品与用户投稿作品；按每周收藏、点赞、下载量与浏览量排出本周热度榜，前 10 名进入展厅，所有作品可在线体验与下载。',
    active: 'projects',
    bodyClass: 'page-projects',
    main,
    scripts: ['projects.js', 'projects-more.js', 'community.js', 'project-files.js', 'interact.js', 'social.js', 'cloud-config.js', 'project-cloud.js', 'ranking.js', 'projects-page.js'],
    canonical: 'projects.html',
    css: ['projects.css'],
    jsonld: ld
  });
}

/* ---------- 输出 ---------- */
function buildToolsPage() {
  const toolsNav = [
    ['json', '{ }', 'JSON 格式化'],
    ['palette', '◐', '配色生成器'],
    ['regex', '.*', '正则测试器'],
    ['focus', '◷', '番茄专注钟'],
    ['css', '◨', 'CSS 生成器'],
    ['md', 'M↓', 'Markdown 预览']
  ].map(([id, glyph, name], i) =>
    '<button type="button" class="tl-tab' + (i === 0 ? ' is-on' : '') + '" data-tl-tab="' + id + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' +
      '<span class="tl-tab-glyph" aria-hidden="true">' + glyph + '</span><span>' + name + '</span>' +
    '</button>'
  ).join('');

  const main =
    '<main id="main" class="site-main tl-main" tabindex="-1">' +
      '<nav class="crumb" aria-label="面包屑"><ol><li><a href="index.html">主页</a></li><li aria-current="page">在线工具箱</li></ol></nav>' +
      '<header class="tl-hero">' +
        '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>Toolbox · Local First</p>' +
        '<h1>在线工具箱</h1>' +
        '<p class="lead">六个开发者和创作者每天都会用到的小工具：JSON 校验、配色对比度、正则测试、番茄专注、CSS 生成和 Markdown 预览。全部在当前浏览器本地运行，免注册、免安装、不向外发送任何数据，草稿自动保存在本机。</p>' +
        '<ul class="tl-hero-pills" aria-label="工具特点">' +
          '<li>纯本地运行 · 隐私不出浏览器</li><li>刷新不丢草稿</li><li>支持 #hash 直达某个工具</li>' +
        '</ul>' +
      '</header>' +
      '<div id="tlApp" class="tl-app">' +
        '<div class="tl-tabs" id="tlTabs" role="group" aria-label="切换在线工具">' + toolsNav + '</div>' +

        '<section class="tl-panel" id="tlPanel-json" data-tl-panel="json" aria-labelledby="tlTitle-json">' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-json">JSON 格式化与校验</h2><p>粘贴接口返回或配置文件内容，实时校验语法；出错时给出第几行第几列提示。</p></div></div>' +
          '<div class="tl-two-col">' +
            '<div class="tl-field-block"><label class="tl-label" for="tlJsonIn">输入 JSON</label><textarea id="tlJsonIn" rows="12" spellcheck="false" placeholder="在此粘贴 JSON…"></textarea></div>' +
            '<div class="tl-field-block"><label class="tl-label" for="tlJsonOut">处理结果</label><textarea id="tlJsonOut" rows="12" spellcheck="false" readonly placeholder="点击「格式化」或「压缩」生成结果…"></textarea></div>' +
          '</div>' +
          '<p class="tl-status" id="tlJsonStatus" role="status" aria-live="polite"></p>' +
          '<div class="tl-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="tlJsonFormat">格式化（2 空格缩进）</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlJsonMin">压缩成单行</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlJsonCopy">复制结果</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlJsonDownload">下载 .json</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlJsonSample">填入示例</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlJsonClear">清空</button>' +
          '</div>' +
        '</section>' +

        '<section class="tl-panel" id="tlPanel-palette" data-tl-panel="palette" aria-labelledby="tlTitle-palette" hidden>' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-palette">配色方案与对比度生成器</h2><p>选好基准色与和谐规则生成 5 色色板；点击色块复制 HEX，锁定喜欢的颜色后再换其它色，按空格键也可快速换一组。</p></div></div>' +
          '<div class="tl-pal-controls">' +
            '<div class="tl-field-inline"><label class="tl-label" for="tlPalMode">配色规则</label><select id="tlPalMode"><option value="analogous">邻近色（柔和协调）</option><option value="complementary">互补色（强对比焦点）</option><option value="triadic">三角色（活泼均衡）</option><option value="mono">单色系（明暗层次）</option></select></div>' +
            '<div class="tl-field-inline"><label class="tl-label" for="tlPalBase">基准色</label><input type="color" id="tlPalBase" value="#4fd8ff"> <code id="tlPalBaseHex">#4FD8FF</code></div>' +
          '</div>' +
          '<ul class="tl-swatches" id="tlSwatches" aria-label="五色色板"></ul>' +
          '<p class="tl-status" id="tlPalStatus" role="status" aria-live="polite">每个色块已自动计算白色与深色文字在其上的 WCAG 对比度。</p>' +
          '<div class="tl-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="tlPalRandom">随机换一组（保留锁定色）</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlPalCss">复制为 CSS 变量</button>' +
          '</div>' +
        '</section>' +

        '<section class="tl-panel" id="tlPanel-regex" data-tl-panel="regex" aria-labelledby="tlTitle-regex" hidden>' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-regex">正则表达式实时测试</h2><p>输入正则和测试文本立即查看匹配高亮、匹配位置与捕获分组，内置常用验证模板一键试用。</p></div></div>' +
          '<div class="tl-re-presets" role="group" aria-label="常用正则模板">' +
            '<span class="tl-inline-k">常用模板：</span>' +
            '<button type="button" class="tl-chip-btn" data-tl-re-preset="phone">手机号码</button>' +
            '<button type="button" class="tl-chip-btn" data-tl-re-preset="email">邮箱地址</button>' +
            '<button type="button" class="tl-chip-btn" data-tl-re-preset="date">日期 YYYY-MM-DD</button>' +
          '</div>' +
          '<div class="tl-re-bar">' +
            '<div class="tl-field-block"><label class="tl-label" for="tlRePat">正则表达式（不含首尾斜杠）</label><input id="tlRePat" type="text" value="\\d+" spellcheck="false" autocomplete="off"></div>' +
            '<div class="tl-re-flags" role="group" aria-label="正则标志">' +
              '<label><input type="checkbox" id="tlReG" checked> 全局 (g)</label>' +
              '<label><input type="checkbox" id="tlReI"> 忽略大小写 (i)</label>' +
              '<label><input type="checkbox" id="tlReM"> 多行 (m)</label>' +
            '</div>' +
          '</div>' +
          '<label class="tl-label" for="tlReText">测试文本</label><textarea id="tlReText" rows="3" spellcheck="false"></textarea>' +
          '<p class="tl-status" id="tlReStatus" role="status" aria-live="polite"></p>' +
          '<div class="tl-field-block"><span class="tl-label" id="tlReHlLabel">高亮预览</span><div class="tl-re-highlight" id="tlReHighlight" role="region" aria-labelledby="tlReHlLabel"></div></div>' +
          '<ul class="tl-re-list" id="tlReMatches" aria-label="匹配结果明细"></ul>' +
          '<div class="tl-actions"><button type="button" class="btn btn-ghost btn-sm" id="tlReCopy">复制正则表达式</button></div>' +
        '</section>' +

        '<section class="tl-panel" id="tlPanel-focus" data-tl-panel="focus" aria-labelledby="tlTitle-focus" hidden>' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-focus">番茄专注钟 · 雨声白噪</h2><p>25 分钟专注 + 5 分钟休息的经典节奏，背景可播放本地合成的柔和雨声白噪；完成一次专注会计入「我的」成就与活动记录。</p></div></div>' +
          '<div class="tl-focus-grid">' +
            '<div class="tl-focus-clockbox">' +
              '<p class="tl-focus-mode" id="tlFocusModeLabel">准备开始专注</p>' +
              '<p class="tl-clock" id="tlFocusClock" role="timer" aria-label="剩余时间">25:00</p>' +
              '<div class="tl-actions tl-actions-center">' +
                '<button type="button" class="btn btn-primary" id="tlFocusToggle">开始专注</button>' +
                '<button type="button" class="btn btn-ghost" id="tlFocusReset">重置</button>' +
                '<button type="button" class="btn btn-ghost" id="tlFocusNoise" aria-pressed="false">播放雨声白噪</button>' +
              '</div>' +
            '</div>' +
            '<div class="tl-focus-side">' +
              '<p class="tl-label">快速时长</p>' +
              '<div class="tl-focus-presets" role="group" aria-label="专注时长预设">' +
                '<button type="button" class="tl-chip-btn is-on" data-tl-focus-min="25" aria-pressed="true">25 分钟专注</button>' +
                '<button type="button" class="tl-chip-btn" data-tl-focus-min="5" aria-pressed="false">5 分钟短休息</button>' +
                '<button type="button" class="tl-chip-btn" data-tl-focus-min="15" aria-pressed="false">15 分钟小憩</button>' +
              '</div>' +
              '<div class="tl-field-inline"><label class="tl-label" for="tlFocusCustom">自定义分钟（1–120）</label><input type="number" id="tlFocusCustom" min="1" max="120" value="25"> <button type="button" class="btn btn-ghost btn-sm" id="tlFocusApplyCustom">应用时长</button></div>' +
              '<p class="tl-focus-stats" id="tlFocusStats">累计已完成专注 0 次 · 今日 0 次</p>' +
              '<p class="tl-status" id="tlFocusMsg" role="status" aria-live="polite">提示：开始计时后可切到其他标签页，计时仍按真实时间准确进行。</p>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="tl-panel" id="tlPanel-css" data-tl-panel="css" aria-labelledby="tlTitle-css" hidden>' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-css">CSS 渐变与阴影生成器</h2><p>拖动滑杆和取色器调整视觉效果，实时预览并一键复制可直接粘贴到项目里的 CSS 代码。</p></div></div>' +
          '<div class="tl-css-grid">' +
            '<div class="tl-css-controls">' +
              '<div class="tl-field-inline"><label class="tl-label" for="tlCssType">效果类型</label><select id="tlCssType"><option value="linear">线性渐变 linear-gradient</option><option value="radial">径向渐变 radial-gradient</option><option value="shadow">卡片投影 box-shadow</option></select></div>' +
              '<div class="tl-field-block"><label class="tl-label" for="tlCssAngle">渐变角度</label><input type="range" id="tlCssAngle" min="0" max="360" value="135"></div>' +
              '<div class="tl-field-block"><label class="tl-label" for="tlCssBlur">阴影模糊半径</label><input type="range" id="tlCssBlur" min="0" max="100" value="32"></div>' +
              '<div class="tl-field-block"><label class="tl-label" for="tlCssY">阴影垂直偏移</label><input type="range" id="tlCssY" min="-20" max="40" value="12"></div>' +
              '<div class="tl-field-inline"><label class="tl-label" for="tlCssColorA">颜色 A</label><input type="color" id="tlCssColorA" value="#4fd8ff"> <label class="sr-only" for="tlCssColorB">颜色 B</label><input type="color" id="tlCssColorB" value="#9a7bff"></div>' +
            '</div>' +
            '<div class="tl-css-previewbox">' +
              '<p class="tl-css-range-label" id="tlCssRangeVal">渐变角度 135°</p>' +
              '<div class="tl-css-stage"><div class="tl-css-card" id="tlCssPreview" aria-hidden="true"></div></div>' +
              '<label class="sr-only" for="tlCssCode">生成的 CSS 代码</label><textarea id="tlCssCode" rows="3" readonly spellcheck="false"></textarea>' +
            '</div>' +
          '</div>' +
          '<div class="tl-actions"><button type="button" class="btn btn-primary btn-sm" id="tlCssCopy">复制 CSS 代码</button><button type="button" class="btn btn-ghost btn-sm" id="tlCssRandom">随机配色灵感</button></div>' +
        '</section>' +

        '<section class="tl-panel" id="tlPanel-md" data-tl-panel="md" aria-labelledby="tlTitle-md" hidden>' +
          '<div class="tl-panel-head"><div><h2 id="tlTitle-md">Markdown 速记与安全预览</h2><p>支持标题、列表、引用、加粗斜体、行内代码、代码块、分割线和链接；所有 HTML 标签会先转义，杜绝 XSS 脚本注入。</p></div></div>' +
          '<div class="tl-two-col">' +
            '<div class="tl-field-block"><label class="tl-label" for="tlMdIn">Markdown 原文</label><textarea id="tlMdIn" rows="14" spellcheck="false"></textarea></div>' +
            '<div class="tl-field-block"><span class="tl-label" id="tlMdPrevLabel">实时预览</span><div class="tl-md-preview" id="tlMdPreview" role="region" aria-labelledby="tlMdPrevLabel"></div></div>' +
          '</div>' +
          '<div class="tl-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="tlMdCopyHtml">复制渲染后的 HTML</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlMdDownload">下载 .md 文件</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="tlMdSample">恢复示例文档</button>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<section class="home-cta tl-cta" aria-labelledby="tlCtaTitle">' +
        '<div><h2 id="tlCtaTitle">想把小工具变成自己的作品？</h2><p class="sec-desc">可以去速查模板找灵感，也可以直接上传你的 HTML 文件到展厅运行。</p></div>' +
        '<div class="btn-row"><a class="btn btn-primary" href="publish.html">上传我的作品 <span aria-hidden="true">→</span></a><a class="btn btn-ghost" href="templates.html">去速查模板看看</a></div>' +
      '</section>' +
    '</main>';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME + ' · 在线工具箱',
    url: SITE_URL + '/tools.html',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web Browser',
    inLanguage: 'zh-CN',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
    description: 'JSON 格式化校验、配色方案与对比度、正则表达式测试、番茄专注钟、CSS 渐变阴影生成、Markdown 预览六合一免费在线工具箱。'
  };

  return shell({
    title: '在线工具箱',
    desc: '免费免注册的纯本地在线工具箱：JSON 格式化校验、配色与对比度生成、正则测试、番茄专注钟、CSS 渐变阴影生成与 Markdown 实时预览。',
    active: '',
    bodyClass: 'page-tools',
    main,
    scripts: ['tools.js'],
    canonical: 'tools.html',
    jsonld: ld
  });
}

write('index.html', buildHome());
write('learn.html', buildLearnHub());
write('me.html', buildMePage());
write('work.html', buildWorkPage());
write('paths.html', buildPathsPage());
write('glossary.html', buildGlossaryPage());
write('record.html', buildRecordPage());
write('challenge.html', buildChallengePage());
write('finder.html', buildFinderPage());
write('playground.html', buildPlaygroundPage());
write('quest.html', buildQuestPage());
write('templates.html', buildTemplatesPage());
write('admin.html', buildAdminPage());
write('my-publish.html', buildMyPublishPage());
write('gallery-hot.html', buildGalleryHotPage());
write('gallery-more.html', buildGalleryMorePage());
write('projects.html', buildProjectsPage());
write('tools.html', buildToolsPage());
write('404.html', build404Page());
tracks.forEach((t) => write(t.page, buildTrackPage(t)));
ALL.forEach((l) => write(l.href, buildLesson(l)));
write('learn-data.js', buildLearnData());
write('sitemap.xml', buildSitemap());
write('robots.txt', '# LinkSeep Team · 链路渗透工作室（多页静态站点）\n' +
  '# 由 scripts/build.mjs 生成，域名随 SITE_URL 环境变量变化\n' +
  'User-agent: *\nAllow: /\nDisallow: /assets/_originals/\n\nSitemap: ' + SITE_URL + '/sitemap.xml\n');
write('feed.xml', buildFeed());

console.log('[build] pages:', 19 + tracks.length + ALL.length, '(+3 hand-written) | lessons:', TOTAL_LESSONS, '| minutes:', TOTAL_MINUTES, '| quiz:', TOTAL_QUIZ, '| glossary:', glossaryTerms.length, '| paths:', learningPaths.length, '| matrix:', MATRIX.projects.length);
console.log('[build] done');
