# 桌面客户端安装包

把构建产物放到这个目录，文件名必须和 `src/constants/agentBuild.js` 里的
`AGENT_BUILD.file` 一致（默认 `wetoken-agent-windows-x64.exe`）。

放好之后清理浏览器缓存即可直接下载，不需要改代码、不需要重新构建。

## 打包

```bash
# 在 wetoken-agent 目录
WA_OUT_DIR=<输出目录> node desktop/build.cjs --skip-site-build
# 然后把 "wetoken agent.exe" 复制过来并改名
cp "<输出目录>/wetoken agent.exe" wetoken-site/public/downloads/wetoken-agent-windows-x64.exe
```

## 同步版本号

放新包时把 `src/constants/agentBuild.js` 里的 `version` 和 `sizeMb` 改掉，
页面上显示的版本与体积才会准确。

## 注意

- 单个 exe 约 180MB。放在 `public/` 下会跟着站点一起部署，
  确认你的部署方式允许这个体积（部分 CDN 对单文件有上限）。
- 如果将来改用对象存储，把 `AGENT_BUILD.mirrorUrl` 填上直链即可，
  页面会优先用那个地址，`public/downloads/` 就不必再放包。
