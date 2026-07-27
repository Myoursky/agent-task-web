# Agent Task Web 架构说明

> 文档基线：2026-07-27。当前阶段已完成 PostgreSQL、认证会话和多用户隔离的 Task API；Agent Runtime、模型调用、工具执行和 Worker/Queue 尚未实现。

![Agent Task Web 当前架构](./architecture.svg)

## 1. 当前范围

已实现：

- Next.js Node.js Runtime 和统一工程质量门禁。
- PostgreSQL 17、Drizzle Schema、版本化迁移和连接单例。
- User、Conversation、Task、Run 最小数据模型。
- 邮箱注册、Argon2id 密码哈希、登录和签名 HttpOnly Cookie。
- Task 创建、游标分页、详情、更新和取消。
- `taskId + userId` 用户隔离和跨用户 404 语义。
- Zod 外部输入校验、统一错误响应、请求 ID 和安全日志。
- 独立 PostgreSQL 测试库和真实 SQL 集成测试。

当前不实现：

- 模型 API、Prompt、流式响应和 Agent 执行循环。
- Tool Calling、异步 Worker、队列和重试调度。
- RAG、Embedding、向量数据库。
- OAuth、邮件验证、找回密码和复杂角色系统。
- Conversation 消息内容和 Run 执行逻辑。

## 2. 整体架构

```mermaid
flowchart TB
  Client[浏览器 / API 客户端]

  subgraph Runtime[Next.js Node.js Runtime]
    Route[Route Handlers]
    Context[withRequestContext]
    Validation[Zod + JSON Body Limit]
    Auth[requireUser]
    AuthService[AuthService]
    TaskService[TaskService]
  end

  subgraph Data[数据访问]
    UserRepository[UserRepository]
    TaskRepository[TaskRepository]
    Drizzle[Drizzle ORM]
    PostgreSQL[(PostgreSQL)]
  end

  subgraph Support[支撑能力]
    RequestId[Request ID]
    Logger[Pino Safe Logging]
    Error[AppError Mapping]
    Session[Argon2id + Signed Cookie]
    Env[Zod Environment Config]
  end

  Client --> Route
  Route --> Context
  Context --> RequestId
  Context --> Logger
  Context --> Error
  Route --> Validation
  Route --> Auth
  Route --> AuthService
  Route --> TaskService
  Auth --> Session
  AuthService --> UserRepository
  TaskService --> TaskRepository
  UserRepository --> Drizzle
  TaskRepository --> Drizzle
  Drizzle --> PostgreSQL
  Logger --> Env
  Session --> Env
```

业务依赖只沿以下方向移动：

```text
Route Handler
  → Zod Schema / requireUser
  → Service
  → Repository
  → Drizzle / PostgreSQL
  → Response DTO
```

Route 负责 HTTP 协议转换；Service 不接收 `Request`、`Response` 或数据库驱动；Repository 封装 SQL、用户隔离和原子状态更新。

## 3. 请求链路

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant R as Route Handler
  participant W as withRequestContext
  participant Z as Zod
  participant A as requireUser
  participant S as Service
  participant P as Repository
  participant D as PostgreSQL

  C->>R: HTTP Request + Cookie + optional x-request-id
  R->>W: 建立请求上下文
  W->>W: 校验或生成 Request ID
  R->>Z: 校验 Header / Body / Query / Path
  R->>A: 验证签名 Cookie
  R->>S: 类型安全命令
  S->>P: 业务数据请求
  P->>D: 参数化 SQL + userId 边界
  D-->>P: 数据库行
  P-->>S: 内部模型
  S-->>R: 用例结果
  R-->>C: DTO + x-request-id
```

`withRequestContext` 统一处理访问日志和错误映射。未知异常只记录安全摘要，不记录 SQL 参数、密码哈希或 Cookie。

## 4. 数据模型

| 实体         | 最小字段                                                                   | 关键约束                              |
| ------------ | -------------------------------------------------------------------------- | ------------------------------------- |
| User         | id、email、passwordHash、createdAt                                         | email 唯一；DTO 永不包含 passwordHash |
| Conversation | id、userId、title、createdAt、updatedAt                                    | 归属 User；当前不存消息               |
| Task         | id、userId、conversationId?、title、description?、priority、status、时间戳 | 所有资源查询同时使用 id 和 userId     |
| Run          | id、taskId、status、startedAt?、finishedAt?、errorCode?                    | 归属 Task；当前不执行 Agent           |

枚举：

- Task：`pending → running → completed | failed | cancelled`
- Run：`queued → running → succeeded | failed | cancelled`
- Priority：`low | medium | high`

当前 API 创建的 Task 初始状态为 `pending`。`pending` 或 `running` 可更新、取消；`completed`、`failed`、`cancelled` 属于终态。Repository 使用带状态条件的 `UPDATE ... RETURNING` 防止并发下非法转换。

索引：

- `users(email)` 唯一索引。
- `tasks(user_id, created_at)` 分页索引。
- `tasks(user_id, status)` 状态筛选索引。
- `tasks(user_id, id)` 用户隔离查找索引。
- Conversation 和 Run 的归属索引。

## 5. 认证与授权

### 注册与密码

- email 经 Zod trim、lowercase 和格式校验。
- 密码长度为 8–128，使用 Argon2id 生成 PHC 格式哈希。
- PostgreSQL 唯一约束负责并发重复注册；约束冲突映射为 409。
- 登录错误统一返回 `INVALID_CREDENTIALS`，不区分邮箱不存在或密码错误。

### 会话

- 会话载荷只包含 `userId` 和过期时间。
- 使用 `SESSION_SECRET` 的 HMAC-SHA256 签名，验证使用常量时间比较。
- Cookie 属性：`HttpOnly; SameSite=Lax; Path=/`；生产环境增加 `Secure`。
- 注销通过过期 Cookie 完成；当前不维护服务端撤销列表。

### 用户隔离

- Task Repository 的详情、更新、取消都同时使用 `taskId` 和 `userId`。
- 列表始终先按当前 `userId` 过滤。
- 用户访问他人任务与任务不存在都返回 404，避免资源枚举。
- 未认证返回 401；当前没有需要向客户端公开的 403 场景。

正式生产环境仍需增加 CSRF、防爆破、会话撤销、密钥轮换、限流和安全审计。

## 6. API 合同

| 方法  | 路径                    | 成功 | 预期失败                     |
| ----- | ----------------------- | ---- | ---------------------------- |
| POST  | `/api/auth/register`    | 201  | 400、409                     |
| POST  | `/api/auth/login`       | 200  | 400、401                     |
| POST  | `/api/auth/logout`      | 204  | —                            |
| POST  | `/api/tasks`            | 201  | 400、401、413、415           |
| GET   | `/api/tasks`            | 200  | 400、401                     |
| GET   | `/api/tasks/:id`        | 200  | 400、401、404                |
| PATCH | `/api/tasks/:id`        | 200  | 400、401、404、409、413、415 |
| POST  | `/api/tasks/:id/cancel` | 200  | 400、401、404、409           |
| GET   | `/api/health`           | 200  | 503                          |

Task 列表：

- `limit`：默认 20，范围 1–100。
- `cursor`：包含上一页末尾 `createdAt + id` 的 Base64URL JSON。
- `status`：Task 状态枚举。
- 排序：`createdAt DESC, id DESC`，保证游标顺序稳定。

成功响应使用显式 DTO，不直接序列化数据库对象；`userId`、`conversationId` 和密码哈希不会外泄。

错误响应：

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "任务不存在",
    "requestId": "c3479ccd-914d-4db9-a58b-843c078fe711"
  }
}
```

## 7. 配置

| 变量                  | 默认值/要求                 | 说明                        |
| --------------------- | --------------------------- | --------------------------- |
| `NODE_ENV`            | development                 | development/test/production |
| `LOG_LEVEL`           | info                        | Pino 日志级别               |
| `DATABASE_URL`        | development/production 必填 | 开发/生产数据库             |
| `TEST_DATABASE_URL`   | test 环境必填               | 独立测试数据库              |
| `SESSION_SECRET`      | 必填，至少 32 字符          | Cookie HMAC 密钥            |
| `SESSION_TTL_SECONDS` | 604800                      | 5 分钟至 30 天              |

所有配置通过 [env.ts](../src/server/config/env.ts) 的 Zod Schema。业务代码禁止直接读取 `process.env`；Drizzle CLI 配置是独立的工具边界。

## 8. 数据库与迁移

- [schema.ts](../src/server/db/schema.ts) 是数据库结构事实来源。
- [migrations](../src/server/db/migrations) 保存生成的 SQL 和快照。
- `pnpm db:generate` 生成迁移，`pnpm db:migrate` 应用迁移。
- [client.ts](../src/server/db/client.ts) 在开发环境复用全局 postgres.js 客户端，提供健康检查和关闭入口。
- 开发库使用持久卷；测试库使用 Docker tmpfs，避免污染开发数据。
- 集成测试从迁移目录建立空数据库结构，不使用 schema push。

## 9. 测试与质量门禁

| 层级     | 当前覆盖                                                                   |
| -------- | -------------------------------------------------------------------------- |
| 单元测试 | Env、Schema、请求 ID、会话签名、认证 Service、Task Service、状态规则       |
| 集成测试 | 真实迁移、注册登录、重复邮箱、Cookie、CRUD、分页、用户隔离、冲突和事务回滚 |
| 生产构建 | Next.js 路由类型、TypeScript strict、Webpack production build              |

命令：

```text
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
```

GitHub Actions 使用 Node.js 24 和 PostgreSQL service container 执行完整 `pnpm check`。本地 `pre-push` 保持快速，只执行类型检查和单元测试。

## 10. 后续演进

1. 为认证增加 CSRF、防爆破、限流、会话撤销和密钥轮换。
2. 定义 Conversation 消息和 Run 执行用例。
3. 引入 Worker/Queue，建立任务状态机、失败重试、死信和重复消费策略。
4. 接入 Agent Runtime、模型调用、Tool Schema、超时、取消、幂等和成本记录。
5. 增加 Metrics、Tracing、告警、优雅停机和数据库备份恢复。
6. 补充 OpenAPI、E2E、性能和安全测试。

## 11. 维护检查清单

- [ ] 外部输入是否以 `unknown` 进入并通过 Zod？
- [ ] 依赖方向是否保持 Route → Schema/Auth → Service → Repository → DB？
- [ ] 资源查询是否包含当前用户边界？
- [ ] 状态变化是否通过集中规则和原子条件更新？
- [ ] 是否复用 Request ID、统一错误和安全日志？
- [ ] 是否避免返回或记录密码、哈希、Cookie、密钥和 SQL 参数？
- [ ] 是否补充真实 PostgreSQL 集成测试和回滚场景？
- [ ] 是否同步迁移、README、架构文档与架构图？
- [ ] 是否通过完整 `pnpm check`？
