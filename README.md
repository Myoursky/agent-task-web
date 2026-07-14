# Agent Task Web

前端开发者 Agent 转型计划的 TypeScript、Node.js 与 Next.js 主线项目目录。

相邻的 [`../agent-task-api/`](../agent-task-api/) 保留 FastAPI 对照工程；新的 Web、API、Agent Runtime 和 Node Worker 将在本目录中开发，避免两套技术栈的依赖与配置相互干扰。

## 计划技术栈

- TypeScript
- Node.js
- Next.js（App Router）
- pnpm
- Zod
- PostgreSQL
- Drizzle ORM
- Redis + Node Worker
- Vitest + Playwright

## 计划目录

```text
agent-task-web/
├── src/
│   ├── app/                 # 页面、Server Components 与 Route Handlers
│   └── server/
│       ├── auth/            # 认证、会话与授权
│       ├── db/              # Drizzle、Schema 与数据库连接
│       ├── repositories/    # 数据访问
│       ├── services/        # 业务规则与用例
│       ├── schemas/         # Zod 输入输出合同
│       ├── agent/           # Agent Runtime 与工具执行
│       └── errors/          # 错误码与 HTTP 映射
├── tests/
│   ├── unit/
│   └── integration/
└── worker/                  # 后续长任务 Node Worker
```

下一步是在本目录初始化 Next.js TypeScript 项目，并建立 `lint`、`typecheck`、`test` 和 `build` 质量命令。
