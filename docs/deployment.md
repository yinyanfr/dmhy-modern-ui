# 部署与运维

## 环境

Node 24.x、npm 11.x，ESM 常驻服务；生产不需要 Vite。`server.ts` 使用 Node 24 原生 TypeScript 类型擦除，不需要 tsx 或构建宿主源码。

| 变量         | 默认      | 含义                                        |
| ------------ | --------- | ------------------------------------------- |
| HOST         | 127.0.0.1 | Node 监听地址；容器设为 0.0.0.0             |
| PORT         | 3000      | 端口；0 可用于本地随机端口 smoke            |
| TRUST_PROXY  | 空        | 逗号分隔的真实反代 IP/CIDR；空为不信任      |
| CORS_ORIGINS | 空        | 允许的浏览器来源完整 origin；空为不开放跨域 |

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

## 保护边界

- 访客固定窗口 **60 次/分钟**，API、document、框架 data 和未知页面请求在同一个入口计数，一次正常导航只有一个业务请求；实际由静态文件/Vite 中间件处理的资源及健康检查不计数。静态资源未命中后若进入页面路由，仍须限流，不按 URL 前缀豁免。默认 store 最多 10,000 个键，满时不淘汰活跃键以重置额度，而返回 503。
- IPv4-mapped 地址规范化，IPv6 按 /56 汇总，减少隐私地址绕过；这些是本项目策略，不是用户身份标识。大型共享出口可能需要以后调整策略，当前不提供任意提高抓取速率的配置。
- URL 长度最多 8192 字符，HTTP header 最多 16 KiB。Node headersTimeout 15s，requestTimeout 和 socket 空闲超时 45s，SSR 渲染上限 35s，建议反代响应超时至少 50s。
- 库默认上游并发 1、间隔至少 2s、队列 20、同键等待者 100、请求网络超时 15s、总期限 30s、最大上游响应 5 MiB。客户端缓存 500 条/估算 32 MiB，新鲜期 10 分钟，符合条件的故障返回抓取后不足一小时的陈旧结果，失败退避最高 5 分钟。宿主不重试、也不叠加另一套结果缓存。
- 取消请求传递给库；库管理共享请求取消语义。公开错误不包含库异常原文或上游页面。过载/冷却响应含 Retry-After，UI 不自动重试。
- JSON 日志包含请求 ID、受控路由标签、状态、耗时和客户端缓存/上游状态，不记录完整 URL/查询/IP/磁力/HTML。不要直接开启反代完整查询 access log；自行做保留期限与访问控制。

这些限制是基础防护，不是公网抗 DDoS 保证。大流量时在边缘限流/防护，不能通过提高上游抓取速率解决。没有登录、下载器、数据库或订阅任务。

## 容器与升级

```sh
docker compose up --build -d
docker compose logs -f --tail=100
docker compose ps
```

运行镜像仅安装生产依赖、复制构建产物和宿主；非 root 运行、只读文件系统、drop capabilities。Node 镜像维护在 24 分支，基础镜像安全更新需重新构建；npm 依赖通过 lockfile 固定。

`GET /healthz` 不抓上游：200 只能说明进程可响应，不保证上游可用。Compose 健康失败不会自动重启进程，需监控告警；restart 策略只处理进程退出。

SIGTERM/SIGINT 停止接收新请求并排空，关闭客户端及 Vite；**十秒**截止后强制退出。Compose stop_grace_period 为十五秒。升级会清空内存缓存并中断超过退出期限的请求。

**仅部署一个副本**。多个进程的缓存、访客额度、上游调度不共享；多副本前需设计统一抓取与分布式限流，不要简单扩大 replicas。首次冷启动可能因抓取排队暂时失败，应提示用户稍后手动重试。

## 验收

运行 `npm run test:container`：构建镜像；在容器内注入禁止网络的客户端，对 SSR、API、错误、健康检查做离线检查；同时验证镜像实际启动入口，并停止/清理本次测试容器。本脚本不会发布镜像或请求真实上游。

真实上游检查单独使用 `npm run check:upstream`（先 build）：实际入口通过 API 抓取默认列表，再由 SSR 读取同一缓存，验证只有一轮真实查询；网络检查失败不能用 fixture 宣称上游可用。公开 DNS、TLS、多层代理等必须在实际部署环境再验证。
