# WorkBeach / ONE DAY - 项目长期记忆

## 定位与架构（不要擅自改选型）
- 个人工作台（自己 + 少数朋友，各自独立账号、数据按 userId 严格隔离，不开放注册、不做复杂权限）；网页版 + 后期 PWA，数据云存储，前端先行。品牌：侧边栏徽标 `D`、名称 `ONE DAY`（顶栏面包屑同步）。
- 单仓 monorepo（pnpm workspace + Turbo）：`apps/web` = React + TS + Vite + React Router + TanStack Query；`apps/api` = Python + FastAPI + SQLAlchemy(async) + PostgreSQL(Docker) + Alembic；`packages/shared` = 共享类型/API 契约；`packages/config` = 共享 TS/ESLint；`apps/worker` 占位。后期迁云服务器，PWA 最后加。
- 无 mock 层：2026-12-23 已彻底移除 MSW 与 localStorage 业务存储，所有请求统一走 `api-client` → Vite `/api` 代理 → FastAPI（删除了 `mocks/`、`backend-routing.ts`、`public/mockServiceWorker.js`、前端规则引擎副本与 `msw` 依赖）。
- 所有实体保留 `userId`（dev 固定 `'local-user'`，服务端推导、绝不信任客户端传值）。
- 接口策略：Today 与各源页面共用同一套实体与 CRUD（字段超集、按需取子集），支持 `date/from/to/limit/cursor/fields/categories` 筛选分页投影；只在新业务对象或只读聚合统计时新增端点。

## 协作规则
1. 未明确说「可以开始写代码」前只回答、不动手；新功能开始前同样先确认。
2. 沿用上述架构与约定；变更先说明理由并征求意见。
3. 每次改动后执行 `pnpm lint && pnpm typecheck && pnpm test && pnpm build`，保持 `http://127.0.0.1:5173/` 可用（停了用 `pnpm --filter @workbeach/web dev --host 127.0.0.1 --port 5173` 重启）。
4. 实质性工作后追加 `.workbuddy/memory/YYYY-MM-DD.md`；长期结论沉淀到本文件。

## 后端与数据库接入（2026-12-22 起渐进式按端点切换，已基本全量接入）
- 环境：`docker-compose.yml` 起 `workbeach-postgres`（postgres:16-alpine，5432，`POSTGRES_DB/USER=workbeach`，密码 `${POSTGRES_PASSWORD:-workbeach_dev}`）；`apps/api/.venv` 装 FastAPI/SQLAlchemy[asyncio]/asyncpg/aiosqlite/alembic/pydantic-settings/greenlet/tzdata/pytest/httpx；`uvicorn app.main:app --host 127.0.0.1 --port 8000`，迁移在 `apps/api/migrations`。
- `userId` 由 `app/deps.py:get_user_id` 推导；`get_ready_session` 在读取口调 `app/defaults.py:ensure_defaults` 幂源自愈 8 项健康习惯、默认设置/健康目标与固定「其他」主题，不注入示例业务数据。
- 全量直连：Vite `/api` 代理到 `http://127.0.0.1:8000`（`VITE_API_PROXY_TARGET` 可覆盖），不再有白名单或 MSW 开关；新增端点直接写 FastAPI + Migration 即可。
- 已接入：today / learning / health / calendar(含 goals) / life(含编辑阅读) / inspiration / chat 全量端点（tasks、schedules、notes、moods、settings、habits、habit-check-ins、health-goals、focus-sessions+summary、focus-goals、focus-topics、annual-goals、anniversaries、life-cards、chat、review、automation、automation-runs）。未接入仅 `knowledge / memory / projects / learning`（尚无业务实现）。
- 契约口径：schemas 用 camelCase alias 对齐 `packages/shared`；日期与前端 `lib/date.ts` 一致（Asia/Shanghai 本地日界、时间戳 UTC ISO）；21 张表，6 个 Alembic 迁移（`96e17629df77` / `d69de2633392` / `0c955010b09b` / `eec609845028` / `f3a7c2918b04` / `b84c1f60d3a7`；autogenerate 会误加 `uq_app_meta_user_key`，需手动删）；后端 pytest 35 项、前端 tests 84（10 文件）。
- 关键细节：PATCH `/api/health-goals` 显式 null 清空体重三字段，早睡周锁仅在改 `sleepTime` 时 409；`waterMl` 小数 round 落库。年度清单同年 POST 覆盖返回 200，纪念日 PATCH 空白 title/date 保留原值、note null 清空。生活 4 篇初始示例由 `app_meta.life_cards_initialized` 一次性注入、删空不复活。灵感 `/api/notes` 初始真空态，按 pinned+createdAt 倒序，空内容 400、空白正文 PATCH 保留原值、null 清空标题/图片、tags trim 去重。
- 聊天已迁到服务端 `app/chat_engine.py`（L0 只读 / L1 写库带 undo / L2 `pending_actions` 10 分钟过期 + FNV-1a `actionHash` 确认 / L3 拦截）；`app/daily_summary.py` 与日历页当日回顾同口径；撤销补齐 `PATCH/DELETE /api/moods/{date}`、`DELETE /api/habit-check-ins/{id}`；前端规则引擎副本已随 MSW 一并删除，服务端为唯一实现。`/api/automation` 只写定义不自行调度。
- 运维：`uvicorn --reload` 在本机 Git Bash 不检测变更，改后端代码要手动重启 8000；PowerShell `Start-Process -WindowStyle Hidden` 启动的 uvicorn 几分钟后退出，改用受会话任务管理的后台命令 (`cd apps/api && ./.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 8000`)。排查 500 先 `curl 127.0.0.1:8000/api/health`、`/api/chat/sessions`，再验 `127.0.0.1:5173/api/...` 代理。

## 左侧菜单（`apps/web/src/navigation.ts`，测试 `navigation.test.ts`）
01 Today：今日、聊天(`/chat`)｜02 Calendar：专注(路由仍 `/learning`)、日历｜03 Life：健康、生活、灵感(`/inspiration`)｜04 AUTOMATIC：自动化、知识库、记忆(`/memory`，2026-12-25 从 05 移入，定位「自动化/知识库运行来源审计」)｜05 Efficiency：统计复盘｜底部：个人设置。

## UI 风格约定（长期，后续一律遵循）
- 卡片一律无边框线（含白色 `.panel`），靠底色 + 圆角 + `--shadow-soft` 区分；例外：右栏/透明区上下分隔线（`.today-rail .panel`、`.day-panel`）、表单控件、标签 chip、勾选框、小圆点自身边框。
- 勾选框统一正方形 18×18、3px 圆角，选中 `--accent` 填充 + 白 `<Check size={12} strokeWidth={2.5} />`；禁止圆形（头像/周历圆点/三段式打卡 ○ 不受限）。
- 图标一律 lucide-react 具名导入（禁字符图标、禁 `import * as icons`）；`navigation.ts` 纯数据、`NavItem.icon: NavIconName`，`components/layout/NavIcon.tsx` 用 `Record<NavIconName, LucideIcon>` 映射，`size={16} strokeWidth={1.8}`，颜色由 `.nav-icon` currentColor 继承；按钮/图标容器 flex 居中 + `gap:4px`。
- Pastel 多色 SVG 例外：`assets/icons/pastel/` 经 `components/PastelIcon.tsx`（显式 `?url` 映射）引用，保留自身 fill，仅用于插画/心情。
- 专注页日/周/月任务卡用 135° 浅渐变（无边框，强调色日 `#a786db` / 周 `#639fff` / 月 `#99d167`，2026-12-24 将周与月对调）；按「学习/工作」分段切换（`.cycle-switch`，默认学习），一次只显示当前分类 3 张卡。

## 默认数据：内置项必须读取口自愈（后端 `ensure_defaults`）
- 老数据路径（已有 `workbeach.tasks`）不走 `ensureSeeded()`；任何新增默认/内置项必须在读取口幂等自愈，不能只放 seed；验证要模拟老 localStorage（agent-browser 每次新 profile 会掩盖此问题）。
- 默认学习主题只有固定不可删的「其他」(`builtIn: true`)；一次性迁移 `removeSeededDefaultTopics()` 仅回滚恰好「6 示例 + 其他」。健康页 `ensureHealthDefaults()` 补 8 项健康习惯与 `HealthGoal` 默认值。

## 已落地页面要点（细节以代码为准）
- **Today `/today`**：左右两栏、右栏与欢迎卡齐平；左「今日重点任务」+「本周日历」并排，下方今日安排 + 底部三卡（≤1300px 堆叠、≤1000px 单栏）。重点任务 = study + day 任务；今日安排 = 全部 Schedule（唯一写入口）；三卡 = 学习专注 / 工作进度 / 健康习惯跳转。右栏：TODAY 大日期、下班倒计时（`isWorkday`，节假日不显、调休按工作日）、今日心情（Pastel 四态，每天一条）、Quick Note（草稿只存 `workbeach.note-draft`，「保存为一条记录」才 POST `/api/notes`；应用内浮动便签，排除原生桌面组件）。
- **专注 `/learning`**：日/周/月周期任务按学习/工作切换；专注计时、标签管理。顶部有与复盘页同款 `.learning-header`（eyebrow `02 / CALENDAR · 专注` + 28px 标题 + 13px 功能描述副标题），位于日期条之上，复用 `--accent`/`--text-muted`；日期条右侧不再重复显示中文日期文案，只在历史视图保留「历史视图 · 仅可查看」标签。
- **健康 `/health`**：今日打卡 `0/8`、本周排行、本周未完成习惯（原因存 `HabitCheckIn.reason`）、月度矩阵、健康目标。8 项固定习惯用 `Habit.domain='health'` 与右栏 `daily` 隔离；POST 超集承载 `checkedInAt/waterMl/selectedItems/weightKg/exerciseTypes/exerciseMinutes/afterExerciseWeightKg/reason`（null 清除）。`weightKg` 即「起始体重」，运动卡点击弹窗填运动类型（`EXERCISE_OPTIONS` = 散步/跑步/跳操/游泳/羽毛球/爬山/力量/其他，**多选**；选中「其他」可补充具体类型文本，落库为 JSON 数组 `exercise_types`，未知项回填时归入「其他」补充框；`logic.ts` 的 `splitExerciseTypes/composeExerciseTypes` 负责还原与组装，后端 router 会 trim 去重）、运动时间（分钟）、运动后体重（选填），保存即 `done=true` 并计入 8 项完成率（2026-12-24 由原「占分母不计完成」改为可打卡完成）；晚间目标以中午 12:00 为日界；早睡目标一周只改一次（`sleepTimeUpdatedWeek` 周一解锁，PATCH 409）；睡觉时长健康页默认 7.5h、日历页 `summarizeSleep` 三态不取默认。健康目标「运动计算体重」2026-12-25 改为只读且保留「自动」角标：值 = 当天称重 `weightKg` − 当天运动后体重 `afterExerciseWeightKg`（`health/logic.ts:exerciseWeightDelta`，缺任一项为 0、保留负值、两位小数消浮点误差），不再读写 `HealthGoal.exerciseWeightKg`（后端字段留着不动）。
- **生活 `/life`**：左图文卡等宽等高网格（3/2/1 列，封面 4:3）、右只读时间轴；编辑 `/life/edit(/:id)`（TipTap + Canvas 压缩）、阅读 `/life/:id`，实体 `LifeCard` 走 `/api/life-cards`。
- **灵感 `/inspiration`**：左 CSS columns 3 列真瀑布流、右只读时间轴；**初始真空态不注入示例 Note**；写入口 = Today Quick Note / 浮动便签 + 灵感页「写灵感」，共用 `Note` 与 `NoteFormPanel`（可选 `imageUrl/tags`）。
- **日历 `/calendar` & `/calendar/goals`**：年度鸟瞰不做第二编辑后台。左月历 + 只读当日回顾（心情→睡眠→任务→安排→健康打卡→专注时长→特殊日子）；右年度天数进度→法定节假日（不标调休）→纪念日(最近 3)→年度目标清单→上一年跳转。`AnnualGoal` = 每年一份 `{id,year,blocks}`，`blocks` 为 `{id,type:'text'|'check',text,checked?}`（text=「标签」、check=「项」）；`GoalDocEditor` 备忘录式连续输入（回车续行、退格删行、无添加按钮，顶部 select 选行类型、行尾 chip 单独切）；`countGoalChecks()` 只算第一个标签之前的项。`/calendar/goals` 行优先瀑布流（`useMasonryColumnCount` + `index % columnCount`），历史年只读「仅回看」。`Anniversary`/`AnnualGoal` 不注入示例数据；支持 `?date=` 定位当日回顾。当日回顾展开明细的健康打卡行由 `calendar/logic.ts:healthDetail` 统一产出（早睡/早起取跨日配对时刻、喝水带目标、护肤/做饭列选中项、称重 kg、运动列 `exerciseTypes.join('、') + ' · ' + exerciseMinutes + '分钟'`，无数据显示「未记录」）。
- **统计复盘 `/review`**（2026-12-24 落码）：只读聚合分析页，不做第二编辑后台；时间维度 周/月/年/自定义（默认本周，URL `?period=&date=|from&to`），全页统一区间 + 等长上周期环比（比率 pp、无基线显「—」），支持复制分享链接与导出 PNG（`html-to-image`）。M1 总览 6 卡、M2 专注趋势/主题分布/三段时段+明细下钻、M3 任务与年度目标达成、M4 习惯/心情/睡眠/体重/未完成原因、M5 年度热力图（GitHub 风格 7 行周几 × 53 列周格，AntV `cell` 图元；`heatmapMonthLabels` 按每月 1 号所在周列生成底部 `1月~12月` 轴（须显式 `labelOpacity:1` 抵消 G2 默认 0.45，才能与图例文字同色 `var(--text-muted)`），格子 paddingInner 0.16，图例文案为「不活跃 / 活跃」；hover tooltip 标题用 `weekdayLabel` 显示 `YYYY-MM-DD 周X`；配色仍为项目粉色阶 `CHART_COLORS.heat`、不照抄绿色；点格开**居中弹窗**当日小结→`/calendar?date=`；2026-12-24 由右侧抽屉改为 `role=dialog` 居中弹窗，Esc/遮罩点击关闭；心情行用 `PastelIcon` 四态图标替代文本，映射与 Today 右栏一致：laugh→laugh / meh→smile-plus / frown→frown / worried→worried，未记录才显文字）。M6 文字复盘未启用（`ReviewRecord` 闲置，无新表）。图表库定 **AntV G2 5.x**（`@antv/g2`，明确不用 Recharts）；`AntVChart` 以剔除函数的 `specKey` 检测重建但必须传原 spec 引用，否则 `labelFormatter` 丢失。后端 `app/review_stats.py` + `/api/review/overview|focus|tasks|health|heatmap` 五个只读端点，与 `daily_summary.py` 同口径；健康率分母=**区间总天数×8**（未打卡日按未完成计入，`totalDays` 返回区间天数、`daysCovered` 仍为有打卡天数；8 项习惯柱状图 X 轴习惯名、Y 轴百分比数字带 `%` 后缀（`0%~100%`），运动卡可打卡计入完成；`moodDistribution` 含 `percent`（占比，tooltip 显示「天数 + 占比」）），streak 锚定范围内最后完成日。`sleepSeries` 含区间每天 `{date,hours,sleepTime,wakeTime}`，时刻取 `health-sleep`/`health-wake` 打卡 `checkedInAt`（补打卡会失真，无独立时间字段）；睡眠卡为双轴组合图（紫柱时长左轴 + **橙线入睡 / 蓝线起床**右轴，两条折线各自独立 mark 以实现 tooltip 直接显示「入睡时间 HH:mm」「起床时间 HH:mm」、不显示「项目/打卡时刻」；时刻以中午 12:00 为 0 点连续展开避免跨午夜倒挂，年维度按月均值），沿用全局维度不另设筛选。`weightSeries` 按日期输出 `{date,weightKg,afterExerciseWeightKg}`（旧单值体重视作起始体重），体重图为起始体重（蓝）与运动后体重（橙）双折线，共同 Y 轴 `kg`、底部图例，各自 tooltip 显示对应项。`app/date_utils.py:period_range` 已补 `year` 分支（原先 year 落到自然月，导致年维度统计全错）。
- **统计复盘日期区（2026-12-24 定稿方案 B）**：整页只做周/月/年/自定义**区间**统计、无单日统计，故去掉单日锚点 `<input type=date>` 与常驻「回到今天」，改为**区间只读标签 + 周期下拉**（`components/ReviewPeriodPicker.tsx`）。标签 `formatPeriodLabel` 当前周期带「本周/本月/今年」、历史周期只显绝对区间；周下拉固定**最近 6 周**（`buildWeekOptions`，锚点=周首日，带本周/上周标记）、月为年份切换 + 12 月格（`buildMonthOptions`，年份切换只改浏览年份、不改统计区间）、年为近 10 年（`buildYearOptions`）；Esc 或外部点击关闭。自定义无周期下拉，保留双日期框 +「共 N 天 · 上周期等长」，`MIN_CUSTOM_DAYS=2`：`normalizeCustomRange` 按用户改动端自愈单日/起晚于止（输入同时设 min/max），箭头按区间长度整体平移。「回到今天」周期化为 `resetCurrentLabel`（回到本周/本月/今年/最近 7 天），仅 `isCurrentPeriod` 为 false 时显示；箭头 aria-label 用 `stepPeriodLabel`。URL `date` 仍作锚点，`resolveReviewRange`/`shiftReviewAnchor` 与后端零改动。

## 登录与多用户隔离（2026-12-25 落地）
- `AUTH_MODE=dev` 免登录固定 `local-user`；`AUTH_MODE=cookie` 启用账号密码 + HMAC 签名 HttpOnly Cookie（`oneday_session`），必配 `AUTH_SESSION_SECRET`（字段名带 `AUTH_` 前缀），HTTPS 设 `AUTH_COOKIE_SECURE=true`；未登录所有业务端点 401，前端 `AuthGate` 只显示登录页，401 事件自动回登录。
- 不开放注册：`python -m app.create_user --username X --password "..." [--display-name] [--id local-user]`；PBKDF2-SHA256 200k 次哈希；`users.id` 即稳定 `userId`，与 `username` 解耦；`/api/auth/login|logout|me`（GET/PATCH）支持显示名与头像（JPG/PNG/WebP 居中裁剪 160×160 JPEG data URL，≤512k 字符，无 multipart 依赖）。
- 多用户主键修复（迁移 `9d4e2b7a1c30` users 表 + `c1f8a5b2e904`）：`user_settings/habits/health_goals/focus_topics` 由单列 `id` 主键改为复合 `(id, user_id)`，因 `ensure_defaults` 用固定 id（`default`/`health-*`/`other`），否则第二账号自愈默认数据会 500；现有查询全按 user_id 过滤无需改。
- 前端 `/settings` 个人设置页（显示名/头像/退出登录，Topbar 用户 chip 显示头像与名字并跳设置）；`apiFetch` 抛 `ApiError(status)`、401 派发 `oneday:unauthorized`；`queryClient` 不重试 401。后端 pytest 39、前端 99 项全绿，真库 cookie 模式冒烟通过。

## 聊天菜单与 AI 接入方案（2026-12-21 定稿，阶段 0+1 已完成）
- **收敛架构**：CowAgent = 通道 + 大脑 + 闹钟；ONE DAY = 数据 + 工具 + 界面。**不集成 Server酱、不写微信推送适配器、不存推送密钥、`UserSettings` 不加推送字段、ONE DAY 不自起 cron**；日报由 CowAgent 定时经 MCP 调 `get_daily_summary` 主动推送；`GET /api/review/daily?date=today` 与日历页当日回顾同源。
- **拍板**：微信通道选个人微信；CowAgent 先本地后迁云；模型先 DeepSeek 后期可换（阶段 2 收敛在 OpenAI 兼容接口后）；阶段 3 的 MCP 提前到阶段 2 与后端一起做。
- **统一 Command 模型**：即时操作 / 一次性定时 / 周期自动化都是同一条 `Command`（`type/payload/trigger(immediate|once|recurring)/userId/status/idempotencyKey/source`）；聊天是输入面，自动化是独立平台（统一触发 + 可插拔 handler：`command`/`workflow`/`fetch_and_store`）。
- **对话三分类 + 风险闸门**：L0 只读问答（纯文本回答 + 跳转，绝不写库）；L1 新增/勾选（回执带「撤销/去查看」，缺参或指代不唯一反问）；L2 修改/覆盖历史（展示「原值 → 新值」待确认）；L3 删除/批量/不可逆（**不开放删除工具**，只定位条目并给跳转）。机制：工具分层白名单 `read/safeWrite/confirmWrite/chatBlocked` + `PendingAction` 落库（`actionHash + userId + expiresAt`，仅显式确认且 hash 匹配才执行）+ `needs_clarification` 候选项 + `source=chat` 审计快照。
- **`ToolRegistry` 双入口**：唯一一份 `{name,description,inputSchema,handler,riskLevel}`，`/api/chat` 供 LLM Function Calling、MCP Server 供 `tools/list`/`tools/call`。首期工具 `create_task / done_task / create_schedule / create_note / upsert_mood / check_in_habit / query_summary / get_daily_summary / create_automation / list_automations`。MCP 发现 = `~/.workbuddy/mcp.json` 静态注册「信任」→ `initialize` → `tools/list` → `tools/call`；开发 stdio、上线 Streamable HTTP + OAuth/Bearer。
- **已完成**：阶段 0 `packages/shared`（`tools/registry.ts` 11 条 Schema、`Command`/`PendingAction`/`AutomationRun`、扩 `AutomationTask`/`Knowledge`/`DailySummary`/`API_ENDPOINTS`）；阶段 1 `features/chat/` + `mocks/db.ts` 五组存储 + `mocks/handlers/chat.ts`（前端 mock 层已于 2026-12-23 全部移除）；2026-12-22 已整体接入后端与 PostgreSQL（见上文）。
- **阶段 2（2026-12-23 已落地步骤 1～4）**：`app/tool_registry.py`（14 条契约对齐、13 条暴露、13 条工具全部映射到执行层）、`app/mcp_server.py`（stdio JSON-RPC 2.0，复用 ToolRegistry，L2 只落 PendingAction）、`app/llm.py`（OpenAI 兼容 + Function Calling，确定性闸门前置，失败降级规则引擎，`X-Chat-Engine` 响应头）、`app/cowagent_local.py`（本地控制台联调器）；`POST /api/chat/pending-actions/{id}/confirm` 供 MCP/CowAgent 显式审批。密钥只放 `apps/api/.env`，默认 `LLM_ENABLED=false`；`~/.workbuddy/mcp.json` 已注册 `one-day` stdio server，需用户在 WorkBuddy 点「信任」。蓝图与实施结果见 `docs/chat-ai-mcp-phase2.md` 第 7 节；后端 pytest 31 项。步骤 5（云服务器 / Streamable HTTP + OAuth / 个人微信通道）按既定结论推迟。
- **边界**：记忆不分叉（业务数据以 ONE DAY 数据库为准，CowAgent 记忆仅作对话上下文）；限制 CowAgent 本地系统工具权限、审批点对齐 L2/L3。

## 故障排查 & 上下文
- 样式全丢：Vite HMR 缓存 css 空内容 → 停服务、删 `apps/web/node_modules/.vite`、重启。整页白屏无报错：Vite 缓存成空 JS 模块（~175B）→ `curl -s .../src/...tsx | wc -c` 逐个查，`touch` 异常文件重编译。
- 实机验证：agent-browser `--executable-path "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"`，输入用 `fill`；更稳的是 CDP 脚本（后台 Edge `--headless=new --remote-debugging-port=9222 --user-data-dir="D:/WorkBuddy_workspace/edge-cdp"`，Node 22 `WebSocket` 发 `Page.navigate`/`Runtime.evaluate`；React 受控输入用原型 value setter + `input` 事件）。
- 2026-12-24 起：8000 端口有一个**无法结束的幽灵 uvicorn**（PID 7568，tasklist/Get-Process 都查不到进程但端口在监听，跑的是旧代码，改表后 `/api/habit-check-ins` 报 500）。新版后端改在 **8001** 启动，Vite 用 `VITE_API_PROXY_TARGET=http://127.0.0.1:8001 pnpm --filter @workbeach/web dev --host 127.0.0.1 --port 5173` 重启，代理指向 8001（5173 保持可用）。排查 500 时先确认代理目标与后端版本，别只查 8000。
- 近期工作读 `.workbuddy/memory/` 最新 daily log 与本文件；跨会话讨论用 `conversation_search`（索引为空时可在 `~/.workbuddy/workbuddy.db` 的 `sessions` 表按标题定位 sessionId，再读同目录 `<sessionId>.jsonl`）。
