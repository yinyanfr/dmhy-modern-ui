# 部署与运维

## 环境

Node 24.x、npm 11.x，ESM 常驻服务；生产不需要 Vite。`server.ts` 使用 Node 24 原生 TypeScript 类型擦除，不需要 tsx 或构建宿主源码。

| 变量         | 默认      | 含义                                          |
| ------------ | --------- | --------------------------------------------- |
| NODE_ENV     | 按入口    | 容器固定 production；开发入口默认 development |
| HOST         | 127.0.0.1 | Node 监听地址；容器设为 0.0.0.0               |
| PORT         | 3000      | 端口；0 可用于本地随机端口 smoke              |
| TRUST_PROXY  | 空        | 逗号分隔的真实反代 IP/CIDR；空为不信任        |
| CORS_ORIGINS | 空        | 允许的浏览器来源完整 origin；空为不开放跨域   |

环境变量需由 shell/Compose 注入，或使用 `node --env-file=.env server.ts`。不要提交 `.env`。`NODE_ENV=production` 由容器设置；本机入口按是否 `--dev` 设置默认值。

`TRUST_PROXY` 不是开关，不允许配置 `true` 或随意跳数。例如反代从 `172.18.0.1` 连接才考虑 `172.18.0.1/32`；必须根据实际网络检查。若未配置，反代后的访客会共用反代 IP 的限流额度。

跨域访问只控制浏览器；并不替代限流、鉴权或阻止 curl。API 为公开只读，无凭据跨域，配置不支持 `*` 通配。

## HTTPS 反代

Compose 将端口绑定在宿主回环地址。示例 Nginx 核心配置（证书、域名请自行配置）：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    # 单层公网反代覆盖客户端传入头，不拼接不可信来源。
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 50s;
    proxy_send_timeout 50s;
}
```

HTTPS 重定向、证书及 HSTS 由反代配置；宿主不主动设置 HSTS。动态页面/data/API 显式 `no-store`，不要在代理或 CDN 添加动态整页缓存。hash 资源 `/assets/*` 缓存一年且 immutable，其余静态文件一小时。

生产 CSP 使用响应级脚本 nonce，禁用对象嵌入和外部脚本；Mantine 样式需要 `style-src 'unsafe-inline'`。开发模式为了 Vite HMR 不启用 CSP。剪贴板依赖 HTTPS 或 localhost；复制失败时支持手动查看/选取磁力链接。

PWA 安装同样要求 HTTPS（本机 localhost / 127.0.0.1 可用于开发测试）；普通局域网 HTTP 不满足条件。浏览器通过 `/site.webmanifest` 和本地图标提供安装/添加到主屏幕，安装后从 `/` 以 standalone 模式启动。iOS 可使用分享菜单添加到主屏幕。安装菜单、安装提示及最终窗口行为取决于平台；不注册 Service Worker，不提供离线页面、离线结果或后台同步。不要为“PWA 化”添加动态页面/API 的 CDN 缓存。

## 保护边界

- 访客固定窗口 **60 次/分钟**，API、document、框架 data 和未知页面请求在同一个入口计数，一次正常导航只有一个业务请求；实际由静态文件/Vite 中间件处理的资源及健康检查不计数。静态资源未命中后若进入页面路由，仍须限流，不按 URL 前缀豁免。默认 store 最多 10,000 个键，满时不淘汰活跃键以重置额度，而返回 503。
- IPv4-mapped 地址规范化，IPv6 按 /56 汇总，减少隐私地址绕过；这些是本项目策略，不是用户身份标识。大型共享出口可能需要以后调整策略，当前不提供任意提高抓取速率的配置。
- URL 长度最多 8192 字符，HTTP header 最多 16 KiB。Node headersTimeout 15s，requestTimeout 和 socket 空闲超时 45s，SSR 渲染上限 35s，建议反代响应超时至少 50s。
- 库默认上游并发 1、间隔至少 2s、队列 20、同键等待者 100、请求网络超时 15s、总期限 30s、最大上游响应 5 MiB。客户端缓存 500 条/估算 32 MiB，新鲜期 10 分钟，符合条件的故障返回抓取后不足一小时的陈旧结果，失败退避最高 5 分钟。宿主不重试、也不叠加另一套结果缓存。
- 取消请求传递给库；库管理共享请求取消语义。公开错误不包含库异常原文或上游页面。过载/冷却响应含 Retry-After，UI 不自动重试。
- JSON 日志包含请求 ID、受控路由标签、状态、耗时和客户端缓存/上游状态，不记录完整 URL/查询/IP/磁力/HTML。不要直接开启反代完整查询 access log；自行做保留期限与访问控制。

这些限制是基础防护，不是公网抗 DDoS 保证。大流量时在边缘限流/防护，不能通过提高上游抓取速率解决。没有登录、下载器、数据库或订阅任务。

## 容器与升级

以下示例使用精确版本 **`ghcr.io/yinyanfr/dmhy-modern-ui:2.1.0`**，执行前须确认对应 GitHub Release 已创建且镜像允许公开拉取。发布流程会先验证镜像包含 `linux/amd64`、`linux/arm64` 再创建 Release；Docker 自动选择宿主架构，不需要设置 `platform`，也无需在服务器安装 Node/npm 或克隆源码。镜像可见性与 GitHub 仓库可见性独立；若包尚为 Private，需由维护者在 GitHub Packages 设置为 Public，或先用具有 `read:packages` 权限的凭据登录 GHCR。

### Docker Compose（推荐）

创建 `compose.yaml`，完整内容如下（与仓库根目录示例一致）：

```yaml
services:
  web:
    image: ghcr.io/yinyanfr/dmhy-modern-ui:2.1.0
    ports:
      - '127.0.0.1:3000:3000'
    environment:
      NODE_ENV: production
      HOST: 0.0.0.0
      PORT: '3000'
      # Empty defaults are safe; set only actual reverse proxy IPs/CIDRs.
      TRUST_PROXY: '${TRUST_PROXY:-}'
      CORS_ORIGINS: '${CORS_ORIGINS:-}'
    init: true
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    mem_limit: 512m
    pids_limit: 100
    stop_grace_period: 15s
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "fetch('http://127.0.0.1:3000/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
      interval: 30s
      timeout: 5s
      start_period: 10s
      retries: 3
```

同目录可以添加 `.env`（也可以直接修改 YAML 的环境变量值）：

```dotenv
# 安全默认值：不信任代理头、不开放跨域。
TRUST_PROXY=
CORS_ORIGINS=
# 仅当真实反代确实从该地址连接时才填写，例如：
# TRUST_PROXY=172.18.0.1/32
# CORS_ORIGINS=https://your-frontend.example
```

不要直接照抄代理 IP；应根据实际网络确认。Compose 会读取同目录 `.env` 进行变量替换，容器内 Node 不会自动加载该文件。容器的 HOST/PORT 固定为 `0.0.0.0:3000`，与端口映射和健康检查一致；宿主若需换端口，只修改 ports 左侧，如 `127.0.0.1:8080:3000`，再同步反代上游端口。

```sh
docker compose pull
docker compose up -d
docker compose logs -f --tail=100
docker compose ps
```

### Docker 命令行

不使用 Compose 时，等价运行示例：

```sh
docker pull ghcr.io/yinyanfr/dmhy-modern-ui:2.1.0
docker run -d \
  --name dmhy-modern-ui \
  --init \
  --read-only \
  --tmpfs /tmp \
  --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --memory 512m \
  --pids-limit 100 \
  --stop-timeout 15 \
  --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -e NODE_ENV=production \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  -e TRUST_PROXY= \
  -e CORS_ORIGINS= \
  ghcr.io/yinyanfr/dmhy-modern-ui:2.1.0
```

### 运维与升级

运行镜像仅安装生产依赖、复制构建产物和宿主；非 root 运行、只读文件系统、drop capabilities。Node 镜像维护在 24 分支，基础镜像安全更新需重新构建；npm 依赖通过 lockfile 固定。

升级时将 Compose 的镜像版本改为新版本，再执行 `docker compose pull && docker compose up -d`。没有浮动 `latest` 部署依赖；需要进一步固定供应链产物时，可使用 GitHub Release 中记录的多架构索引 digest。回滚时改回旧版本并重新创建容器。此处仅运行单个副本，不扩容 replicas。

`GET /healthz` 不抓上游：200 只能说明进程可响应，不保证上游可用。Compose 健康失败不会自动重启进程，需监控告警；restart 策略只处理进程退出。

SIGTERM/SIGINT 停止接收新请求并排空，关闭客户端及 Vite；**十秒**截止后强制退出。Compose stop_grace_period 为十五秒。升级会清空内存缓存并中断超过退出期限的请求。

**仅部署一个副本**。多个进程的缓存、访客额度、上游调度不共享；多副本前需设计统一抓取与分布式限流，不要简单扩大 replicas。首次冷启动可能因抓取排队暂时失败，应提示用户稍后手动重试。

## 自动发布（维护者）

- main 上的 push 先运行完整 CI；成功后进入 `.github/workflows/release.yml`。PR、其他分支和 tag push 不发布。
- 对比 push 前后 `package.json` 的版本；版本变化且对应 GitHub Release 不存在时才构建、发布。一次 push 内有多次改版时，以 push 的最终版本为准。
- **首次 2.0.0 特例**：即使 push 前已是 2.0.0，只要 `v2.0.0` Release 尚不存在，仍触发发布。成功后不会在普通同版本 push 上重复发布。
- 版本必须是稳定 `x.y.z`，CHANGELOG 必须有唯一且非空的 `## [x.y.z]` 章节。升级版本时同步修改 `package.json`、`package-lock.json` 和 CHANGELOG；发布说明保留该版本全部三级标题和详细条目，自动附加镜像地址、双架构信息、部署文档链接和索引 digest。
- 使用 GitHub 提供的 `GITHUB_TOKEN`，无需额外 PAT：镜像 job 使用 `packages: write`，Release job 使用 `contents: write`。需允许仓库运行 Actions，且组织策略允许向 GHCR 发布包；同名已有包也需授予本仓库 Actions 写入权限。
- QEMU + Buildx 构建 `linux/amd64,linux/arm64` 并推送版本标签；校验远程索引同时含两个架构后，才创建指向本次提交的 `v版本号` tag 和 GitHub Release。不会发布 npm 包，也不会推送浮动 latest 标签。
- 发布串行执行，避免首次发布和重试并发覆盖。构建、推送或索引校验失败时不创建 Release；镜像仓库不是事务系统，失败时可能已有镜像层或版本标签。
- 失败重试可在 main 手动运行 **CI**（workflow_dispatch），仍先运行全部验证；允许补发尚未完成的当前版本，已存在的正式 Release 不会重建或覆盖。若同名 tag 已指向其他提交或有同名 draft Release，则显式失败，应先人工检查，不自动移动 tag 或删除发布。
- 首次发布后检查 GitHub Packages 可见性；上述部署示例假设 Public，可匿名拉取。发布成功不代表公开 DNS/TLS/反代或真实上游已经验收。

## 验收

运行 `npm run test:container`：构建镜像；在容器内注入禁止网络的客户端，对 SSR、API、错误、健康检查做离线检查；同时验证镜像实际启动入口，并停止/清理本次测试容器。本脚本不会发布镜像或请求真实上游。

真实上游检查单独使用 `npm run check:upstream`（先 build）：实际入口通过 API 抓取默认列表，再由 SSR 读取同一缓存，验证只有一轮真实查询；网络检查失败不能用 fixture 宣称上游可用。公开 DNS、TLS、多层代理等必须在实际部署环境再验证。
