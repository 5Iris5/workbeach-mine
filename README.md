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

## 后端接入

- 所有页面端点均已接入真实 FastAPI + PostgreSQL，前端不再包含 MSW / localStorage mock 层；`/api` 请求经 Vite 代理直达 `127.0.0.1:8000`。
- 已接入模块：今日 `/today`、专注 `/learning`、健康 `/health`、日历 `/calendar`（含 `/calendar/goals`）、生活 `/life`（含编辑/阅读页）、灵感 `/inspiration`、聊天 `/chat`（含真 AI 分支、MCP Server 与日报聚合 `/api/review/daily`、自动化 `/api/automation`）。
- 服务端用户 `userId` 由 `apps/api/app/deps.py` 推导（开发期固定 `local-user`），不信任客户端传入的 `userId`。

## 校验

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
cd apps/api && .venv/Scripts/pytest.exe -q
```
