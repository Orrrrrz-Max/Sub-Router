# wetoken agent（桌面版）

这是同一套 React 前端的外壳：Electron 主进程在本地起一个 HTTP 服务托管 `dist/`，把 `/api` 与 `/v1` 反向代理到线上站点，窗口直接打开 `/agent`。

之所以不直接 `loadURL('https://wetoken.lol/agent')`：

- 前端的 axios `baseURL` 是空字符串，请求都走相对路径，需要一个能应答的同源服务；
- 站点用 SPA 路由，`/agent`、`/dashboard`、`/pricing` 都要能直接打开；
- 登录态是 cookie，放在自己的 origin 上才能跨重启保存。

## 跑起来

```bash
npm run desktop:dev          # 开发模式，直接起窗口（读仓库里的 dist）
npm run desktop:build        # 打包成可双击的目录版
npm run desktop:build -- --shortcut   # 顺便在桌面建快捷方式
```

产物：`desktop/release/wetoken-agent/wetoken agent.exe`（约 275 MB，含 Electron 运行时）。
`--skip-site-build` 可跳过 vite build，只重新组装外壳。

## 换后端

默认代理到 `https://ai.orbitlink.me`（和网页版 `functions/` 走同一个入口）。改 `WA_UPSTREAM` 即可指向自建实例：

```bash
WA_UPSTREAM=https://api.example.com "wetoken agent.exe"
```

上游会按路径补不同的站点域名头：`/api/dist/*` 用 `wetoken.lol`，其余（登录、用户、令牌、`/v1`）用 `www.wetoken.lol`。给错头值后端会回 403「该接口不能通过当前站点域名访问」，登录就永远失败——这是曾经踩过的坑。

## 网络

主进程用 Node socket 访问上游，而系统的代理设置只对 Chromium 生效，所以启动时会问一次
`session.resolveProxy()`，把结果（系统代理 / PAC）交给内置的 CONNECT 隧道；如果返回 DIRECT
但进程带着 `http(s)_proxy` 环境变量，则用环境变量。本地 `127.0.0.1` 上游永远直连。

## 自检（打包后也能用）

| 变量 | 作用 |
| --- | --- |
| `WA_SELFTEST=<png 路径>` | 窗口加载完后截图存到该路径，并打印 DOM 概况 |
| `WA_SELFTEST_SEED=<json>` | 截图前先写入 localStorage，例如 `{"dist_user_id":"1"}` |
| `WA_SELFTEST_SCRIPT=<js 路径>` | 在窗口内执行这段脚本（可 async），返回值会打印 |
| `WA_SELFTEST_EXIT=1` | 自检完退出进程 |
| `WA_VERBOSE=1` | 打印导航事件、代理决策与渲染告警 |

## 数据与快捷键

- 会话、主题、登录态都在 `%APPDATA%\wetoken agent`；删掉这个目录等于恢复出厂。
- `F12` / `Ctrl+Shift+I` 开发者工具，`F5` / `Ctrl+R` 刷新，`Ctrl+Shift+R` 忽略缓存刷新。
- 站外链接（文档、支付、邮箱）一律交给系统浏览器打开，窗口内只允许本地 origin。

## 如果双击后窗口一闪就没了

这是显卡驱动/远程桌面下 Chromium 的 GPU 进程崩了（日志里是 `GPU process isn't usable`）。给快捷方式的目标加两个参数即可改用软件渲染：

```
"…\wetoken agent.exe" --disable-gpu --in-process-gpu
```

