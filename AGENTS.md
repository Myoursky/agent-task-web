# AGENTS.md

本文件为在本仓库中工作的 AI Agent 提供约束。适用范围是整个仓库；如子目录中出现更具体的 `AGENTS.md`，以距离目标文件最近的规范为准。

## 1. 项目与技术基线

本项目是基于 Node.js 与 Next.js 的 Agent 业务主线工程，当前主要建设服务端工程底座。

- Node.js 24 LTS，pnpm 10.5.2。
- Next.js 16 App Router，React 19。
- TypeScript strict，并开启 `noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes`。
- Zod 负责运行时输入校验，Pino 负责结构化日志。
- ESLint、Prettier、Vitest 是基础质量工具。
- 项目路径包含中文字符，开发和构建脚本必须保留 `--webpack`，除非已重新验证 Turbopack 在该路径下可靠。

开始工作前先阅读 `README.md` 和 `docs/ARCHITECTURE.md`。实现必须与已有架构边界一致，不要把文档中的“规划模块”当成已实现能力。

## 2. 常用命令

```bash
pnpm install --frozen-lockfile  # 依据锁文件安装依赖
pnpm dev                       # Webpack 开发服务
pnpm lint                      # ESLint，禁止 warning
pnpm format:check              # Prettier 检查
pnpm typecheck                 # 生成 Next.js 路由类型并执行 TypeScript 类型检查
pnpm test                      # 全部 Vitest 测试
pnpm build                     # Webpack 生产构建
pnpm check                     # 按顺序运行全部质量门禁
```

尽量运行与改动相匹配的最小检查，交付前再运行 `pnpm check`。若未运行完整检查，交付时需要说明未运行的命令和原因。

## 3. 目录职责与依赖方向

```text
src/app/                 Next.js 页面、布局和 Route Handler
src/server/config/       经 Zod 校验的环境配置
src/server/errors/       可公开的应用错误
src/server/http/         HTTP 请求上下文、请求 ID 和错误映射
src/server/schemas/      外部输入的 Zod Schema 与校验入口
tests/unit/              纯函数和边界模块单元测试
tests/integration/       Route Handler 响应合同测试
docs/                    架构说明与图示
```

新业务保持单向依赖：

```text
Route Handler -> Schema -> Service -> Repository
```

- Route Handler 只处理 HTTP 协议转换、输入校验、调用 Service 和输出映射。
- Service 表达业务用例，不接收 Next.js `Request`/`Response`，不依赖具体数据库驱动。
- Repository 封装数据访问和事务边界；Route 和页面不直接访问数据库。
- 下层模块不得反向引用 Route Handler、Next.js HTTP 类型或 UI 模块。
- 长时间 Agent 任务应进入 Worker/队列，不得阻塞请求线程。Worker 目前仅是规划，新增时需同步架构设计。

## 4. TypeScript 与代码风格

- 保持现有 TypeScript 严格选项，不得用 `any`、双重断言、`@ts-ignore` 或关闭检查来规避类型问题。
- 外部数据以 `unknown` 进入系统，通过 Zod 校验后才能传入业务层。
- 类型专用导入使用 `import type`。仓库内模块优先使用 `@/` 别名。
- 遵守 Prettier 配置：单引号、分号和 trailing comma；不对无关文件做大范围格式化。
- 优先使用小而明确的函数、显式返回类型和可搜索的稳定错误码。
- 对外 DTO 与内部模型分离，避免因直接序列化领域对象而泄露字段。
- `next-env.d.ts` 由 Next.js 生成，不要手工编辑。

## 5. HTTP、校验与运行时约定

- 新增 Route Handler 应使用 `withRequestContext`，保证请求 ID、访问日志和错误响应一致。
- 当前服务端模块依赖 `node:crypto`、`process` 和 Pino；相关 API 需显式导出 `runtime = 'nodejs'`，不要随意切换为 Edge Runtime。
- Body、Query、Path、Header、环境变量与第三方响应都是外部输入，必须经过 Zod Schema。请求输入使用 `parseInput` 或等价的统一边界。
- 不要在业务代码中散落读取 `process.env`，统一从 `src/server/config/env.ts` 导出的已校验配置获取。
- 新增环境变量时，同步更新 `envSchema`、`.env.example`、配置单元测试以及 `docs/ARCHITECTURE.md` 的环境变量表。示例文件中不得放入真实密钥。
- `x-request-id` 只保留合法 UUID；响应头、响应体与日志中必须使用同一个值。
- 网络请求、定时器和长任务应传递 `AbortSignal`；大文件或持续数据使用流式处理，避免一次性载入内存。

## 6. 错误、日志与安全

- 只有预期内、可向客户端公开的失败才使用 `AppError`，并提供稳定的 `code`、合法 HTTP `status` 和安全的 `message`。
- 未知错误交给 `withRequestContext` 转换为 `INTERNAL_SERVER_ERROR`，不向客户端返回堆栈、SQL、内部路径或原始异常。
- 请求链路使用上下文中的 child logger，确保每条日志含 `requestId`。
- 不记录 Authorization、Cookie、密码、Token、密钥、完整第三方响应或用户隐私数据。新增敏感字段时先扩展 Pino `redact.paths`。
- 鉴权与授权必须在服务端默认拒绝，不能用前端隐藏操作入口代替权限判断。
- 新 API 需要考虑请求体大小、超时、CORS、鉴权、授权和限流，不要默认把边界留给调用方。

## 7. 测试约定

- 新功能和缺陷修复必须增加或更新测试；修复缺陷时优先添加可复现问题的失败用例。
- 纯函数、Schema、配置与错误转换放在 `tests/unit/`。
- Route Handler 放在 `tests/integration/`，至少验证 HTTP 状态、响应合同、错误码以及请求 ID 的贯穿性。
- 测试运行于 Node 环境；时间、UUID、环境变量和外部 I/O 应保持可控，禁止依赖用例执行顺序。
- 不要为让检查通过而删除断言、跳过测试或放宽全局质量规则。

## 8. 变更、文档与 Git

- 修改前先检查 `git status` 和相关文件，保留用户已有的未提交更改，不要重置、覆盖或格式化无关文件。
- 保持最小、聚焦的差异；不在功能变更中夹带无关重构或依赖升级。
- 架构、对外合同、环境变量、运行方式或质量命令变化时，同步更新 `README.md` 和/或 `docs/ARCHITECTURE.md`。
- 更新架构图时，保持 `docs/architecture.svg` 与架构文档中的模块和调用方向一致。
- 除非用户明确要求，不执行 `git add`、`git commit`、`git push`，不修改历史。
- 提交信息遵循 Conventional Commits：`type(scope): subject`，标题最长 100 个字符，一个提交只表达一个目的。

## 9. 交付检查清单

交付前确认：

1. 改动符合 `Route -> Schema -> Service -> Repository` 依赖方向。
2. 所有新的外部输入和配置都有运行时校验。
3. 错误响应、日志和请求 ID 合同未被破坏，且没有新的敏感数据泄露面。
4. 测试覆盖成功路径、输入边界与可预期失败。
5. 相关的 lint、格式、类型、测试和构建检查已通过。
6. 用户的现有改动被保留，交付说明只列出本次实际完成和验证的内容。
