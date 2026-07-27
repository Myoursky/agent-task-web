# Agent Task Web 架构说明

> 文档基线：2026-07-27 的当前工程状态。当前阶段为 Node.js/Next.js 服务端工程底座与首个任务业务骨架；数据库、认证、Agent Runtime 和 Worker 尚未实现。

![Agent Task Web 当前架构](./architecture.svg)

## 1. 项目定位与边界

Agent Task Web 是前端开发者 Agent 转型计划的 TypeScript、Node.js 与 Next.js 主线工程。当前版本重点不是完整业务，而是建立后续业务模块共同依赖的服务端质量基线：

- 可独立安装、启动、检查、测试和生产构建。
- 所有环境变量和外部输入具备运行时校验入口。
- HTTP 请求具有请求 ID、结构化日志和统一错误响应。
- `POST /api/tasks` 已建立 `Route → Schema → Service → Repository` 示例链路，Repository 当前为内存适配器。
- 本地 Git Hooks 与 GitHub Actions 固化质量门禁。
- 为后续 `Route Handler → Schema → Service → Repository` 分层预留稳定边界。

当前不在实现范围内的模块包括：持久化数据库适配器、认证授权、Agent Runtime、工具执行、异步 Worker、Redis、消息队列和正式部署平台。

## 2. 架构目标

1. **类型安全**：TypeScript strict、`noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes` 开启，不使用 `any` 绕过类型系统。
2. **运行时安全**：TypeScript 类型不能替代运行时校验；环境变量、Header、Body、Query、Path 参数及第三方响应均应经过 Zod。
3. **可追踪性**：每个请求都具有合法 UUID 请求 ID，并在响应头、错误响应和日志中保持一致。
4. **分层可演进**：HTTP、业务规则和数据访问之间保持单向依赖，避免 Next.js API 渗透到领域逻辑。
5. **快速反馈**：提交前检查暂存文件，推送前执行类型和测试，CI 执行完整质量门禁。
6. **安全默认值**：日志默认脱敏认证信息和 Cookie；未知错误不向客户端暴露内部实现。

## 3. 整体架构

```mermaid
flowchart TB
  Client[浏览器 / API 客户端]

  subgraph Runtime[Next.js Node.js Runtime]
    HealthRoute[GET /api/health]
    TaskRoute[POST /api/tasks]
    Context[withRequestContext]
    Handler[Health Handler]
    RequestId[Request ID]
    Logger[Pino Logger]
    Error[AppError / Error Mapping]
    Env[Environment Config]
    Input[Zod Input Validation]
    Instrumentation[Next Instrumentation]
  end

  subgraph TaskBusiness[当前任务业务骨架]
    TaskSchema[Task Zod Schema]
    TaskService[CreateTaskService]
    TaskRepository[TaskRepository]
    Memory[(In-memory Adapter)]
  end

  subgraph Planned[规划中的持久化与运行时]
    Database[(PostgreSQL)]
    Agent[Agent Runtime / Tools]
    Worker[Worker / Queue]
  end

  Client -->|Health Request| HealthRoute
  Client -->|Create Task| TaskRoute
  HealthRoute --> Context
  TaskRoute --> Context
  Context --> RequestId
  Context --> Logger
  Context --> Error
  Context --> Handler
  Handler --> Env
  Input --> Error
  Instrumentation --> Logger
  Logger --> Env

  TaskRoute --> TaskSchema
  TaskSchema --> TaskService
  TaskService --> TaskRepository
  TaskRepository --> Memory
  TaskRepository -.未来.-> Database
  TaskService -.未来.-> Agent
  TaskService -.未来.-> Worker

  Handler -->|HTTP Response + x-request-id| Client
```

图中实线代表当前已经存在的调用，虚线代表规划中的依赖方向。Task Service 不接收 Next.js 的 `Request`、`Response`，内存 Repository 只用于本地联调和测试，不提供持久化保证。

## 4. 当前模块职责

| 模块       | 路径                                                        | 主要职责                                                     | 允许依赖                       |
| ---------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------ |
| 页面层     | `src/app/page.tsx`、`layout.tsx`                            | 提供最小启动页面和全局布局                                   | React、Next.js                 |
| API 路由   | `src/app/api/health/route.ts`                               | 声明 Node.js Runtime，返回进程健康状态                       | HTTP 上下文、环境配置          |
| 任务路由   | `src/app/api/tasks/route.ts`                                | 校验媒体类型、请求体大小和任务输入，映射 201 响应            | HTTP 上下文、Schema、Service   |
| 启动入口   | `src/instrumentation.ts`                                    | Node.js Runtime 启动时初始化日志并触发环境校验               | Logger、Env                    |
| 环境配置   | `src/server/config/env.ts`                                  | 使用 Zod 校验 `process.env`，提供类型安全配置                | Zod                            |
| 请求上下文 | `src/server/http/route-handler.ts`                          | 建立请求 ID、子日志器、耗时统计、统一成功/失败日志和错误响应 | Request ID、Logger、AppError   |
| 请求 ID    | `src/server/http/request-id.ts`                             | 校验传入 UUID；非法或缺失时生成 UUID                         | Zod、`node:crypto`             |
| 应用错误   | `src/server/errors/app-error.ts`                            | 表达公开错误码、HTTP 状态、消息和可选详情                    | 无框架依赖                     |
| 输入校验   | `src/server/schemas/input.ts`                               | 将 Zod 校验失败映射为 `VALIDATION_ERROR`                     | Zod、AppError                  |
| 任务合同   | `src/server/schemas/task.ts`                                | 定义创建任务输入、优先级和成功响应 DTO                       | Zod                            |
| 任务服务   | `src/server/services/create-task.ts`                        | 表达创建任务用例并依赖 Repository 端口                       | Task Repository                |
| 任务仓储   | `src/server/repositories/task-repository.ts`                | 定义数据访问端口并提供可注入、可控的内存测试替身             | `node:crypto`                  |
| 日志       | `src/server/logger.ts`                                      | Pino JSON 日志、服务字段、环境字段和敏感字段脱敏             | Pino、Env                      |
| 测试       | `tests/unit`、`tests/integration`                           | 验证配置、输入、请求 ID、健康检查和错误合同                  | Vitest、被测模块               |
| 本地门禁   | `.husky`、`lint-staged.config.mjs`、`commitlint.config.mjs` | 提交前格式/静态检查、提交信息检查、推送前类型与测试          | Husky、lint-staged、commitlint |
| CI 门禁    | `.github/workflows/ci.yml`                                  | Node.js 24 环境冻结安装依赖并执行 `pnpm check`               | GitHub Actions、pnpm           |

健康检查没有 Body、Query 或 Path 参数；创建任务路由已使用 `parseInput` 校验 JSON Body。新增带输入的接口时必须复用它或等价的 Zod Schema 入口。

## 5. 模块调用情况

### 5.1 HTTP 请求链路

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant R as Health Route
  participant W as withRequestContext
  participant I as Request ID
  participant L as Pino Logger
  participant H as Health Handler
  participant E as Env

  C->>R: GET /api/health + optional x-request-id
  R->>W: 进入统一 Route Wrapper
  W->>I: 校验或生成 UUID
  W->>L: 创建 child logger(requestId)
  W->>H: handler(request, context)
  H->>E: 读取 NODE_ENV
  H-->>W: Response.json(health)
  W->>L: 记录 method/path/status/durationMs
  W-->>C: 200 + body + x-request-id
```

异常路径：

1. Handler 抛出 `AppError` 时，Wrapper 返回指定的 HTTP 状态、公开错误码、消息、请求 ID 和可选详情。
2. Handler 抛出未知错误时，Wrapper 返回 HTTP 500 和 `INTERNAL_SERVER_ERROR`，不泄露内部异常信息。
3. 两类异常都会记录结构化失败日志，并在响应头中写入相同的 `x-request-id`。

### 5.2 服务启动链路

```mermaid
sequenceDiagram
  participant N as Next.js Node Runtime
  participant I as instrumentation.register
  participant L as logger
  participant E as env
  participant Z as Zod

  N->>I: 启动服务
  I->>L: 动态加载 logger
  L->>E: 加载环境配置
  E->>Z: safeParse(process.env)
  alt 配置合法
    Z-->>E: 类型安全配置
    L-->>I: logger ready
    I->>L: server initialized
  else 配置非法
    Z-->>E: validation issues
    E-->>N: 启动失败并报告配置问题
  end
```

### 5.3 开发与交付链路

```mermaid
flowchart LR
  Change[开发者修改代码]
  Stage[git add]
  PreCommit[pre-commit<br/>lint-staged]
  CommitMsg[commit-msg<br/>commitlint]
  Commit[开发者确认提交]
  PrePush[pre-push<br/>typegen + typecheck + test]
  Remote[Push / Pull Request]
  CI[GitHub Actions<br/>pnpm check]
  Merge[允许合并]

  Change --> Stage --> PreCommit --> CommitMsg --> Commit --> PrePush --> Remote --> CI --> Merge
```

### 5.4 依赖方向矩阵

| 调用方               | 被调用方               | 当前状态       | 约束                                          |
| -------------------- | ---------------------- | -------------- | --------------------------------------------- |
| `health/route.ts`    | `withRequestContext`   | 已实现         | 所有新增 Route Handler 应复用统一上下文       |
| `health/route.ts`    | `env`                  | 已实现         | 禁止直接散落读取 `process.env`                |
| `withRequestContext` | `resolveRequestId`     | 已实现         | 请求 ID 必须贯穿日志和响应                    |
| `withRequestContext` | `logger`               | 已实现         | 每个请求使用包含 `requestId` 的 child logger  |
| `withRequestContext` | `AppError`             | 已实现         | 只有明确可公开的错误使用 AppError             |
| `logger`             | `env`                  | 已实现         | 日志级别和环境信息来自已校验配置              |
| `parseInput`         | Zod Schema             | 已实现基础能力 | 新增接口时按输入边界创建专用 Schema           |
| Tasks Route          | Task Schema / Service  | 已实现         | Route 只做协议转换，不承载业务规则            |
| CreateTaskService    | TaskRepository         | 已实现         | Service 不依赖 HTTP、Next.js 或数据库驱动细节 |
| TaskRepository       | In-memory Adapter      | 临时实现       | 仅供本地联调和测试，不提供持久化保证          |
| Repository           | Database               | 规划           | 数据访问和事务边界集中管理                    |
| Service              | Agent Runtime / Worker | 规划           | 长任务不得阻塞请求线程                        |

## 6. 主要技术

| 类别          | 技术                          | 用途                                            |
| ------------- | ----------------------------- | ----------------------------------------------- |
| 运行时        | Node.js 24 LTS                | 服务端 JavaScript 运行时                        |
| 包管理        | pnpm 10                       | 依赖安装、锁文件和脚本执行                      |
| Web 框架      | Next.js 16 App Router         | 页面、Route Handler、构建和运行时管理           |
| UI            | React 19                      | 页面组件                                        |
| 语言          | TypeScript 6 strict           | 静态类型与编译期约束                            |
| 运行时校验    | Zod 4                         | 环境变量、请求 ID 和外部输入校验                |
| 日志          | Pino 10                       | 高性能 JSON 结构化日志                          |
| 单元/接口测试 | Vitest 4                      | Node 环境单元和接口测试                         |
| 静态检查      | ESLint 9 + eslint-config-next | Next.js、React 和 TypeScript 规则               |
| 格式化        | Prettier 3                    | 统一代码与文档格式                              |
| Git Hooks     | Husky 9 + lint-staged 17      | 提交和推送前本地质量检查                        |
| 提交规范      | commitlint 21                 | Conventional Commits 校验                       |
| CI            | GitHub Actions                | 冻结安装依赖并执行完整质量门禁                  |
| 构建器        | Webpack                       | 当前中文项目路径下规避 Turbopack UTF-8 路径崩溃 |

## 7. 对外与内部合同

### 7.1 环境变量

| 变量        | 可选值                                                       | 默认值        | 说明          |
| ----------- | ------------------------------------------------------------ | ------------- | ------------- |
| `NODE_ENV`  | `development`、`test`、`production`                          | `development` | 运行环境      |
| `LOG_LEVEL` | `fatal`、`error`、`warn`、`info`、`debug`、`trace`、`silent` | `info`        | Pino 日志级别 |

新增环境变量时必须同时更新：

1. `src/server/config/env.ts` 的 Zod Schema。
2. `.env.example`，只提供非敏感示例值。
3. 本文档的环境变量表。
4. 对应的配置单元测试。

### 7.2 请求 ID

- Header 名称固定为 `x-request-id`。
- 只接受合法 UUID；其他值不会原样进入日志。
- 缺失或非法时使用 `crypto.randomUUID()` 生成。
- 响应头、错误响应体、健康检查响应体和请求日志必须保持同一个值。

### 7.3 错误响应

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

- `code` 是稳定、可供客户端判断的机器可读错误码。
- `message` 是可公开消息，不应包含堆栈、SQL、密钥或内部路径。
- `details` 只用于安全的结构化校验信息。
- 未知异常统一映射为 HTTP 500，不直接返回原始异常。

### 7.4 日志字段

当前请求日志至少包含：`service`、`environment`、`requestId`、`method`、`path`、`status`、`durationMs` 和消息。认证 Header、Cookie 等敏感字段必须保持脱敏；新增个人数据、Token、支付数据或第三方凭据时，应先扩展 `redact.paths`。

## 8. 开发注意事项

### 8.1 分层和依赖

- Route Handler 负责 HTTP 解析、Schema 调用、Service 调用和响应映射，不写复杂业务规则。
- Service 表达业务用例，不接收 Next.js `Request`/`Response`，不直接依赖数据库驱动。
- Repository 封装数据访问；页面和 Route Handler 不直接查询数据库。
- Schema 放在输入边界，不把未经校验的 `unknown` 强制断言成业务类型。
- 跨模块只能沿 `Route → Schema → Service → Repository` 方向依赖，禁止反向引用。

### 8.2 Node.js 与 Next.js Runtime

- 当前 API 明确使用 `runtime = 'nodejs'`，因为依赖 `node:crypto`、`process` 和 Pino。
- 不要将当前服务端模块直接切换到 Edge Runtime；切换前必须逐项确认 Node.js API 兼容性。
- 项目路径包含中文字符，`dev` 和 `build` 当前显式使用 Webpack。迁移目录或升级 Next.js 后，可重新验证 Turbopack，再决定是否移除该兼容配置。
- 对网络请求、定时器和长任务传递 `AbortSignal`；客户端断开或超时时应尽快取消下游任务。
- 使用 Stream 处理大文件或持续数据，避免一次性把完整内容加载到内存。

### 8.3 TypeScript 和校验

- 保持 `strict`、`noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes` 开启。
- 禁止通过 `any`、双重类型断言或 `@ts-ignore` 绕过问题；确需例外时写明原因并增加测试。
- 所有外部数据在进入业务层之前以 `unknown` 接收并通过 Zod。
- 新增公共返回类型时，区分内部模型和对外 DTO，防止无意泄露字段。

### 8.4 日志、安全和错误

- 使用请求上下文提供的 child logger，不要在请求链路中创建无请求 ID 的独立日志器。
- 不记录 Authorization、Cookie、密码、Token、完整第三方响应或用户隐私数据。
- 使用 `AppError` 只表达预期且可公开的失败；程序缺陷保留为未知异常，由统一层转换为 500。
- 新增接口时明确请求体大小、超时、CORS、鉴权、授权和速率限制策略。
- 安全逻辑必须默认拒绝，不能依赖前端隐藏按钮实现授权。

### 8.5 测试和质量门禁

- 单元测试覆盖纯函数和边界模块；接口测试验证 HTTP 状态、响应合同和请求 ID。
- 修复缺陷时先增加能够复现问题的测试，再实现修复。
- `pre-commit` 只处理已暂存文件；`pre-push` 先生成当前 Next.js 路由类型，再运行类型和测试；CI 执行完整 `pnpm check`。
- 本地 Hook 可以被跳过，因此主分支保护应要求 CI 成功，不能只依赖 Husky。
- 锁文件必须提交；CI 使用 `pnpm install --frozen-lockfile` 防止依赖漂移。

### 8.6 Git 提交

- 提交信息遵循 `type(scope): subject`，例如 `feat(server): 增加任务接口`。
- 每个提交保持单一目的；基础设施、业务功能和无关格式化尽量拆分。
- 提交前查看 `git diff --staged`，Hooks 不会代替开发者确认提交内容。

## 9. 测试策略

| 层级      | 当前覆盖                             | 后续建议                                             |
| --------- | ------------------------------------ | ---------------------------------------------------- |
| 单元测试  | Env 默认值/非法值、输入校验、请求 ID | AppError、日志脱敏、各业务 Service                   |
| 接口测试  | 健康检查成功响应、错误响应请求 ID    | 每个 Route 的成功、校验失败、鉴权失败和未知异常      |
| 集成测试  | 当前以直接调用 Route Handler 为主    | 引入数据库后使用隔离测试库验证 Repository 和事务     |
| E2E       | 未实现                               | 页面和关键用户路径引入 Playwright                    |
| 性能/容量 | 未实现                               | Agent 流式输出、长任务和高并发接口增加基准与压力测试 |
| 安全测试  | 未实现                               | 鉴权、越权、输入边界、速率限制和依赖漏洞扫描         |

## 10. 运行、部署与可观测性

当前已经具备结构化日志和基础健康检查，但还不是完整的生产运维方案。进入部署阶段前应补充：

- 区分 `liveness` 和 `readiness`；readiness 应验证数据库、Redis 或关键下游是否可用。
- 为请求耗时、错误率、吞吐量、Agent Token/工具调用和队列积压建立 Metrics。
- 在跨服务调用中传递 Trace/Request ID，并评估 OpenTelemetry。
- 定义优雅停机：停止接收新请求、等待在途请求、取消长任务、关闭数据库和队列连接。
- 明确部署环境、密钥注入、配置分层、回滚流程、数据迁移顺序和备份恢复方案。
- 不在健康检查中返回版本、主机、密钥或其他可用于攻击面侦察的敏感信息。

## 11. 当前缺口与建议演进顺序

1. **扩展业务骨架**：以创建任务链路为基线，继续补充查询和状态更新等用例。
2. **完善 API 合同**：已有任务输入输出 Zod Schema，后续评估生成 OpenAPI。
3. **数据库基础设施**：用 PostgreSQL/Drizzle 适配器替换临时内存 Repository，明确连接池、事务、迁移和测试数据库策略。
4. **认证授权**：区分身份认证与资源授权，建立统一会话和权限中间层。
5. **Agent Runtime**：定义模型调用、Tool Schema、超时、取消、重试、幂等和成本记录。
6. **异步任务**：长任务进入 Worker/Queue，定义任务状态机、失败重试、死信和重复消费策略。
7. **生产可观测性**：Metrics、Tracing、日志采集、告警和 SLO。
8. **交付与部署**：容器/平台配置、环境隔离、预览环境、数据库迁移和回滚。

## 12. 容易被忽略但重要的架构事项

除了整体架构、调用关系、开发注意事项和技术栈，还应持续记录以下内容：

### 12.1 架构决策记录（ADR）

记录“为什么选择”而不只记录“用了什么”。例如选择 Next.js Route Handler、Webpack 临时兼容、错误合同、数据库方案或任务队列时，各写一份短 ADR，包含背景、候选方案、决定和后果。

### 12.2 非功能性目标

在业务上线前定义可测量目标：可用性、P95/P99 延迟、最大请求体、超时、并发、恢复时间、数据保留、成本上限和 Agent 调用预算。没有目标就无法判断架构是否满足要求。

### 12.3 数据生命周期

明确数据分类、所有权、存储位置、加密、保留期限、删除、备份、恢复和迁移策略。Agent 对话、Prompt、工具输出可能包含敏感数据，不能按普通日志无限保存。

### 12.4 安全模型

补充威胁模型、信任边界、鉴权/授权、Prompt Injection、工具权限、SSRF、密钥管理、依赖供应链和审计日志。Agent Tool 必须使用最小权限并对参数再次校验。

### 12.5 幂等、重试和取消

网络、模型和工具调用都会失败。应明确哪些操作可重试、退避策略、幂等键、超时传播和 AbortSignal；避免重试造成重复扣费、重复写库或重复执行工具。

### 12.6 版本与兼容性

记录 Node.js、pnpm、数据库 Schema、API 和模型版本的升级策略。依赖升级应由自动化 PR 驱动，并通过完整 CI；对外 API 的破坏性变化需要迁移方案。

### 12.7 所有权与故障处理

标明模块负责人、告警接收人、常见故障排查手册、回滚入口和事故复盘位置。架构只有可运营、可恢复，才算完整。

### 12.8 文档同步规则

当出现以下变化时，本文件和 `architecture.svg` 必须在同一提交中更新：

- 新增或删除顶层模块。
- 改变模块依赖方向或请求链路。
- 引入数据库、缓存、队列、外部服务或 Agent Tool。
- 改变错误、日志、认证、环境配置或部署合同。
- 修改质量门禁、Node.js 版本或构建方案。

## 13. 架构检查清单

新增功能或模块前确认：

- [ ] 输入是否以 `unknown` 进入并经过 Zod？
- [ ] 依赖方向是否保持 Route → Schema → Service → Repository？
- [ ] 是否复用请求 ID、统一错误和请求日志？
- [ ] 是否避免记录凭据和个人敏感数据？
- [ ] 是否定义超时、取消、重试和幂等行为？
- [ ] 是否补充单元/接口/集成测试？
- [ ] 是否通过 `pnpm check`？
- [ ] 是否需要更新 API 合同、ADR、架构图和运维文档？
