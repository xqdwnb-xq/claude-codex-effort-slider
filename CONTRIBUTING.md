# 参与修改

这个项目故意保持成一个小仓库：核心只有一个零依赖的 `src/plugin.js`，Windows 安装/卸载逻辑在 `tools/manage.mjs`。不需要先学 DSH 或 Claude 的私有协议，也能改颜色、文案、档位或模型列表。

## 开发前先看

1. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：预加载如何工作、为什么不能直接抄 DSH 的注册代码。
2. [`src/plugin.js`](src/plugin.js)：搜索 `CSS`、`FILL`、`INK`、`findNativeButton`、`reopenEffortRow`、`state.models`。
3. [`tools/manage.mjs`](tools/manage.mjs)：安装器只改 `.vite/build/mainView.js` 的末尾，并在 `%LOCALAPPDATA%\ClaudeEffortSlider` 保留可还原备份。

## 最常见的三类改法

### 改视觉

- 每档蓝→紫色值：`FILL` / `INK` 和对应的 `*_DARK` 表。
- 卡片圆角、阴影、背景、宽度：`src/plugin.js` 里的 `CSS` 模板。
- Ultra 粒子数量：搜索 `fireBloom()` 和 `for (let i = 0; i < 18; i++)`。
- 动效降级：保留 `prefers-reduced-motion` 段，避免系统关闭动画时失效。

### 改档位和网关行为

Claude 当前给第三方网关提供 `low / medium / high / xhigh / max`。`src/plugin.js` 的 `LEVEL_TEXT` 和 `state.efforts` 控制界面。插件只提交 Claude 官方 Effort；本地网关是否支持五档、如何折算成自己的协议字段，由使用者自己的网关决定。不要在本仓库里硬编码任何人的模型或上游映射。

### 改模型列表

模型列表不在源码里。点开模型面板时，`openModelPane()` 会调用 `inspectNativeMenu()` 读取 Claude 当前模型菜单的语义节点 `data-model-id` 与显示文字；不要把某个人的模型名称提交进仓库。若 Claude 改版导致菜单读不到，更新 `inspectNativeMenu()` 和 `chooseModel()` 的语义选择器，并用原生模型菜单逐项验证。

## 适配新 Claude 版本

1. 先用 `status.cmd` 看当前 macOS/Windows 的 `app.asar` 路径和版本。
2. 退出 Claude，再运行 `install.cmd`。安装器会从当前原版重新提取，不会嵌套打补丁。
3. 若入口消失：用浏览器开发者工具或临时诊断脚本确认原生模型按钮的 DOM；不要直接硬编码新的 class，也不要提交真实模型名或账号。
4. 原生菜单的选择锚点在 `findNativeButton()`、`inspectNativeMenu()`、`reopenEffortRow()` 和 `chooseModel()`；优先保留 `data-testid`、`data-model-id`、`data-effort-id` 等语义属性，不要依赖 Tailwind 随机类名。
5. 真实点一次每个档位，确认 Claude 自己的模型按钮文字也变化，再关闭重开验证状态能恢复。

## 本地验证清单

```powershell
node --check src/plugin.js
node --check tools/manage.mjs
node tools/manage.mjs status
```

手工验收：

- 入口在 Claude 输入框右下角，显示 ⚡、模型名和强度色。
- 五档都能点/拖，松手后弹层不闪退。
- 最高档有粒子、流动渐变和提示，不误触付费发送。
- 模型列表能切换并最终影响下一条 Claude 请求的 model。
- 在普通会话和旧会话页面都能识别。
- `uninstall.cmd` 恢复的 `app.asar` 哈希与原版一致。

## 提交规范

- 一次 PR 只做一个主题（视觉、适配器、安装器、文档）。
- 不提交 `*.asar`、个人 `%LOCALAPPDATA%` 备份、密钥、令牌、聊天内容或账号信息。
- UI 改动附浅色和深色各一张截图；适配器改动说明测试的 Claude 版本和 Windows/macOS。
- 保留上游 MIT 署名，见 `LICENSE` 与 `docs/NOTICE.md`。

## 问题反馈

Issue 里请写：Claude 桌面端版本、系统版本、是否启用 3P/网关模式、复现步骤、期望结果和实际结果。不要贴 API Key、登录凭据或完整 `app.asar`。
