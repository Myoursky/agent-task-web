# Agent Task Web

前端开发者 Agent 转型计划的 TypeScript、Node.js 与 Next.js 主线项目。当前阶段已经建立可独立启动、检查、测试和构建的服务端工程底座。

详细设计参见[系统架构说明](docs/ARCHITECTURE.md)和[系统架构图](docs/architecture.svg)。

## 技术栈

- Node.js 24 LTS
- pnpm 10
- Next.js 16（App Router）与 React 19
- TypeScript strict
- Zod 运行时校验
- Pino 结构化日志
- ESLint、Prettier、Vitest

项目路径包含中文字符，因此开发和构建脚本显式使用 Webpack，规避当前 Turbopack 的 UTF-8 路径崩溃问题。

## 开始使用

先安装 [Node.js 24 LTS](https://nodejs.org/) 并启用 Corepack：

```bash
corepack enable
corepack prepare pnpm@10.5.2 --activate
pnpm install
cp .env.example .env.local
```

启动开发服务：

```bash
pnpm dev
```

打开 <http://localhost:3000>，健康检查地址为 <http://localhost:3000/api/health>。

## 质量命令

```bash
pnpm lint          # ESLint 静态检查
pnpm format:check  # Prettier 格式检查
pnpm typecheck     # 生成 Next.js 路由类型并执行 TypeScript strict 检查
pnpm test          # Vitest 单元与接口测试
pnpm build         # Next.js 生产构建
pnpm check         # 顺序运行以上全部质量门禁
```

## Git 提交与自动测试

安装依赖时，`prepare` 脚本会自动启用 Husky。项目配置了三类本地 Git Hook：

- `pre-commit`：lint-staged 只检查并修复已暂存的代码、配置和文档文件。
- `commit-msg`：commitlint 校验 Conventional Commits 格式，标题最长 100 个字符。
- `pre-push`：重新生成 Next.js 路由类型，运行 TypeScript 类型检查和全部 Vitest 测试。

推荐的提交信息：

```text
feat(server): 增加健康检查接口
fix(config): 修复环境变量校验
test(http): 补充请求 ID 测试
docs(readme): 完善启动说明
```

Git Hook 只进行检查，不会自动执行 `git add` 或 `git commit`。开发者确认差异并手动提交：

```bash
git diff --staged
git commit -m "feat(server): initialize service foundation"
```

推送到 `main` 或创建 Pull Request 时，[GitHub Actions](.github/workflows/ci.yml) 会在 Node.js 24 环境使用冻结锁文件安装依赖，并运行完整的 `pnpm check`。CI 只有只读仓库权限，不会自动修改或提交代码。

## 已建立的服务端约定

- `src/server/config/env.ts`：所有环境变量先通过 Zod 校验，非法配置会在服务初始化时直接失败。
- `src/server/schemas/`：集中放置外部输入合同；业务代码通过 `parseInput` 获取经过校验的类型安全数据。
- `src/server/http/route-handler.ts`：统一建立请求上下文、记录结构化访问日志并映射错误响应。
- `src/server/errors/`：使用 `AppError` 表达可公开的错误码、HTTP 状态和详情。
- `POST /api/tasks`：校验 JSON 输入并通过 Service 和 Repository 端口创建任务，当前使用非持久化的内存适配器。
- `x-request-id`：只接受合法 UUID；缺失或非法时由服务生成，并同时写入响应头、响应体和日志。
- 日志中的认证信息和 Cookie 默认脱敏。

健康检查响应示例：

```json
{
  "environment": "development",
  "requestId": "c3479ccd-914d-4db9-a58b-843c078fe711",
  "status": "ok",
  "timestamp": "2026-07-14T00:00:00.000Z",
  "uptimeSeconds": 12
}
```

错误响应统一为：

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "请求参数校验失败",
    "requestId": "c3479ccd-914d-4db9-a58b-843c078fe711",
    "details": {}
  }
}
```

创建任务请求示例：

```http
POST /api/tasks
Content-Type: application/json

{
  "title": "学习 Node.js",
  "priority": "high"
}
```

当前任务 Repository 是用于本地联调和测试的内存适配器，进程重启后数据会丢失，不应当作生产存储。

## 目录结构

```text
agent-task-web/
├── src/
│   ├── app/                    # 页面与 Route Handlers
│   │   └── api/
│   │       ├── health/         # 健康检查
│   │       └── tasks/          # 创建任务
│   ├── instrumentation.ts      # Node 服务启动校验
│   └── server/
│       ├── config/             # 环境配置
│       ├── errors/             # 领域错误与 HTTP 映射
│       ├── http/               # 请求上下文、请求 ID
│       ├── repositories/       # 数据访问端口与临时内存适配器
│       ├── schemas/            # Zod 外部输入和输出合同
│       └── services/           # 业务用例
├── tests/
│   ├── unit/
│   └── integration/
└── worker/                     # 后续长任务 Node Worker（规划）
```

业务模块保持 `Route Handler → Schema → Service → Repository` 的单向依赖。页面/API 层不直接访问数据库，Service 不依赖 HTTP 对象。

## Node.js 与浏览器运行时的关键差异

- Node.js 提供文件系统、进程、原生网络等服务端 API；浏览器提供 DOM、渲染和受沙箱限制的 Web API。
- 两者都有事件循环，但阶段、任务调度细节和可用 API 不同。不要假设浏览器中的计时器顺序能原样复制到 Node.js。
- Node.js Stream 适合处理大文件和网络数据，能通过背压限制内存占用；Web Streams API 的接口不同，跨运行时时需确认类型。
- `AbortSignal` 可统一取消请求、计时器和支持取消的异步任务。服务端应将客户端断开或超时信号继续向下游传递。
- Next.js Route Handler 可以运行在 Node.js 或 Edge Runtime；本项目需要 Pino、`node:crypto` 和 `process`，因此 API 明确使用 Node.js Runtime。
