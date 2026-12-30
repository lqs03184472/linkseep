/* =========================================================
   LinkSeep Team · 代码闯关题库 quest-data.js
   ---------------------------------------------------------
   · 4 章 32 关：语法基础 → 数组与字符串 → 函数与对象 → 算法思维
   · 每关是一道「补全函数」题：starter 给骨架，tests 给输入与期望输出
   · 只用 JSON 可序列化的参数与期望值，方便在沙箱里直接跑断言
   ========================================================= */
window.LS_QUEST = {
  chapters: [
    { id: 'basics', name: '第一章 · 语法基础', short: '语法基础', tag: '入门', accent: '#4fd8ff', rgb: '79,216,255',
      desc: '变量、运算、条件与字符串，先把「写对一个函数」变成习惯。' },
    { id: 'array', name: '第二章 · 数组与字符串', short: '数组与字符串', tag: '基础', accent: '#5b9bff', rgb: '91,155,255',
      desc: '遍历、累加、过滤、去重，掌握最常见的数据处理套路。' },
    { id: 'logic', name: '第三章 · 函数与对象', short: '函数与对象', tag: '进阶', accent: '#9a7bff', rgb: '154,123,255',
      desc: '对象统计、数组变换、排序与递归，开始像程序员一样拆问题。' },
    { id: 'algo', name: '第四章 · 算法思维', short: '算法思维', tag: '挑战', accent: '#3fe0c8', rgb: '63,224,200',
      desc: '哈希、双指针、栈、二分与动态规划，把经典套路写进肌肉记忆。' }
  ],
  levels: [
    /* ---------------- 第一章 · 语法基础 ---------------- */
    {
      id: 'q01', ch: 'basics', title: '两数之和', diff: 1,
      brief: '写一个函数 add(a, b)，返回两个数字相加的结果。',
      task: '补全 function add(a, b)，让它返回 a + b。注意函数必须有 return，否则会返回 undefined。',
      starter: 'function add(a, b) {\n  // 在这里写代码\n}',
      fn: 'add',
      tests: [{ args: [2, 3], expect: 5 }, { args: [-1, 1], expect: 0 }, { args: [0, 0], expect: 0 }, { args: [1.5, 2.5], expect: 4 }],
      hint: '在函数体里写 return a + b; 即可。',
      explain: 'return 会把结果交回给调用者。不写 return 的函数默认返回 undefined。',
      solution: 'function add(a, b) {\n  return a + b;\n}'
    },
    {
      id: 'q02', ch: 'basics', title: '温度换算', diff: 1,
      brief: '把摄氏度转成华氏度：华氏度 = 摄氏度 × 9 / 5 + 32。',
      task: '补全 function celsiusToF(c)，返回 c 对应的华氏度。',
      starter: 'function celsiusToF(c) {\n  // 在这里写代码\n}',
      fn: 'celsiusToF',
      tests: [{ args: [0], expect: 32 }, { args: [100], expect: 212 }, { args: [-40], expect: -40 }, { args: [20], expect: 68 }],
      hint: '注意运算顺序，先乘 9 再除以 5，最后加 32。',
      explain: 'return c * 9 / 5 + 32; 就写完了。JavaScript 的乘除优先级高于加减，不需要额外括号。',
      solution: 'function celsiusToF(c) {\n  return c * 9 / 5 + 32;\n}'
    },
    {
      id: 'q03', ch: 'basics', title: '判断奇偶', diff: 1,
      brief: '判断一个整数是不是偶数，是返回 true，不是返回 false。',
      task: '补全 function isEven(n)：偶数返回 true，奇数返回 false。',
      starter: 'function isEven(n) {\n  // 在这里写代码\n}',
      fn: 'isEven',
      tests: [{ args: [2], expect: true }, { args: [3], expect: false }, { args: [0], expect: true }, { args: [-4], expect: true }],
      hint: '用取余运算符 %：n % 2 === 0 时为偶数。',
      explain: 'return n % 2 === 0; 会直接得到一个布尔值。注意要比较 === 0，直接 return n % 2 得到的是数字 0 或 1。',
      solution: 'function isEven(n) {\n  return n % 2 === 0;\n}'
    },
    {
      id: 'q04', ch: 'basics', title: '两个数里取较大值', diff: 1,
      brief: '返回 a 和 b 中较大的那个数（相等时返回任意一个都行）。',
      task: '补全 function maxOf(a, b)，返回较大的数。',
      starter: 'function maxOf(a, b) {\n  // 在这里写代码\n}',
      fn: 'maxOf',
      tests: [{ args: [1, 2], expect: 2 }, { args: [5, 5], expect: 5 }, { args: [-3, -9], expect: -3 }, { args: [9, 4], expect: 9 }],
      hint: '可以写 if 判断，也可以直接用 Math.max(a, b)。',
      explain: 'return a > b ? a : b; 或者 return Math.max(a, b); 都能通过。',
      solution: 'function maxOf(a, b) {\n  return a > b ? a : b;\n}'
    },
    {
      id: 'q05', ch: 'basics', title: '反转字符串', diff: 1,
      brief: '把字符串反过来输出，例如 "hello" 变成 "olleh"。',
      task: '补全 function reverseText(s)，返回反转后的新字符串。',
      starter: 'function reverseText(s) {\n  // 在这里写代码\n}',
      fn: 'reverseText',
      tests: [{ args: ['hello'], expect: 'olleh' }, { args: ['LinkSeep'], expect: 'peeSkniL' }, { args: ['a'], expect: 'a' }, { args: [''], expect: '' }],
      hint: '字符串 → split("") 拆成字符数组 → reverse() 反转 → join("") 拼回字符串。',
      explain: '字符串本身不能直接反转，先拆成数组再操作是常见套路：s.split("").reverse().join("")。',
      solution: 'function reverseText(s) {\n  return s.split("").reverse().join("");\n}'
    },
    {
      id: 'q06', ch: 'basics', title: '首字母大写', diff: 1,
      brief: '把字符串的第一个字母变成大写，其余字符保持原样。',
      task: '补全 function capitalize(s)：空字符串返回空字符串，"linkSeep" 要变成 "LinkSeep"。',
      starter: 'function capitalize(s) {\n  // 在这里写代码\n}',
      fn: 'capitalize',
      tests: [{ args: ['hello'], expect: 'Hello' }, { args: ['linkSeep'], expect: 'LinkSeep' }, { args: ['a'], expect: 'A' }, { args: [''], expect: '' }],
      hint: 's.charAt(0).toUpperCase() 取首字母并大写，s.slice(1) 是剩下的部分。',
      explain: 'return s.charAt(0).toUpperCase() + s.slice(1); 空字符串时两部分都是空串，结果也为空串。',
      solution: 'function capitalize(s) {\n  return s.charAt(0).toUpperCase() + s.slice(1);\n}'
    },
    {
      id: 'q07', ch: 'basics', title: '闰年判断', diff: 1,
      brief: '闰年规则：能被 4 整除但不能被 100 整除；或者能被 400 整除。',
      task: '补全 function isLeapYear(y)，符合规则返回 true，否则返回 false。',
      starter: 'function isLeapYear(y) {\n  // 在这里写代码\n}',
      fn: 'isLeapYear',
      tests: [{ args: [2024], expect: true }, { args: [2023], expect: false }, { args: [1900], expect: false }, { args: [2000], expect: true }],
      hint: '先判断 % 400，再判断 % 4 且 % 100 不为 0，用逻辑运算符把两个条件连起来。',
      explain: 'return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; 注意 && 的优先级高于 ||，加括号更清楚。',
      solution: 'function isLeapYear(y) {\n  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;\n}'
    },
    {
      id: 'q08', ch: 'basics', title: '成绩等级', diff: 2,
      brief: '90 分及以上为 A，80 及以上为 B，70 及以上为 C，60 及以上为 D，其余为 E。',
      task: '补全 function grade(score)，返回对应的等级字母。',
      starter: 'function grade(score) {\n  // 在这里写代码\n}',
      fn: 'grade',
      tests: [{ args: [95], expect: 'A' }, { args: [90], expect: 'A' }, { args: [85], expect: 'B' }, { args: [70], expect: 'C' }, { args: [60], expect: 'D' }, { args: [59], expect: 'E' }],
      hint: '用 if ... else if 从高分往低分判断，顺序很重要。',
      explain: '从 90 开始一路 else if 往下写，最先命中的条件返回即可；顺序写反（先判断 >= 60）会让高分也落进低等级。',
      solution: 'function grade(score) {\n  if (score >= 90) return "A";\n  if (score >= 80) return "B";\n  if (score >= 70) return "C";\n  if (score >= 60) return "D";\n  return "E";\n}'
    },

    /* ---------------- 第二章 · 数组与字符串 ---------------- */
    {
      id: 'q09', ch: 'array', title: '数组求和', diff: 2,
      brief: '返回一个数字数组里所有元素的和；空数组返回 0。',
      task: '补全 function sum(arr)。',
      starter: 'function sum(arr) {\n  // 在这里写代码\n}',
      fn: 'sum',
      tests: [{ args: [[1, 2, 3]], expect: 6 }, { args: [[]], expect: 0 }, { args: [[-2, 2, 5]], expect: 5 }, { args: [[10]], expect: 10 }],
      hint: '可以用 for 循环累加，也可以用 arr.reduce((a, b) => a + b, 0)。',
      explain: 'reduce 的第二个参数 0 是初始值，空数组时直接返回 0，不会报错。',
      solution: 'function sum(arr) {\n  return arr.reduce(function (a, b) { return a + b; }, 0);\n}'
    },
    {
      id: 'q10', ch: 'array', title: '找最大值', diff: 2,
      brief: '返回数组中最大的数字（数组不为空）。',
      task: '补全 function findMax(arr)。',
      starter: 'function findMax(arr) {\n  // 在这里写代码\n}',
      fn: 'findMax',
      tests: [{ args: [[1, 5, 3]], expect: 5 }, { args: [[-9, -4, -7]], expect: -4 }, { args: [[42]], expect: 42 }, { args: [[2, 2, 9, 1]], expect: 9 }],
      hint: 'Math.max(...arr) 可以直接求最大值；也可以先设 max = arr[0] 再遍历比较。',
      explain: '注意初始值不能设成 0——如果数组全是负数，0 会错误地变成最大值。',
      solution: 'function findMax(arr) {\n  var max = arr[0];\n  for (var i = 1; i < arr.length; i++) {\n    if (arr[i] > max) max = arr[i];\n  }\n  return max;\n}'
    },
    {
      id: 'q11', ch: 'array', title: '数偶数', diff: 2,
      brief: '统计数组里偶数（能被 2 整除的整数）的个数。',
      task: '补全 function countEven(arr)。',
      starter: 'function countEven(arr) {\n  // 在这里写代码\n}',
      fn: 'countEven',
      tests: [{ args: [[1, 2, 3, 4]], expect: 2 }, { args: [[]], expect: 0 }, { args: [[0, 2, -2, 5]], expect: 3 }, { args: [[7, 9]], expect: 0 }],
      hint: '遍历数组，每遇到 n % 2 === 0 就把计数器加 1。',
      explain: '0 和负偶数也满足 n % 2 === 0，用取余判断比 n > 0 更通用。',
      solution: 'function countEven(arr) {\n  var n = 0;\n  for (var i = 0; i < arr.length; i++) {\n    if (arr[i] % 2 === 0) n += 1;\n  }\n  return n;\n}'
    },
    {
      id: 'q12', ch: 'array', title: '过滤正数', diff: 2,
      brief: '返回一个新数组，只保留原数组里大于 0 的数，顺序不变。',
      task: '补全 function filterPositive(arr)，不要改动原数组。',
      starter: 'function filterPositive(arr) {\n  // 在这里写代码\n}',
      fn: 'filterPositive',
      tests: [{ args: [[-2, 0, 3, -1, 5]], expect: [3, 5] }, { args: [[-1, -2]], expect: [] }, { args: [[1, 2]], expect: [1, 2] }, { args: [[]], expect: [] }],
      hint: 'arr.filter(function (x) { return x > 0; }) 会返回新数组。',
      explain: '0 既不是正数也不是负数，所以条件是 x > 0 而不是 x >= 0。filter 不会修改原数组。',
      solution: 'function filterPositive(arr) {\n  return arr.filter(function (x) { return x > 0; });\n}'
    },
    {
      id: 'q13', ch: 'array', title: '数组去重', diff: 2,
      brief: '去掉数组里重复的元素，保留第一次出现的顺序。',
      task: '补全 function unique(arr)，返回去重后的新数组。',
      starter: 'function unique(arr) {\n  // 在这里写代码\n}',
      fn: 'unique',
      tests: [{ args: [[1, 2, 2, 3, 1]], expect: [1, 2, 3] }, { args: [[]], expect: [] }, { args: [['a', 'b', 'a']], expect: ['a', 'b'] }, { args: [[5, 5, 5]], expect: [5] }],
      hint: '可以用 result.indexOf(x) === -1 判断是否已经出现过。',
      explain: '遍历原数组，只有结果数组里还没有 x 时才 push，这样能自然保持第一次出现的顺序。',
      solution: 'function unique(arr) {\n  var out = [];\n  for (var i = 0; i < arr.length; i++) {\n    if (out.indexOf(arr[i]) === -1) out.push(arr[i]);\n  }\n  return out;\n}'
    },
    {
      id: 'q14', ch: 'array', title: '单词计数', diff: 2,
      brief: '按空白把句子拆成单词，返回单词个数；空字符串返回 0。',
      task: '补全 function countWords(s)，多个连续空格算一个分隔。',
      starter: 'function countWords(s) {\n  // 在这里写代码\n}',
      fn: 'countWords',
      tests: [{ args: ['hello world'], expect: 2 }, { args: ['  a   b  c '], expect: 3 }, { args: [''], expect: 0 }, { args: ['single'], expect: 1 }],
      hint: '先 s.trim() 去掉首尾空白；若不是空串，split(/\\s+/) 按空白切分后取 length。',
      explain: '直接 split(" ") 遇到多个连续空格会产生空字符串，split(/\\s+/) 用正则把一段空白当成一个分隔符。',
      solution: 'function countWords(s) {\n  var t = s.trim();\n  if (!t) return 0;\n  return t.split(/\\s+/).length;\n}'
    },
    {
      id: 'q15', ch: 'array', title: '回文判断', diff: 3,
      brief: '忽略大小写、忽略标点和空格，判断一个字符串是不是回文。',
      task: '补全 function isPalindrome(s)：只保留字母和数字再比较。例如 "A man, a plan, a canal: Panama" 是回文。',
      starter: 'function isPalindrome(s) {\n  // 在这里写代码\n}',
      fn: 'isPalindrome',
      tests: [{ args: ['A man, a plan, a canal: Panama'], expect: true }, { args: ['race a car'], expect: false }, { args: [''], expect: true }, { args: ['0P'], expect: false }, { args: ['No lemon, no melon'], expect: true }],
      hint: '先 s.toLowerCase()，再用 replace(/[^a-z0-9]/g, "") 清掉非字母数字字符。',
      explain: '清洗后与原字符串的反转比较即可；空字符串反转后还是空串，返回 true 符合回文定义。',
      solution: 'function isPalindrome(s) {\n  var t = s.toLowerCase().replace(/[^a-z0-9]/g, "");\n  return t === t.split("").reverse().join("");\n}'
    },
    {
      id: 'q16', ch: 'array', title: '从 1 加到 n', diff: 2,
      brief: '返回 1 + 2 + ... + n 的和；n 小于等于 0 时返回 0。',
      task: '补全 function sumTo(n)。',
      starter: 'function sumTo(n) {\n  // 在这里写代码\n}',
      fn: 'sumTo',
      tests: [{ args: [5], expect: 15 }, { args: [1], expect: 1 }, { args: [0], expect: 0 }, { args: [-3], expect: 0 }, { args: [100], expect: 5050 }],
      hint: '可以用 for 循环累加，也可以用公式 n * (n + 1) / 2，但别忘了处理 n <= 0 的情况。',
      explain: '公式法在 n <= 0 时会算出正数（例如 -3 * -2 / 2 = 3），所以要先判断边界。',
      solution: 'function sumTo(n) {\n  if (n <= 0) return 0;\n  var total = 0;\n  for (var i = 1; i <= n; i++) total += i;\n  return total;\n}'
    },

    /* ---------------- 第三章 · 函数与对象 ---------------- */
    {
      id: 'q17', ch: 'logic', title: '统计字符出现次数', diff: 3,
      brief: '返回一个对象，记录字符串里每个非空格字符出现的次数（区分大小写）。',
      task: '补全 function charCount(s)：例如 "aab" 返回 { a: 2, b: 1 }；空字符串返回 {}。',
      starter: 'function charCount(s) {\n  // 在这里写代码\n}',
      fn: 'charCount',
      tests: [{ args: ['aab'], expect: { a: 2, b: 1 } }, { args: ['abc'], expect: { a: 1, b: 1, c: 1 } }, { args: [''], expect: {} }, { args: ['a b a'], expect: { a: 2, b: 1 } }],
      hint: '遍历每个字符，跳过空格；用 (count[ch] || 0) + 1 累加。',
      explain: '空对象里读取不存在的键会得到 undefined，用 || 0 兜底，再赋值回去即可完成累加。',
      solution: 'function charCount(s) {\n  var count = {};\n  for (var i = 0; i < s.length; i++) {\n    var ch = s[i];\n    if (ch === " ") continue;\n    count[ch] = (count[ch] || 0) + 1;\n  }\n  return count;\n}'
    },
    {
      id: 'q18', ch: 'logic', title: '计算平均值', diff: 2,
      brief: '返回数组的平均值；空数组返回 0。',
      task: '补全 function average(arr)。',
      starter: 'function average(arr) {\n  // 在这里写代码\n}',
      fn: 'average',
      tests: [{ args: [[1, 2, 3]], expect: 2 }, { args: [[2, 4]], expect: 3 }, { args: [[]], expect: 0 }, { args: [[5]], expect: 5 }, { args: [[0, 10]], expect: 5 }],
      hint: '先把和求出来，再除以 arr.length；空数组要先单独返回 0，避免除以 0 得到 NaN。',
      explain: '空数组时 0 / 0 会得到 NaN，所以必须先判断长度。',
      solution: 'function average(arr) {\n  if (!arr.length) return 0;\n  var total = 0;\n  for (var i = 0; i < arr.length; i++) total += arr[i];\n  return total / arr.length;\n}'
    },
    {
      id: 'q19', ch: 'logic', title: '拍平一层数组', diff: 3,
      brief: '把二维数组「拍平」成一层；如果元素本身不是数组，就原样保留。',
      task: '补全 function flattenOne(arr)：[[1, 2], [3], 4] 变成 [1, 2, 3, 4]。',
      starter: 'function flattenOne(arr) {\n  // 在这里写代码\n}',
      fn: 'flattenOne',
      tests: [{ args: [[[1, 2], [3], [4, 5]]], expect: [1, 2, 3, 4, 5] }, { args: [[]], expect: [] }, { args: [[[1], 2, [3]]], expect: [1, 2, 3] }, { args: [[[], [1]]], expect: [1] }],
      hint: '用 arr.reduce(function (out, item) { return out.concat(item); }, [])。',
      explain: 'concat 遇到数组会把元素摊开加入，遇到普通值直接追加，正好是「拍平一层」的语义。',
      solution: 'function flattenOne(arr) {\n  return arr.reduce(function (out, item) {\n    return out.concat(item);\n  }, []);\n}'
    },
    {
      id: 'q20', ch: 'logic', title: '数字升序排序', diff: 3,
      brief: '返回一个升序排列的新数组，不要把原数组改掉。',
      task: '补全 function sortNums(arr)。注意 JavaScript 的 sort() 默认按字符串比较，10 会排在 9 前面。',
      starter: 'function sortNums(arr) {\n  // 在这里写代码\n}',
      fn: 'sortNums',
      tests: [{ args: [[3, 1, 2]], expect: [1, 2, 3] }, { args: [[10, 9, 1, 2]], expect: [1, 2, 9, 10] }, { args: [[5]], expect: [5] }, { args: [[-1, -10, 3]], expect: [-10, -1, 3] }],
      hint: '先 arr.slice() 复制一份，再 .sort(function (a, b) { return a - b; })。',
      explain: 'sort 默认把元素转成字符串比较，所以 10 会排在 9 前面；传入 (a, b) => a - b 才是真正的数字升序。',
      solution: 'function sortNums(arr) {\n  return arr.slice().sort(function (a, b) { return a - b; });\n}'
    },
    {
      id: 'q21', ch: 'logic', title: '两个数组的交集', diff: 3,
      brief: '返回同时出现在 a 和 b 里的元素，去重，按它们在 a 中第一次出现的顺序排列。',
      task: '补全 function intersect(a, b)。',
      starter: 'function intersect(a, b) {\n  // 在这里写代码\n}',
      fn: 'intersect',
      tests: [{ args: [[1, 2, 2, 3], [2, 3, 4]], expect: [2, 3] }, { args: [[1, 2], [3, 4]], expect: [] }, { args: [[5, 5], [5]], expect: [5] }, { args: [[], [1]], expect: [] }],
      hint: '遍历 a，若 x 在 b 里（b.indexOf(x) !== -1）且还不在结果里，就 push 进结果。',
      explain: '两个条件缺一不可：只判断在 b 里，会把 a 中重复的 2 也放进去两次。',
      solution: 'function intersect(a, b) {\n  var out = [];\n  for (var i = 0; i < a.length; i++) {\n    var x = a[i];\n    if (b.indexOf(x) !== -1 && out.indexOf(x) === -1) out.push(x);\n  }\n  return out;\n}'
    },
    {
      id: 'q22', ch: 'logic', title: '斐波那契数', diff: 3,
      brief: '数列 0, 1, 1, 2, 3, 5, 8… 中第 n 项的值（从第 0 项开始）。',
      task: '补全 function fib(n)：fib(0) 是 0，fib(1) 是 1，fib(2) 是 1。',
      starter: 'function fib(n) {\n  // 在这里写代码\n}',
      fn: 'fib',
      tests: [{ args: [0], expect: 0 }, { args: [1], expect: 1 }, { args: [2], expect: 1 }, { args: [7], expect: 13 }, { args: [10], expect: 55 }],
      hint: '用循环：a = 0, b = 1，每轮把 a 变成 b、b 变成 a + b，循环 n 次后返回 a。',
      explain: '递归写法 fib(n-1) + fib(n-2) 在 n 大时会做大量重复计算；循环写法只需 O(n) 时间。',
      solution: 'function fib(n) {\n  var a = 0, b = 1;\n  for (var i = 0; i < n; i++) {\n    var t = a + b;\n    a = b;\n    b = t;\n  }\n  return a;\n}'
    },
    {
      id: 'q23', ch: 'logic', title: '提取名字列表', diff: 2,
      brief: '把一组「用户对象」里的 name 提取出来，组成新数组。',
      task: '补全 function namesOf(users)：[{ name: "A" }, { name: "B" }] 返回 ["A", "B"]。',
      starter: 'function namesOf(users) {\n  // 在这里写代码\n}',
      fn: 'namesOf',
      tests: [{ args: [[{ name: 'A' }, { name: 'B' }]], expect: ['A', 'B'] }, { args: [[]], expect: [] }, { args: [[{ name: '林', age: 3 }]], expect: ['林'] }],
      hint: 'users.map(function (u) { return u.name; })。',
      explain: 'map 把每个元素「变换」成另一个值并返回新数组，长度与原数组一致。',
      solution: 'function namesOf(users) {\n  return users.map(function (u) { return u.name; });\n}'
    },
    {
      id: 'q24', ch: 'logic', title: '质数判断', diff: 3,
      brief: '质数是大于 1 且只能被 1 和它本身整除的整数。',
      task: '补全 function isPrime(n)，是质数返回 true，否则返回 false。',
      starter: 'function isPrime(n) {\n  // 在这里写代码\n}',
      fn: 'isPrime',
      tests: [{ args: [2], expect: true }, { args: [3], expect: true }, { args: [4], expect: false }, { args: [1], expect: false }, { args: [17], expect: true }, { args: [25], expect: false }],
      hint: '小于 2 直接返回 false；从 2 试到 Math.sqrt(n)，只要有一个能整除就不是质数。',
      explain: '如果 n 有因数，必然有一个不超过 √n，所以试到 Math.sqrt(n) 就够了。',
      solution: 'function isPrime(n) {\n  if (n < 2) return false;\n  for (var i = 2; i * i <= n; i++) {\n    if (n % i === 0) return false;\n  }\n  return true;\n}'
    },

    /* ---------------- 第四章 · 算法思维 ---------------- */
    {
      id: 'q25', ch: 'algo', title: '两数之和', diff: 4,
      brief: '在数组里找两个数，使它们的和等于 target，返回它们的下标（小的在前）。题目保证恰好有一组答案。',
      task: '补全 function twoSum(nums, target)：[2, 7, 11, 15], 9 → [0, 1]。同一位置的数不能使用两次。',
      starter: 'function twoSum(nums, target) {\n  // 在这里写代码\n}',
      fn: 'twoSum',
      tests: [{ args: [[2, 7, 11, 15], 9], expect: [0, 1] }, { args: [[3, 2, 4], 6], expect: [1, 2] }, { args: [[3, 3], 6], expect: [0, 1] }, { args: [[-1, -2, -3, -4, -5], -8], expect: [2, 4] }],
      hint: '用对象或 Map 记录「数值 → 下标」；每到一个数先查补数 target - x 是否见过，再把自己记下来。',
      explain: '一次遍历：查 map[target - x]，有就直接返回两个下标；没有就把 x 的下标存进 map。时间 O(n)。',
      solution: 'function twoSum(nums, target) {\n  var seen = {};\n  for (var i = 0; i < nums.length; i++) {\n    var need = target - nums[i];\n    if (seen[need] !== undefined) return [seen[need], i];\n    seen[nums[i]] = i;\n  }\n  return [];\n}'
    },
    {
      id: 'q26', ch: 'algo', title: '有效的括号', diff: 3,
      brief: '只包含 ()[]{} 的字符串，判断括号是否成对且顺序正确。',
      task: '补全 function isValidBrackets(s)："()[]{}" 返回 true，"([)]" 返回 false。',
      starter: 'function isValidBrackets(s) {\n  // 在这里写代码\n}',
      fn: 'isValidBrackets',
      tests: [{ args: ['()'], expect: true }, { args: ['()[]{}'], expect: true }, { args: ['(]'], expect: false }, { args: ['([)]'], expect: false }, { args: ['{[]}'], expect: true }, { args: ['('], expect: false }, { args: [''], expect: true }],
      hint: '用数组当栈：遇到左括号压栈；遇到右括号时，栈顶必须是配对的左括号，否则失败；最后栈必须为空。',
      explain: '栈「后进先出」正好对应括号的嵌套关系。这里的「栈」就是数组的 push / pop。',
      solution: 'function isValidBrackets(s) {\n  var stack = [];\n  var pairs = { ")": "(", "]": "[", "}": "{" };\n  for (var i = 0; i < s.length; i++) {\n    var ch = s[i];\n    if (ch === "(" || ch === "[" || ch === "{") {\n      stack.push(ch);\n    } else {\n      if (!stack.length || stack.pop() !== pairs[ch]) return false;\n    }\n  }\n  return stack.length === 0;\n}'
    },
    {
      id: 'q27', ch: 'algo', title: '合并区间', diff: 4,
      brief: '合并所有重叠的区间，按起点升序返回。',
      task: '补全 function mergeRanges(ranges)：[[1, 3], [2, 6], [8, 10]] → [[1, 6], [8, 10]]；相接也算重叠（[1,4] 与 [4,5] → [1,5]）。',
      starter: 'function mergeRanges(ranges) {\n  // 在这里写代码\n}',
      fn: 'mergeRanges',
      tests: [{ args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], expect: [[1, 6], [8, 10], [15, 18]] }, { args: [[[1, 4], [4, 5]]], expect: [[1, 5]] }, { args: [[]], expect: [] }, { args: [[[5, 7]]], expect: [[5, 7]] }, { args: [[[1, 10], [2, 3], [4, 5]]], expect: [[1, 10]] }],
      hint: '先按起点升序排序，再逐个和结果数组里「最后一个区间」比较：起点 <= 当前终点就合并，否则另起一个。',
      explain: '排序后重叠区间一定相邻。合并时终点取「已有终点」与「新区间终点」的较大值，别漏掉被包含的大区间（如 [1,10] 套 [2,3]）。',
      solution: 'function mergeRanges(ranges) {\n  if (!ranges.length) return [];\n  var sorted = ranges.slice().sort(function (a, b) { return a[0] - b[0]; });\n  var out = [sorted[0].slice()];\n  for (var i = 1; i < sorted.length; i++) {\n    var last = out[out.length - 1];\n    if (sorted[i][0] <= last[1]) {\n      if (sorted[i][1] > last[1]) last[1] = sorted[i][1];\n    } else {\n      out.push(sorted[i].slice());\n    }\n  }\n  return out;\n}'
    },
    {
      id: 'q28', ch: 'algo', title: '最长递增子序列长度', diff: 4,
      brief: '找出数组中最长的严格递增子序列（元素不必连续）的长度。',
      task: '补全 function lisLength(arr)：[10,9,2,5,3,7,101,18] 的最长递增子序列是 [2,3,7,101]，长度为 4。',
      starter: 'function lisLength(arr) {\n  // 在这里写代码\n}',
      fn: 'lisLength',
      tests: [{ args: [[10, 9, 2, 5, 3, 7, 101, 18]], expect: 4 }, { args: [[0, 1, 0, 3, 2, 3]], expect: 4 }, { args: [[7, 7, 7]], expect: 1 }, { args: [[]], expect: 0 }, { args: [[1, 2, 3, 4]], expect: 4 }],
      hint: '动态规划：dp[i] 表示「以 arr[i] 结尾」的最长递增子序列长度；对每个 j < i，若 arr[j] < arr[i] 则 dp[i] = max(dp[i], dp[j] + 1)。',
      explain: '答案是所有 dp[i] 里的最大值，而不是最后一个 dp 值——递增子序列不一定在数组末尾结束。复杂度 O(n²)。',
      solution: 'function lisLength(arr) {\n  var dp = [];\n  var best = 0;\n  for (var i = 0; i < arr.length; i++) {\n    dp[i] = 1;\n    for (var j = 0; j < i; j++) {\n      if (arr[j] < arr[i] && dp[j] + 1 > dp[i]) dp[i] = dp[j] + 1;\n    }\n    if (dp[i] > best) best = dp[i];\n  }\n  return best;\n}'
    },
    {
      id: 'q29', ch: 'algo', title: '二分查找', diff: 3,
      brief: '在升序数组里找 target 的下标；找不到返回 -1。',
      task: '补全 function binarySearch(arr, target)。',
      starter: 'function binarySearch(arr, target) {\n  // 在这里写代码\n}',
      fn: 'binarySearch',
      tests: [{ args: [[1, 3, 5, 7, 9], 7], expect: 3 }, { args: [[-1, 0, 3, 5, 9, 12], 2], expect: -1 }, { args: [[1], 1], expect: 0 }, { args: [[], 0], expect: -1 }, { args: [[1, 2, 3], 1], expect: 0 }],
      hint: '用 left、right 两个下标夹住查找范围：mid = Math.floor((left + right) / 2)，根据 arr[mid] 与 target 的大小缩小一半范围。',
      explain: '循环条件是 left <= right（注意等号），每轮缩小范围；相等返回 mid，结束后返回 -1。',
      solution: 'function binarySearch(arr, target) {\n  var left = 0, right = arr.length - 1;\n  while (left <= right) {\n    var mid = Math.floor((left + right) / 2);\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) left = mid + 1;\n    else right = mid - 1;\n  }\n  return -1;\n}'
    },
    {
      id: 'q30', ch: 'algo', title: '买卖股票的最佳时机', diff: 4,
      brief: 'prices 是每天的股价，只能先买一次、再卖一次，返回能获得的最大利润；赚不到钱返回 0。',
      task: '补全 function maxProfit(prices)：[7, 1, 5, 3, 6, 4] → 5（第 2 天买入、第 5 天卖出）。',
      starter: 'function maxProfit(prices) {\n  // 在这里写代码\n}',
      fn: 'maxProfit',
      tests: [{ args: [[7, 1, 5, 3, 6, 4]], expect: 5 }, { args: [[7, 6, 4, 3, 1]], expect: 0 }, { args: [[1, 2]], expect: 1 }, { args: [[2, 4, 1]], expect: 2 }, { args: [[]], expect: 0 }],
      hint: '一次遍历：维护「到目前为止的最低价格」minPrice，每天用 当前价 - minPrice 更新最大利润。',
      explain: '卖出必须在买入之后，遍历时先用历史最低价算利润，再更新最低价，顺序不能反。',
      solution: 'function maxProfit(prices) {\n  var minPrice = Infinity;\n  var best = 0;\n  for (var i = 0; i < prices.length; i++) {\n    if (prices[i] < minPrice) minPrice = prices[i];\n    else if (prices[i] - minPrice > best) best = prices[i] - minPrice;\n  }\n  return best;\n}'
    },
    {
      id: 'q31', ch: 'algo', title: '移动零', diff: 3,
      brief: '把数组里所有 0 移到末尾，非零元素保持原有相对顺序，返回新数组。',
      task: '补全 function moveZeroes(arr)：[0, 1, 0, 3, 12] → [1, 3, 12, 0, 0]。',
      starter: 'function moveZeroes(arr) {\n  // 在这里写代码\n}',
      fn: 'moveZeroes',
      tests: [{ args: [[0, 1, 0, 3, 12]], expect: [1, 3, 12, 0, 0] }, { args: [[0, 0]], expect: [0, 0] }, { args: [[1, 2]], expect: [1, 2] }, { args: [[0]], expect: [0] }, { args: [[0, 0, 1]], expect: [1, 0, 0] }],
      hint: '双指针：把非零元素按顺序写到结果前面，剩下的位置补 0。',
      explain: '一次遍历收集非零元素，再按原数组长度补足 0，顺序自然保持不变。',
      solution: 'function moveZeroes(arr) {\n  var out = [];\n  for (var i = 0; i < arr.length; i++) {\n    if (arr[i] !== 0) out.push(arr[i]);\n  }\n  while (out.length < arr.length) out.push(0);\n  return out;\n}'
    },
    {
      id: 'q32', ch: 'algo', title: '爬楼梯', diff: 3,
      brief: '每次可以爬 1 阶或 2 阶，爬到 n 阶的楼顶一共有多少种不同走法。',
      task: '补全 function climbStairs(n)：n=1 有 1 种，n=2 有 2 种，n=3 有 3 种。',
      starter: 'function climbStairs(n) {\n  // 在这里写代码\n}',
      fn: 'climbStairs',
      tests: [{ args: [1], expect: 1 }, { args: [2], expect: 2 }, { args: [3], expect: 3 }, { args: [5], expect: 8 }, { args: [10], expect: 89 }],
      hint: '到第 n 阶的走法数 = 到第 n-1 阶的走法数 + 到第 n-2 阶的走法数，和斐波那契一样，只是起点不同。',
      explain: '设 dp[1]=1、dp[2]=2，之后 dp[i]=dp[i-1]+dp[i-2]；用两个变量滚动更新即可，空间 O(1)。',
      solution: 'function climbStairs(n) {\n  if (n <= 2) return n;\n  var a = 1, b = 2;\n  for (var i = 3; i <= n; i++) {\n    var t = a + b;\n    a = b;\n    b = t;\n  }\n  return b;\n}'
    }
  ]
};
