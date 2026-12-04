# 冻鳗花园

动漫花园的非官方独立前端，沿用旧版的紧凑搜索与资源列表设计，采用 **React Router 8 Framework Mode + Express 5 + React 19 + Mantine 9**。同一个 Node 服务提供 SSR 页面和公开 API，直接依赖已发布的 `dmhy-get-api-unofficial@2.1.1`，不需要另外部署爬虫。

本项目与 `comic-dl` 完全无关；`comic-dl-web` 仅是架构参考。

## 快速开始

需要 **Node 24.x、npm 11.x**。

```sh
npm ci
npm run dev
```

访问 `http://127.0.0.1:3000`。生产运行：

```sh
npm run build
npm start
```

环境变量不会自动从 `.env` 加载。可在 shell 设置，或使用 Node 自带的 `node --env-file=.env server.ts`（先参照 `.env.example` 创建文件）。

## 功能

- URL 驱动的关键词、分类、字幕组、上传者及上游排序；支持分享链接、浏览历史、筛选重置与分页/跳页。
- 当前页时间/大小排序、单条或批量磁力复制、全选/反选、磁力打开。
- 独立种子详情页 `/topics/:slug`：标题同页跳转，支持系统后退、直接访问和刷新；显示元信息、简介、文件列表、磁力及原站下载链接。
- SSR、响应式布局、浅色/深色/系统主题、无 JavaScript 的搜索及翻页。
- 可安装 PWA：支持独立窗口启动及添加到主屏幕；需要联网，不提供离线访问。
- 显示抓取时间和旧数据提示；未知值与零值分开显示。

搜索选项采用 **dmhy-2026-11-29 静态快照**，页面与 `/api/options` 共用；快照外合法 ID 仍可通过条目或 URL 查询。没有总条数，不宣称存在下一页。“刷新”读取共享缓存，不会绕过十分钟新鲜期，也不会自动轮询。

详情与列表共享同一个爬虫客户端及缓存/调度边界。简介按安全结构渲染，图片仅显示占位，不加载图床或另建代理。原站种子下载链接需用户主动打开，可能仅限会员；本站不下载、不代理、不绕过访问限制。评论、头像和发布组 Logo 暂不支持。

列表排序和批量勾选按浏览历史条目及查询指纹保存，进入详情后返回可恢复，包括详情刷新后再返回；新查询或更新后的结果不会继承旧选择。仅保存排序、选中 ID 和结果时间，使用当前标签页的 `sessionStorage`，最多 20 条、序列化长度不超过 200000 字符，不保存搜索词、标题、磁力或详情数据。存储被禁用时降级为内存保存，同文档前进/后退仍可恢复，但跨刷新不保证。

2026-11-29 已同步[原站高级搜索](https://share.dmhy.org/topics/advanced-search?team_id=0&sort_id=0&orderby=)的全部 **20 个分类、97 个联盟（均含“全部”）、3 种排序**，保留原站名称与顺序，正确解码 HTML 实体。快照位于 `server/options.ts`，经宿主客户端薄包装统一提供；不修改发布包，不增加运行时抓取或自动更新。

## 安装到桌面 / 主屏幕

使用 HTTPS 打开站点，在 Chrome/Edge 菜单中选择“安装应用”，或在 iOS 的分享菜单中选择“添加到主屏幕”。开发测试可使用 localhost / 127.0.0.1，普通局域网 HTTP 地址不满足安装条件。安装入口与提示由浏览器决定。

应用以独立窗口打开，启动地址为首页，不保留安装时的搜索条件。**不注册 Service Worker、不添加离线缓存或后台同步**；搜索、页面和 API 仍需网络，动态响应仍为 `no-store`。已有服务端十分钟数据缓存不变。

## API

```text
GET /api/list?keyword=动画&sort_id=2&team_id=0&user_id=0&order=date-desc&page=1
GET /api/options
GET /api/topic/:slug
GET /healthz
```

列表查询仅允许 `keyword/sort_id/team_id/user_id/order/page`。拒绝重复字段、未知字段、非法编码及异常类型。关键词 trim 后最多 200 Unicode 码点，ID 是非负安全整数，page 为 1–1000，order 为 `date-desc | date-asc | rel`。

成功返回 `{ data, meta }`；列表元数据包含 `fetchedAt/expiresAt/staleUntil/cache/stale`。大小为 bytes，时间为 UTC ISO，UI 确定性地显示 UTC+8。ID 保留完整 topic slug。

错误响应为 `{ error: { code, message }, requestId? }`。参数错误 400，访客限流 429，上游失败 502/504，过载或冷却 503；相关响应提供 `Retry-After`。健康检查只检查进程，不访问上游。未知 API 路径返回 404，不回退到页面。GET/HEAD 可用，其余业务方法返回 405。

详情支持完整 slug（包括已编码的特殊字符），不依赖先查列表。资源不存在或删除返回 `TOPIC_NOT_FOUND` / 404。字段与安全内容契约见[上游详情文档](https://github.com/yinyanfr/dmhy-get-api-unofficial/blob/v2.1.1/docs/topic.md)。

原站文件或目录缺少名称时，按库的 `filesUnavailableReason: "missing-name"` 显示“文件信息不完整”，其余详情继续展示；不猜测文件名，不显示部分列表或零文件。没有文件列表与明确空列表仍分别提示。

## 开发验证

```sh
npm run check            # 只读格式、ESLint、类型检查
npm test                 # 离线单元/集成测试
npm run build
npm run test:smoke       # 实际入口及 npm run dev 稳定性/重启/警告检查；不抓上游
npx playwright install chromium
npm run test:e2e         # 构建后的服务，桌面及移动设备
npm run test:container   # Docker 构建及离线 SSR/API 验收
npm run check:upstream   # API 一次真实查询 + SSR 复用缓存；不是默认 CI
```

`npm run format` 会写文件，`npm run format:check` 不会。E2E 通过独立的 `test/serve.ts` 注入 fixture；生产入口没有 fixture 开关，运行镜像不包含测试代码。测试不访问真实上游，不重测/复制库的解析器。

开发时 nodemon 只监听 `server.ts` 和 `server/`；页面/样式由 Vite 热更新。当前采用 React Router **8.5.3** 与 Vite **8.4.0**，迁移及验证见[验收记录](docs/verification.md#react-router-8-升级)。

## 部署

```sh
docker compose pull
docker compose up -d
```

仓库 `compose.yaml` 使用 **`ghcr.io/yinyanfr/dmhy-modern-ui:2.0.0`**，支持 amd64/arm64，Docker 自动选择架构。此处按该版本镜像已公开发布的情况编写；无需本地构建。完整可复制的 Compose YAML、全部环境变量、Docker run 和升级说明见[部署文档](docs/deployment.md#容器与升级)。

默认仅将容器端口发布到宿主 `127.0.0.1:3000`，由 HTTPS 反向代理对外提供访问。无需数据库、持久化卷或独立爬虫容器。Compose 环境变量包含 `NODE_ENV`、`HOST`、`PORT`、`TRUST_PROXY` 和 `CORS_ORIGINS`；可信代理和跨域默认均为空。

main 推送并通过 CI 后，版本变化会自动发布 GitHub Release（说明提取自 CHANGELOG 对应版本）和双架构 GHCR 镜像。首次 2.0.0 即使版本号已在此前提交，也会在 Release 不存在时发布；后续同版本不重复发布。发布过程与权限设置见[自动发布说明](docs/deployment.md#自动发布维护者)。

完整配置、限流、代理和运维说明见 [docs/deployment.md](docs/deployment.md)；里程碑及实际验收记录见 [plan.md](plan.md) 和 [docs/verification.md](docs/verification.md)；提交历史整理见 [CHANGELOG.md](CHANGELOG.md)。

## 边界

初期仅支持单实例。没有账户、收藏、订阅、下载器或资源文件托管；上游缓存不是站点可用性保证。请遵守上游规则及适用法律。项目与动漫花园无隶属关系。

MIT License。
