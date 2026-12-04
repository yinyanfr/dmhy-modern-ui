# 重构验收记录

## 2.1.0 发布准备（2026-12-04）

- 将本轮详情页、导航状态恢复和缺名文件兼容变更整理为 `2.1.0`；同步 package/lockfile、CHANGELOG 与精确版本部署示例。正式发布由 main 推送后的 CI 和 Release workflow 执行，不手动覆盖已有 tag 或 Release。
- 版本变更后复跑 `npm run check`、79 项离线测试、build、生产/开发/nodemon smoke、24 项桌面/移动 E2E 全部通过。发布说明测试不再要求每个版本都有“移除”章节，仍验证新增、变更、修复及当前版本镜像/部署链接。
- 本机 Docker daemon 未运行，未执行本轮本地容器测试；CI 会执行 `test:container`，成功后才进入远程双架构镜像构建及发布。此记录不表示远程发布已完成，也不表示生产服务器已升级。

## 缺名文件兼容（2026-12-04）

- 精确升级公开 npm 依赖至 `dmhy-get-api-unofficial@2.1.1`，更新 lockfile 并使用 `npm ci` 安装。上游 Issue #2 已关闭。
- 详情按 `filesUnavailableReason: "missing-name"` 显示“文件信息不完整”，保留其他详情；与缺少列表和明确空列表区分，不猜测名称、不返回部分列表、不吞掉其他解析错误。
- 新增合成 HTML 离线集成测试，经发布库客户端、`withSearchOptions`、API 和页面 loader 验证缺名标记与简介/下载信息保留、同键缓存命中，以及未知文件结构仍为 `PARSE_ERROR`。新增桌面/移动 E2E，验证缺名、无列表、空列表的不同提示、详情刷新及无 console/page 错误。
- `npm run check`、79 项离线测试、生产构建、生产/开发/nodemon smoke、24 项桌面/移动 E2E 均通过。
- 通过库客户端对此前失败的 `732034_M_4K_18_%21_UHDTVRip_2160p_HEVC_Ma10p_HDR_AAC_MKV_NHK_BSP4K` 单次真实请求成功：标题、58 个简介顶层节点、磁力和种子链接保留，`files` 缺失且标记为 `missing-name`。此项只验证发布库真实资源契约，不代表远程部署或真实页面端到端验收。
- 本轮未提交、发布、重建容器或部署；Android 实体设备未测。安装审计为零已知漏洞，仍有 `whatwg-encoding` 弃用提示及 Scarf/fsevents 未批准脚本警告，未额外批准脚本。

## 独立种子详情页（2026-12-03）

精确升级 registry 依赖至 `dmhy-get-api-unofficial@2.1.0`，更新 lockfile 并使用 `npm ci` 安装。下文 2026-11-29 的版本/测试数量为历史记录。

- 新增 `/topics/:slug`，列表标题同标签导航、不使用 Modal/Drawer；直接访问、刷新及无 JavaScript 阅读均支持。页面 loader 与 `/api/topic/:slug` 使用同一个客户端，选项包装只替换 getOptions，透传 getTopic；不遍历列表，不新增上游 HTTP 请求实现。
- 简介使用固定标签映射（container → div、paragraph → p 等），文本由 React 转义；图片仅为行内占位，无 img/第三方图床请求。显示文件路径和大小，区分缺失列表、明确空列表、未知大小和 0 B；原站种子链接注明会员/未知访问限制，不代理下载。
- 新增离线集成测试，验证共享客户端、signal 透传、取消、404 安全错误与详情 API/document/data 统一限流；增加桌面/移动 E2E，验证历史后退、搜索条件及滚动恢复、直接访问、刷新、特殊字符 slug、图片占位、安全文本、文件列表、旧缓存提示及错误状态。
- `npm run check`、77 项离线测试、生产构建、生产/开发及实际 nodemon smoke、22 项桌面/移动 E2E 均通过；无正常详情导航 console/page 错误。E2E 禁止意外外站请求。
- 审查后修复列表卸载导致排序/勾选丢失，以及详情刷新后的返回链接 hydration 属性不一致。列表 UI 状态由浏览器专用有界存储保存，以历史 key、规范化查询指纹和 fetchedAt 隔离；服务端和 hydration 首次快照一致，SPA 返回时同步恢复。最多 20 条、序列化 200000 字符，仅保存排序/选中 ID/抓取时间，不缓存资源数据、不保存查询词/标题/磁力；存储禁用时降级为内存。
- 新增 42 行资源的长列表场景，验证真实非零滚动、排序/两项勾选、详情刷新后返回、返回链接实际 href、中键新标签页、分页后返回；增加存储禁用降级 E2E，以及快照稳定性、版本隔离、持久化恢复、容量/长度限制、损坏数据和存储异常离线测试。
- 没有执行真实上游抓取、容器重建、远程部署或发布；Android 物理设备后退键未实测，仅验证浏览器历史机制及 Chromium 移动模拟。图片、评论、头像、Logo 受上游 2.1.0 契约限制。
- npm 安装仍报告 `whatwg-encoding` 弃用及 Scarf/fsevents 安装脚本未纳入 allowScripts；没有额外批准脚本。安装时 npm audit 报告 0 项已知漏洞，不代表外部部署安全保证。

日期：**2026-11-29**。本机 macOS arm64，Node **24.14.1**、npm **11.16.0**；Docker Desktop Linux arm64；Chromium 桌面和 iPhone 13 viewport/touch 模拟（不是 Safari 真机）。

## 依赖与结构

实际安装：

| 依赖                                        | 版本                       |
| ------------------------------------------- | -------------------------- |
| dmhy-get-api-unofficial                     | 2.0.0（registry 精确依赖） |
| React Router / dev / node / express adapter | 8.5.3                      |
| React / React DOM                           | 19.3.1                     |
| Express                                     | 5.3.0                      |
| Mantine core / hooks                        | 9.8.3                      |
| Vite                                        | 8.4.0                      |
| nodemon                                     | 3.1.11                     |
| TypeScript                                  | 6.0.3                      |
| Vitest                                      | 5.1.2                      |
| Playwright                                  | 1.65.1                     |
| ESLint                                      | 10.16.0                    |

完整依赖树固定在 `package-lock.json`。安装及审计未发现已知漏洞（仅代表本次 npm audit 数据）。

发布包核查确认：库导入不监听端口；getList/getOptions/close、响应及公开类型可用；HTTP router 缺少独立 app 的保护。raw HTTP parser 非公开，API 复用 router，SSR 严格检查后走公共 normalizeQuery。未修改爬虫仓库或依赖产物。

## 检查结果

| 命令                     | 结果                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `npm ci`                 | 可从 lockfile 干净安装，无旧 Umi postinstall                                             |
| `npm run check`          | Prettier 只读、ESLint、路由类型生成及 tsc 通过                                           |
| `npm test`               | 70 项离线测试通过                                                                        |
| `npm run build`          | browser / SSR 生产构建通过                                                               |
| `npm run test:smoke`     | 生产/开发入口及实际 npm run dev 通过；包含上下文 HMR、静态缓存、浏览器边界、SIGTERM 退出 |
| `npm run test:e2e`       | 14 项通过（7 个场景 × desktop/mobile），使用生产模式和构建后服务                         |
| `npm run test:container` | Docker 构建通过；镜像内离线 SSR/API、普通入口健康检查及退出通过                          |
| `npm run check:upstream` | 升级前真实 API 80 条、SSR 200 且复用缓存；RR8 迁移未重复访问真实上游                     |

真实闭环发生于 **2026-11-29 03:34:56 UTC**，meta.cache 为 miss、stale=false。随后 SSR 请求命中共享客户端缓存；除此之外，本轮另有一次直接客户端默认列表核查。没有搜索跑批或上游压力/故障测试。该结果不代表所有筛选组合或未来上游可用性。

## 功能验收矩阵

- [x] 关键词编码：中文、百分号、加号；拒绝重复字段、未知字段、错误编码、非法排序、页码和长度。
- [x] 分类、字幕组、上传者、上游排序；清空条件回到第 1 页；快照外合法 ID 可保留。
- [x] URL 分享、SSR、无 JS 初始显示、前进/后退、分页和跳页参数保留；无虚构总页数。
- [x] 大小/时间本地排序不修改上游顺序；未知字段显示占位，0 B 和 0 计数正确。
- [x] 完整 topic slug 构造原站链接；不渲染上游 HTML，不透传颜色样式。
- [x] 单条/批量复制、全选/反选、无磁力禁选、新数据清理选择、本地排序保留选择。
- [x] 剪贴板失败提示及手动选取 fallback。
- [x] 浅色/深色/系统主题及持久化；桌面/移动页面无横向溢出。
- [x] 刷新读取缓存；加载、合法空结果、旧数据提示、错误及 404。
- [x] 共享客户端用于 API 和 loader；健康检查不抓上游；SSR 首屏不重复 data 请求。
- [x] 请求取消传给库；对外错误码/状态与 Retry-After、安全错误正文。
- [x] API、SSR、框架 data 共用限流；默认拒绝伪造代理 IP；显式代理、有界存储、过期及容量耗尽。
- [x] IPv4 mapped 规范化及 IPv6 /56；CORS 白名单、CSP nonce 和不记录查询内容。
- [x] 动态 no-store、静态 immutable；浏览器产物未包含爬虫工厂/JSDOM；生产无 fixture 开关。
- [x] Docker 镜像独立运行，无额外爬虫、数据库或卷；生产入口正常退出。

部分矩阵项是参数/组件/集成测试或代码路径核查，不意味着每个交互都在全部真实设备上测试。库本身的缓存过期、并发合并、解析正确性等仍由爬虫项目测试负责，本仓库不复制其测试实现。

## 已解决的集成问题

1. **生产 SSR 500**：静态 import 在 NODE_ENV 设置前加载 React，随后 renderer 选择 production 版，产生版本模式不一致。改为先设置模式再动态加载 React Router adapter，并以真实 server.ts smoke 回归。
2. **开发退出 143**：路由配置评估器内部创建非 middleware Vite helper，安装进程退出 handler（RR7 和本次 RR8 均复现）。宿主仅移除本次 Vite 初始化新增的特定 SIGTERM handler，并显式关闭 Vite，保留自己的截止退出机制。依赖升级后必须重跑 dev smoke。
3. **静态缓存被覆盖**：宿主全局 no-store 不能靠 express.static 的 maxAge 自动覆盖，改为静态响应显式设置 Cache-Control。

## 已知限制与未验收范围

- 初次验收遗留的 Vite `envFile` 弃用及 React Router future flags 警告已修复，后经用户授权升级 RR8，详见后两节；没有过滤警告。
- npm 安装仍提示间接依赖 `whatwg-encoding` 弃用及部分安装脚本未纳入 allowScripts（RR8 后为 Scarf、macOS fsevents，esbuild 已不在依赖树）；本轮干净安装及全部检查通过，未全局放开未知安装脚本。
- 选项为手动同步的 dmhy-2026-11-29 快照，不自动跟踪原站后续变化；下一页是否有结果未知；新鲜/陈旧时间由库决定。
- 单进程内存状态，重启丢缓存；不支持多副本共享抓取/访客额度。
- 未验收公开 DNS、TLS、实际多层代理/网关、Safari/Firefox 真机及大规模真实访问；上线前需在目标环境复核，不能把本地限流当成 DDoS 防护。
- Docker daemon 最初未运行，已启动 Docker Desktop 后完成本地容器验收；只创建本地 smoke 镜像，测试容器已清理，没有发布或远程部署。
- 没有执行 git commit/push；本地改动由用户审阅后提交。

## 开发重启与警告修复

本节记录升级 RR8 **之前**的修复过程；Vite 7 和 v8 future flags 已由下一节的正式升级取代。

用户反馈后复现：原 `npm run dev` 在 12 秒内反复重启十多次。原入口 smoke 直接运行 `node server.ts --dev`，**没有覆盖带 `--watch` 的实际 npm 命令**；此前通过不足以证明开发命令稳定。

修复依据及取舍：

- [Node 24 watch 文档](https://nodejs.org/docs/latest-v24.x/api/cli.html#--watch)：默认跟踪导入/require 的模块，Vite/RR 动态配置模块和生成文件进入依赖图后造成反馈循环。`--watch-path` 可关闭依赖跟踪，但仅支持 macOS/Windows，不适用于 Linux CI/开发环境。改用 [nodemon 显式 watch](https://github.com/remy/nodemon#monitoring-multiple-directories)，只监听宿主文件，以 SIGTERM 排空；路由、样式及生成目录不触发宿主重启。
- RR **7.18.7 已是当前最新 v7**，内部配置求值器仍传 `envFile: false`。Vite 8 已弃用该内部参数，官方替代为 [`envDir: false`](https://vite.dev/config/shared-options#envdir)，但仅修改本项目的顶层配置无法替换依赖内部的参数。因此固定兼容的最新 Vite 7 **7.3.8**，不编辑 node_modules、不过滤日志、不越界升级 RR8。后续升级需复核 RR 内部 API 兼容性。
- 按 [RR7 Future Changes](https://reactrouter.com/v7/upgrading/future) 启用全部五项稳定 v8 flags，开发 SSR 改用 environment runner。按 [middleware 迁移指南](https://reactrouter.com/v7/how-to/middleware#migration-from-apploadcontext) 将普通 AppLoadContext 改为按请求创建的 RouterContextProvider（保留服务端字段的增量迁移方式），同步修改 SSR nonce 类型和测试入口。原始请求透传后保留严格 query 检查，data URL 使用新 `/_.data` 格式。
- nodemon 的较新 3.x 安装结果引入存在已知漏洞的 minimatch，因此固定 **3.1.11**；本次 `npm audit` 为 0，不用 `audit fix --force` 或强行覆盖间接依赖大版本。

新增 `scripts/dev-smoke.mjs` 并接入现有 CI 的 `test:smoke`：启动实际 `npm run dev`、离线错误页 SSR、样式转换、写入 Vite 缓存和触碰样式后观察 4 秒不重启；触碰宿主后恰好重启一次，再观察 2 秒；拒绝 deprecation/future/Node experimental 警告，结束清理进程组并恢复文件时间，不改业务文件内容。该脚本使用 POSIX 进程组，覆盖本地 macOS 与 Linux CI，不宣称已验收 Windows。

修复后干净 `npm ci`、检查、37 项离线测试、构建、入口及实际开发命令 smoke、10 项桌面/移动 E2E、Docker 非 root/只读容器验收均通过；没有再次请求真实上游。构建保留 RR 的 `Using Vite Environment API (experimental)` 信息提示，这是所采用 API 的状态说明，不是弃用警告；没有声称依赖已全部稳定。

安装警告另行核查：`npm explain whatwg-encoding` 确认依赖链为 `dmhy-get-api-unofficial@2.0.0 → cheerio@1.2.0 → encoding-sniffer@0.2.1 → whatwg-encoding@3.1.1`。这不是开发启动警告，不能安全地把间接依赖直接替换为不同包名；保留发布包边界，待爬虫依赖链升级后处理。allowScripts 提示仍按前文保留，不自动批准安装脚本。

## React Router 8 升级

2026-11-29，经用户明确授权，查询 registry 与[官方 v7 → v8 迁移文档](https://reactrouter.com/upgrading/v7)，升级到当前稳定版 **React Router 8.5.3**（dev/node/express 同版本）与 **Vite 8.4.0**。现有 Node 24、React 19.3.1 满足最低要求。

- 删除五项 `future.v8_*`：RR8 已默认启用这些行为，继续配置会报错。保留环境 runner、原始请求严格检查和新 `/_.data` 路径。
- 删除 `app/context.d.ts` 的属性扩展，在 `app/context.ts` 正式采用 `createContext`、`context.set/get`。单个请求仍只引用同一个宿主爬虫客户端，nonce/requestId 按请求隔离。
- 开发模式验证发现：Vite runner 与原生 Express adapter 所加载的 `RouterContextProvider` 类不同，RR8 的运行时实例校验会返回 500。因此宿主创建 adapter 同来源的原生 provider，再通过 **当前 server build 的 entry.module.createLoadContext** 写入上下文。该函数与 loader/SSR 共享同一上下文 key，避免原生导入、构建副本或 HMR 导致 key 身份不同。测试入口、容器注入与 SSR nonce 同步迁移。
- 保留宿主对 Vite helper 的限定 SIGTERM 处理；RR8 下仍复现直接退出 143，未误判为升级后不再需要。
- npm 在旧 RR7 lock/tree 上增量解析遇到 ERESOLVE；在隔离临时目录按相同 package.json/.npmrc 正常重新解析 lockfile，再 `npm ci` 干净安装。没有使用 `--force`、`--legacy-peer-deps` 或修改依赖产物；顶层其他依赖版本未变。
- 新增请求上下文隔离单测，开发命令 smoke 增加 **上下文模块失效后 SSR 仍为预期 400，且不重启宿主** 的回归。

升级后实际通过：干净 `npm ci`（audit 0）、`npm run check`、38 项离线测试、生产构建、生产/开发入口和实际开发命令 smoke、10 项 Chromium E2E、Docker 构建和非 root/只读容器 SSR/API 验收。开发/构建不再出现 `envFile`、future flags 或旧 experimental API 提示，没有禁用或过滤警告。安装时的间接依赖和 allowScripts 提示如上保留。本轮没有请求真实上游、提交、推送或部署。

## 静态路径限流绕过修复

审查以离线客户端复现：额度耗尽后，原始 `/assets/../`、`/assets/%2e%2e/` 及对应 `_.data` 路径仍被前缀豁免，静态未命中后由 React Router 规范化为首页并执行 loader。

修复取消所有基于 URL 的资源豁免：API 先经过共享 limiter；随后由宿主注入的静态文件/Vite 中间件处理资源；所有继续进入页面路由的请求再次经过同一 limiter（API 已终止，不重复计数）。正常资源仍不消耗业务额度，健康检查保持独立。

新增三项离线回归，覆盖生产/开发模式下原始点段与编码点段、data 路径、静态及开发模块未命中、额度耗尽后的真实资源访问、API 优先保护及单次计数。修复后 `npm run check`、41 项离线测试、构建、生产/开发及 npm dev smoke、10 项 E2E、非 root/只读容器验收通过；未访问真实上游。

## 旧版界面还原与分类核查

本节记录 UI 还原时的分类核查；随后用户明确要求同步全部搜索选项，已由下一节的原站快照取代 legacy-2022。

按用户提供的旧版桌面、移动截图恢复“冻鳗花园”名称与本地图标、通栏白色页头、浅灰背景、直角搜索卡片、分类/联盟/顺序筛选、蓝色资源标题、分类与联盟标签、紧凑条目和图标操作。移除 hero 与营销标语。移动端标签随标题换行，大小/时间/复制操作位于下方；桌面显示计数、上传者和磁力打开操作。保留 URL 搜索、主题持久化、本地排序、批量选择、剪贴板失败后的手动复制、安全错误及缓存降级提示；缓存时间和快照说明下移至列表底部/页脚。

2026-11-29 显式读取[原站首页](https://share.dmhy.org/)及其[高级搜索片段](https://share.dmhy.org/topics/advanced-search?team_id=0&sort_id=0&orderby=)，未运行任何上游脚本。对照包内选项确认：含“全部”共 20 个分类，ID、排列及名称含义一致，仅繁简体不同，因此未复制/覆盖分类快照。联盟列表确有新增，但本次未在前端维护第二份联盟数据；仍消费发布包并接受快照外合法 ID。没有添加运行时 options 抓取、轮询、额外解析器或缓存。

本轮通过 `npm run check`、41 项离线测试、构建、生产/开发和 npm dev smoke、12 项桌面/移动 Chromium E2E。新增无 hero、品牌图标、20 个分类 ID/顺序、标签、工具栏、移动信息分层及筛选宽度检查；浏览器 console/pageerror 检查未发现 hydration/CSP 错误。使用离线 fixture 和长标题人工查看 1440px 桌面、390px 移动截图。此前剪贴板 fallback 测试因新布局默认展开而点击收起，已改为直接验证展开后的可见文本框。未宣称逐像素复刻、Safari/真机验证，本轮未重跑容器验收。

## 同步原站全部搜索选项

经用户明确要求，2026-11-29 再次读取原站高级搜索片段，将分类、联盟、排序完整同步到 `server/options.ts` 的 **dmhy-2026-11-29** 静态快照：20 个分类、97 个联盟（均含“全部”）、3 种排序。保留原站 ID、顺序、繁简混合名称及分类颜色，HTML 实体作为解码后的普通文本。联盟由包内 76 项更新为 97 项，新增 21 项，未删除旧 ID。

`withSearchOptions` 只覆盖宿主客户端的 getOptions；getList、取消信号及 close 均委托给原来的单个爬虫实例。页面 loader 与库 HTTP router 使用同一个包装客户端，排序下拉也读取 options，不再单独硬编码。未修改发布包、列表解析器、查询白名单或列表缓存/调度；快照外合法 ID 仍可使用。选项不会在每次请求时抓取，也没有后台自动更新。

通过 `npm run check`、43 项离线测试、生产构建、开发/生产及 npm dev smoke、12 项 E2E、Docker 非 root/只读容器验收。新增选项数量/关键标签/顺序/实体/防修改检查及列表调用/关闭委托检查；集成与浏览器检查对比 SSR 下拉和 `/api/options` 三组完整选项；实际生产/开发入口 smoke 验证快照日期及数量。除显式读取高级搜索片段外，测试均离线，没有重新抓取真实列表、提交、推送或发布镜像。

## 联网 PWA

按用户“PWA 化，无需离线可用”的要求，补齐 `public/site.webmanifest`：稳定 id、首页 start_url、根 scope、中文语言、描述、standalone 显示及本地 192/512px 图标；不把当前搜索 URL 作为应用标识或启动地址。根文档提供 180px Apple touch icon、移动端安装相关元数据，浏览器 theme-color 随浅/深色主题切换。

依据 [MDN 安装要求](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)，Service Worker 不再是现代浏览器安装 PWA 的必需条件。本项目不注册 worker、不使用 Cache Storage、不提供离线 fallback 或后台同步；动态页面/API 的 no-store 和服务端数据缓存不变。线上要求 HTTPS，本机回环地址可用于测试。

新增桌面/移动 Chromium PWA 回归，验证浏览器解析 manifest 无错误、manifest MIME/固定启动字段、图标实际尺寸与 MIME、Apple 元数据、主题色、404 页面仍引用 manifest、没有 worker/Cache Storage 条目及动态页面 no-store。实际开发/生产入口 smoke 增加 manifest 与 Apple 图标检查。初次新增测试发现框架文档响应含重复 no-store 指令，改为按去重后的指令集合检查语义，不修改原有响应缓存逻辑。

本轮通过 `npm run check`、43 项离线测试、生产构建、开发/生产及 npm dev smoke、14 项桌面/移动 E2E、Docker 非 root/只读容器验收。未执行操作系统级安装、Safari/iOS 真机或公开 HTTPS 域名验收；浏览器是否显示主动安装提示及菜单入口仍受平台策略影响。不宣称提供离线能力。未访问真实上游、提交或推送。

## 版本自动发布与 GHCR 部署文档

新增由 CI 成功后调用的 `.github/workflows/release.yml`：仅 main push 或 main 上手动运行 CI 才进入发布。`scripts/release.ts` 比较 push 前后 package 版本并检查 GitHub Release；2.0.0 在尚无 Release 时走一次性首发，不要求本次再次修改版本号。后续普通同版本 push 不重发；main 手动运行 CI 可补发未完成版本。已存在正式 Release 则跳过；同名 draft 或指向其他提交的已有 tag 显式失败，GitHub 查询异常也不当成“未发布”。

发布前要求 CHANGELOG 存在唯一非空的 `## [x.y.z]` 章节（稳定版本），自动提取完整详细条目并附加镜像、部署文档和索引 digest。使用 QEMU/Buildx 构建 amd64、arm64 版本标签，推送并检查远程多架构索引后才创建指向本次 SHA 的 tag/Release。不推 latest 或 npm 包，不自动覆盖已发布版本。Actions 引用经官方仓库核实的当前稳定版并固定 commit SHA（Node 24 runtime）；仅镜像 job 有 packages 写权限，仅 Release job 有 contents 写权限，main 发布入口权限允许下游按需收窄。

根 `compose.yaml`、README 和部署文档改为按 `ghcr.io/yinyanfr/dmhy-modern-ui:2.0.0` 已发布的部署目标编写，提供一致的完整 Compose、五项宿主环境变量、健康检查、资源限制、Docker run 和升级/回滚说明。明确首次 GHCR 包可能仍为 Private，匿名部署前需检查 Public 可见性。

新增 27 项离线发布测试，覆盖版本变化、2.0.0 同版本首发、已发布跳过、手动补发、版本/镜像名称校验、CHANGELOG 缺失/重复/空章节与正文提取、镜像说明生成、GitHub 200/404/draft/鉴权失败/服务异常处理。本轮通过 `npm run check`、70 项离线测试、build、smoke、14 项 E2E、Docker 非 root/只读容器验收、`docker compose config --quiet`；下载并校验 SHA256 的 actionlint 1.7.12 检查两份 workflow 通过，实际 2.0.0 Release notes 生成通过。

以上仅为本地和静态验证；**尚未执行远程 GitHub Actions、GHCR 双架构推送或 GitHub Release 创建**。本地容器验收仍是 Linux arm64，不以此宣称远程 amd64 构建已通过。没有尝试拉取假定已发布的 2.0.0 镜像、没有登录/更改 GHCR 可见性、没有访问真实列表上游、提交或推送。本轮 Docker 部署文档按用户指定的已发布情形编写，不是远程发布完成记录。
