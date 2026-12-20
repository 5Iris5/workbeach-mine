# WorkBeach 个人工作台 - 项目长期记忆

## 项目定位
个人工作台，网页版 + 手机版（PWA），数据云存储。单仓 monorepo，前端先行。
品牌名（2026-12-19 用户拍板）：侧边栏徽标 `D`、名称 `ONE DAY` 大写（原 M / MY SPACE），顶栏面包屑同步为 `ONE DAY / ...`。

## 已确定的架构约定（新对话请沿用，不要擅自改选型）
- 单仓 monorepo（pnpm workspace + Turbo），不拆前后端两个仓。apps/web = React + TS + Vite + React Router + TanStack Query；packages/shared = 前后端共享类型与 API 契约；packages/config = 共享 TS/ESLint 配置。
- 当前只做前端：apps/api、apps/worker 仅占位。mock 数据层用 MSW + localStorage；组件不直接 fetch/操作 localStorage，统一走 api-client 与 hooks。
- 所有实体保留 userId（当前固定 'local-user'）；将来身份由服务端登录凭证推导，绝不信任客户端传来的 userId。
- 规划中的后端：Python + FastAPI + PostgreSQL（Docker）+ 云服务器部署，PWA 最后加。
- 用户规模：自己 + 少数朋友，各自独立账号、数据按 userId 严格隔离，不开放注册、不做复杂权限。

## 当前左侧菜单（2026-12-16 最终状态）
01 Today：今日、聊天
02 Calendar：专注、日历（2026-12-20 菜单「学习」改名「专注」，路由仍 /learning）
03 Life：健康、生活、灵感（灵感 path /inspiration，2026-12-19 已落地首版）
04 AUTOMATIC：自动化、知识库（2026-12-19 去掉「（任务）」后缀；2026-12-20 分组名 Work → AUTOMATIC）
05 Efficiency：记忆、统计复盘
底部：个人设置
菜单定义在 apps/web/src/navigation.ts，测试在 navigation.test.ts。

## 协作规则（新对话必须遵守）
1. 用户最初明确要求：未明确说「可以开始写代码」之前，只回答问题、不实际开发；新功能开始前同样先确认。
2. 沿用上述架构与约定；如需变更，先说明理由并征求同意。
3. 每次改动后执行 pnpm lint && pnpm typecheck && pnpm test && pnpm build，保持本地预览 http://127.0.0.1:5173/ 可用（服务停止时用 pnpm --filter @workbeach/web dev --host 127.0.0.1 --port 5173 重启）。
4. 实质性工作后追加 .workbuddy/memory/YYYY-MM-DD.md 日志；长期结论沉淀到本文件。

## 今日页 UI 需求（2026-12-16 拍板）
目标 UI 见用户提供的截图：欢迎卡 + 今日重点任务 + 本周日历 + 今日安排 + 右侧 TODAY/下班倒计时/每日习惯/Quick Note。
- 任务分类标签合并为：全部 / 个人 / 学习 / **工作**（截图中的「科研」「项目」合并为「工作」一个标签）。需给 Task 增加分类字段。
- 下班时间可配置；倒计时样式由实现方按现有 UI 自行规划（被打码区域）。
- 插画用图片资源，先放占位图。
- 日程、习惯、打卡：本期今日页只做**静态展示**；完整交互留给后续各自的独立页面。
- 底部还有三张卡片：学习专注（学习域）、工作进度（自动化任务域）、健康习惯（健康域）。2026-12-18 起「学习专注」已真实关联 `GET /api/focus-sessions/summary?date=today`（显示 `Xh Ym` + 今日完成番茄数，无「占位」标签，点击跳转 `/learning`）；「工作进度」2026-12-20 起关联当日 `work` 分类日任务（`focusDate=today, cycle=day, categories=['work']`），显示 `已完成/总数` 与完成率，去掉「占位」与 `▣` 字符；「健康习惯」跳转 `/health`。
- 「工作」分类的任务归属 04 AUTOMATIC / 自动化。
- Quick Note 定位：**桌面便签式的快速捕捉工具**（粘贴到桌面）；其记录时间轴计划独立为 Life 下新增菜单「灵感」（用户提出，待确认后落地）。
- 05 Efficiency / 记忆 重新定位：不再是简单记忆条目，而是**自动化（任务）与知识库自动运行功能的来源审计面板**——可查看来源、纠正、停用，让记错的内容有处理途径。现有 MemoryItem（content + importance）不足以承载，需重定契约；这会是写操作，且需自动化/知识库暴露来源数据。
- 灵感 vs 记忆的分工：灵感 = 用户主动记下的内容；记忆 = 系统自动记住的内容及其管控。
- 后端接入时机：前端可先全部做完（mock 层），后续统一接入后端；本期只定好 API 契约与实体类型，不启后端。
- 桌面便签方案：按 A「应用内浮动便签」实现；C「原生桌面组件 / Electron / Tauri」明确排除；B「PWA 独立小窗口」留到 PWA 阶段评估。
- Life 下新增「灵感」菜单（path `/inspiration`），作为 Quick Note 的时间轴/管理页；与 Today 的 Quick Note 共用同一 Note 实体与存储。
- Work 与 Efficiency 两个分组下的菜单内容本期暂不实现；Today 中涉及这些域的区块（如工作进度、欢迎卡统计）先占位，后续需求明确再补。记忆页重定义（运行来源审计/纠正/停用）本期不进契约。
- Quick Note：**每次保存生成一条 Note 记录**（不是单条草稿），灵感页即这些记录的时间轴。
- 下班倒计时：**区分工作日与节假日**；节假日不展示倒计时（调休上班日按工作日处理）。需节假日数据源——前端阶段建议内置静态节假日/调休表 + isWorkday() 工具，后端阶段可换服务端数据源。
- Today 不展示「下一件事」区块；TODAY 大日期仍保留。
- 字段与接口策略：Today 与后续源页面**共用同一套实体和同一套 CRUD 接口**，字段是超集（后续增加可选字段），视图按需取用；只在新业务对象（如自动化运行记录）或只读聚合统计时才新增端点。
- 节假日：内置静态「节假日 + 调休工作日」表，按年更新；配 `isWorkday(date)` 工具，节假日不渲染倒计时，调休上班日按工作日。后端阶段可换服务端数据源。
- 接口性能约定：一套接口不等于一次返回全量；按 query 参数（date/from/to/limit/cursor/fields）做筛选、分页、字段投影，Today 只请求所需子集；后端加索引与聚合端点应对大数据量。

## 实现状态（2026-12-16）
- Today 页首版已实现：`apps/web/src/features/today/`（TodayPage + 组件 + today.css），`/today` 路由已挂载；其他菜单仍为 PlaceholderPage。
- 新增实体契约在 `packages/shared/src/entities/`，筛选参数在 `apps/web/src/mocks/handlers/index.ts`，日期/节假日工具在 `apps/web/src/lib/date.ts` 与 `holidays.ts`。
- MSW 必须在 public/ 下有 `mockServiceWorker.js`（已生成，package.json 已记录 workerDirectory）；此前缺失导致 mock 数据从未生效，排查此类问题先查该文件。
- Today 数据域划分（2026-12-20 更新）：欢迎卡「安排」= 今日安排的当日 Schedule 条数（原为健康打卡数，已按用户要求改为与「今日安排」联动；待办/安排仍高亮）；今日重点任务只放 study/work 日任务（标签仅 全部/学习/工作）；今日安排展示当日全部 Schedule（不再按 health/life 过滤）。Task/Schedule 查询支持 `categories` 多分类参数，统一按条件取子集。本周日历圆点也由 study/work 任务的 focusDate 决定（有任务才显示），脚注按当日任务数动态显示「今日无任务 · 日程留白」。
- Today 右栏「每日习惯」卡片已于 2026-12-18 移除，替换为「今日心情」：使用 Pastel SVG（低落/有点累/平静/开心），点击按日期保存；新增 `MoodEntry` 实体与 `/api/moods?date=` / `PUT /api/moods/:date`，每用户每天一条。欢迎卡的「安排」统计 2026-12-20 起改为来自「今日安排」日程条数，不再取健康打卡数。
- Today 布局（用户明确要求）：整体左右两栏，右栏从顶部与欢迎卡齐平；左主区内「今日重点任务」与「本周日历」并排左右布局，今日安排与底部三卡在左主区下方。响应式：≤1300px 内部两卡堆叠，≤1000px 整体单栏。

## 故障排查：页面样式全部丢失（2026-12-16）
- 现象：/today 页面完全无样式（花朵按原尺寸撑满、按钮变浏览器默认、布局错乱），浏览器控制台有 `[vite] server connection lost. Polling for restart...`。
- 根因：反复重启 dev server / 编辑 CSS 触发 HMR 时，`today.css` 的 Vite HMR 模块缓存了空内容（请求 `/src/features/today/today.css` 返回 `__vite__css = ""`，但 `?direct` 返回完整 CSS）。不是代码问题。
- 处置：停止 dev server → 删除 `apps/web/node_modules/.vite`（Vite 缓存）→ 重启服务；确认 `today.css` 的 HMR 输出恢复有内容即可。用户端刷新页面即可恢复。
- 排查手法：`curl http://127.0.0.1:5173/src/features/today/today.css | grep __vite__css` 看是否为空。

## UI 风格约定（长期，后续一律遵循）
- **专注页日/周/月任务卡用 135° 浅渐变**（2026-12-19）：在各自原底色上做浅→更浅渐变，强调色与表单配色不变（日 `#a786db` / 周 `#99d167` / 月 `#639fff`）；卡片仍无边框，用 `--shadow-soft` 与底色区分。2026-12-20 起按「学习 / 工作」分段切换，一次只显示当前分类的日/周/月 3 张卡（默认学习），Today 今日重点任务仍只取 study + day。
- **勾选框统一用正方形效果**：18×18、3px 小圆角，禁止圆形（50%/999px）。适用于今日重点任务、学习页日/周/月任务卡的 `.task-check`，以及今后任何新增的勾选框。选中态沿用 `--accent` 填充 + 白色 ✓。
- 非勾选框的圆形元素（头像、周历小圆点、三段式打卡的 ○ 状态符）不受此约束。
- **菜单项前缀用图标，不用小圆点**：图标库统一用 `lucide-react`（2026-12-17 定，替代早期手写内联 SVG）。分层约定：`navigation.ts` 保持纯数据，`NavItem` 带 `icon: NavIconName` 字符串 id；`components/layout/NavIcon.tsx` 用 `Record<NavIconName, LucideIcon>` 把 id 映射到 lucide 具名组件，渲染时 `size={16} strokeWidth={1.8}`（对齐原内联 SVG 视觉）；颜色由 `.nav-icon` 的 currentColor + `.nav-link` 状态控制（默认 `--text-muted`，hover/选中 `--accent`）。后续新增菜单项：在 `NavIconName` 加工整名 → 在 NavIcon.tsx 的 ICONS 映射补对应 lucide 组件；新增页面图标也优先取 lucide。只用命名导入以便 tree-shaking，禁止 `import * as icons` 或命名空间动态取值。
- **所有卡片都不设边框线（含白色卡片）**：白色内容卡片（`.panel`，`--surface` 底）也算「带颜色的卡片」，同样不加 border，靠底色 + 圆角 + 阴影区分。范围包括学习页日/周/月任务卡、计时卡、学习标签卡、三段式打卡卡、专注记录卡、Today 底部三张彩色卡、浮动便签、欢迎卡等；后续开发任何新卡片一律沿用。例外仅：右栏/透明区用于分区的上下分隔线（`.today-rail .panel`、`.day-panel` 的 border-bottom/top），以及表单控件（input/textarea/select、文本域）、标签 chip、勾选框、小圆点等元素自身的边框。

- **图标一律用 lucide-react，不用文本符号当图标**（2026-12-17 第二阶段完成）：`↗ ‹ › × ✓ ○ ◉ ◌ ◫ ✳` 等字符图标已全部换成 lucide 具名组件（ArrowUpRight / ChevronLeft / ChevronRight / X / Check / Circle / Eye / EyeOff / PanelsTopLeft / Sparkles），颜色继续靠 `currentColor` 继承父级 CSS（日/周/月卡各自的绿/蓝/粉作用域配色不变）。容器用 `display:inline-flex; align-items:center; justify-content:center` 居中、按钮文字与图标之间用 `gap:4px`（today.css / learning.css 末尾有统一补充规则）。**勾选框仍是正方形 18×18 / 3px 圆角**，只把框内 `✓` 换成 `<Check size={12} strokeWidth={2.5} />`。后续新增图标一律取 lucide 具名导入，禁止再写字符图标；新增带图标的按钮记得沿用 flex 居中与 gap。
- **Pastel 多色 SVG 例外**：用户下载的 withicons Pastel 素材放在 `apps/web/src/assets/icons/pastel/`，统一通过 `components/PastelIcon.tsx` 引用（显式 `?url` 映射，`name/size/className/title`）。多色 SVG 保留自身 fill，不跟随 `currentColor`，仅用于插画/心情等彩色素材；普通界面线性图标仍用 lucide-react。
- 开发提示：Vite dev server 有时会缓存成空的 JS 模块（响应仅 175 字节 sourcemap）导致整页白屏且控制台无报错；用 `curl -s http://127.0.0.1:5173/src/...tsx | wc -c` 逐个查改动模块大小，对异常文件 `touch` 一下即可触发重新编译（本项目已在 `CycleTaskCard.tsx` 上复现两次）。

## mock 数据层：默认/内置数据必须自愈（2026-12-18）
- `ensureSeeded()` 只在 `workbeach.tasks` 不存在时跑完整 seed（含 6 个默认学习主题 + 固定不可删的「其他」）。已有 tasks 的老数据走 `migrateExistingStorage()`，而 `migrateFocusTopics()` 在主题为空时只打迁移标记就返回，标记打过后不再执行 → 老浏览器 `/api/focus-topics` 永远返回 []，「其他」标签消失。
- 修复：`db.ts` 提取 `defaultFocusTopics()` 供 seed 复用，新增幂等 `ensureFocusTopicDefaults()`，在 `listFocusTopics()` 每次读取时兜底写回，不依赖迁移标记。
- **口径（2026-12-18 定）**：默认学习主题**只有固定不可删的「其他」**，不再注入 6 个示例主题；空库只补「其他」，非空时只保证 other 存在且 `builtIn: true`，其余自定义主题一律不动（新增后除非主动删除否则一直存在）。早期误补的 6 个示例由一次性迁移 `removeSeededDefaultTopics()` 回滚，仅当列表恰好是「6 示例 + 其他」时清成只剩「其他」，避免误删用户自建主题。
- **约定**：今后给 mock 层新增任何「默认数据 / 内置项」，不能只放 seed，必须在读取口做幂等自愈，否则老数据路径（已有 tasks）拿不到。agent-browser 每次是全新 profile 会走完整 seed，容易掩盖这类老数据 bug，验证时要主动模拟老数据 localStorage。

## 健康页 /health（2026-12-18 落地）
- 5 块：今日打卡 `0/8`、本周习惯打卡排行（本周 7 天累计天数，最多 7 天）、本周未完成习惯（点红 × 填原因，按「习惯 × 日期」存 `HabitCheckIn.reason`，原因列按日期汇总可点编辑）、月度习惯打卡矩阵（自然月、切月、黄色方块改绿色 ✅ / CheckCircle2）、健康目标。
- 8 项固定习惯（早睡/早起/喝水/护肤/泡脚/称重/运动/做饭）用 `Habit.domain='health'` 与右栏每日习惯（`daily`）隔离；`GET /api/habits` 默认返回 daily，`?domain=health` 返回健康 8 项。`GET /api/habit-check-ins` 支持 `from/to`；POST 在同一实体超集上承载 `checkedInAt/waterMl/selectedItems/weightKg/reason`（传 null 清除字段），不另起实体。
- 默认数据自愈：`db.ts` 的 `ensureHealthDefaults()` 在读取口幂等补足 8 项健康习惯与 `HealthGoal` 默认值（早睡 23:30 / 早起 09:00 / 喝水 1200ml，无年龄/性别字段），老数据路径也能拿到。
- 打卡判定：晚间目标（早睡）以中午 12:00 为日界，跨零点 00:30 相对 23:30 判失败；早间目标（早起）按当天时刻直接比较。失败不加标记、不计入完成数，仍显示记录的时间/数值；喝水 ≥ 目标、称重有数值、护肤/做饭选 ≥1 项即成功；泡脚点击切换；早睡/早起再次点击覆盖时间。运动卡占 8 个分母但不计完成，子页面暂不开发（点击提示暂未开放）。
- 健康目标：早睡目标「一周只允许修改一次」，以周一日期 `sleepTimeUpdatedWeek` 判锁定、周一 00:00 自动解锁，PATCH 侧返回 409；睡觉时长只读自动计算（早睡→早起打卡时间差，无 ≥1h 有效区间时默认 7.5h）；起始体重留空自动取最早称重、运动计算体重留空自动跟随最近称重；其余项可编辑持久化。

## 生活页 /life（2026-12-19 落地）
- 左右布局：左侧图文卡片**等宽等高网格**（用户 2026-12-19 要求由 CSS columns 瀑布流改为 `display:grid` 三列 + `grid-auto-rows:1fr`，封面统一 4:3，`≤1280px` 两列、`≤720px` 一列），卡片默认展示图片+年月日+标题+标签；右侧「时间轴」只读、按天由近到远。
- 日程唯一写入口是 Today「今日安排」：去掉 health/life 分类过滤与下拉、去掉「显示进度」与进度条，新增每条删除；时间轴读同一份 `Schedule` 同步展示。右上角只留 `ArrowUpRight` 图标（默认即 `--accent`）跳 `/life`。
- 卡片增改查拆成两个独立子页：编辑 `/life/edit`、`/life/edit/:id`（TipTap 富文本，飞书/语雀式写作，封面与正文图经 Canvas 压缩）；阅读 `/life/:id`（文章排版）。实体 `LifeCard` 走 `/api/life-cards`，mock key `workbeach.life-cards` + 读取口自愈。

## 灵感页 /inspiration（2026-12-19 落地首版）
- 左右布局：左侧**真瀑布流**图文卡片（CSS columns 3 列 + break-inside:avoid + 错落封面比例；与生活页当前等宽等高网格刻意不同），右侧只读时间轴按天由近到远、今天置顶。
- **草稿与记录严格分离（用户明确要求）**：Today 右栏「草稿自动保存到本地」只写 localStorage 独立 key `workbeach.note-draft`，不进 `/api/notes`、不进灵感页；只有点「保存为一条记录」才 `POST /api/notes` 生成 `Note`，灵感页卡片与时间轴只认这一步，成功后清除草稿。**灵感页不注入任何示例 Note，初始为真正空态**。
- **写入入口有两处**：Today 右栏 QUICK NOTE / 浮动便签的「保存为一条记录」，以及灵感页 header 右上「写灵感」→ 瀑布流内新建面板（同样「保存为一条记录」）。两处共用 `Note` 实体、`/api/notes` 与 `NoteFormPanel`；灵感页另提供卡片内编辑与删除。
- `Note` 扩展可选 `imageUrl/tags`，PATCH 全字段 + DELETE，读取口做字段兜底。toolbar 搜索与标签 chips 仅过滤左侧卡片，右侧时间轴始终全量、只读。
- 表单面板（新建/编辑共用）：原位展开封面缩略/更换/移除 + 标题/正文/标签 + 取消/保存，复用 `compressImage`。卡片无 border、表单控件保留 border。

## 日历页 /calendar 与 /calendar/goals（2026-12-19 落地）
- 定位：年度鸟瞰 + 时间锚点，**不做第二个编辑后台**。左主区「当年月历 + 当日回顾（只读，按选中日期跨实体聚合，只跳转 Today / 学习 / 健康，不增删改）」；右栏自上而下「年度天数进度 → 法定节假日 → 重要纪念日（最近 3 个）→ 当年年度目标清单 → 上一年目标清单跳转行」。
- 当日回顾顺序固定：今日心情（Pastel 图标+文本）→ 睡眠时长 → 学习/工作任务 → 当日安排 → 健康打卡 → 专注时长 → 特殊日子标注。年度天数同时显示「已过 X 天 · 还剩 Y 天」+ 进度条，今天计入已过，无正序/倒序切换按钮。
- **睡眠时长不取默认 7.5h**（用户 2026-12-20 定）：`summarizeSleep(checkIns, date)` 三态 —— 都没打卡「未记录」；只打一项「早睡 23:20 · 早起 未打卡」；都打卡正常算时长。以中午 12:00 为日界把 `checkedInAt` 归到所属睡眠日（与健康页一致），故打卡查询取 `shiftDate(selectedDate,-1) ~ selectedDate`，跨日凑出「前一晚早睡 → 当天早起」一对。健康页 `computeSleepHours()` 仍带默认值，两者口径不同属刻意区分。
- **年度清单是自由编辑区、不是结构化目标列表**（用户纠正「参考灵感页内置编辑效果」的表述）：`AnnualGoal` = **每年一份清单文档**（`id/year/blocks/…`），`AnnualGoalBlock = { id, type:'text'|'check', text, checked? }`；走 `/api/annual-goals`（POST 同年幂等覆盖，PATCH 只改 blocks），与 `Anniversary`（title/date/repeatYearly/note?，`/api/anniversaries`）均**不注入示例数据**。`GoalDocEditor` 是**手机备忘录式连续输入区**（用户 2026-12-20 二次纠正）：打开即自动聚焦第一行，直接打字、回车自动续行、空行退格删行、上下箭头换行，可一口气批量输完全年目标，**没有「添加一行」按钮、没有逐行 select**；顶部一个 `<select class=cal-block-type>` 选「项 / 标签」作为当前行与后续新行的格式（**文案口径 2026-12-20 定：`text` 一律叫「标签」、`check` 一律叫「项」**，早期「文字/勾选框/勾选项」已弃用），保存 `sanitizeGoalBlocks()` 丢空白行。**编辑态也要能一眼区分行类型**（用户 2026-12-20 三次纠正）：编辑行带 `is-check`/`is-text` 类，文字行顶格、无白色输入框、加粗（对齐展示态的标签行质感，`:focus` 才显浅框）；勾选行 checkbox 边框加深为 `#cbb9a8` + 白底（米色面板上 `--border` 太淡）；每行尾部有可点 `.cal-goal-type-chip`（「项」/ 粉色「标签」），点击 `toggleLineType()` 单独切该行类型并同步顶部 select，聚焦行时 `onFocus` 也会把 select 同步成该行格式。**完成数只算「标签区」之前的项**（用户 2026-12-20 定）：`countGoalChecks()` 遍历到第一个 `type==='text'` 即 break，标签行及其下方各项是对某个未按标签分类的项的补充，分子分母都不计；卡片 header 与 `/calendar/goals` 归档页共用该函数，展示态仍完整显示所有块。**编辑器是卡片级组件、不内嵌**（用户 2026-12-20 定）：`.cal-goal-editor-card` 自身就是白底卡片（accent-soft 头部条 + 内部纵向区块），`AnnualGoalsCard`/`GoalDocTile` 在 editing 时 `return <GoalDocEditor>` 直接覆盖整张展示卡片；`GoalDocSavePayload = { blocks, year? }`，`mode='create'|'edit'`、`year`/`yearOptions` 供新建选年份。例：5 项 + 标签 + 2 项 + 标签 + 1 项，8 个项里勾选 3 个（含标签下 1 个）→ 显示 `3 / 5`。`GoalDocView` 展示即写入效果、勾选可点击即时 PATCH；卡片右上角铅笔是**唯一编辑入口**（无「开始写清单」「编辑清单」文字按钮）。已删除 `parseGoalTagInput` / `groupGoalsByTag` / `GoalGroupList` 与标签分块设计。`db.ts` 读取口会把旧「一条目标一条记录」迁成 check 块并合并同年文档，用户试写内容不丢。
- 法定节假日用内置 `holidayCalendar`（`listHolidayPeriods` / `holidayDatesOfYear`），展开只列假期名称与起止日期，**不标调休/上班日**，未收录年份提示待公布；纪念日「下一次发生」升序取最近 3 个（每年重复含 2/29 闰日钳制，一次性过期不显示）。两类日期一起标在月历格上（任务/日程 `--accent`，节假日/纪念日 `--cal-holiday:#d99a4e`）。
- **`/calendar/goals` 年度清单页已开放完整增删改 + 瀑布流**（用户 2026-12-20 定，推翻早期「只读回看」）：按年份倒序，**行优先瀑布流**（用户 2026-12-20 定）：CSS columns 是列优先填充、卡片会全堆第一列，改为 `useMasonryColumnCount()`（断点 3/2/1 列、监听 resize）+ `items` 按 `index % columnCount` 轮流分到 `.cal-goal-masonry-col`，外层 flex、列内纵向 flex gap 18px，实现「第一行从左到右、第二行接着从左到右」且列内错落；卡片为 `GoalDocTile`（参考灵感页 `NoteCardTile`）：展示态右上角铅笔/垃圾桶 + 删除确认条，编辑态直接用 `GoalDocEditor` **覆盖该卡片**（同瀑布流格子内替换）。header 有「新增年度清单」按钮 → 瀑布流首位插入 `GoalDocEditor mode="create"`（红头、年份 `<select>` 从「今年 ~ 今年+5」升序排除已占用年份，空内容保存会拦「至少写一行内容」）。修改当年清单、新增年度都用同一个编辑器；`/api/annual-goals` 的 create/update/remove 与 `useDeleteAnnualGoal` 早已具备，只是此前页面未接。展示态 `GoalDocView` 不传 `onToggle`（归档页只读勾选，改动走编辑器），日历页展示态仍可点选即时 PATCH。**今年之前的卡片只读**（用户 2026-12-20 定）：`GoalDocTile` 有 `readOnly` prop，历史卡隐藏铅笔/垃圾桶、显示「仅回看」，`AnnualGoalsPage` 的 `handleSave`/`handleDelete` 用 `isHistory(id)` 再拦一道；`yearOptions` 只给今年及以后，不提供历史补录（沿用早期「过往年度只读回看」口径）。主日历页通过上一年目标清单行右侧「查看全部 ↗」进入，不在主日历页单独展示过往清单卡片。

## 实机验证提示
- 本机 agent-browser 无 Chrome 且自动下载容易超时，直接用 `agent-browser open <url> --executable-path "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"` 复用系统 Edge；输入框改写用 `fill` 而非 `type`（后者是追加）。
- **CDP 点击流验证（2026-12-20 实测好用，无 agent-browser 时的替代方案）**：后台启动 `"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu --no-first-run --user-data-dir="D:/WorkBuddy_workspace/edge-cdp" --remote-debugging-port=9222 about:blank`，Node 22 脚本用 `fetch('http://127.0.0.1:9222/json/list')` 取 page 的 `webSocketDebuggerUrl`，全局 `WebSocket` 连上后发 `Page.navigate` / `Runtime.evaluate` / `Page.captureScreenshot`（脚本见 `D:/WorkBuddy_workspace/cal-cdp-verify*.mjs`）。React 受控输入用 `Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el, text)` + `dispatchEvent(new Event('input',{bubbles:true}))`，select 同理用 change 事件；可直接在页面 `fetch('/api/...')` 由 MSW 注入 mock 数据再 reload。纯 `--screenshot` 方式常因管道挂住不退出，`Page.captureScreenshot` 更稳。

## 上下文获取
- 本项目近期工作：读 .workbuddy/memory/ 下最新 daily log 与本文件（日志按日期 append）。
- 更早的跨会话讨论：用 conversation_search 检索，查询需自包含（含项目名 workbeach-mine、功能名、大致时间）。
