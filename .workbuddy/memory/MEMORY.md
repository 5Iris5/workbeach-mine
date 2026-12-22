# WorkBeach / ONE DAY - 项目长期记忆

## 定位与架构（不要擅自改选型）
- 个人工作台（自己 + 少数朋友，各自独立账号、数据按 userId 严格隔离，不开放注册、不做复杂权限）；网页版 + 后期 PWA，数据云存储，前端先行。
- 品牌：侧边栏徽标 `D`、名称 `ONE DAY`（顶栏面包屑同步）。
- 单仓 monorepo（pnpm workspace + Turbo）：`apps/web` = React + TS + Vite + React Router + TanStack Query；`apps/api` = Python + FastAPI + SQLAlchemy(async) + PostgreSQL（Docker）+ Alembic（2026-12-22 起已落地，见下文）；`packages/shared` = 共享类型与 API 契约；`packages/config` = 共享 TS/ESLint。`apps/worker` 仅占位；后期迁云服务器，PWA 最后加。
- mock 层 = MSW + localStorage；组件不直接 fetch/操作 localStorage，统一走 api-client 与 hooks。`public/mockServiceWorker.js` 必须存在（缺失则 mock 全失效）。
- 所有实体保留 `userId`（当前固定 `'local-user'`）；将来由服务端凭证推导，绝不信任客户端传来的 userId。
- 字段与接口策略：Today 与各源页面共用同一套实体与 CRUD 接口（字段超集、按需取子集），支持 `date/from/to/limit/cursor/fields/categories` 筛选分页投影；只在新业务对象或只读聚合统计时新增端点。

## 后端与数据库接入（2026-12-22 开工，渐进式按端点切换）
- 环境：`docker-compose.yml` 起 `workbeach-postgres`（postgres:16-alpine，5432，库/用户 `workbeach`，默认密码 `workbeach_dev`）；`apps/api/.venv` 装 FastAPI/SQLAlchemy[asyncio]/asyncpg/aiosqlite/alembic/pydantic-settings/greenlet/tzdata/pytest/httpx；后端 `uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload`，Alembic 迁移在 `apps/api/migrations`。
- `userId` 由 `app/deps.py:get_user_id` 服务端推导（dev 期固定 `local-user`），payload 里的 `userId` 一律忽略；`get_ready_session` 在读取口调 `app/defaults.py:ensure_defaults` 幂源自愈 8 项健康习惯、默认设置/健康目标与固定「其他」主题，不注入示例业务数据。
- 渐进切换开关：`apps/web/src/lib/backend-routing.ts` 的 `REAL_BACKEND_PREFIXES` 白名单；`mocks/browser.ts` 过滤掉这些前缀对应的 MSW handler，其余请求继续 MSW；Vite `/api` 代理到 `http://127.0.0.1:8000`（`VITE_API_PROXY_TARGET` 可覆盖）；`VITE_USE_MOCK=false` 整体关闭 MSW。
- 已接入：**今日 `/today`**、**专注 `/learning`**、**健康 `/health`**、**日历 `/calendar`**（含 `/calendar/goals`）、**生活 `/life`**（含编辑/阅读页）、**灵感 `/inspiration`**（含今日 Quick Note / 浮动便签共用写入）、**聊天 `/chat`**（含会话/消息/确认闸门/撤销、`/api/review/daily`、`/api/automation`、`/api/automation-runs`）全量端点（tasks / schedules / notes / moods / settings / habits / habit-check-ins / health-goals / focus-sessions + summary / focus-goals / focus-topics CRUD / annual-goals CRUD / anniversaries CRUD / life-cards CRUD / chat / review / automation）。健康页 PATCH `/api/health-goals` 支持显式 null 清空体重三字段，早睡周锁仅在实际改 `sleepTime` 时 409；小数 `waterMl`/`waterTargetMl` 容忍并 round 落库。年度清单同年份 POST 覆盖内容返回 200（新建 201），纪念日 PATCH 空白 title/date 保留原值、note null 清空。生活 4 篇初始示例由 `app_meta.life_cards_initialized` 一次性注入、删空不复活；`imageUrl` 支持压缩后 data URL。灵感 `/api/notes` 与 MSW 口径一致，初始真空态不注入示例 Note，按 pinned+createdAt 倒序，空内容 400、空白正文 PATCH 保留原值、null 清空标题/图片、tags trim 去重、pinned 置顶、q/tag/date/from/to/limit 筛选。聊天已从前端规则引擎整体迁到服务端 `app/chat_engine.py`（async 读写 DB，L0/L1/L2 PendingAction/L3 拦截逻辑不变），撤销补齐 `PATCH/DELETE /api/moods/{date}`、`DELETE /api/habit-check-ins/{id}`；前端 `features/chat/engine.ts` 仅留作 MSW 兜底与单测。未接入端点只剩 `knowledge / memory / projects / learning`（尚无业务实现）。
- 契约：schemas 用 camelCase alias 与 `packages/shared` 对齐；日期口径与前端 `lib/date.ts` 一致（Asia/Shanghai 本地日界，时间戳 UTC ISO）；数据库 21 张表，Alembic 迁移 `96e17629df77_initial_tables.py` + `d69de2633392_calendar_tables.py` + `0c955010b09b_life_cards_and_app_meta.py` + `eec609845028_chat_and_automation_tables.py`（autogenerate 会误加 `uq_app_meta_user_key`，需手动删）；后端 pytest 19 项（`test_api.py` 11 + `test_chat.py` 8）、前端 tests 89（含 `backend-routing.test.ts` 9 项）。
- 运维：`uvicorn --reload` 在本机 Git Bash 下不检测文件变更，改后端代码后需手动重启 `127.0.0.1:8000`。用 PowerShell `Start-Process -WindowStyle Hidden` 启动的 uvicorn 会在若干分钟后退出（前端代理随即报 500）；改用受会话任务管理的后台命令启动 (`cd apps/api && ./.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 8000`) 可持续存活。排查接口 500 时先 `curl http://127.0.0.1:8000/api/health` 与 `.../api/chat/sessions`，并用 `curl http://127.0.0.1:5173/api/...` 验证代理。

## 协作规则
1. 未明确说「可以开始写代码」前只回答、不动手；新功能开始前同样先确认。
2. 沿用上述架构与约定；变更先说明理由并征求意见。
3. 每次改动后执行 `pnpm lint && pnpm typecheck && pnpm test && pnpm build`，保持 `http://127.0.0.1:5173/` 可用（停了用 `pnpm --filter @workbeach/web dev --host 127.0.0.1 --port 5173` 重启）。
4. 实质性工作后追加 `.workbuddy/memory/YYYY-MM-DD.md`；长期结论沉淀到本文件。

## 左侧菜单（定义在 `apps/web/src/navigation.ts`，测试 `navigation.test.ts`）
01 Today：今日、聊天（`/chat` 阶段 1 落地中）｜02 Calendar：专注（路由仍 `/learning`）、日历｜03 Life：健康、生活、灵感（`/inspiration`）｜04 AUTOMATIC：自动化、知识库｜05 Efficiency：记忆、统计复盘｜底部：个人设置。

## UI 风格约定（长期，后续一律遵循）
- **卡片一律无边框线**（含白色 `.panel`），靠底色 + 圆角 + 阴影（`--shadow-soft`）区分；例外仅右栏/透明区上下分隔线（`.today-rail .panel`、`.day-panel`）、表单控件、标签 chip、勾选框、小圆点自身边框。
- **勾选框统一正方形** 18×18、3px 圆角，选中 `--accent` 填充 + 白色 `<Check size={12} strokeWidth={2.5} />`；禁止圆形。头像/周历圆点/三段式打卡 ○ 不受限。
- **图标一律 lucide-react 具名导入**（禁止字符图标 `↗ × ✓ ○` 等、禁止 `import * as icons`）；`navigation.ts` 纯数据、`NavItem.icon: NavIconName`，`components/layout/NavIcon.tsx` 用 `Record<NavIconName, LucideIcon>` 映射，`size={16} strokeWidth={1.8}`，颜色由 `.nav-icon` currentColor 继承。按钮/图标容器 flex 居中 + `gap:4px`。
- **Pastel 多色 SVG 例外**：`assets/icons/pastel/` 经 `components/PastelIcon.tsx`（显式 `?url` 映射）引用，保留自身 fill，仅用于插画/心情；线性图标仍用 lucide。
- **专注页日/周/月任务卡用 135° 浅渐变**（在原底色上浅→更浅，无边框，强调色日 `#a786db` / 周 `#99d167` / 月 `#639fff` 不变）；按「学习 / 工作」分段切换（`.cycle-switch`，默认学习），一次只显示当前分类 3 张卡。

## mock 数据层：内置/默认数据必须读取口自愈
- 老数据路径（已有 `workbeach.tasks`）不走 `ensureSeeded()`，只在读取口幂等兜底才不会丢默认项。约定：任何新增默认/内置项必须在读取口做幂等自愈，不能只放 seed；验证要模拟老 localStorage（agent-browser 每次新 profile 会掩盖此问题）。
- 默认学习主题**只有固定不可删的「其他」**（`builtIn: true`），不注入 6 个示例；一次性迁移 `removeSeededDefaultTopics()` 仅回滚恰好「6 示例 + 其他」的列表。
- 健康页 `ensureHealthDefaults()` 补 8 项健康习惯与 `HealthGoal` 默认值。

## 已落地页面要点
- **Today `/today`**：左右两栏、右栏与欢迎卡顶部齐平；左主区「今日重点任务」+「本周日历」并排，下方今日安排与底部三卡；≤1300px 内两卡堆叠、≤1000px 单栏。欢迎卡「安排」= 当日 Schedule 条数；今日重点任务 = study + day 任务（标签仅全部/学习/工作），右上角 ArrowUpRight 跳 `/learning`；本周日历圆点由 study/work 任务 focusDate 决定，仍保留 Eye/EyeOff 隐藏；今日安排展示全部 Schedule（唯一写入口，可删）。底部三卡：学习专注（`GET /api/focus-sessions/summary?date=today`）、工作进度（当日 `work` 日任务完成率）、健康习惯（跳 `/health`）。右栏 TODAY 大日期、下班倒计时（`isWorkday(date)` 判节假日不显示、调休上班日按工作日）、今日心情（Pastel 四态，`/api/moods` 每天一条）、Quick Note（草稿只存 `workbeach.note-draft`，「保存为一条记录」才 POST `/api/notes`；浮动便签方案 A 应用内浮动便签，排除原生桌面组件）。
- **专注 `/learning`**：日/周/月周期任务按学习/工作切换；专注计时「今日专注时间」、标签管理「标签」。
- **健康 `/health`**：今日打卡 `0/8`、本周排行、本周未完成习惯（点红 × 填原因存 `HabitCheckIn.reason`）、月度矩阵、健康目标。8 项固定习惯用 `Habit.domain='health'` 与右栏 `daily` 隔离；`GET /api/habits?domain=health`；POST 同实体超集承载 `checkedInAt/waterMl/selectedItems/weightKg/reason`（null 清除）。晚间目标以中午 12:00 为日界，跨零点 00:30 相对 23:30 判失败；运动卡占分母但不计完成。早睡目标一周只改一次（`sleepTimeUpdatedWeek` 周一解锁，PATCH 409）；睡觉时长自动算（健康页默认 7.5h，日历页 `summarizeSleep` 三态不取默认值）。
- **生活 `/life`**：左图文卡片等宽等高网格（3 列 / ≤1280 两列 / ≤720 一列，封面 4:3）；右只读时间轴。编辑 `/life/edit(/:id)`（TipTap + Canvas 压缩），阅读 `/life/:id`；实体 `LifeCard` 走 `/api/life-cards`。
- **灵感 `/inspiration`**：左真瀑布流（CSS columns 3 列）右只读时间轴；**不注入示例 Note、初始真空态**；写入入口 = Today Quick Note / 浮动便签 + 灵感页「写灵感」，共用 `Note` 与 `NoteFormPanel`（扩展可选 `imageUrl/tags`）。
- **日历 `/calendar` & `/calendar/goals`**：年度鸟瞰，不做第二编辑后台。左月历 + 当日回顾（顺序：心情→睡眠→学习/工作任务→安排→健康打卡→专注时长→特殊日子，只读仅跳转）；右年度天数进度→法定节假日（不标调休）→重要纪念日（最近 3 个）→当年年度目标清单→上一年跳转。`AnnualGoal` = 每年一份清单文档 `{id,year,blocks}`，`blocks` 为 `{id,type:'text'|'check',text,checked?}`（文案：`text` 叫「标签」、`check` 叫「项」）；`GoalDocEditor` 备忘录式连续输入（回车续行、退格删行、方向键换行、无添加按钮，顶部 select 选当前行类型、行尾 chip 可单独切）；完成数 `countGoalChecks()` 只算第一个标签之前的项。编辑器是卡片级覆盖，`/calendar/goals` 有「新增年度清单」、行优先瀑布流（`useMasonryColumnCount` + `index % columnCount`），历史年（< 今年）只读「仅回看」。`Anniversary`/`AnnualGoal` 不注入示例数据。

## 聊天菜单与 AI 接入方案（2026-12-21 会话定稿，阶段 0+1 已获准开工）
- **最终收敛架构**：CowAgent = 通道 + 大脑 + 闹钟；ONE DAY = 数据 + 工具 + 界面。**不集成 Server酱、不写微信推送适配器、不存推送密钥、`UserSettings` 不加推送字段、ONE DAY 不自起 cron**；日报由 CowAgent 定时经 MCP 调 `get_daily_summary` 主动推送。`GET /api/review/daily?date=today` 只读聚合与日历页当日回顾同源。
- **四项拍板**：微信通道选个人微信（个人订阅号只能被动回复、不能主动推日报且仅支持服务器部署）；CowAgent 先本地后迁云服务器；模型先 DeepSeek 后期可换（ONE DAY 阶段 2 收敛在 OpenAI 兼容接口后）；先做阶段 0 + 阶段 1（阶段 3 的 MCP 需提前到阶段 2 与后端一起做）。
- **统一 Command 模型**：即时操作、一次性定时、周期自动化都是同一条 `Command`（`type/payload/trigger(immediate|once|recurring)/userId/status/idempotencyKey/source`），触发器不同；聊天是输入面，自动化是独立平台（统一触发 + 可插拔 handler：`command` / `workflow` / `fetch_and_store`）。
- **对话三分类 + 风险闸门**：L0 只读问答（一等公民，纯文本回答 + 跳转，绝不写库）；L1 新增/勾选（执行后回执带「撤销 / 去查看」，缺参或指代不唯一仍反问）；L2 修改/覆盖历史（展示「原值 → 新值」差异待确认）；L3 删除/批量/不可逆（**不开放删除工具**，只定位条目并给原页面跳转）。机制：工具分层白名单 `read/safeWrite/confirmWrite/chatBlocked` + `PendingAction` 落库（`actionHash + userId + expiresAt`，仅显式确认且 hash 匹配才执行）+ `needs_clarification` 候选项 + `source=chat` 审计快照。
- **`ToolRegistry` 双入口**：唯一一份 `{name, description, inputSchema, handler, riskLevel}`，`/api/chat` 供 LLM Function Calling、MCP Server 供 `tools/list` 与 `tools/call`。首期工具：`create_task / done_task / create_schedule / create_note / upsert_mood / check_in_habit / query_summary / get_daily_summary / create_automation / list_automations`。MCP 发现 = `~/.workbuddy/mcp.json` 静态注册点「信任」→ `initialize` → `tools/list` → `tools/call`（支持 `notifications/tools/list_changed`；开发 stdio、上线 Streamable HTTP + OAuth/Bearer）。
- **契约改动（阶段 0）**：`packages/shared` 补 `Command / PendingAction / AutomationRun`，扩 `AutomationTask`（`trigger / handler / config / lastRunAt? / nextRunAt?`）与 `Knowledge`（`sourceUrl? / fetchedAt? / excerpt?`），新增日报聚合端点常量。
- **阶段 1 范围**：`App.tsx` 摘掉 `/chat` 的 PlaceholderPage；新增 `features/chat/`（会话列表、消息流、问答气泡、回执卡、快捷 chips、澄清候选项、`PendingAction` 确认条）；MSW 加 `GET/POST /api/chat`、会话、自动化与日报聚合，规则式意图解析（关键词 + 正则）**真调 `db.ts`** 写 localStorage；遵循 UI 约定；验收约 10 条写指令 + 5 条问答 + L2/L3 反问。
- **边界**：记忆不分叉（业务数据一律以 ONE DAY 数据库为准，CowAgent 记忆仅作对话上下文）；限制 CowAgent 本地系统工具权限、审批点对齐 L2/L3。
- **实现状态（2026-12-21）**：阶段 0 + 阶段 1 已完成并验收。阶段 0 落在 `packages/shared`（`tools/registry.ts` 11 条工具 Schema、`Command`/`PendingAction`/`AutomationRun`、扩 `AutomationTask`/`Knowledge`/`DailySummary`/`API_ENDPOINTS`）；阶段 1 落在 `apps/web/src/features/chat/`（`ChatPage`/`SessionList`/`MessageBubble`/`logic`/`engine`/`daily-summary`/`api`/`hooks`/`chat.css`）+ `mocks/db.ts` 五组新存储 + `mocks/handlers/chat.ts`；`App.tsx` 已挂 `/chat`。单测 76 全绿，CDP 实机点击流全通过；日报为预览 + 模拟发送，不接微信通道。下一步为阶段 2（后端真 AI + MCP Server，CowAgent 校验/调度提前到该阶段）。
- **实现状态（2026-12-22）**：聊天模块已接入后端与 PostgreSQL。`app/chat_engine.py` 承接全部规则解析与执行（L0 只读 / L1 写库带 undo / L2 `pending_actions` 落库 10 分钟过期 + FNV-1a `actionHash` 确认 / L3 拦截 + 分句承接 + 澄清）；`app/daily_summary.py` 与前端 `daily-summary.ts` 同口径，`/api/review/daily` 与聊天日报共用；`/api/automation` 只写定义不自行调度。白名单已含 chat/review/automation/automation-runs。阶段 2 仍待做：后端真 AI（DeepSeek / OpenAI 兼容接口）、MCP Server（`ToolRegistry` 双入口）、CowAgent 接入。

## 故障排查
- 样式全丢：Vite HMR 缓存 `today.css` 空内容 → 停服务、删 `apps/web/node_modules/.vite`、重启；查 `curl http://127.0.0.1:5173/src/features/today/today.css | grep __vite__css`。
- 整页白屏无报错：Vite 缓存成空 JS 模块（~175B sourcemap）→ `curl -s http://127.0.0.1:5173/src/...tsx | wc -c` 逐个查，`touch` 异常文件重新编译（已在 `CycleTaskCard.tsx` 复现两次）。
- 实机验证：agent-browser 用 `--executable-path "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"`，输入用 `fill`；更稳的是 CDP 脚本（后台启动 Edge `--headless=new --remote-debugging-port=9222 --user-data-dir="D:/WorkBuddy_workspace/edge-cdp"`，Node 22 `WebSocket` 连 `webSocketDebuggerUrl` 发 `Page.navigate`/`Runtime.evaluate`/`Page.captureScreenshot`；React 受控输入用原型 value setter + `input` 事件）。

## 上下文获取
- 近期工作读 `.workbuddy/memory/` 最新 daily log 与本文件；跨会话讨论用 `conversation_search`（若索引为空，可在 `~/.workbuddy/workbuddy.db` 的 `sessions` 表按标题定位 sessionId，再读同目录 `<sessionId>.jsonl`）。
