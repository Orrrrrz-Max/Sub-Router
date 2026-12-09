# 两个工作区怎么用（官网 / 桌面客户端）

从 2026-12-09 起，同一个仓库被拆成两条独立分支，各自有自己的目录、
依赖和 dev 端口。**改一边不会影响另一边**，因为它们不是同一份文件。

```
E:/新建文件夹 (2)/2026-12-02-21-13-56/
├── wetoken/             main   原目录，保留全部历史（可以不动它）
├── wetoken-site/        web    ← 官网：首页/控制台/定价/文档/下载
└── wetoken-agent/       agent  ← 桌面客户端：聊天界面 + Electron 外壳
```

三者共享同一段 git 历史，所以任何一边的提交都能被另外两边看到（`git log` 通），
但**工作区文件是物理隔离的**。这就是「不出现改一个崩一片」的保证。

> **改名收尾（2026-12-09）**：三个目录已从 `Sub-Router*` 改名为 `wetoken*`。
> 但主目录 `Sub-Router → wetoken` 这一步**当时没做成**：执行改名的那个会话
> 工作目录就在该目录里，进程持有目录句柄，`rename` 一律返回 `EPERM`。
> 现场留下脚本 `../rename-to-wetoken.bat`，关掉占用会话后双击即可补完
> （它会改名 + 重写两个 `.git` 指针 + 校验）。
> 在那之前，两个子目录**照常能用**：git 靠 `.git` 指针找到元数据，
> 元数据仍在 `Sub-Router/.git` 里，只是父目录名字还没换。

---

## 打开两个对话

在 WorkBuddy 里新开两个会话，分别指定不同目录即可：

| 会话 | 打开这个目录 | 让它做什么 |
|---|---|---|
| 对话 A（官网） | `wetoken-site` | 改首页、控制台、定价、文档、部署上线 |
| 对话 B（客户端） | `wetoken-agent` | 改聊天界面、设置页、Electron 外壳、打桌面包 |

两个会话可以同时开工，互不干扰。

---

## 端口分配（关键，别改乱）

| 用途 | 端口 | 命令 |
|---|---|---|
| 官网 dev | **3001**（strict） | `cd wetoken-site && npm run dev` |
| 客户端 dev | **3002**（strict） | `cd wetoken-agent && npm run dev` |
| 桌面端开发 | 自动 | `cd wetoken-agent && npm run desktop:dev` |
| 后端本地接口 | 3000 | 两边都代理到它 |

`strictPort` 的意义：端口被占就直接报错，而不是偷偷换一个。
以前没有它的时候，两个 dev server 会互相抢 3001，看起来像"页面串了"。

---

## 常用命令

### 官网（wetoken-site）

```bash
npm run dev          # 3001
npm run build        # 出 dist/
npm run deploy       # 构建 + 同步 functions + 推 Cloudflare
npm run i18n:audit   # 翻译完整性检查
```

### 客户端（wetoken-agent）

```bash
npm run dev            # 3002，浏览器里调界面
npm run desktop:dev    # 起 Electron 窗口（带实例隔离）
npm run desktop:build  # 打桌面包，出到 desktop/release/wetoken-agent
npm run build          # 只出 dist/，桌面端打包会自己调它
```

`desktop:build` 需要先有 `dist/index.html`；用 `--skip-site-build` 可以跳过重新构建。

---

## 桌面端实例隔离（这条最容易踩）

`desktop/main.cjs` 原来用 `requestSingleInstanceLock()`，锁绑定在 userData 目录上。
如果两个工作区共用默认 userData，**第二个进程会直接退出**，表现为"打不开"。

现在支持 `WA_INSTANCE` 环境变量：

```bash
WA_INSTANCE=agent npm run desktop:dev
```

它会做两件事：

1. `app.setPath('userData', '<原路径> (agent)')` —— 用户目录分开，配置/日志/会话互不覆盖；
2. 单实例锁因为目录变了，自然也就各锁各的。

`npm run desktop:dev` 已经通过 `desktop/dev.cjs` 自动注入 `WA_INSTANCE=agent`，
正常情况不用手动设。

> 注意：**真正的用户版**（`desktop/release/wetoken-agent/wetoken agent.exe`）
> 不带这个变量，仍然是单实例、用默认 userData —— 这是对的，用户不该开两个。

---

## 什么还是共享的（改之前想一下）

两条分支的工作区隔离了，但下面这些是**仓库级**的，一边改会进 git 历史：

- `package-lock.json` —— 加依赖请只在自己那一侧加，避免两边版本打架
- `HANDOFF.md` —— 建议只往自己那一侧写；要同步结论就手动抄过去
- `src/api.js`、`src/components/agentapp/*`、`src/styles/agentapp.css`
  —— 客户端目前还依赖这几个**官网目录里的**文件（见下一节）

---

## 验证两个 dev server 的正确姿势（踩过坑）

**不要**用「curl 通了 200」当唯一证据。**必须**先看日志：

```bash
# 起服务后先读日志，确认真的 ready
tail -5 /tmp/web-dev.log      # 期望：VITE v5.x ready / Local: http://localhost:3001/
tail -5 /tmp/agent-dev.log    # 期望：VITE v5.x ready / Local: http://localhost:3002/
```

只有日志里出现 `ready`，那个 200 才是本次启动的服务给的。

收尾必须清端口，否则下一次会 `Port already in use`：

```bash
netstat -ano | grep -E ":3001|:3002" | grep LISTENING
# 记下 PID，只杀自己起的
taskkill //PID <pid> //F
```

> 血的教训：用 `timeout 25 npx vite` 起服务时，超时后进程不一定退出，端口仍被占。
> 之后再用后台任务启动会失败，但 `curl` 仍返回 200 —— 那是残留进程在应答，
> 验证结论是假的。第一次验收就踩了这个坑，后来重做才拿到真实结果。

`strictPort` 的作用正是把这个坑暴露出来：端口被占直接报错退出，不会偷偷换端口。

---

## 还没拆干净的地方（下一步可以做的）

现在 agent 目录里其实**仍然包含整个官网**（326 个文件全都在），只是它不去改。
好处是零风险、历史完整；坏处是两边都有官网代码的副本。

如果以后想把客户端彻底独立（只留 agent 相关文件），可以按这个顺序做：

1. 在 `wetoken-agent` 里补上它真正需要的共享文件：
   `src/api.js`、`src/api/generation.js`、`src/components/agentapp/MarkdownLite.jsx`、
   `src/styles/agentapp.css`、`src/i18n/*`（按需）；
2. 把 `src/App.jsx` 精简成只保留 `/codex` 一条路由；
3. 删掉 `themes/`、`pages/` 里官网专用页面、`functions/`（Cloudflare 代理用不到）；
4. 跑 `npx vite build` + `npm run desktop:build` 验证；
5. 确认没问题再删，**先备份一份**。

这一步不是必须的 —— 现在的隔离已经能保证"改一个不会崩另一个"。
彻底拆分只是让仓库更干净，风险反而更高（容易删掉桌面端真正在用的东西）。

---

## 回滚方式

万一某个工作区改坏了：

```bash
cd wetoken-agent
git status                 # 看改了啥
git checkout -- <file>     # 还原单个文件
git log --oneline -10      # 找回之前的提交
```

两个工作区各自独立，**回滚一个不会影响另一个**。
不要用 `git reset --hard` 跨目录操作。