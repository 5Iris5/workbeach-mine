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
- 契约口径：schemas 用 camelCase alias 对齐 `packages/shared`；日期与前端 `lib/date.ts` 一致（Asia/Shanghai 本地日界、时间戳 UTC ISO）；21 张表，4 个 Alembic 迁移（`96e17629df77` / `d69de2633392` / `0c955010b09b` / `eec609845028`；autogenerate 会误加 `uq_app_meta_user_key`，需手动删）；后端 pytest 31 项、前端 tests 71（9 文件，移除 MSW/前端规则引擎副本后由 89 减至 71）。
- 关键细节：PATCH `/api/health-goals` 显式 null 清空体重三字段，早睡周锁仅在改 `sleepTime` 时 409；`waterMl` 小数 round 落库。年度清单同年 POST 覆盖返回 200，纪念日 PATCH 空白 title/date 保留原值、note null 清空。生活 4 篇初始示例由 `app_meta.life_cards_initialized` 一次性注入、删空不复活。灵感 `/api/notes` 初始真空态，按 pinned+createdAt 倒序，空内容 400、空白正文 PATCH 保留原值、null 清空标题/图片、tags trim 去重。
- 聊天已迁到服务端 `app/chat_engine.py`（L0 只读 / L1 写库带 undo / L2 `pending_actions` 10 分钟过期 + FNV-1a `actionHash` 确认 / L3 拦截）；`app/daily_summary.py` 与日历页当日回顾同口径；撤销补齐 `PATCH/DELETE /api/moods/{date}`、`DELETE /api/habit-check-ins/{id}`；前端规则引擎副本已随 MSW 一并删除，服务端为唯一实现。`/api/automation` 只写定义不自行调度。
- 运维：`uvicorn --reload` 在本机 Git Bash 不检测变更，改后端代码要手动重启 8000；PowerShell `Start-Process -WindowStyle Hidden` 启动的 uvicorn 几分钟后退出，改用受会话任务管理的后台命令 (`cd apps/api && ./.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 8000`)。排查 500 先 `curl 127.0.0.1:8000/api/health`、`/api/chat/sessions`，再验 `127.0.0.1:5173/api/...` 代理。

## 左侧菜单（`apps/web/src/navigation.ts`，测试 `navigation.test.ts`）
01 Today：今日、聊天(`/chat`)｜02 Calendar：专注(路由仍 `/learning`)、日历｜03 Life：健康、生活、灵感(`/inspiration`)｜04 AUTOMATIC：自动化、知识库｜05 Efficiency：记忆、统计复盘｜底部：个人设置。

## UI 风格约定（长期，后续一律遵循）
- 卡片一律无边框线（含白色 `.panel`），靠底色 + 圆角 + `--shadow-soft` 区分；例外：右栏/透明区上下分隔线（`.today-rail .panel`、`.day-panel`）、表单控件、标签 chip、勾选框、小圆点自身边框。
- 勾选框统一正方形 18×18、3px 圆角，选中 `--accent` 填充 + 白 `<Check size={12} strokeWidth={2.5} />`；禁止圆形（头像/周历圆点/三段式打卡 ○ 不受限）。
- 图标一律 lucide-react 具名导入（禁字符图标、禁 `import * as icons`）；`navigation.ts` 纯数据、`NavItem.icon: NavIconName`，`components/layout/NavIcon.tsx` 用 `Record<NavIconName, LucideIcon>` 映射，`size={16} strokeWidth={1.8}`，颜色由 `.nav-icon` currentColor 继承；按钮/图标容器 flex 居中 + `gap:4px`。
- Pastel 多色 SVG 例外：`assets/icons/pastel/` 经 `components/PastelIcon.tsx`（显式 `?url` 映射）引用，保留自身 fill，仅用于插画/心情。
- 专注页日/周/月任务卡用 135° 浅渐变（无边框，强调色日 `#a786db` / 周 `#99d167` / 月 `#639fff`）；按「学习/工作」分段切换（`.cycle-switch`，默认学习），一次只显示当前分类 3 张卡。

## 默认数据：内置项必须读取口自愈（后端 `ensure_defaults`）
- 老数据路径（已有 `workbeach.tasks`）不走 `ensureSeeded()`；任何新增默认/内置项必须在读取口幂等自愈，不能只放 seed；验证要模拟老 localStorage（agent-browser 每次新 profile 会掩盖此问题）。
- 默认学习主题只有固定不可删的「其他」(`builtIn: true`)；一次性迁移 `removeSeededDefaultTopics()` 仅回滚恰好「6 示例 + 其他」。健康页 `ensureHealthDefaults()` 补 8 项健康习惯与 `HealthGoal` 默认值。

## 已落地页面要点（细节以代码为准）
- **Today `/today`**：左右两栏、右栏与欢迎卡齐平；左「今日重点任务」+「本周日历」并排，下方今日安排 + 底部三卡（≤1300px 堆叠、≤1000px 单栏）。重点任务 = study + day 任务；今日安排 = 全部 Schedule（唯一写入口）；三卡 = 学习专注 / 工作进度 / 健康习惯跳转。右栏：TODAY 大日期、下班倒计时（`isWorkday`，节假日不显、调休按工作日）、今日心情（Pastel 四态，每天一条）、Quick Note（草稿只存 `workbeach.note-draft`，「保存为一条记录」才 POST `/api/notes`；应用内浮动便签，排除原生桌面组件）。
- **专注 `/learning`**：日/周/月周期任务按学习/工作切换；专注计时、标签管理。
- **健康 `/health`**：今日打卡 `0/8`、本周排行、本周未完成习惯（原因存 `HabitCheckIn.reason`）、月度矩阵、健康目标。8 项固定习惯用 `Habit.domain='health'` 与右栏 `daily` 隔离；POST 超集承载 `checkedInAt/waterMl/selectedItems/weightKg/reason`（null 清除）。晚间目标以中午 12:00 为日界；运动卡占分母不计完成；早睡目标一周只改一次（`sleepTimeUpdatedWeek` 周一解锁，PATCH 409）；睡觉时长健康页默认 7.5h、日历页 `summarizeSleep` 三态不取默认。
- **生活 `/life`**：左图文卡等宽等高网格（3/2/1 列，封面 4:3）、右只读时间轴；编辑 `/life/edit(/:id)`（TipTap + Canvas 压缩）、阅读 `/life/:id`，实体 `LifeCard` 走 `/api/life-cards`。
- **灵感 `/inspiration`**：左 CSS columns 3 列真瀑布流、右只读时间轴；**初始真空态不注入示例 Note**；写入口 = Today Quick Note / 浮动便签 + 灵感页「写灵感」，共用 `Note` 与 `NoteFormPanel`（可选 `imageUrl/tags`）。
- **日历 `/calendar` & `/calendar/goals`**：年度鸟瞰不做第二编辑后台。左月历 + 只读当日回顾（心情→睡眠→任务→安排→健康打卡→专注时长→特殊日子）；右年度天数进度→法定节假日（不标调休）→纪念日(最近 3)→年度目标清单→上一年跳转。`AnnualGoal` = 每年一份 `{id,year,blocks}`，`blocks` 为 `{id,type:'text'|'check',text,checked?}`（text=「标签」、check=「项」）；`GoalDocEditor` 备忘录式连续输入（回车续行、退格删行、无添加按钮，顶部 select 选行类型、行尾 chip 单独切）；`countGoalChecks()` 只算第一个标签之前的项。`/calendar/goals` 行优先瀑布流（`useMasonryColumnCount` + `index % columnCount`），历史年只读「仅回看」。`Anniversary`/`AnnualGoal` 不注入示例数据。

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
- 近期工作读 `.workbuddy/memory/` 最新 daily log 与本文件；跨会话讨论用 `conversation_search`（索引为空时可在 `~/.workbuddy/workbuddy.db` 的 `sessions` 表按标题定位 sessionId，再读同目录 `<sessionId>.jsonl`）。
