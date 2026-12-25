# 工作原理

## 为什么不能直接安装 DSH 原包

上游 `dsh-codex-model-effort-selector` 是一个 Cordis/DSH 客户端 bundle：它通过 `ctx.slots`、`ctx.modelDirectories`、`ctx.sessions` 注册 `conversation.input.model`，读取 provider catalog 后调用 `select()` 提交模型和 `reasoningEffort`。Claude Desktop 没有这些 slot/service，因此把 `package.json` 的 `name` 改掉没有意义。

本适配器分成两层：

1. **视觉/手势层**：把上游的几何、蓝→紫色阶、拖拽状态机、键盘语义、Ultra 粒子和模型绘制逻辑移植到零依赖 `src/plugin.js`。
2. **宿主驱动层**：在 Claude 的 renderer preload 里观察原生模型/Effort 菜单，用 `data-model-id`、`data-effort-id` 驱动官方菜单，最后让 Claude 自己发 `output_config.effort`。

## 安装器改了什么

`tools/manage.mjs` 只用 `@electron/asar` 解包 `app.asar` 到 `%LOCALAPPDATA%\ClaudeEffortSlider\build`，在 `.vite/build/mainView.js` 末尾追加 `src/plugin.js`，重新封装并用原子 rename 替换安装包。原始 `app.asar` 和 `.unpacked` 目录会备份到 `%LOCALAPPDATA%\ClaudeEffortSlider\backup`。

不修改 Claude 的网络栈、账号、模型配置、第三方切换工具数据库、任何服务凭据或系统证书。更新 Claude 后重新运行安装器会以新版本为基线重新建立备份。

## 为什么选择 `mainView.js` 而不是 `mainWindow.js`

Claude 桌面端的外壳是 `claude-ui://bundle/main_window/index.html`，真正可交互的 3P 页面在 `app://localhost/epitaxy` 内部。`mainView.js` preload 在该页面加载前运行，能访问共享 DOM，又不需要 inject main-world JS；本机实测模型按钮、官方菜单和 Effort 菜单都来自这个 preload 的文档。

## 提交档位的时序

拖动中只更新本地 knob 的 CSS 变量，不发网络请求。松手后：

```text
pointerup -> 吸附最近档 -> 标记 nativeInternal/busy -> 打开官方隐藏菜单
          -> 触发 effort item -> 等 data-effort-id=目标 -> 点击
          -> 关闭官方菜单 -> 保留滑条展开
```

`nativeInternal/busy` 阻止“官方菜单的合成 pointerdown”被当成自定义弹层的外部点击；`data-cmes-native-busy` 只把官方 portal 设成透明且不可点，不隐藏自定义弹层，因此松手不会闪烁。

## 为什么不在插件里发 HTTP

插件不持有模型 API Key，也不重写 `/v1/messages`。只操作 Claude 自己的菜单，能保留 Claude 的认证、3P 网关、上下文、会话历史和模型路由；真正把 Effort 字段转发给哪个上游、如何映射，是使用者自己的网关责任。

## 失败策略

- Claude 没加载完：`syncFromNative()` 找不到可见按钮时保持 root 隐藏，稍后重试。
- 按钮 DOM 不匹配：旧会话/新会话分别用 `data-testid`、`data-cds`、`aria-haspopup` 和中文/英文 aria-label 查找，不依赖坐标。
- 官方菜单结构变化：提交失败会回滚显示状态并写一条 `aria-live` 诊断，不会伪装成功。
- 更新覆盖：安装器检测 marker 和新版本 `app.asar` 后重新提取；如果没有 marker 也没有备份，会拒绝冒险修改未知包。

## 上游归属

原项目：<https://github.com/ABING1111/dsh-codex-model-effort-selector>，MIT。原版像素规格与事故记录仍在 `docs/NOTICE.md` 指向的上游仓库；本仓库只保留适配所需代码和署名。
