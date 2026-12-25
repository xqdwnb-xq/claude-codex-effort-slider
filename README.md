# Claude Codex 模型 / 思考强度滑块

这是把 [`ABING1111/dsh-codex-model-effort-selector`](https://github.com/ABING1111/dsh-codex-model-effort-selector) 的界面与手势移植到 **Claude Desktop（Windows，3P 网关模式）** 的本地适配版。Claude 没有 DSH 的插槽 API，所以这里保留原版视觉与交互，再由本地预加载脚本驱动 Claude 自己的模型菜单和 Effort 菜单。

> **[直接下载 v0.1.1 一键安装包（ZIP）](../../releases/download/v0.1.1/claude-codex-model-effort-selector-v0.1.1.zip)**  
> 解压后双击 `install.cmd` 即可。无需先装 Node、npm、Git 或其他运行库。

已在 **Claude Desktop 19.56994.1 / Windows x64** 实机验证。

## 效果

- 输入框下方的模型按钮变成 Codex 风格入口，显示当前模型名和强度。
- 弹层内是五档滑条：`Low / Medium / High / Extra High / Ultra`。
- 拖动时旋钮连续跟手，松手吸附；也支持点轨道、方向键、`Home`、`End`。
- 每一档有独立蓝→紫颜色；Ultra 有流动渐变、星尘粒子、抵达爆开和额度提示。
- 点滑条上方进入模型列表，读取并切换 Claude 当前配置的模型，不在源码里保存任何模型清单。
- 右上角重置回 `High`；`Esc` 逐层返回或关闭；点外面关闭。
- 浅色/深色界面自动跟随，支持减少动态效果。

滑条不是装饰：选择会写入 Claude 官方 Effort 状态，Claude 会根据自己的请求格式发出对应档位。插件不读取、不改写你的模型账号、凭据或网络配置；某个本地网关是否转发 Effort 字段，取决于你自己的网关实现，与本仓库无关。

## 安装

1. 从 [Releases](../../releases/latest) 下载最新 ZIP。
2. 解压后双击 [`install.cmd`](install.cmd)。脚本会自动关闭 Claude、安装，并在完成后重新打开它。

也可以从终端运行：

```powershell
.\install.cmd
```

安装器会自动找到 Claude，备份原始 `app.asar`，在临时目录解包、只给主窗口预加载追加 `src/plugin.js`，再重新封装并写回。普通用户**不需要先安装 Node、npm、Git 或任何运行库**：如果电脑没有 Node，首次运行会自动把便携 Node 下载到 `%LOCALAPPDATA%\ClaudeEffortSlider\runtime`，之后离线也能用。原始备份在：

```text
%LOCALAPPDATA%\ClaudeEffortSlider\backup\
```

安装完成后 Claude 会自动重开。模型按钮会显示闪电标记和强度色，点开即见滑条。

多语言或商店版安装路径特殊时，可指定资源：

```powershell
.\install.cmd --asar "D:\路径\resources\app.asar"
```

## 使用

- 点模型入口：打开滑条。
- 拖或点滑条：改强度；松手后才提交，拖动中不会连续轰炸官方菜单。
- 点顶部模型名：读取 Claude 当前模型菜单并显示模型列表；点左上返回。
- 右上角 ↻：重置到 High。
- `←/→`、`↑/↓`、`Home/End`：键盘改档。
- `Esc` 或点外面：关闭。

## 状态、卸载和更新

```powershell
.\status.cmd
.\uninstall.cmd
```

`uninstall.cmd` 会先关闭 Claude，用安装前备份恢复原始 `app.asar`，再重新打开 Claude；同样不用自己准备环境。

Claude 官方自动更新会替换 `app.asar`，因为这是本地适配而不是 Anthropic 商店里的官方扩展。更新后若闪电入口消失，**重新运行一次 `install.cmd`** 即可；安装器会为新的 Claude 版本建立新备份并重新适配。若 Claude 改掉了模型按钮的 DOM 结构，适配层会隐藏自己，不破坏原界面。

## 隐私设计

- 仓库不包含任何人的账号、API Key、登录凭据、聊天内容或模型清单。
- 模型名称在运行时从 Claude 自己的菜单读取，不硬编码到源码。
- 安装器只备份和修改 `app.asar`，不读取 Claude 的会话或凭据文件。
- 插件不发外部网络请求，只操作 Claude 桌面端当前窗口的 DOM。

## 文件

- `src/plugin.js`：Claude 预加载适配层，零运行时依赖。
- `tools/manage.mjs`：安装、状态、卸载与备份/更新处理。
- `tools/bootstrap-node.cmd`：无 Node 环境时的便携运行环境引导。
- `tools/node_modules/`：随包携带的 `@electron/asar`，用于离线解包/封装。
- `docs/ARCHITECTURE.md`：实现原理与调试要点。
- `docs/NOTICE.md`：原项目署名与 MIT 许可说明。

## 已知边界

- 只对 Claude 桌面端的本地 3P 主窗口做了实机验证；官方云聊天页面不是同一套 DOM，不会注入。
- 不是 Anthropic 官方插件；Claude 更新 DOM 或启用完整性策略后可能需要重新适配。
- 模型列表是运行时从 Claude 自己的菜单读取的；如果 Claude 菜单没有列出某个模型，本插件也不会凭空制造它。
- 界面五档不会凭空创造五个模型端点；实际思考行为取决于 Claude 与你的本地网关如何解释 Effort。

原上游项目及其贡献者版权归原作者；本适配版继续使用 MIT 许可。
