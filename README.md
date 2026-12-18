# WorkBeach 个人工作台

单仓 monorepo，前端先行。

## 结构

- `apps/web`：React + TypeScript + Vite 前端，最终以 PWA 形式提供
- `packages/shared`：前后端共享类型与 API 契约
- `packages/config`：共享 TypeScript / ESLint 配置
- `docs`：架构决策记录

## 本地开发

```bash
pnpm install
pnpm dev
```

前端默认在 `http://localhost:5173` 启动。右侧内容主体目前留白，左侧菜单按手写目录实现，右上角显示当前用户名（由 `VITE_CURRENT_USER_NAME` 配置）。

## 阶段说明

当前阶段只实现前端外壳与 mock 数据层，不包含后端、数据库、部署和登录。
