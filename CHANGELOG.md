# 更新日志

根据 Git 提交历史整理，并按版本维护后续发布说明。版本章节不代表 GitHub Release 或镜像已经发布，实际状态以仓库 Releases 和 GHCR 为准。自动发布提取与 `package.json` 对应的 `## [x.y.z]` 章节。

## [2.1.0] - 2026-12-04

### 新增

- 独立种子详情页 `/topics/:slug`，列表标题同页导航，支持浏览器/系统后退、直接访问、刷新及无 JavaScript 阅读。
- 显示详情元信息、安全结构化简介、文件路径与大小、磁力复制/打开及带会员限制说明的原站种子下载链接；图片仅占位，不访问第三方图床。

### 变更

- 精确升级爬虫包至 `dmhy-get-api-unofficial@2.1.1`，详情和列表共享客户端、缓存与调度；公开 `/api/topic/:slug` 继续复用库 router。
- 资源不存在映射为 `TOPIC_NOT_FOUND` / 404，保留限流、请求取消、no-store 和 Retry-After。

### 修复

- 接入上游缺名文件兼容契约：显示“文件信息不完整”并保留其他详情，与未提供列表、明确空列表区分，不伪造名称或吞掉其他解析错误。
- 修复进入详情后返回列表时本地排序和批量勾选丢失：按历史条目及查询指纹保存有界 UI 状态，支持详情刷新后返回，保留滚动恢复；新查询或新抓取结果重置状态。
- 修复详情刷新时返回链接的 SSR/hydration 属性不一致，挂载后恢复原查询地址，普通点击后退，中键及修饰键点击仍使用原生链接行为。

## [2.0.0] - 2026-11-29

重构基础提交：[d0a702e](https://github.com/yinyanfr/dmhy-modern-ui/commit/d0a702e)。本节同时包含该版本后续补充的 PWA 和发布自动化。

### 新增

- 同一个 Express 服务提供 SSR 页面与公开 API，共用一个 `dmhy-get-api-unofficial@2.0.0` 客户端，无需独立部署爬虫服务。
- URL 驱动的搜索条件、分享链接、浏览历史和跳页；支持分类、联盟、上传者及上游排序。
- 静态搜索选项同步至原站 2026-11-29 快照：20 个分类、97 个联盟、3 种排序，页面与 `/api/options` 使用同一份数据。
- 抓取时间、陈旧缓存提示、合法空结果、统一错误信息及剪贴板失败后的手动复制。
- 统一访客限流、有界 IP 存储、IPv6 地址聚合、显式代理/CORS 配置、CSP nonce、安全日志、请求取消和限时退出。
- 离线测试、实际开发/生产入口 smoke、桌面/移动端 E2E、CI，以及非 root、只读运行的 Docker/Compose 部署配置。
- 联网 PWA：补齐安装 manifest、桌面/主屏幕图标和独立窗口启动，浏览器主题色随浅/深色切换；不注册 Service Worker，不提供离线缓存。
- main 推送并通过 CI 后自动检测版本，从本章节生成详细 GitHub Release 说明，构建并发布 `linux/amd64`、`linux/arm64` GHCR 镜像。
- 对已提交版本号的 2.0.0 提供一次性首次发布路径；未发布的版本可在 main 手动重跑 CI，已完成版本不会重复发布。

### 变更

- 从 Umi 3 / React 17 / Ant Design 迁移至 React Router 8 Framework Mode、Express 5、React 19、Mantine 9、Vite 8 和 TypeScript 6。
- 运行环境改为 Node 24、npm 11、ESM，提交 npm lockfile。
- 容器部署示例改用 `ghcr.io/yinyanfr/dmhy-modern-ui:2.0.0`，提供完整 Compose 环境变量、健康检查和安全运行配置。
- 恢复旧版“冻鳗花园”品牌、紧凑搜索与白底资源列表，保留蓝色标题、行内标签、移动布局、主题切换及磁力批量操作，不增加 hero 区域。
- 页面 loader 直接调用共享客户端；刷新沿用爬虫的十分钟数据缓存，不强制抓取、不自动轮询。

### 修复

- 修复筛选条件无法清空、零值被当作缺失值、0 字节显示异常和分页状态不一致的问题。
- 保留完整资源 slug，正确处理查询编码、重复字段、非法参数及快照外合法 ID。
- 修复开发模式因 Vite 动态文件触发的反复重启，以及 SSR 上下文身份、生产 React 模式与退出信号的集成问题。
- 修复静态缓存头被覆盖，以及 `/assets/../` 等路径经路由规范化后绕过访客限流的问题。

### 移除

- 移除旧 Umi 工程配置、Fabric/Yorkie 工具链、旧全局类型、mock 服务及重复的 HTML 解析器。

## 2022-05-27 · 旧版发布整理

提交：[42b6dde](https://github.com/yinyanfr/dmhy-modern-ui/commit/42b6dde)

- 接入 `/api/list` 与 `/api/options`，映射分类、联盟、上传者、排序和分页参数。
- 整合搜索状态、列表加载与刷新，调整翻页及品牌入口重置行为。
- 添加非官方项目说明、缓存提示和 Cookie 提示，补充 README 桌面截图。

## 2022-05-26 · 列表、搜索与工程配置

### 列表布局

提交：[479244f](https://github.com/yinyanfr/dmhy-modern-ui/commit/479244f)

- 建立 Umi 前端，添加资源列表、搜索栏、大小/时间排序、页面布局和应用图标。
- 添加本地 mock 列表数据、解析及展示工具。

### 搜索选项

提交：[2d30a40](https://github.com/yinyanfr/dmhy-modern-ui/commit/2d30a40)

- 添加分类、联盟和排序选项及相关 mock 数据。
- 扩充资源字段、分类标签与列表展示。

### 查询与磁力操作

提交：[95e3b4f](https://github.com/yinyanfr/dmhy-modern-ui/commit/95e3b4f)

- 添加搜索条件状态、查询服务、分类/联盟/上传者快捷筛选和分页组件。
- 添加资源多选、批量磁力复制、手动复制弹窗及磁力链接简化选项。
- 添加主题切换与页脚。

### 工程维护

提交：[e5ed384](https://github.com/yinyanfr/dmhy-modern-ui/commit/e5ed384)

- 配置 ESLint、Prettier、Stylelint、TypeScript、Jest 及提交检查工具。
- 整理组件、样式、搜索状态和工程文档。

## 2022-05-25 · 项目初始化

提交：[a29598d](https://github.com/yinyanfr/dmhy-modern-ui/commit/a29598d)

- 初始化仓库，添加 README、MIT License 和 Git 忽略规则。
