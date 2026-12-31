/* =========================================================
   内容配置文件
   ---------------------------------------------------------
   这个文件是整站唯一需要你修改的地方：
   · site     —— 团队 / 站点名称与标识
   · about    —— 顶栏「关于」面板：定位、能力、联系方式
   · projects —— 展厅里的项目（顺序即展厅顺序，建议 3–8 个）
   替换成自己的内容后，刷新页面即可生效，无需改动其他代码。
   ========================================================= */

window.EXHIBITION = {

  /* ---------- 站点信息 ---------- */
  site: {
    title: 'LinkSeep Team · 链路渗透工作室',
    brandMark: 'assets/logo.svg',
    brandName: 'LINKSEEP TEAM',
    brandSub: '链路渗透工作室 · AI × 全栈'
  },

  /* ---------- 关于（顶栏「关于」打开的面板） ---------- */
  about: {
    kicker: 'About',
    name: 'LinkSeep Team',
    role: '链路渗透工作室 · AI + Web / PHP / Node.js 全栈',
    bio: '沿链路深入，打通前端、后端、数据与智能模型。我们是一支 AI + Web 全栈团队，不做停在演示里的智能，而是让模型沿着真实业务链路渗透进去——从界面、接口、数据到模型，每一层都接通、可运行、可交付。',
    focus: ['前端体验', 'Web / PHP / Node.js', '数据链路', '智能模型落地', '业务场景集成'],
    contactTitle: '合作咨询',
    contactNote: '有想打通的业务链路、想落地的智能场景，或者单纯想聊聊技术，都欢迎联系我们。',
    email: 'hello@linkseep.team',
    links: [
      { label: '邮箱', value: 'hello@linkseep.team', href: 'mailto:hello@linkseep.team' },
      { label: 'GitHub', value: 'github.com/linkseep-team', href: 'https://github.com/' },
      { label: '微信公众号', value: 'LinkSeep Team', href: '#' }
    ]
  },

  /* ---------- 项目列表（示例内容，全部可替换） ---------- */
  projects: [
    {
      id: 'tide',
      index: '01',
      title: '潮汐之后',
      en: 'After the Tide',
      category: 'AIGC 视觉叙事',
      year: '2026',
      role: '独立创作 · 视觉与前端',
      duration: '3 周',
      tags: ['生成式艺术', '交互叙事', '网页设计'],
      accent: '#4fd8ff',
      rgb: '79,216,255',
      cover: 'assets/work-01.webp',
      tech: ['生成式图像', 'Canvas 视差', '滚动叙事'],
      team: '独立完成',
      status: '已上线',
            summary: '把「等待」这种说不清的情绪，做成 12 幅可以慢慢翻看的画，和一个让人舍不得快进的网页。',
      background: '我发现自己每天都会在深夜看一会儿海。于是想验证一件事：AI 生成的画面，能不能不只是「好看」，而是承载一段完整的情绪叙事。',
      process: [
        { name: '情绪板与脚本', desc: '先写下 12 个关于潮汐的瞬间，再为每个瞬间确定光线、色调与情绪强度。' },
        { name: '提示词迭代', desc: '针对同一场景建立风格锚点，生成 300+ 张候选，只保留 12 张进入最终序列。' },
        { name: '滚动叙事网页', desc: '用滚动进度控制画面视差与文字出现节奏，让浏览像一次缓慢的退潮。' }
      ],
      results: [
        { value: '12', label: '幅最终成片' },
        { value: '300+', label: '张生成候选' },
        { value: '1.2万', label: '上线六周访问' }
      ],
      outcome: '上线后被 3 个设计账号自发转载，最长的一位访客在页面里停留了 11 分钟。',
      demo: {
        label: '在线互动画廊', cta: '立即体验潮汐画廊', device: 'browser', builtin: true,
        url: '', title: '潮汐之后 · 情绪潮汐画廊',
        desc: '调节潮位与 6 幕光影 · 约 1 分钟', note: '内置实时沙箱可直接交互：拖潮位、换光影、收藏瞬间'
      },
      video: { duration: '00:06', title: '6 秒过程短片', note: '封面缓慢推拉 + 光带循环，自动静音播放', src: 'assets/demo-tide.webm', srcMp4: 'assets/demo-tide.mp4' }
    },
    {
      id: 'flora',
      index: '02',
      title: '玻璃植物',
      en: 'Glass Flora',
      category: '创意编程 · 程序化生成',
      year: '2026',
      role: '独立开发 · 视觉与生成系统',
      duration: '4 周',
      tags: ['Creative Coding', 'Three.js', '生成系统'],
      accent: '#9a7bff',
      rgb: '154,123,255',
      cover: 'assets/work-02.webp',
      tech: ['Three.js', '噪声函数', '程序化材质'],
      team: '独立完成',
      status: '已上线',
            summary: '用代码种一株不会枯萎的玻璃花：每次刷新，它都会长成不一样的样子。',
      background: '想探索「程序化生成能不能有手作感」。玻璃的折射、花瓣的弧度、光的落点，都可以被参数描述吗？',
      process: [
        { name: '形态规则', desc: '把花瓣拆成 8 个可调参数，用噪声函数控制生长方向，让每一株都独一无二。' },
        { name: '材质实验', desc: '前后试了 40 多版玻璃材质，最终用环境反射叠加轻微色散，得到半透明的质感。' },
        { name: '生成与输出', desc: '封装成浏览器生成器，支持导出 4K 海报与循环动态壁纸。' }
      ],
      results: [
        { value: '40+', label: '版材质迭代' },
        { value: '200+', label: '次生成变体' },
        { value: '860', label: '生成器使用次数' }
      ],
      outcome: '生成器被放进两个设计社区的周报里，有人用它做出了自己的展览海报。',
      demo: {
        label: '在线生成器', cta: '打开在线生成器', device: 'browser', builtin: true,
        url: '', title: '玻璃植物 · 实时生成器',
        desc: 'Canvas 参数化生成 · 每次培育都不同', note: '内置实时沙箱可直接交互：调色盘、改参数、培育新种子'
      },
      video: { duration: '00:06', title: '6 秒生成短片', note: '封面推拉 + 光带循环，自动静音播放', src: 'assets/demo-flora.webm', srcMp4: 'assets/demo-flora.mp4' }
    },
    {
      id: 'route',
      index: '03',
      title: '夜行航线',
      en: 'Night Route',
      category: '数据可视化 · 城市观察',
      year: '2025',
      role: '数据采集 · 设计 · 开发',
      duration: '5 周',
      tags: ['数据可视化', '地图叙事', '个人数据'],
      accent: '#5b9bff',
      rgb: '91,155,255',
      cover: 'assets/work-03.webp',
      tech: ['定位数据', '数据清洗', '可视化地图'],
      team: '独立完成',
      status: '已上线',
            summary: '记录 90 天里晚上十点后的每一次出行，拼出一张只属于我的城市夜间航线图。',
      background: '加班后的通勤路线总是固定又漫长。我好奇，如果把这些轨迹全部留下来，会看到怎样的城市？',
      process: [
        { name: '轨迹采集', desc: '用手机定位记录每晚的出行，90 天累计 1.2 万个有效点位。' },
        { name: '数据清洗', desc: '统一坐标系、剔除漂移点，按出行目的给每条路线打上情绪标签。' },
        { name: '地图与叙事', desc: '用发光轨迹叠加时间轴，让每条路线可以按日期回放，并配上当晚的一句日记。' }
      ],
      results: [
        { value: '90', label: '天连续记录' },
        { value: '68', label: '条独立路线' },
        { value: '4', label: '个城区覆盖' }
      ],
      outcome: '长图版本被本地媒体转载，也有人留言说，想开始记录自己的夜归路线。',
      demo: {
        label: '交互地图', cta: '打开交互地图', device: 'browser', builtin: true,
        url: '', title: '夜行航线 · 轨迹回放',
        desc: '城市夜航轨迹回放 · 支持调速（模拟数据）', note: '内置实时沙箱可直接交互：暂停/倍速回放、切换城市节点'
      },
      video: { duration: '00:45', title: '45 秒数据故事', note: '90 天夜间轨迹的快速回放' }
    },
    {
      id: 'grove',
      index: '04',
      title: '静默之林',
      en: 'Silent Grove',
      category: '声音互动 · 自然采集',
      year: '2025',
      role: '声音采集 · 交互设计',
      duration: '3 周',
      tags: ['声音设计', 'Web Audio', '沉浸体验'],
      accent: '#3fe0c8',
      rgb: '63,224,200',
      cover: 'assets/work-04.webp',
      tech: ['Web Audio', '声景采样', '空间音频'],
      team: '独立完成',
      status: '已完成',
            summary: '把 30 段森林的声音搬进浏览器，戴上耳机，就能在工位上进行一次 3 分钟的逃离。',
      background: '城市太吵了。我想试试声音本身能不能成为一种「空间」——如果闭上眼睛，网页能不能把人带到别的地方？',
      process: [
        { name: '实地采样', desc: '在 6 个森林公园录制 30 段声景，保留风、鸟鸣和溪流最原始的层次。' },
        { name: '声音设计', desc: '降噪、切片、重新叠混，做成 3 条不同情绪的聆听路径。' },
        { name: '空间化交互', desc: '用 Web Audio 做左右声道定位，耳机里能感受到声音的距离和方位。' }
      ],
      results: [
        { value: '30', label: '段森林声景' },
        { value: '4′10″', label: '平均聆听时长' },
        { value: '3', label: '条情绪路径' }
      ],
      outcome: '有用户留言说，这是他第一次在网页里完整听完一段雨声。',
      demo: {
        label: '在线聆听', cta: '打开声景合成器', device: 'browser', builtin: true,
        url: '', title: '静默之林 · 声景合成播放器',
        desc: 'Web Audio 实时合成 · 建议佩戴耳机', note: '内置实时沙箱：雨声、风声、音钵自由混音，附实时频谱'
      },
      video: { duration: '02:00', title: '2 分钟聆听片段', note: '建议佩戴耳机观看的声景节选' }
    },
    {
      id: 'garden',
      index: '05',
      title: '悬浮花园',
      en: 'Floating Garden',
      category: '小程序 · 治愈系 3D 互动',
      year: '2026',
      role: '产品 · 3D · 开发',
      duration: '6 周',
      tags: ['微信小程序', '3D 互动', '轻量养成'],
      accent: '#b07bff',
      rgb: '176,123,255',
      cover: 'assets/work-05.webp',
      tech: ['微信小程序', '3D 场景', '轻量交互'],
      team: '2 人小组',
      status: '已上线',
            summary: '给每天被消息追着跑的人，造一座只要一分钟就能逛完的云上花园。',
      background: '我想做一个不制造焦虑的养成产品：没有连续签到，没有排行榜。不玩就荒着，回来的时候，它还在。',
      process: [
        { name: '用户访谈', desc: '和 12 位互联网从业者聊了聊「下班后的注意力」，大家需要的不是更多任务，而是一个可以随时离开的小空间。' },
        { name: '原型与机制', desc: '把每日互动压缩成一个动作：点亮一盏灯。同时用 3D 场景营造松弛的悬浮感。' },
        { name: '开发上线', desc: '基于微信小程序实现，控制主包体积，确保中低端机型也能流畅浏览。' }
      ],
      results: [
        { value: '1,400', label: '上线 30 天用户' },
        { value: '41%', label: '次日留存' },
        { value: '1′', label: '每日核心体验' }
      ],
      outcome: '有人在朋友圈说，签到不重要，花园还在就好。这是我收到的最好的评价。',
      demo: {
        label: '云种植体验', cta: '打开花园小程序 Demo', device: 'browser', builtin: true,
        url: '', title: '悬浮花园 · 云上种植体验', phoneLine: '每日一分钟 · 云上花园',
        desc: '种下种子、浇水成长、切换晨昏', note: '内置实时沙箱可直接交互：6 块地块、4 种种子、双场景'
      },
      video: { duration: '01:20', title: '80 秒产品演示', note: '从点亮第一盏灯到悬浮花园' }
    },
    {
      id: 'beat',
      index: '06',
      title: '心跳节拍',
      en: 'Beat Lab',
      category: '音乐交互 · 实时合成',
      year: '2026',
      role: '声音设计 · 前端开发',
      duration: '3 周',
      tags: ['Web Audio', '步进音序', '实时合成'],
      accent: '#ff7a6b',
      rgb: '255,122,107',
      cover: 'assets/work-06.webp',
      tech: ['Web Audio API', '步进音序器', '振荡器合成'],
      team: '独立完成',
      status: '已上线',
      summary: '把浏览器变成一台会呼吸的鼓机：16 步进音序器配上四条实时合成音轨，点几下就能编出一段属于自己的节拍。',
      background: '通勤路上我总爱用耳机听鼓点，于是想：不用下载任何采样，只靠浏览器自带的 Web Audio，能不能做一台打开即玩的节奏机？',
      process: [
        { name: '合成音色', desc: '底鼓、军鼓、踩镲与贝斯全部由振荡器与噪声实时合成，不依赖任何音频文件。' },
        { name: '步进与调度', desc: '用 16 步网格记录节奏，提前 0.1 秒排程音符，让节拍在高低速下都保持稳定。' },
        { name: '手感与预设', desc: '加入四组内置节奏型与当前步高的脉冲高亮，让第一次打开的人也能立刻听到律动。' }
      ],
      results: [
        { value: '0', label: '个音频采样文件' },
        { value: '4', label: '条实时合成音轨' },
        { value: '16', label: '步可编辑音序' }
      ],
      outcome: '有朋友用它给播客录了一段片头，也有音乐老师在课上拿它演示「鼓机是怎么工作的」。',
      demo: {
        label: '在线鼓机', cta: '打开 Beat Lab 鼓机', device: 'browser', builtin: true,
        url: '', title: '心跳节拍 · Beat Lab 步进鼓机',
        desc: '16 步 × 4 音轨 · 纯浏览器实时合成', note: '内置实时沙箱可直接交互：点亮格子、调 BPM、切换预设节奏'
      }
    },
    {
      id: 'type',
      index: '07',
      title: '字体重力',
      en: 'Type Gravity',
      category: '字体实验 · 动态排印',
      year: '2026',
      role: '字体设计 · 创意编程',
      duration: '2 周',
      tags: ['Kinetic Type', 'Canvas', '生成排印'],
      accent: '#8ea2ff',
      rgb: '142,162,255',
      cover: 'assets/work-07.webp',
      tech: ['Canvas 物理', '变量字重', '排印系统'],
      team: '独立完成',
      status: '已上线',
      summary: '让文字从纸面落下：字粒受重力、弹性和风力影响，敲几个字，看它们堆叠成一张会呼吸的海报。',
      background: '排印通常是静止的。我想知道，如果字也遵守物理规律——会下落、会碰撞、会被风带走——一张海报还能不能被「读」出来？',
      process: [
        { name: '字粒系统', desc: '把一句话拆成独立字粒，每个字都有自己的字号、颜色与初始位置，颜色随高度渐变。' },
        { name: '物理手感', desc: '重力、弹性与风力三个参数都能实时调整，让同一句话在「安静落下」和「被风卷走」之间变化。' },
        { name: '导出海报', desc: '画布按 720×960 比例输出，一键保存 PNG；深色底上的字粒在打印尺寸下依然清晰。' }
      ],
      results: [
        { value: '3', label: '个物理参数可调' },
        { value: '2 秒', label: '重力落定时间' },
        { value: '1 键', label: '导出 PNG 海报' }
      ],
      outcome: '有人把自己的名字落成海报，也有人把它当成了练字时的动态屏保。',
      demo: {
        label: '动态排印实验', cta: '打开字体重力实验', device: 'browser', builtin: true,
        url: '', title: '字体重力 · 动态排印实验',
        desc: '输入文字、调重力与弹性，实时生成海报', note: '内置实时沙箱可直接交互：改字、调重力/弹性/风力，一键导出海报'
      }
    },
    {
      id: 'chroma',
      index: '08',
      title: '天气色谱',
      en: 'Weather Chroma',
      category: '数据艺术 · 天气可视化',
      year: '2025',
      role: '数据设计 · 视觉开发',
      duration: '3 周',
      tags: ['数据可视化', '生成艺术', '色彩系统'],
      accent: '#ff9a62',
      rgb: '255,154,98',
      cover: 'assets/work-08.webp',
      tech: ['天气数据', '色彩映射', 'Canvas 渐变'],
      team: '独立完成',
      status: '已上线',
      summary: '把一座城市一周的天气，翻译成一张可以收藏的色谱：温度是底色，湿度是雾度，风是流动的纹理。',
      background: '天气预报只有数字和图标，却很难让人「感觉」到这一周的天空。我想验证：如果只用颜色和渐变，能不能让人一眼认出这一周的情绪？',
      process: [
        { name: '数据与清洗', desc: '整理 12 座城市 3 周的每日最高最低温、湿度与天气类型，统一口径并补齐缺失。' },
        { name: '色彩规则', desc: '温度区间映射到冷暖色带，湿度控制雾的浓度，晴雨雪风分别用光斑、雨丝与留白表现。' },
        { name: '海报生成', desc: '用 Canvas 逐日混合色带并叠上天气符号，底部附上七枚色卡与温度曲线，支持导出 PNG。' }
      ],
      results: [
        { value: '12', label: '座城市色谱' },
        { value: '3 周', label: '可切换时间范围' },
        { value: '0', label: '张照片或素材图' }
      ],
      outcome: '有设计师把母亲所在城市的一周色谱打印成了明信片，贴在书桌前当天气预报。',
      demo: {
        label: '天气色谱海报', cta: '打开天气色谱生成器', device: 'browser', builtin: true,
        url: '', title: '天气色谱 · 一周天空海报',
        desc: '切换城市与周次 · 周天天气实时变成海报', note: '内置实时沙箱可直接交互：选城市、换周次，一键导出海报 PNG'
      }
    },
    {
      id: 'plotter',
      index: '09',
      title: '线稿工坊',
      en: 'Plotter Studio',
      category: '创意编程 · 绘图仪艺术',
      year: '2025',
      role: '算法设计 · 前端开发',
      duration: '3 周',
      tags: ['生成艺术', 'SVG', '绘图仪'],
      accent: '#45c8f5',
      rgb: '69,200,245',
      cover: 'assets/work-09.webp',
      tech: ['SVG 路径', '随机种子', '流场算法'],
      team: '独立完成',
      status: '已完成',
      summary: '模拟一台桌面绘图仪：用流场与随机种子画出一张永不重复的地形线稿，可导出 SVG 打印或送进真正的绘图仪。',
      background: '我迷上了绘图仪那种一笔一笔画出来的线。于是我用 SVG 在浏览器里复刻了它的工作方式：种子决定走向，密度决定疏密，每一笔都可被复现与导出。',
      process: [
        { name: '流场设计', desc: '用叠加正弦噪声构造方向场，让线条像水一样绕过几处「山丘」，形成天然的地形感。' },
        { name: '生长与留白', desc: '每条线从边界或种子点出发，沿流场逐步生长；超出画幅即停，保留大量克制的留白。' },
        { name: '三套母题', desc: '提供流场、等高线、星轨三种生成模式，每次换种子都得到一张全新的线稿。' }
      ],
      results: [
        { value: '3', label: '种生成母题' },
        { value: '120', label: '条路径可调密度' },
        { value: 'SVG', label: '矢量输出可打印' }
      ],
      outcome: '第一张打印出来的线稿被同事要走装进了画框，也成了我送给朋友最多的一件作品。',
      demo: {
        label: '在线线稿工坊', cta: '打开线稿生成器', device: 'browser', builtin: true,
        url: '', title: '线稿工坊 · 流场绘图仪',
        desc: '换种子、调密度与母题 · SVG 实时重绘', note: '内置实时沙箱可直接交互：三种母题、密度与弯曲度调节、一键换种子'
      }
    },
    {
      id: 'onepager',
      index: '10',
      title: '一页纸',
      en: 'One Pager',
      category: '文本工具 · 信息提炼',
      year: '2026',
      role: '产品设计 · 算法与前端',
      duration: '2 周',
      tags: ['文本摘要', '信息设计', '阅读工具'],
      accent: '#f3c768',
      rgb: '243,199,104',
      cover: 'assets/work-10.webp',
      tech: ['抽取式摘要', '关键词加权', '可读性评分'],
      team: '独立完成',
      status: '已上线',
      summary: '粘贴一篇长文，几秒内提纯成一张纸：三句话核心摘要、关键词与阅读时长，不联网、不上传，所有计算都在浏览器里完成。',
      background: '长文读不完，摘要工具又要把文章上传到云端。我想做一个完全本地运行、不偷偷联网的提纯器：规则透明、结果可解释，让 10 分钟读完的东西 1 分钟看懂。',
      process: [
        { name: '句子打分', desc: '按关键词权重、句首位置与长度惩罚为每个句子打分，挑出信息密度最高的三句。' },
        { name: '关键词提取', desc: '用二元词组词频统计并过滤虚词与标点，把最能代表主题的词提成标签。' },
        { name: '一页纸排版', desc: '把摘要、关键词、压缩比与阅读时长排成一张卡片，支持全文与摘要长度对照阅读。' }
      ],
      results: [
        { value: '3', label: '句核心摘要' },
        { value: '0 字节', label: '上传到云端' },
        { value: '1 页', label: '纸读完重点' }
      ],
      outcome: '团队内部现在读长报告前都会先丢进「一页纸」，再决定要不要读全文。',
      demo: {
        label: '长文提纯器', cta: '打开一页纸', device: 'browser', builtin: true,
        url: '', title: '一页纸 · 长文提纯器',
        desc: '粘贴长文 · 本地生成摘要、关键词与压缩比', note: '内置实时沙箱可直接交互：粘贴任意文字，一键提纯成一页纸'
      }
    }
  ]
};
