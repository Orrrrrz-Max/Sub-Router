
---

## 7. 设置项 ↔ 功能 对账（2026-12-09 实测）

**结论：引擎真的能读写文件、真能执行命令，但前提是在网页版登录过并取到令牌；当前机器上是未登录状态，所以引擎请求返回 401。**

### 7.1 实测方法（可复现）

用一个假 responses 接口（`C:/Users/15726/AppData/Local/Temp/wa/fake-server.cjs`）顶替后端，让引擎按脚本发起一次 `exec_command`，再检查磁盘是否真的出现文件：

```
CODEX_HOME=<test>/home codex.exe exec --cd <test> -s danger-full-access \
  -c 'approval_policy="never"' \
  -c 'model_providers.wetoken.base_url="http://127.0.0.1:46001/v1"' \
  -c 'model_providers.wetoken.experimental_bearer_token="fake-key"' \
  --skip-git-repo-check "创建文件 hello.txt"
```

- 结果：`succeeded in 185ms`，`hello.txt` 真实落盘，内容 `wetoken-ok` → **工具链通**。
- 换 `-s workspace-write` 往工作区外写：被沙箱拦住（文件未生成）→ **沙箱真的生效**。
- 换 `-s read-only` 读 `C:\Windows\win.ini`：能读 → 只读模式语义正确。

### 7.2 工具名踩坑（重要）

引擎注册的命令工具叫 **`exec_command`**（参数 `cmd` 是字符串，不是 `command` 数组），不是 `shell`。早先日志里反复出现的
`ERROR codex_core::tools::router: error=unsupported call: shell`
就是拿错名字调的，**不是引擎坏了**。批量日志里出现过这条不代表功能缺失。

### 7.3 设置项对账表

| 设置项 | 是否真的生效 | 落点 |
|---|---|---|
| 默认权限 / 完整访问权限 | 生效 | `approvalPolicy` + `sandbox` → `thread/start` 参数，同时写 `config.toml` |
| 审批策略（配置页） | 生效 | 同上，`approval_policy` |
| 沙箱（配置页） | 生效 | `sandbox_mode`，`workspace-write` 由 Windows 沙箱强制 |
| 模型 / 推理强度 | 生效 | `thread/start` + `turn/start` 的 `model` / `effort` |
| 接口地址 / 访问密钥 | 生效 | 写 `config.toml` 的 `base_url` / `experimental_bearer_token`，改完重启引擎 |
| 联网搜索 | 生效 | `config.toml` 顶层 `web_search` |
| 项目外聊天文件夹 | 生效 | `cwd` → `thread/start`，并写 `[projects.<cwd>] trust_level="trusted"` |
| 主题 / 字号 / 代码字号 / 减少动效 / 半透明 | 生效（纯外观） | localStorage + CSS 变量 |
| 回合完成提醒 / 需要确认时提醒 / 提示音 | 生效 | `Notification`，`silent` 跟随提示音开关 |
| 记忆功能两个开关 | 仅 UI 状态 | 引擎无记忆 API；只在 localStorage，不影响行为 |
| 默认文件打开位置 | 仅记录 | 打开动作固定走 `shell.openPath` |
| 集成终端 Shell | 仅记录 | 引擎固定用一种 Shell 执行命令 |
| 电脑操控「控制」五个开关 | 仅 UI 状态 | 不拦截引擎操作；真正边界是沙箱+审批 |
| 插件页 浏览目录/添加/清除应用数据 | 无动作 | 引擎未接 MCP 管理 |
| 外观页 导入/复制主题、强调色、背景/前景色、字体 | 无动作 | 只有主题三选一生效 |
| 迷你界面、语音、通知、配置页的部分行 | 空页/占位 | 与官方截图一致 |

### 7.4 未接线的项怎么处理（本轮已做）

- 常规页「默认文件打开位置」「集成终端 Shell」的副标题改成明确写「仅记录偏好…暂不生效」。
- 电脑操控「控制」分组加分组说明：开关只记录意向，不拦截操作，真正的边界是沙箱与审批。
- 「删除 wetoken 记忆」按钮点后给出实情提示（关闭记忆功能 + 指向应用数据文件夹），不再假装删除了数据。

### 7.5 当前机器上的真实阻断

应用**未登录**（`document.cookie` 为空，`/api/user/self` 返回 401），所以 `apiKey` 为空，引擎请求
`POST /v1/responses` 返回 `401 未提供令牌`。这不是界面 bug：登录网页版后，设置页点「读取」即可。

排查顺序：设置 → 配置 → 点「读取」拿到令牌 → 「测试连接」应返回 200 → 再发一轮让它写文件。
