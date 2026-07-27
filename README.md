# Agent Task Web

前端开发者 Agent 转型计划的 TypeScript、Node.js 与 Next.js 主线项目。当前已经交付可运行、可迁移、可测试的 Agent Task API：用户可以注册登录，并在用户隔离边界内创建、查询、更新和取消任务。

详细设计参见[系统架构说明](docs/ARCHITECTURE.md)和[系统架构图](docs/architecture.svg)。

## 技术栈

- Node.js 24 LTS、pnpm 10
- Next.js 16 App Router、React 19
- TypeScript strict、Zod、Pino
- PostgreSQL 17、Drizzle ORM
- Argon2id、签名 HttpOnly Cookie 会话
- ESLint、Prettier、Vitest

项目路径包含中文字符，因此开发和构建脚本显式使用 Webpack，规避当前 Turbopack 的 UTF-8 路径崩溃问题。

## 开始使用

安装依赖、准备环境文件和数据库：

```bash
corepack enable
corepack prepare pnpm@10.5.2 --activate
pnpm install
cp .env.example .env.local
docker compose up -d postgres postgres-test
pnpm db:migrate
```

数据库地址和会话密钥没有代码内默认值：`.env.local` 配置开发用的 `DATABASE_URL` 和 `SESSION_SECRET`，`.env.test.local` 配置 `TEST_DATABASE_URL` 和独立的测试 `SESSION_SECRET`；生产环境由部署平台显式注入。

启动开发服务：

```bash
pnpm dev
```

打开 <http://localhost:3000>，健康检查地址为 <http://localhost:3000/api/health>。

停止数据库：

```bash
docker compose down
```

开发库使用 `localhost:5432/agent_task`，测试库使用 `localhost:5433/agent_task_test`。两者必须保持隔离。

## 数据库迁移

修改 [Drizzle Schema](src/server/db/schema.ts) 后生成迁移：

```bash
pnpm db:generate
```

检查生成的 SQL 和快照，然后将迁移应用到 `DATABASE_URL`：

```bash
pnpm db:migrate
```

迁移目录必须提交到 Git。正式环境不使用 `drizzle-kit push` 替代版本化迁移。

## 质量命令

```bash
pnpm lint              # ESLint，禁止 warning
pnpm format:check      # Prettier 检查
pnpm typecheck         # Next.js 路由类型和 TypeScript strict
pnpm test              # 不依赖数据库的单元测试
pnpm test:integration  # 使用独立 PostgreSQL 测试库的 API 测试
pnpm build             # Webpack 生产构建
pnpm check             # 顺序运行全部质量门禁
```

运行 `pnpm test:integration` 或 `pnpm check` 前先启动 `postgres-test`。集成测试会从迁移目录应用迁移，并在用例之间清理业务数据。

## API

| 方法  | 路径                    | 说明                         |
| ----- | ----------------------- | ---------------------------- |
| POST  | `/api/auth/register`    | 注册；重复邮箱返回 409       |
| POST  | `/api/auth/login`       | 登录并写入 HttpOnly Cookie   |
| POST  | `/api/auth/logout`      | 注销并清除 Cookie            |
| POST  | `/api/tasks`            | 创建 pending 任务            |
| GET   | `/api/tasks`            | limit/cursor/status 分页查询 |
| GET   | `/api/tasks/:id`        | 查询当前用户任务详情         |
| PATCH | `/api/tasks/:id`        | 更新标题或描述               |
| POST  | `/api/tasks/:id/cancel` | 取消 pending/running 任务    |
| GET   | `/api/health`           | 检查进程和数据库             |

以下示例使用 Cookie 文件保持登录状态。

注册和登录：

```bash
curl -i http://localhost:3000/api/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"user@example.com","password":"password-123"}'

curl -i -c /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"user@example.com","password":"password-123"}'
```

创建和分页查询任务：

```bash
curl -i -b /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/tasks \
  -H 'content-type: application/json' \
  -d '{"title":"学习 Node.js","description":"完成 API 练习","priority":"high"}'

curl -i -b /tmp/agent-task-cookie.txt \
  'http://localhost:3000/api/tasks?limit=20&status=pending'
```

查询、更新和取消：

```bash
curl -i -b /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/tasks/TASK_ID

curl -i -X PATCH -b /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/tasks/TASK_ID \
  -H 'content-type: application/json' \
  -d '{"title":"更新后的标题","description":null}'

curl -i -X POST -b /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/tasks/TASK_ID/cancel
```

注销：

```bash
curl -i -X POST -b /tmp/agent-task-cookie.txt \
  http://localhost:3000/api/auth/logout
```

Task 列表支持 `limit`、`cursor` 和 `status`。`pending` 或 `running` 可以取消；终态任务不可再次修改或取消。跨用户访问统一返回 `TASK_NOT_FOUND`，不会泄露资源是否存在。

## HTTP 合同与安全边界

- 所有 Header、Body、Query、Path 和 Cookie 输入都在服务端校验。
- JSON 请求体只接受 `application/json`，上限为 16 KiB。
- 每个请求生成或透传合法 UUID `x-request-id`，并贯穿响应和日志。
- 未认证返回 401，资源不存在或跨用户访问返回 404，状态冲突返回 409。
- 密码使用 Argon2id 哈希；响应永不包含密码哈希。
- 登录 Cookie 使用 HttpOnly、SameSite=Lax，生产环境额外启用 Secure。
- 日志不记录 Authorization、Cookie、密码、哈希或数据库参数。

错误响应保持统一形状：

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "任务不存在",
    "requestId": "c3479ccd-914d-4db9-a58b-843c078fe711"
  }
}
```

当前认证用于学习和 MVP。正式生产环境仍需增加 CSRF、防爆破、密钥轮换、会话撤销、安全审计和限流，或迁移到成熟认证方案。

## 目录结构

```text
agent-task-web/
├── compose.yaml
├── drizzle.config.ts
├── src/
│   ├── app/api/
│   │   ├── auth/               # 注册、登录和注销
│   │   ├── health/             # 进程与数据库健康检查
│   │   └── tasks/              # 任务 CRUD、分页和取消
│   ├── instrumentation.ts
│   └── server/
│       ├── auth/               # 密码、会话与认证守卫
│       ├── config/             # Zod 环境配置
│       ├── db/                 # Schema、连接和迁移
│       ├── errors/             # 应用错误
│       ├── http/               # 请求上下文和协议边界
│       ├── repositories/       # PostgreSQL 数据访问与测试替身
│       ├── schemas/            # Zod 输入输出合同
│       └── services/           # 认证与任务业务用例
└── tests/
    ├── unit/
    └── integration/
```

业务模块保持 `Route Handler → Schema/requireUser → Service → Repository → PostgreSQL` 的单向依赖。页面和 Route 不直接访问数据库，Service 不依赖 Next.js HTTP 对象或具体数据库驱动。

## Git 与 CI

本地 Hooks：

- `pre-commit`：lint-staged 检查并格式化已暂存文件。
- `commit-msg`：commitlint 校验 Conventional Commits。
- `pre-push`：运行类型检查和单元测试。

GitHub Actions 在 Node.js 24 和独立 PostgreSQL service container 中执行冻结安装与完整 `pnpm check`。CI 只有只读仓库权限。
