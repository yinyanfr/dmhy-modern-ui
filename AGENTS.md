# 项目边界

- 动漫花园非官方独立前端，与 `comic-dl` 完全无关。`comic-dl-web` 仅作为架构参考。
- 已按 `plan.md` 从 Umi 3 重建，并经用户授权升级为 React Router **8** Framework Mode、Express 5、React 19、Mantine 9、Vite、TypeScript、ESM。不要恢复 Umi/Fabric/Yorkie 或旧全局 EelItem 类型。
- Node **24.x**、npm **11.x**；使用 `npm ci`，提交 `package-lock.json`。精确依赖已发布的 `dmhy-get-api-unofficial@2.1.1`，不使用相邻仓库或 tarball 路径依赖。

# 结构与数据边界

- `server.ts` 是唯一生产/开发宿主，显式创建一次爬虫客户端；`server/app.ts` 提供安全头、统一限流、API router；页面经路由上下文直接调用同一个客户端，不发内部 HTTP。
- `app/routes/home.tsx` 的 loader 负责查询/结果；URL 是已提交搜索状态的唯一来源。本地表单草稿、本地排序和批量选择不需要全局状态库。
- 列表排序/勾选使用浏览器专用有界会话 UI 存储，按历史 key、查询指纹和 fetchedAt 隔离；不缓存资源数据或查询词。SSR/hydration 首次快照一致，SPA 返回同步恢复。存储不可用时只保证同文档内存恢复，不影响搜索。不得用卸载即清空的本地 state 恢复详情导航前的排序/选择。
- UI 沿用用户提供的旧版桌面/移动截图：冻鳗花园图标与顶栏、紧凑搜索、分类/联盟/顺序筛选、白底资源列表、蓝色标题与行内标签。不添加 hero、营销标语或额外大面积介绍区。
- PWA 仅提供安装/独立窗口能力，明确需要联网；manifest 固定 id/start_url/scope 为 `/`，不携带搜索条件。不注册 Service Worker、不加离线缓存或后台同步，不改变动态 no-store 与爬虫缓存边界。
- `server/query.ts` 严格检查原始编码和重复字段，再调用库的 `normalizeQuery`。库的 raw HTTP parser 不是公开导出；API 使用库 router 的验证，不导入包内私有路径。
- API `/api/list`、`/api/options`、`/api/topic/:slug` 复用库 router，而非完整 app；宿主补足限流、错误、安全头。`/healthz` 不访问上游。未知 API 404，其他路径由页面路由处理。
- `/topics/:slug` 是独立详情页，loader 直接调用同一个客户端的 getTopic，不遍历列表、不自建抓取/代理。列表标题使用同标签 Link，保留系统后退和滚动恢复，不改为 Modal/Drawer。简介按固定组件映射渲染，不使用 innerHTML；图片仅占位，禁止加载第三方图床。种子链接仅显式用户点击打开，不预取、不代理、不绕过会员限制。
- 详情的 `filesUnavailableReason: "missing-name"` 显示“文件信息不完整”，继续渲染其他详情；不伪造文件名、不显示零文件，不吞掉其他 `PARSE_ERROR`。与没有文件列表、明确空列表分别处理。
- 爬虫包只能出现在服务端运行逻辑中。浏览器模块中可 `import type`，不要将工厂或解析器打入客户端；`npm run test:smoke` 会检查产物。
- 客户端自带十分钟缓存、同键合并、上游并发/间隔、有限陈旧降级。不要添加绕缓存参数、自动轮询、无界重试或第二套解析/缓存。
- 经用户授权，搜索选项改用 `server/options.ts` 的原站 `dmhy-2026-11-29` 快照（20 分类、97 联盟、3 排序）。宿主只创建一个爬虫客户端，经 `withSearchOptions` 统一供页面/API 使用；仅替换 getOptions，不改变列表缓存/调度/关闭语义。不可恢复页面硬编码排序或包内 legacy-2022 选项，不添加运行时选项爬虫。
- 默认单进程；不要盲目开 cluster/多副本。访客保护和库上游保护各有职责，SSR/document/data 路径均必须经过宿主限流。
- 静态文件/Vite 中间件经 `createHost` 的 `assets` 注入，仅实际处理的资源免业务额度；未命中后进入页面的请求必须限流。不要恢复按 `/assets/` 或开发模块 URL 前缀豁免，否则原始点段路径可绕过保护。
- 数据契约来自发布包：size 为 bytes、time 为 UTC ISO、id 为完整 slug、未知计数缺失而 0 有效。静态 options 不完整，不能作为 ID 白名单。上游字符串只按文本显示，磁力协议须校验。

# 验证与维护

- `npm run check` = 只读 format:check + ESLint + react-router typegen/tsc；生成 `.react-router` 不手改。
- `npm test` 离线；`npm run build` 后运行 `npm run test:smoke`、`npm run test:e2e`。E2E 先 `npx playwright install chromium`。
- `npm run test:container` 需要已运行的 Docker daemon，构建本地 smoke 镜像并清理自己创建的容器，不发布镜像。
- main push 通过 CI 后由 `.github/workflows/release.yml` 检测版本，按 CHANGELOG 的唯一 `## [x.y.z]` 章节发布 GitHub Release 与 amd64/arm64 GHCR 镜像。2.0.0 未发布时允许一次性同版本首发；正常同版本 push 不重复发布。镜像发布成功并校验双架构后才创建 Release，不覆盖已有正式发布或移动已有 tag。部署示例使用 GHCR 精确版本，不把本地测试当成远程发布成功。
- `npm run check:upstream` 是显式单次网络检查；默认测试禁止抓取真实上游，不以真实上游做压力/故障测试。
- `npm run format` 会写文件；`npm run format:check` 不写。无自动提交 hooks。
- `test/fixture.ts` 和 `test/serve.ts` 仅用于注入测试；不能给生产入口加环境变量 fixture 开关，运行镜像不得复制测试目录。
- CSP nonce 由宿主按响应创建，SSR 与脚本共用；根 loader 不重新验证以保留当前文档 nonce。更改 SSR/样式时验证无 hydration 或 CSP 错误。
- `TRUST_PROXY` 仅指定真实反代 IP/CIDR；不得盲目信任转发头。禁止日志记录完整 URL、搜索词、IP、磁力、上游 HTML或堆栈。
- nodemon 仅监听 `server.ts` 与 `server/`，负责宿主重启；Vite 负责路由/样式热更新，热更新不重新创建客户端。不要恢复监听整个动态依赖图的 Node `--watch`（会被 Vite 生成文件触发重启循环）。退出最多等待十秒。
- React Router 与 adapters/dev 精确统一为 8.5.3，Vite 8.4.0；不要恢复 v8 future flags（已成为默认行为）。开发 SSR 使用 environment runner。
- `app/context.ts` 使用 createContext/get/set，不扩展 RouterContextProvider 属性。宿主创建原生 provider，再调用当前 SSR build.entry.module.createLoadContext 注入；不要另外原生导入上下文 key，否则 Vite/构建/HMR 模块身份不同会导致读取失败。生产不导入 Vite 运行逻辑。
- 完成记录见 `docs/verification.md`；依赖自身的警告/未验证项必须如实保留，不能以本地通过承诺外部部署安全。
