/* =========================================================
   LinkSeep · 项目矩阵数据（projects-more.js）
   ---------------------------------------------------------
   展示团队在「精选作品」之外的多元项目能力：
     frontend —— Vue 3 / React 18 / Next.js 15 等主流前端框架
     python   —— FastAPI 后端接口、pandas 数据自动化
     dify     —— Dify 知识库客服、内容合规审核工作流
     mobile   —— 可安装到手机、可下载离线使用的轻量 App（PWA）
   · 页面：projects.html（由 projects-page.js 渲染 + 弹层详情）
   · 在线 Demo 都在 demos/ 或 apps/ 下，独立页面、可直接打开
   · 下载文件在 downloads/ 下（源码 ZIP / Dify DSL / 单文件 App）
   ========================================================= */
window.LS_PROJECT_MATRIX = {
  updated: '2026-12-31',
  categories: [
    { id: 'frontend', name: '前端框架', en: 'Frontend Frameworks', desc: 'Vue 3 · React 18 · Next.js 15' },
    { id: 'python', name: 'Python', en: 'Python & Data', desc: 'FastAPI · pandas · 自动化' },
    { id: 'dify', name: 'Dify 工作流', en: 'Dify Workflows', desc: 'RAG 客服 · 内容审核' },
    { id: 'mobile', name: '移动应用', en: 'Mobile Apps', desc: 'PWA · 可安装 · 离线可用' }
  ],
  projects: [
    /* ================= 前端框架 ================= */
    {
      id: 'vue-flowboard',
      title: 'FlowBoard 任务看板',
      en: 'Vue 3 Kanban Board',
      cat: 'frontend',
      badge: 'Vue 3',
      year: '2026',
      role: '前端架构 · 交互设计',
      duration: '2 周',
      accent: '#42b883',
      rgb: '66,184,131',
      cover: 'assets/projects/vue-flowboard.webp',
      summary: '面向 5–20 人小团队的轻量看板：四列任务流、拖拽移动、优先级与负责人筛选、实时统计，纯前端即可完整运行。',
      background: '小团队用聊天工具对进度，任务很容易散落在记录里。我们用 Vue 3 组合式 API + Vite 做一个打开就能用的看板：不依赖后端也能完整使用，之后把 store 换成接口即可多人协作。',
      features: [
        '四列看板：待办 / 进行中 / 评审 / 完成，支持拖拽与按钮移动',
        '任务卡：标题、负责人、优先级、截止日与标签，一眼看清重点',
        '筛选与搜索：按负责人、优先级与关键词即时过滤',
        '统计条：总任务、完成率与各列数量随操作实时更新',
        '本地持久化：数据保存在浏览器 localStorage，刷新不丢，可一键重置'
      ],
      stack: ['Vue 3', 'Vite', '组合式 API', 'JavaScript', 'CSS Grid'],
      steps: [
        { name: '组件拆分', desc: '把页面拆成 BoardColumn、TaskCard 与 FilterBar 三个组件，用 provide / inject 共享看板状态。' },
        { name: '响应式状态', desc: '用 reactive + computed 管理任务列表与筛选条件，统计数字自动派生，不需要手动同步。' },
        { name: '交互细节', desc: '加入 HTML5 拖拽、优先级配色与空列占位，并监听 localStorage 完成自动保存。' }
      ],
      results: [
        { value: '3', label: '天完成 MVP' },
        { value: '0', label: '运行时依赖' },
        { value: '100%', label: '离线可用' }
      ],
      outcome: '这是团队内部任务看板的开源底座，换成真实接口即可直接给客户部署使用。',
      demo: {
        label: '在线体验 FlowBoard',
        desc: '真实 Vue 3 应用 · 数据保存在当前浏览器',
        url: 'demos/vue-flowboard.html',
        kind: 'live'
      },
      downloads: [
        { label: '下载 Vue 3 源码包', href: 'downloads/vue-flowboard-src.zip', note: 'Vite 工程 · 含 README 与运行步骤' }
      ]
    },
    {
      id: 'react-pulse',
      title: 'PulseBoard 运营看板',
      en: 'React Analytics Dashboard',
      cat: 'frontend',
      badge: 'React 18',
      year: '2026',
      role: '数据可视化 · 前端开发',
      duration: '2 周',
      accent: '#38bdf8',
      rgb: '56,189,248',
      cover: 'assets/projects/react-pulse.webp',
      summary: '用 React 18 + Hooks 搭建的运营数据看板：KPI 卡片、趋势折线、渠道柱状与实时告警，纯 SVG 图表、零图表库依赖。',
      background: '运营同学每天要从三个后台截图拼日报。PulseBoard 把核心指标放进一块看板：打开就看懂今天发生了什么，还能模拟实时订单流入。',
      features: [
        'KPI 指标卡：GMV、订单、转化率、客单价，自动计算环比升降',
        '折线趋势图与渠道柱状图：纯 SVG 手绘，无第三方图表库',
        '时间维度切换：7 天 / 30 天 / 季度，指标与图表即时重算',
        '实时模式：每 2 秒模拟一笔新订单，趋势与告警同步刷新',
        '深浅主题与响应式布局，窄屏自动切换单列'
      ],
      stack: ['React 18', 'Hooks', 'Vite', 'JavaScript', 'SVG 图表'],
      steps: [
        { name: '状态设计', desc: '用 useState 管理时间范围、实时开关与订单流，useMemo 缓存派生指标与图表坐标。' },
        { name: '手绘图表', desc: '把数据映射为 SVG 路径，折线图带渐变填充与悬浮提示，柱状图用 CSS 变量统一主题色。' },
        { name: '实时模拟', desc: '用 useEffect 定时器模拟订单流入，数据只保留最近 90 个点，避免长时间运行卡顿。' }
      ],
      results: [
        { value: '4', label: '个核心 KPI' },
        { value: '0', label: '个图表依赖' },
        { value: '2s', label: '实时刷新间隔' }
      ],
      outcome: '模板已抽离成公司内部运营看板的起始工程，接入任意 JSON 接口即可上线。',
      demo: {
        label: '在线体验 PulseBoard',
        desc: '真实 React 18 应用 · 支持时间维度与实时模式',
        url: 'demos/react-pulse.html',
        kind: 'live'
      },
      downloads: [
        { label: '下载 React 源码包', href: 'downloads/react-pulse-src.zip', note: 'Vite 工程 · 含 README 与运行步骤' }
      ]
    },
    {
      id: 'next-aurora',
      title: 'Aurora 产品官网模板',
      en: 'Next.js Marketing Site',
      cat: 'frontend',
      badge: 'Next.js 15',
      year: '2026',
      role: '官网模板 · SEO 架构',
      duration: '2 周',
      accent: '#a78bfa',
      rgb: '167,139,250',
      cover: 'assets/projects/next-aurora.webp',
      summary: '基于 Next.js 15 App Router 的 SaaS 产品官网模板：静态导出、完整 SEO 元数据、深浅主题、定价与 MDX 博客，开箱即可部署。',
      background: '很多客户的产品官网上线前都在重复造轮子：落地页模块、SEO、博客、sitemap 每次都要重做。Aurora 把这些沉淀成可复用模板，换文案与配色就能交付。',
      features: [
        'App Router + 静态导出：首屏直出，可直接部署到任意静态托管',
        '模块化落地页：Hero、特性网格、定价表、客户评价与 FAQ',
        'MDX 博客与文档示例，自动生成文章列表与元数据',
        '内置 sitemap.xml、robots.txt 与 JSON-LD 结构化数据',
        '深浅主题切换与完整移动端断点，默认性能与可访问性基线'
      ],
      stack: ['Next.js 15', 'React 19', 'Tailwind CSS', 'TypeScript', 'MDX'],
      steps: [
        { name: '页面骨架', desc: '用 App Router 组织首页、定价、博客与文档路由，公共区块拆成可配置的 section 组件。' },
        { name: '内容与 SEO', desc: '在 layout 中统一 metadata 与 Open Graph，博客用 MDX 编写并自动生成 sitemap。' },
        { name: '主题与导出', desc: '用 CSS 变量实现深浅主题与品牌换色，next export 输出纯静态文件便于托管。' }
      ],
      results: [
        { value: '6', label: '类落地页模块' },
        { value: '100', label: 'Lighthouse SEO' },
        { value: '0', label: '服务端运行成本' }
      ],
      outcome: '既是可交付的官网模板，也是团队做 SEO 与产品落地页时的标准起点。',
      demo: {
        label: '查看静态导出版预览',
        desc: '与 Next.js 模板同款版式的静态预览页面',
        url: 'demos/next-aurora.html',
        kind: 'preview'
      },
      downloads: [
        { label: '下载 Next.js 源码包', href: 'downloads/next-aurora-src.zip', note: 'App Router 工程 · 含页面、组件与配置' }
      ]
    },

    /* ================= Python ================= */
    {
      id: 'py-fastapi-oms',
      title: 'StockFlow 进销存 API',
      en: 'FastAPI Inventory API',
      cat: 'python',
      badge: 'Python · FastAPI',
      year: '2026',
      role: '后端架构 · 接口与数据建模',
      duration: '3 周',
      accent: '#23a094',
      rgb: '35,160,148',
      cover: 'assets/projects/py-fastapi-oms.webp',
      summary: '面向中小商家的进销存后端：商品、库存、订单与库存流水，JWT 鉴权、事务化扣减不超卖，自动生成 Swagger 文档。',
      background: '客户用表格管库存，经常出现「账面有货、实际缺货」。我们用一个结构清晰的 Python 后端把商品、库存和订单串起来：每次库存变动都有流水，订单扣减放在事务里。',
      features: [
        '商品与分类：SPU / SKU、条码、成本价与安全库存预警',
        '库存流水：入库、出库、盘点全部可追溯，支持按商品筛选',
        '订单事务：创建订单时校验并扣减库存，数据库事务保证不超卖',
        'JWT 登录与角色权限：管理员、仓管、只读三种角色',
        '自动生成 Swagger / OpenAPI 文档，附 12 条 pytest 测试用例'
      ],
      stack: ['Python 3.12', 'FastAPI', 'SQLAlchemy 2', 'SQLite / PostgreSQL', 'JWT', 'pytest'],
      steps: [
        { name: '数据建模', desc: '设计 products、inventory_logs、orders、order_items 四张表，用 SQLAlchemy 2.0 声明式映射。' },
        { name: '接口与鉴权', desc: '用 Pydantic 校验入参，Depends 注入数据库与当前用户，OAuth2 密码流签发 JWT。' },
        { name: '事务与测试', desc: '订单创建在单个事务里完成校验与扣减，pytest 覆盖库存不足、重复提交等边界场景。' }
      ],
      results: [
        { value: '6', label: '组 REST 接口' },
        { value: '12', label: '条自动化测试' },
        { value: '100%', label: 'OpenAPI 覆盖' }
      ],
      outcome: '已在两家小型批发客户处试运行，订单与库存对账从每天 1 小时缩短到 5 分钟。',
      demo: {
        label: '打开接口调试台',
        desc: '浏览器交互演示 · 模拟请求真实返回结构',
        url: 'demos/python-api.html',
        kind: 'mock'
      },
      downloads: [
        { label: '下载 FastAPI 源码包', href: 'downloads/py-fastapi-oms.zip', note: '含 main.py、models、鉴权、测试与 requirements.txt' }
      ]
    },
    {
      id: 'py-sales-report',
      title: '销售周报自动化',
      en: 'Pandas Report Automation',
      cat: 'python',
      badge: 'Python · pandas',
      year: '2026',
      role: '数据清洗 · 自动化报表',
      duration: '1 周',
      accent: '#e2a03f',
      rgb: '226,160,63',
      cover: 'assets/projects/py-sales-report.webp',
      summary: '把 30 分钟的手工周报压缩成一条命令：合并多张销售表、清洗异常订单、计算同比环比，自动输出带图表的 Excel 周报与 PNG 图。',
      background: '每周一早上运营都要把 4 个门店的表格复制到一张总表里，再手动做透视和图。我们把这套流程写成 Python 脚本：丢进原始文件，产出可以直接发群的周报。',
      features: [
        '多文件合并：按月份 / 门店批量读取 CSV / Excel 并统一列名与类型',
        '数据清洗：去重、缺失补全、识别退款单与异常大额订单',
        '经营指标：GMV、订单量、客单价、同比 / 环比自动计算',
        '自动排版：生成 3 个 Sheet 的 Excel 周报并嵌入 4 张图表',
        '一条命令运行，也可挂到 cron / Windows 计划任务定时生成'
      ],
      stack: ['Python 3.12', 'pandas', 'openpyxl', 'Matplotlib', 'Click CLI'],
      steps: [
        { name: '读取与合并', desc: '遍历输入目录，用 pandas 读取多种格式并统一成同一套字段，保留来源门店。' },
        { name: '清洗与聚合', desc: '去掉重复单号、标记退款与异常值，按日 / 门店 / 品类聚合出周度指标。' },
        { name: '生成与分发', desc: '用 openpyxl 写入三张报表并嵌入 Matplotlib 图表，输出 Excel 与 PNG 摘要。' }
      ],
      results: [
        { value: '30→1', label: '分钟缩短到 1 分钟' },
        { value: '4', label: '张自动图表' },
        { value: '3', label: '个报表 Sheet' }
      ],
      outcome: '运营同学现在周一只需运行一条命令，周报就会自动生成并带好图。',
      demo: {
        label: '打开交互版报表演示',
        desc: '浏览器复刻版 · 实时编辑数据看指标与图表变化',
        url: 'demos/python-report.html',
        kind: 'mock'
      },
      downloads: [
        { label: '下载 Python 源码包', href: 'downloads/py-sales-report.zip', note: '含脚本、示例数据、requirements.txt 与使用说明' }
      ]
    },

    /* ================= Dify 工作流 ================= */
    {
      id: 'dify-support',
      title: '知识库客服助手',
      en: 'Dify RAG Support Bot',
      cat: 'dify',
      badge: 'Dify Chatflow',
      year: '2026',
      role: '工作流设计 · 知识库调优',
      duration: '2 周',
      accent: '#4f7cff',
      rgb: '79,124,255',
      cover: 'assets/projects/dify-support.webp',
      summary: '基于 Dify 知识库的客服问答工作流：上传产品文档即可回答，答案带引用来源，置信度不足自动转人工并附会话摘要。',
      background: '客户的常见问题有 70% 都写在产品手册里，但客服仍需翻文档回复。我们用 Dify Chatflow + 知识库搭建问答助手：能答的带出处回答，不确定的稳稳转给人工。',
      features: [
        '知识库导入与分段：PDF / Word / FAQ 按标题层级切分，保留来源标题',
        '混合检索 + 重排序：向量与关键词双路召回，Top-K 片段注入上下文',
        '回答带引用：每条回答标注来源文档与段落，未命中时明确说「不知道」',
        '置信度分支：低置信度自动创建人工工单，并附对话摘要与已问问题',
        '可发布为网页挂件或 API，接入官网、公众号或企微客服'
      ],
      stack: ['Dify Chatflow', '知识库 RAG', '混合检索', '条件分支', '会话变量', 'HTTP 工具'],
      steps: [
        { name: '知识库准备', desc: '整理产品手册与历史工单，按 500–800 字分段并保留标题，清洗掉过期版本。' },
        { name: '工作流编排', desc: '开始 → 知识检索 → LLM 回答（带引用提示词）→ 条件分支（置信度 / 是否命中）→ 回复或转人工。' },
        { name: '评测与迭代', desc: '用 40 条真实问题做回归评测，调整 Top-K、提示词与拒答阈值，记录命中率与转人工率。' }
      ],
      results: [
        { value: '78%', label: '常见问题自动解决' },
        { value: '100%', label: '回答附带引用' },
        { value: '8', label: '个工作流节点' }
      ],
      outcome: '上线两周后，客服重复问题的平均处理时间从 4 分钟降到 30 秒，人工只接手真正复杂的问题。',
      demo: {
        label: '体验模拟对话',
        desc: '工作流模拟演示 · 展示检索来源与分支走向',
        url: 'demos/dify-support.html',
        kind: 'mock'
      },
      downloads: [
        { label: '下载 Dify 工作流 DSL', href: 'downloads/dify-kb-support.yml', note: '在 Dify 控制台「导入 DSL 文件」即可复用' }
      ]
    },
    {
      id: 'dify-review',
      title: '内容合规审核工作流',
      en: 'Dify Content Review',
      cat: 'dify',
      badge: 'Dify Workflow',
      year: '2026',
      role: '工作流编排 · 风控规则设计',
      duration: '2 周',
      accent: '#d96bff',
      rgb: '217,107,255',
      cover: 'assets/projects/dify-review.webp',
      summary: '把用户投稿、评论与商品文案送进审核流水线：分类节点先分流，敏感词与 LLM 双审，输出风险等级 JSON 并自动路由到通过、修改、复核或拒绝。',
      background: 'UGC 平台的内容审核既要快又要稳：只靠关键词容易误杀，只靠大模型又慢。我们用 Dify Workflow 把规则与模型组合起来，标准化输出，方便业务系统直接消费。',
      features: [
        '入口分类：区分广告引流、辱骂攻击、涉黄涉政、灌水与正常内容',
        '双审机制：敏感词库命中即拦截，LLM 审核给出风险理由与改写建议',
        '结构化输出：统一返回 risk（0–100）、label、reason、suggest、action',
        '分级路由：低风险自动通过，中风险退回修改，高风险转人工复核或拒绝',
        '结果回写：通过 HTTP 工具同步到业务系统，并记录完整审计日志'
      ],
      stack: ['Dify Workflow', '分类节点', '代码节点', '条件分支', 'HTTP 请求', '变量聚合'],
      steps: [
        { name: '流程编排', desc: '开始 → 参数提取 → 内容分类 → 敏感词过滤（代码节点）→ LLM 审核 → 分支路由 → 汇总输出。' },
        { name: '提示词设计', desc: '给模型固定评分维度与输出 JSON Schema，要求只输出合法 JSON，避免解析失败。' },
        { name: '联调与阈值', desc: '用 200 条标注样本校准风险阈值，高风险优先保证召回，误杀交给人工复核兜底。' }
      ],
      results: [
        { value: '200', label: '条样本校准' },
        { value: '4', label: '级风险路由' },
        { value: '<3s', label: '单条审核耗时' }
      ],
      outcome: '审核规则集中在一个可视化工作流里，运营改提示词和阈值不用发版。',
      demo: {
        label: '体验文本审核',
        desc: '输入一段文本，查看风险评分、命中原因与路由结果',
        url: 'demos/dify-review.html',
        kind: 'mock'
      },
      downloads: [
        { label: '下载 Dify 工作流 DSL', href: 'downloads/dify-content-review.yml', note: '含 9 个节点与审核提示词模板' }
      ]
    },

    /* ================= 移动应用 ================= */
    {
      id: 'app-ledger',
      title: '随手记账',
      en: 'Pocket Ledger',
      cat: 'mobile',
      badge: '手机 App · PWA',
      year: '2026',
      role: '产品设计 · 移动端开发',
      duration: '1 周',
      accent: '#ff8a5b',
      rgb: '255,138,91',
      cover: 'assets/projects/app-ledger.webp',
      summary: '3 秒记一笔的轻量记账 App：收入 / 支出分类、月度预算、分类占比与 CSV 导出，离线可用，添加到主屏幕即可像原生应用一样打开。',
      background: '很多记账 App 功能太重、还要注册登录。随手记账只做三件事：快速记一笔、看清这个月花了多少、知道钱花在哪儿。数据只存在你自己的手机里。',
      features: [
        '快速记账：金额、分类、备注，大按钮数字键盘，3 秒完成一笔',
        '本月概览：收入、支出、结余与预算剩余进度条',
        '分类统计：按分类汇总金额与占比，可视化条形分布',
        '明细管理：按月份查看、删除记录，支持导出 CSV 备份',
        '可安装到桌面：支持添加到主屏幕，断网也能正常使用'
      ],
      stack: ['PWA', 'localStorage', 'Canvas / CSS 图表', '响应式', '离线可用'],
      steps: [
        { name: '移动优先布局', desc: '按 375–430px 手机视口设计，底部固定记账栏与大号触控区域，单手可操作。' },
        { name: '本地数据模型', desc: '用 localStorage 保存流水、分类与预算，所有统计实时从流水派生，不写死任何数据。' },
        { name: '可安装与离线', desc: '补充 manifest 与主题色，配合全站 Service Worker 预缓存，安装后可离线打开。' }
      ],
      results: [
        { value: '3s', label: '记一笔' },
        { value: '0', label: '注册步骤' },
        { value: '100%', label: '数据保存在本机' }
      ],
      outcome: '已在自己的手机上连续使用三个月，数据不上传，随时可导出备份。',
      demo: {
        label: '手机预览',
        desc: '真实 App 页面 · 可直接试用',
        url: 'apps/ledger/index.html',
        kind: 'live',
        phone: true
      },
      downloads: [
        { label: '打开手机版 / 安装到桌面', href: 'apps/ledger/index.html', note: '手机浏览器打开后，点菜单里的「添加到主屏幕」', primary: true },
        { label: '下载单文件 HTML', href: 'apps/ledger/index.html', note: '离线单文件，用手机浏览器打开即可使用', download: '随手记账.html' },
        { label: '下载完整安装包 ZIP', href: 'downloads/app-ledger.zip', note: '含 index.html、manifest 与图标，可自行部署' }
      ]
    },
    {
      id: 'app-habit',
      title: '每日习惯',
      en: 'Habit Streak',
      cat: 'mobile',
      badge: '手机 App · PWA',
      year: '2026',
      role: '产品设计 · 交互开发',
      duration: '1 周',
      accent: '#2dd4bf',
      rgb: '45,212,191',
      cover: 'assets/projects/app-habit.webp',
      summary: '极简习惯打卡 App：创建习惯、每日打卡、连续天数与本周点阵，不制造焦虑，只安静记录每一次坚持。',
      background: '打卡应用常常变成新的压力来源。每日习惯刻意保持克制：没有排行榜，没有推送轰炸，只有一个清晰的「今天做到了吗」。',
      features: [
        '习惯管理：自定义名称、颜色与每周目标天数',
        '每日打卡：一键完成 / 撤销，自动计算当前连续与最长连续',
        '本周点阵：7 天打卡状态一目了然，历史按周回看',
        '统计面板：累计打卡次数、完成率与最佳连续记录',
        '本地存储 + JSON 导出 / 导入，换手机也不丢记录'
      ],
      stack: ['PWA', 'localStorage', 'ES6+', 'CSS Grid', '离线可用'],
      steps: [
        { name: '数据结构', desc: '每个习惯保存 id、名称、颜色与按日期记录的打卡集合，连续天数由日期集合实时计算。' },
        { name: '交互细节', desc: '打卡有轻微动效反馈，支持撤销误触；本周视图用 CSS Grid 排布七个圆点。' },
        { name: '备份与安装', desc: '支持一键导出 JSON 备份，manifest 配置启动图标与独立窗口显示。' }
      ],
      results: [
        { value: '1', label: '次点击打卡' },
        { value: '21', label: '天连续挑战示例' },
        { value: '0', label: '条数据上云' }
      ],
      outcome: '上线后被团队同学当成日常打卡工具，最多的一位连续记录了 64 天。',
      demo: {
        label: '手机预览',
        desc: '真实 App 页面 · 可直接试用',
        url: 'apps/habit/index.html',
        kind: 'live',
        phone: true
      },
      downloads: [
        { label: '打开手机版 / 安装到桌面', href: 'apps/habit/index.html', note: '手机浏览器打开后，点菜单里的「添加到主屏幕」', primary: true },
        { label: '下载单文件 HTML', href: 'apps/habit/index.html', note: '离线单文件，用手机浏览器打开即可使用', download: '每日习惯.html' },
        { label: '下载完整安装包 ZIP', href: 'downloads/app-habit.zip', note: '含 index.html、manifest 与图标，可自行部署' }
      ]
    },
    {
      id: 'app-countdown',
      title: '倒数日',
      en: 'Day Countdown',
      cat: 'mobile',
      badge: '手机 App · PWA',
      year: '2026',
      role: '产品设计 · 移动端开发',
      duration: '1 周',
      accent: '#f472b6',
      rgb: '244,114,182',
      cover: 'assets/projects/app-countdown.webp',
      summary: '把考试、纪念日、旅行和截止日装进手机：大号天数倒数、分类配色、置顶重要日子，当天自动显示「就是今天」。',
      background: '我们常用备忘录记日期，却总要自己算还剩几天。倒数日把重要日期集中管理：打开就看到最醒目的天数，也支持「已经过去多少天」的累计模式。',
      features: [
        '倒数 / 累计两种模式：距离目标日还有几天，或已经过去几天',
        '分类配色：纪念日、考试、旅行、生日、截止日一目了然',
        '置顶与排序：重要日子固定在顶部，其余按剩余天数自动排序',
        '到日高亮：当天显示「就是今天」并出现庆祝提示',
        '本地存储 + JSON 导入导出，换机也能完整迁移'
      ],
      stack: ['PWA', 'localStorage', '日期计算', 'CSS 变量', '离线可用'],
      steps: [
        { name: '日期计算', desc: '统一按本地日历日计算天数差，避免跨时区或夏令时导致差一天的问题。' },
        { name: '卡片设计', desc: '每张卡片以分类主色渐变呈现，超大号天数居中显示，颜色可在分类中切换。' },
        { name: '数据迁移', desc: '事件保存在本地并支持导出为 JSON 文件，导入时校验字段与日期格式。' }
      ],
      results: [
        { value: '2', label: '种计数模式' },
        { value: '5', label: '个内置分类' },
        { value: '0', label: '条网络请求' }
      ],
      outcome: '轻量、离线、无广告，是团队送给客户的小工具里下载量最高的一个。',
      demo: {
        label: '手机预览',
        desc: '真实 App 页面 · 可直接试用',
        url: 'apps/countdown/index.html',
        kind: 'live',
        phone: true
      },
      downloads: [
        { label: '打开手机版 / 安装到桌面', href: 'apps/countdown/index.html', note: '手机浏览器打开后，点菜单里的「添加到主屏幕」', primary: true },
        { label: '下载单文件 HTML', href: 'apps/countdown/index.html', note: '离线单文件，用手机浏览器打开即可使用', download: '倒数日.html' },
        { label: '下载完整安装包 ZIP', href: 'downloads/app-countdown.zip', note: '含 index.html、manifest 与图标，可自行部署' }
      ]
    }
  ]
};
