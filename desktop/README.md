# wetoken agent（桌面版）

这是同一套 React 前端的外壳：Electron 主进程在本地起一个 HTTP 服务托管 `dist/`，把 `/api` 与 `/v1` 反向代理到线上站点，窗口打开 `/codex`。

之所以不直接 `loadURL('https://wetoken.lol/agent')`：

- 前端的 axios `baseURL` 是空字符串，请求都走相对路径，需要一个能应答的同源服务；
- 站点用 SPA 路由，`/agent`、`/codex`、`/dashboard`、`/pricing` 都要能直接打开；
- 登录态是 cookie，放在自己的 origin 上才能跨重启保存。

## Codex 引擎

`/codex` 不是聊天框，是把**原版 Codex CLI** 内置进应用后驱动出来的界面：

- 打包时把 `node_modules/@openai/codex-win32-x64/vendor/.../{bin/codex.exe,codex-path/rg.exe,codex-resources/*}` 复制到 `resources/codex/`；
- 主进程用 `codex app-server` 起进程，走它自己的 JSON-RPC（`thread/start`、`turn/start`、`item/*`、审批请求），渲染层只做时间线渲染；
- `CODEX_HOME` 固定在 `%APPDATA%\wetoken agent\codex`，与用户自己的 `~\.codex` 完全隔离；
- 每次保存设置都会重写那份 `config.toml`：`wire_api` 只能是 `"responses"`（0.17x 起不再支持 `"chat"`），并且必须带 `requires_openai_auth = false`，否则 Codex 会要求 ChatGPT 登录；
- 模型接口默认指向本地转发 `${origin}/v1`，因此密钥、站点域名头、系统代理都由已有的 `server.cjs` 统一处理。

**Windows 沙箱**：`workspace-write` 由 Codex 自己的 Windows 沙箱执行，需要先初始化一次（低权限令牌 + ACL）。没初始化时 Codex 会把工作区当成只读，`apply_patch` 一律被拒，模型还会回一句「当前工作区是只读的」——看着像我们的 bug。生成的 `config.toml` 因此固定写入 `[windows] sandbox = "unelevated"`（Codex 也会往同一份文件里持久化这段，谁整份重写谁就得带上它）。应用启动后会 `windowsSandbox/readiness` 探一次，必要时发 `setupStart{unelevated}` 并等 `windowsSandbox/setupCompleted` 的真实结果再复探；确实不可用时才把 `workspace-write` 降级成 `danger-full-access` 并发一条提示（命令不再逐条确认，想更保守就在设置里把审批策略改成「每一处都询问」）。

引擎路径的兜底顺序：`WA_CODEX_EXE` → 包内 `resources/codex` → 仓库 `node_modules`（开发）→ 用户自己装的 Codex（`%LOCALAPPDATA%\OpenAI\Codex\bin\*`）。

## 跑起来

```bash
npm run desktop:dev          # 开发模式，直接起窗口（读仓库里的 dist）
npm run desktop:build        # 打包成可双击的目录版
npm run desktop:build -- --shortcut   # 顺便在桌面建快捷方式
```

产物：`desktop/release/wetoken-agent/wetoken agent.exe`（约 650 MB，Electron 运行时 + 内置 Codex）。
`--skip-site-build` 可跳过 vite build，只重新组装外壳。

## 调试引擎

| 变量 | 作用 |
| --- | --- |
| `WA_CODEX_BASE_URL` | 覆盖模型接口（例如指向自建/测试上游） |
| `WA_CODEX_KEY` | 覆盖 API Key |
| `WA_CODEX_MODEL` / `WA_CODEX_WORKSPACE` | 覆盖模型与默认工作区 |
| `WA_CODEX_EXE` | 指定一个 codex.exe（调试别的版本） |
| `WA_CODEX_LOG=info` | 打开 Codex 自己的 Rust 日志 |
| `WA_VERBOSE=1` | 主进程打印 spawn 参数与每个非 delta 事件 |

引擎日志：`%APPDATA%\wetoken agent\codex.log`；会话落盘在 `%APPDATA%\wetoken agent\codex\sessions`。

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

