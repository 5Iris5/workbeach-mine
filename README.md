# WorkBeach / ONE DAY 个人工作台

单仓 monorepo，前端先行，现已开始按模块接入真实后端与数据库。

## 结构

- `apps/web`：React + TypeScript + Vite 前端，最终以 PWA 形式提供
- `apps/api`：FastAPI + SQLAlchemy(async) + PostgreSQL 后端，Alembic 管理表结构
- `packages/shared`：前后端共享类型与 API 契约
- `packages/config`：共享 TypeScript / ESLint 配置
- `docs`：架构决策记录

## 本地启动

```bash
# 1. 数据库（需先启动 Docker Desktop）
docker compose up -d postgres

# 2. 后端（首次需建 venv 并安装依赖）
cd apps/api
python -m venv .venv
.venv/Scripts/python.exe -m pip install -e ".[dev]"
.venv/Scripts/alembic.exe upgrade head
.venv/Scripts/uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload

# 3. 前端（另开终端）
pnpm install
pnpm --filter @workbeach/web dev --host 127.0.0.1 --port 5173
```

前端在 `http://127.0.0.1:5173`，后端在 `http://127.0.0.1:8000`（`/docs` 可看接口文档）。

## 渐进式 mock → 真后端切换

- `apps/web/src/lib/backend-routing.ts` 的 `REAL_BACKEND_PREFIXES` 列出已接入后端的端点前缀：这些请求绕过 MSW，经 Vite `/api` 代理打到 FastAPI；其余端点继续由 MSW + localStorage 提供。
- 已完成：**今日 `/today`**（tasks / schedules / notes / moods / settings / habits / habit-check-ins / health-goals / focus-sessions / focus-topics）。
- 未完成：专注、日历、健康、生活、灵感、聊天等模块各自独有的端点仍走 mock；每接完一个模块，把对应端点前缀加入白名单即可。
- `VITE_USE_MOCK=false` 可整体关闭 MSW（需所有端点均已完成后端实现）。
- 服务端用户 `userId` 由 `apps/api/app/deps.py` 推导（开发期固定 `local-user`），不信任客户端传入的 `userId`。

## 校验

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
cd apps/api && .venv/Scripts/pytest.exe -q
```
