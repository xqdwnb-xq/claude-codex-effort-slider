# Security

请不要在 Issue、截图、日志或 PR 中提交 API Key、登录 token、GitHub token、聊天记录、真实模型清单或 `app.asar` 备份。

适配器只操作本机 Claude Desktop 的 DOM，不读取凭据、不发起外部网络请求；它驱动 Claude 自己的模型菜单，真正的模型请求由 Claude 与已配置的本地网关处理。安装器从本仓库运行，只修改 Claude 的 `app.asar` 的本地 preload 并在 `%LOCALAPPDATA%\ClaudeEffortSlider` 保存可卸载备份。

如果发现安全问题，请先私下联系仓库维护者，不要在公开 Issue 贴可利用细节或凭据。
