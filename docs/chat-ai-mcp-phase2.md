# 聊天模块 / 真 AI / MCP Server 详情文档

> 版本：2026-12-22 · 适用范围：ONE DAY（WorkBeach）阶段 1 收尾与阶段 2 开工蓝图  
> 本文回答「阶段 2 前需要打通什么渠道」，并在前置渠道梳理完成后给出聊天模块现状、真 AI 与 MCP Server 的完整设计与实施顺序。**本文是设计与决策文档，不含代码实现。**

---

## 0. 结论摘要（先看这里）

| 前置渠道          | 阶段 2 开工前是否必须             | 说明                                                                                                                                  |
| ------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 购买云服务器        | **不需要**                  | 开发期本机 Docker PostgreSQL + FastAPI + MCP stdio 已足够；只有要 7×24 主动推日报 / 个人微信常驻 / Streamable HTTP MCP + OAuth 时才需要                        |
| AI 模型密钥       | **需要，但可后置到「真 AI 接线」这一步** | `DEEPSEEK_API_KEY`（或任意 OpenAI 兼容 `base_url` + `model`）只放 `apps/api/.env`，绝不进前端；没有密钥也能先把 ToolRegistry、MCP Server、LLM 调用层骨架做完，用规则引擎兜底 |
| MCP 注册点       | **需要打通（本地即可）**           | `~/.workbuddy/mcp.json` 静态注册 + WorkBuddy 自定义连接器里点「信任」，随后 `initialize` → `tools/list` → `tools/call`                                 |
| 微信 / 推送通道     | **阶段 2 开工不需要**           | 已拍板不接 Server酱、不写微信推送适配器、不存推送密钥、ONE DAY 不自起 cron；个人微信通道属于后期 CowAgent 常驻阶段                                                            |
| CowAgent 本地运行 | **需要（先本地后迁云）**           | 通道 + 大脑 + 闹钟；本地系统工具权限需限制，审批点对齐 L2/L3                                                                                                |

**一句话**：现在就能开工阶段 2，唯一硬前置是「决定模型厂商并准备一个服务端密钥」；买服务器和接微信都可以推到阶段 2 末尾。

---

## 1. 现状盘点：聊天模块已落地到哪里

### 1.1 架构定位（已拍板，不要擅自改）

- **CowAgent = 通道 + 大脑 + 闹钟；ONE DAY = 数据 + 工具 + 界面。**
- ONE DAY 不集成 Server酱、不写微信推送适配器、`UserSettings` 不加推送字段、不自起 cron；日报由 CowAgent 定时经 MCP 调 `get_daily_summary` 主动推送。
- 微信通道选**个人微信**（个人订阅号只能被动回复、不能主动推日报且仅支持服务器部署）；CowAgent 先本地后迁云服务器。
- 模型先 **DeepSeek**，后期可换；ONE DAY 阶段 2 收敛在 **OpenAI 兼容接口**之后。
- 记忆不分叉：**业务数据一律以 ONE DAY 数据库为准**，CowAgent 记忆仅作对话上下文。

### 1.2 当前数据链路

```
浏览器 /chat  →  api-client(apiFetch)  →  Vite /api 代理  →  FastAPI:8000  →  PostgreSQL(Docker)
                                                              │
                                                              ├─ routers/chat.py
                                                              ├─ chat_engine.py（规则解析 + 执行）
                                                              ├─ daily_summary.py（只读聚合）
                                                              └─ routers/review.py / automation.py
```

- 所有端点已接入 FastAPI；2026-12-23 已彻底移除 MSW（`mocks/`、`backend-routing.ts`、`public/mockServiceWorker.js`、前端规则引擎副本与 `msw` 依赖），`/api` 请求经 Vite 代理直达真实后端，DevTools 不再出现 `mockServiceWorker.js` 发起器。
- `GET /api/review/daily` 为只读聚合，与日历页「当日回顾」同源；阶段 1 日报在聊天页是「预览 + 模拟发送」，不接微信通道。

### 1.3 端点清单（聊天相关）

| 端点                               | 方法             | 职责                                                            |
| -------------------------------- | -------------- | ------------------------------------------------------------- |
| `/api/chat/sessions`             | GET / POST     | 会话列表（updatedAt 倒序）/ 新建会话（默认标题「新对话」）                           |
| `/api/chat/messages?sessionId=`  | GET            | 按 createdAt 升序取消息，缺 sessionId 400                             |
| `/api/chat`                      | POST           | 一轮对话；写 user 消息 → 跑引擎 → 写 assistant 消息 → 返回 `ChatTurnResponse` |
| `/api/chat/pending-actions/{id}` | DELETE         | 放弃待确认动作（status=canceled，204）                                  |
| `/api/review/daily?date=`        | GET            | 当日只读聚合 `DailySummaryOut`，非法格式 400，默认今天                        |
| `/api/automation`                | GET / POST     | 自动化定义列表 / 新建（同时插一条 `AutomationRun` done 日志）                   |
| `/api/automation/{task_id}`      | DELETE         | 删除定义（204 幂等）                                                  |
| `/api/automation-runs`           | GET            | 运行日志（startedAt 倒序）                                            |
| `/api/moods/{date}`              | PATCH / DELETE | **撤销端点**：恢复心情原值 / 删除当天心情                                      |
| `/api/habit-check-ins/{id}`      | DELETE         | **撤销端点**：删除一次打卡                                               |

聊天执行还会读写既有业务端点：`/api/tasks`、`/api/schedules`、`/api/notes`、`/api/moods`、`/api/habit-check-ins`、`/api/focus-sessions`、`/api/anniversaries` 等。

### 1.4 数据模型（数据库共 21 张表）

| 表                  | 关键字段                                                                                                                                    | 用途                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `chat_sessions`    | title                                                                                                                                   | 会话                        |
| `chat_messages`    | session_id / role / content / risk_level / actions(JSON) / clarification(JSON) / daily_summary(JSON) / push_preview / pending_action_id | 消息流与结构化回执                 |
| `pending_actions`  | action_hash / status / command(JSON) / preview / expires_at                                                                             | L2 确认闸门落库（10 分钟过期）        |
| `automation_tasks` | name / schedule / status / trigger / handler / config / last_run_at / next_run_at                                                       | 自动化定义（统一触发 + 可插拔 handler） |
| `automation_runs`  | task_id / status / started_at / finished_at / summary / error / artifacts                                                               | 运行日志 / 未来「记忆 = 来源审计」      |

迁移：`96e17629df77` → `d69de2633392` → `0c955010b09b` → `eec609845028_chat_and_automation_tables.py`（注意 Alembic autogenerate 会误加 `uq_app_meta_user_key`，需手动删除）。

### 1.5 统一 Command 模型与风险分级

|   |   |   |
| - | - | - |

- 即时操作、一次性定时、周期自动化都是同一条 `Command`：`{id, type, payload, trigger(immediate|once|recurring), userId, status, idempotencyKey, source}`；触发器不同，模型相同。
- `idempotencyKey = FNV-1a(userId:type:key)`；`PendingAction.actionHash = FNV-1a(userId:idempotencyKey:canonical_json(payload))`，只有显式确认且 hash 匹配、未过期才执行。
- `packages/shared/src/tools/registry.ts` 是**唯一一份**工具契约：`{name, description, inputSchema, handler, riskLevel, category}`。当前 **14 条**定义，`listChatTools()` 排除 `chatBlocked` 后暴露 **13 条**：

| category       | riskLevel | 工具                                                                                                                           |
| -------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `read`         | L0        | `query_summary`、`get_daily_summary`、`list_automations`                                                                       |
| `safeWrite`    | L1        | `create_task`、`done_task`、`create_schedule`、`done_schedule`、`create_note`、`upsert_mood`、`check_in_habit`、`create_automation` |
| `confirmWrite` | L2        | `reschedule_schedule`、`reschedule_task`                                                                                      |
| `chatBlocked`  | L3        | `delete_entity`（仅定义边界，不出现在 `/chat` 与 `tools/list`）                                                                           |

- **对话三分类 + 风险闸门**：L0 只读问答（纯文本 + 跳转，绝不写库）；L1 新增/勾选（回执带「撤销 / 去查看」，缺参或指代不唯一仍反问）；L2 修改/覆盖历史（展示「原值 → 新值」待确认）；L3 删除/批量/不可逆（不开放删除工具，只定位条目并给原页面跳转）。
- 机制：工具分层白名单 + `PendingAction` 落库 + `needs_clarification` 候选项 + `source=chat` 审计快照。

### 1.6 服务端规则引擎（`app/chat_engine.py`，1671 行）

从前端 `logic.ts` 整体迁移，全部改为 async 读写数据库：

- 解析函数：`parse_target_date`、`parse_clock_time`、`infer_task_category`、`parse_task_cycle`、`detect_mood`、`parse_habit_command`、`extract_title`、`match_complete_task`、`match_mentioned_tasks`、`parse_ordinal`、`split_clauses`、`is_explicit_confirmation/cancel`、`hash_string`、`canonical_json`、`js_weekday` 等。
- 主入口 `run_chat_turn(session_id, content)`：确认闸门 → 澄清承接 → L3 删除拦截 → 分句承接 → `PendingAction` 落库。
- `execute_command(command)` 真正写库，返回 `ChatAction`（含 `undo`：`entityType / entityId / method / path / body`）。撤销路径示例：`DELETE /api/tasks/{id}`、`PATCH /api/moods/{date}`、`DELETE /api/habit-check-ins/{id}`、`DELETE /api/automation/{id}`。
- **当前实现覆盖的 command type**：`create_task`、`done_task`、`create_schedule`、`done_schedule`、`reschedule_schedule`、`create_note`、`upsert_mood`、`check_in_habit`、`create_automation`、`reschedule_task`（委托 `done_task`）。
- **当前实现未覆盖**：`query_summary`、`get_daily_summary`、`list_automations` 由 `_run_read_only()` / `summarize_day()` 直接承担，`delete_entity` 由 L3 拦截承担。→ **阶段 2 把 ToolRegistry 做成双入口时，必须补一层 handler 映射把 13 条工具全部对齐**，这是当前最主要的契约缺口。

### 1.7 前端契约与组件

- `ChatTurnResponse = { session, userMessage, assistantMessage, pendingAction? }`；`ChatMessage` 带 `riskLevel / actions / clarification / dailySummary / pushPreview / pendingActionId`。
- `features/chat/`：`ChatPage` / `SessionList` / `MessageBubble`（回执卡、日报卡、澄清 chips、确认条、撤销、去查看）/ `api.ts` / `hooks.ts`（TanStack Query 刷新关联 key）/ `logic.ts` / `chat.css`；规则引擎与日报聚合唯一实现在服务端。
- `useUndoChatAction` 直接按 `undo.method/path/body` 发请求；`useCancelPendingAction` 发 `DELETE /api/chat/pending-actions/{id}`。契约在阶段 2 **保持不变**，前端无需大改。

### 1.8 基线（已验证）

- 后端 pytest **19 passed**（`test_api.py` 11 + `test_chat.py` 8）；前端 **89 tests / 11 文件**；`pnpm lint / typecheck / build` 通过。
- 真库冒烟 26 项、CDP 实机 `/chat` 14 项全通过（写入、确认闸门、撤销、日报、自动化、L3 拦截、刷新后历史恢复）。
- 提交：`1053a06 feat: 聊天接入后端`。

---

## 2. 阶段 2 前置渠道：逐项判断

### 2.1 服务器：现在不用买

开发期三件套已在本机跑通：Docker `workbeach-postgres`、`apps/api` FastAPI(8000)、Vite(5173)。阶段 2 的 MCP Server 先做 **stdio**，由 CowAgent 本机拉起；真 AI 走云 API，由后端发起出站请求。两者都不需要公网入口。

**什么时候才需要云服务器**（阶段 2 末尾 / 后期）：

1. CowAgent 要 7×24 常驻并主动推日报（个人微信通道需要稳定在线）；
2. MCP 从 stdio 切到 **Streamable HTTP + OAuth/Bearer**，供远端 CowAgent 调用；
3. 把 `apps/api` 与 PostgreSQL 部署到云上，供多端访问 / PWA。

建议：先在笔记本完成「真 AI + MCP stdio + 本地 CowAgent」闭环，再一次性做上云，避免过早引入部署与鉴权复杂度。若届时要买，最小配置（1~~2 核 / 2~~4G / 单机 Docker）即可，PostgreSQL 可与 API 同机。

### 2.2 AI 模型密钥：需要，但只放服务端

- 选 **DeepSeek**（`https://api.deepseek.com` 的 OpenAI 兼容 `/chat/completions`），配置收敛在 OpenAI 兼容接口后，后期换模型只改配置。
- 新增到 `apps/api/.env`（并在 `.env.example` 补占位说明，**不要写真实值**）：

```
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=sk-****                 # 仅服务端，绝不进 VITE_* 变量
LLM_MODEL=deepseek-chat
LLM_ENABLED=false                   # 灰度开关：false 时继续走规则引擎
LLM_TIMEOUT_SECONDS=30
```

- 前端永远不接触密钥：`/api/chat` 是唯一出站口，密钥由 `Settings` 读取（`apps/api/app/config.py` 已是 `pydantic-settings` + `.env`）。
- **无密钥也能先做**：ToolRegistry handler 层、MCP Server、`/api/chat` 的 LLM 分支骨架、`LLM_ENABLED=false` 的规则引擎兜底与灰度开关，都可先完成；等密钥到位再打开开关联调。

### 2.3 MCP 注册点：本地打通即可

- 静态注册点 `~/.workbuddy/mcp.json` **目前不存在**，阶段 2 需创建；开发期以 stdio 方式注册 ONE DAY MCP Server。
- 发现流程：编辑 `mcp.json` → WorkBuddy 自定义连接器入口点「信任」→ `initialize` → `tools/list` → `tools/call`；支持 `notifications/tools/list_changed`。
- 上线后同一份 `ToolRegistry` 暴露为 Streamable HTTP + OAuth/Bearer，不再依赖本地配置文件。

### 2.4 微信 / 推送通道：阶段 2 开工不需要

已拍板「四不」：不集成 Server酱、不写微信推送适配器、不存推送密钥、`UserSettings` 不加推送字段、ONE DAY 不自起 cron。个人微信通道属于 CowAgent 常驻阶段；阶段 2 的日报仍是预览 + 模拟发送（或本地 CowAgent 控制台输出）。

### 2.5 CowAgent 与权限边界

- CowAgent 本地先跑：通道（个人微信，后期）、大脑（LLM）、闹钟（调度）。
- **限制其本地系统工具权限**，审批点对齐 L2/L3：MCP 侧 `confirmWrite` 工具必须同样走 `PendingAction` 确认，不能因为来源是 `mcp` 就绕过闸门。
- 记忆不分叉：业务数据一律以 ONE DAY 数据库为准。

### 2.6 前置检查清单（开工前逐项打勾）

- [ ] 选定模型厂商，拿到 `LLM_API_KEY`（只在 `apps/api/.env`）
- [ ] `apps/api/.env.example` 增加 LLM 配置项占位，后端 `Settings` 增加对应字段
- [ ] 创建 `~/.workbuddy/mcp.json` 并在 WorkBuddy 里「信任」新 server
- [ ] 明确 `LLM_ENABLED` 灰度策略（默认关闭，规则引擎兜底）
- [ ] 明确 CowAgent 本地系统工具白名单与 L2/L3 审批落点
- [ ] 决定是否需要云服务器（建议：阶段 2 末尾再定）
- [ ] 决定是否接个人微信通道（建议：阶段 2 末尾再定）

---

## 3. 阶段 2 目标架构

```mermaid
flowchart LR
  U[浏览器 /chat] -->|POST /api/chat| API[FastAPI /api/chat]
  CA[CowAgent 通道+大脑+闹钟] -->|MCP stdio / HTTP| MCP[MCP Server]
  API --> REG[ToolRegistry 双入口]
  MCP --> REG
  REG -->|Function Calling / tools-call| ENG[执行层 handler]
  ENG --> GATE[风险闸门 L0-L3 + PendingAction]
  GATE --> DB[(PostgreSQL)]
  API --> LLM[LLM OpenAI 兼容接口]
  LLM -->|tool_calls| REG
  ENG -.规则引擎兜底.-> CE[chat_engine.py]
```

### 3.1 ToolRegistry 双入口（唯一契约）

一份 `{name, description, inputSchema, handler, riskLevel, category}` 同时服务：

1. `/api/chat` 的 LLM Function Calling：`listChatTools()` → `tools` 参数；
2. MCP Server 的 `tools/list` 与 `tools/call`：`tools/list` 返回同一批 Schema，`tools/call` 按 name 分派 handler。

要求：`category=chatBlocked` 的工具不出现在任何一份列表；`confirmWrite` 工具在两条入口都必须先落 `PendingAction`，确认后才执行；所有写操作带 `source`（`chat` / `automation` / `mcp`）审计快照。


### 3.2 真 AI 接入设计

- `POST /api/chat` 增加 LLM 分支：`LLM_ENABLED=true` 且密钥存在时，组装 system prompt（角色、日期口径、风险分级、可用工具）→ 调 OpenAI 兼容 `chat/completions` 带 `tools` → 解析 `tool_calls` → 走同一执行层。
- `tool_calls` 与规则引擎共用 `execute_command` / handler，回执、撤销、`PendingAction` 结构完全一致，前端 `ChatTurnResponse` 不变。
- 保留规则引擎作为**兜底与灰度对照**：`LLM_ENABLED=false`、超时、模型报错、解析失败时降级到 `chat_engine.run_chat_turn`，并在回执/日志里标记降级原因。
- 多轮上下文：`GET /api/chat/messages` 取最近 N 条作为 messages；业务数据仍从数据库读，不把整库塞进上下文。
- 缺参 / 指代不唯一 → `needs_clarification` 候选项；L3 → 拦截并给跳转，这些行为由执行层保证，不依赖模型自觉。

### 3.3 MCP Server 设计

| 项  | 开发期                                        | 上线后                 |
| -- | ------------------------------------------ | ------------------- |
| 传输 | stdio（CowAgent 本机拉起）                       | Streamable HTTP     |
| 注册 | `~/.workbuddy/mcp.json` + 「信任」             | 远端配置 + OAuth/Bearer |
| 能力 | `initialize` / `tools/list` / `tools/call` | 同上 + 鉴权             |
| 通知 | `notifications/tools/list_changed`         | 同左                  |

- 首期工具沿用 `listChatTools()` 13 条；`get_daily_summary` 是 CowAgent 定时推日报的唯一数据入口，与 `/api/review/daily` 同源。
- MCP 调用同样按 `get_user_id` 推导用户，不接受客户端/MCP 传入的 `userId`；一次 `tools/call` 一个命令，幂等由 `idempotencyKey` 保证。
- 不新增「微信推送」工具；推送动作在 CowAgent 侧，ONE DAY 只提供数据与工具。

### 3.4 风险闸门在 AI / MCP 路径下的延续

| 级别 | 入口行为              | 落库/审计                                  |                  |
| -- | ----------------- | -------------------------------------- | ---------------- |
| L0 | 纯文本回答 + 跳转，绝不写库   | 无写操作                                   |                  |
| L1 | 执行后回执带「撤销 / 去查看」  | \`Command(source=chat                  | mcp)\` + undo 信息 |
| L2 | 展示「原值 → 新值」，等显式确认 | `pending_actions` 落库，hash 校验 + 10 分钟过期 |                  |
| L3 | 不开放删除工具，只定位并跳转    | 拦截回复，不写库                               |                  |

### 3.5 自动化平台对齐

|                                                                                                   |      |                                       |      |                                                  |
| ------------------------------------------------------------------------------------------------- | ---- | ------------------------------------- | ---- | ------------------------------------------------ |
| 统一触发 + 可插拔 handler（`command` / `workflow` / `fetch_and_store`）；`AutomationTask.trigger` 支持 \`cron | once | manual`，`Command.trigger`支持`immediate | once | recurring\`。ONE DAY 只写定义与运行日志，调度由 CowAgent 闹钟负责。 |

---

## 4. 实施顺序与验收

| 步骤                   | 交付                                                                                                 | 验收标准                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. 配置与契约             | `apps/api/.env.example` LLM 占位、`Settings` 字段、`LLM_ENABLED` 开关；`ToolRegistry` handler 层抽离并对齐 13 条工具 | 无密钥也能跑通；pytest 覆盖 registry 与 handler 映射                                      |
| 2. MCP Server（stdio） | `~/.workbuddy/mcp.json` 注册、信任、`initialize`/`tools/list`/`tools/call`、`list_changed`                | `tools/list` 返回 13 条且不含 `delete_entity`；`tools/call` 读写落 PostgreSQL；L2 走确认闸门 |
| 3. 真 AI 接线           | `/api/chat` LLM 分支、function calling、降级到规则引擎、上下文组装                                                  | 有密钥时自然语言写任务/查日报成功；无密钥/超时自动降级；前端契约零改动                                         |
| 4. CowAgent 本地联调     | 大脑 + 闹钟 + 通道（先控制台），经 MCP 调 `get_daily_summary`                                                     | 定时拿到当日小结；业务数据以 ONE DAY 库为准；审批点对齐 L2/L3                                       |
| 5. 上云与通道（可选）         | Streamable HTTP + OAuth/Bearer、云服务器、个人微信通道                                                         | 远端可调用；7×24 日报推送；不破坏本地开发闭环                                                    |

每步沿用项目门禁：`pnpm lint && pnpm typecheck && pnpm test && pnpm build`、`apps/api/.venv/Scripts/pytest.exe -q`、真库 curl 冒烟、CDP 实机点击流；实质性改动后追加 `.workbuddy/memory/YYYY-MM-DD.md` 并沉淀 `MEMORY.md`。

---

## 5. 风险与注意事项

1. **密钥泄漏**：只放 `apps/api/.env`，禁止 `VITE_*`、禁止提交真实值、禁止前端直连模型。
2. **userId 信任**：`get_user_id` 服务端推导（dev 固定 `local-user`），MCP 与 LLM 传入的 userId 一律忽略。
3. **确认闸门不可绕过**：LLM 可能一次给出多个 `tool_calls`，`confirmWrite` 必须逐条落 `PendingAction`；`actionHash` 与过期时间照旧校验。
4. **幂等与并发**：`idempotencyKey` 与 `PendingAction` 防重放；同一会话并发轮次需串行化，避免两条消息同时消费同一个 pending。
5. **降级可观测**：LLM 超时/失败降级要在日志或回执里留痕，避免「看起来是 AI 回答」实为规则引擎。
6. **运维**：本机 Git Bash 下 `uvicorn --reload` 不检测文件变更，改后端代码需手动重启 8000；用受会话任务管理的后台命令启动更稳定。
7. **Alembic**：autogenerate 会误报 `uq_app_meta_user_key`，新迁移需人工检查。
8. **MSW**：已彻底移除（2026-12-23），前端无任何 mock 层或 localStorage 业务数据；新增端点直接写 FastAPI + Migration 即可。

---

## 6. 附录：关键文件索引

| 路径                                                                 | 作用                                               |
| ------------------------------------------------------------------ | ------------------------------------------------ |
| `packages/shared/src/tools/registry.ts`                            | 14 条工具定义、`listChatTools()`、`getToolDefinition()` |
| `packages/shared/src/entities/{chat,command,review,automation}.ts` | 聊天 / Command / 日报 / 自动化契约                        |
| `packages/shared/src/api/endpoints.ts`                             | `API_ENDPOINTS` 端点常量                             |
| `apps/web/src/features/chat/*`                                     | 聊天页、API、hooks、UI、CSS、纯展示逻辑                         |
| `apps/api/app/chat_engine.py`                                      | 服务端规则解析 + 执行 + 确认闸门                              |
| `apps/api/app/daily_summary.py`                                    | 当日只读聚合（与日历页同源）                                   |
| `apps/api/app/routers/{chat,review,automation}.py`                 | 聊天 / 日报 / 自动化路由                                  |
| `apps/api/app/{config,deps,models,schemas,date_utils,holidays}.py` | 配置、依赖注入、ORM、Schema、日期、节假日                        |
| `apps/api/tests/test_chat.py`                                      | 聊天全链路 8 项测试                                      |
| `~/.workbuddy/mcp.json`                                            | MCP 静态注册点（阶段 2 创建）                               |

---

## 7. 阶段 2 实施结果（2026-12-23）

步骤 1～4 已落地，步骤 5（上云与个人微信通道）按既定结论推迟。

### 7.1 新增文件与改动

| 文件                                                                       | 内容                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/app/config.py` / `.env.example` / `pyproject.toml`             | 新增 `llm_base_url / llm_api_key / llm_model / llm_enabled / llm_timeout_seconds / llm_history_limit` 与 `llm_ready` 属性；`httpx` 升为主依赖；`.env` 不存在或 `LLM_ENABLED=false` 时默认走规则引擎                                                                                          |
| `apps/api/app/tool_registry.py`                                          | 14 条工具契约与 `packages/shared/src/tools/registry.ts` 逐条对齐；`list_chat_tools()` 暴露 13 条，`openai_tools()` 转 Function Calling 格式；`validate_tool_args()` 按 `inputSchema` 校验；`ToolExecutor` 把 13 条工具全部映射到 `ChatEngine.execute_command` / `PendingAction` / `summarize_day`    |
| `apps/api/app/mcp_server.py`                                             | stdio JSON-RPC 2.0：`initialize` / `ping` / `tools/list` / `tools/call` / `notifications/tools/list_changed`；结果与 `tools/call` 共用 ToolRegistry；`structuredContent` 携带 actions / clarification / dailySummary / pendingAction；`userId` 服务端推导，入参传 `userId` 直接被 schema 拒绝 |
| `apps/api/app/llm.py`                                                    | OpenAI 兼容 `/chat/completions`（默认 DeepSeek）；system prompt 内置日期与 L0-L3 规则；调用模型前确定性执行 L2 确认 / 澄清承接 / L3 拦截；`tool_calls` 走 `ToolExecutor(source="chat")`，一轮最多一个写工具                                                                                                       |
| `apps/api/app/routers/chat.py` / `app/chat_engine.py` / `app/schemas.py` | `/api/chat` 增加 LLM 分支与 `X-Chat-Engine: llm\|rules\|rules-fallback` 响应头；新增 `POST /api/chat/pending-actions/{id}/confirm`（须 `confirm=true` + hash/有效期校验），供 MCP / CowAgent 显式审批；`ChatEngine.consume_pending()` 抽象共用闸门                                                   |
| `apps/api/app/cowagent_local.py`                                         | 本地 CowAgent 控制台联调器：拉起 MCP stdio、发现 13 个工具、定时拉 `get_daily_summary`；`--tool` 直调、`--confirm` 显式审批；不加载本地系统工具、不接微信                                                                                                                                                        |
| `~/.workbuddy/mcp.json`                                                  | `one-day` server 的 stdio 注册点（需在 WorkBuddy 自定义连接器入口点「信任」后生效）                                                                                                                                                                                                          |
| `apps/api/tests/test_{tool_registry,mcp_server,llm}.py`                  | 新增 12 项测试（契约/参数校验/13 条工具映射、MCP 协议与闸门、LLM tool_calls 与降级）                                                                                                                                                                                                             |

### 7.2 验证结果

- 后端 pytest **31 passed**（原 19 + 新 12）；前端 `pnpm lint / typecheck / test(89) / build` 全绿。
- 真库全链路冒烟 **18 PASS**：8000 规则引擎基线、8001 模拟 OpenAI 兼容模型（真 AI 分支写库/日报/纯文本 L0）、MCP stdio 握手与 13 条工具、L3 拦截、L2 只落 PendingAction→显式确认→改期生效、CowAgent 经 MCP 拉日报。临时联调实例与数据均已清理。
- CDP 实机 `/chat` **14 PASS**：前端 `ChatTurnResponse` 契约零改动，规则引擎路径完整回归。
- 真实模型密钥尚未配置，因此 `LLM_ENABLED=false` 是默认状态；拿到密钥后只需写入 `apps/api/.env` 并置 `LLM_ENABLED=true`，无需改代码。

### 7.3 待人工完成

1. 在 WorkBuddy 自定义连接器右上角对新注册的 `one-day` MCP 点「信任」；新配置不会自动激活。
2. 在 `apps/api/.env` 填入真实 `LLM_API_KEY` 并开启 `LLM_ENABLED=true` 后，用真实 DeepSeek 做一次自然语言联调。
3. 步骤 5（云服务器、Streamable HTTP + OAuth/Bearer、个人微信通道）按既定结论留到后续。
