## dsh-myintent 3.2.0 · 适配新版 DSH，并加上一次性的感谢卡

**Ready for DeepSeek Harness 0.4.0-rc.1.** dsh-myintent 3.2.0 runs on DeepSeek Harness `0.4.0-rc.1` as well as the previous `0.3.0-rc.5` line. The intent pane, input strip, commands, tool, and conditional first-draft reminder keep working. Saved records, requirements, direction topics, receipts, checks, permissions, and session formats are unchanged.

**A one-time thank-you card.** On the first page load after installing, a small card asks whether you would like to star the project on GitHub. “Star on GitHub” opens the repository in a new tab; “Got it”, the close button, or Escape dismisses it. Dismissal is remembered in that browser, so the card is not shown again there. Starring is optional; the card sends no message and leaves intent records untouched. While it is open, it covers the page and pauses clicks behind it.

**Updates stay in your hands.** DSH's plugin manager can check for newer published versions and offers a manual update. It does not install plugin updates automatically in the background.

**Upgrade and compatibility.** Install or upgrade in a recoverable DeepSeek Harness profile:

```bash
dsh plugin --profile <profile> add dsh-myintent@3.2.0
```

From 3.1.0, saved records and their format are unchanged. From 3.0.0 or earlier, previously saved records remain readable; no batch migration is needed. After using direction highlights or feedback in a conversation, do not downgrade and continue that same conversation; older versions may miss later records. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for recovery details.

**Verification.** The 14-file candidate passed 109 offline tests, syntax and documentation checks, and an isolated official DSH `0.4.0-rc.1` CLI install/remove cycle. A rendered Chinese desktop browser check confirmed the first-use card, GitHub link attributes, keyboard focus trap, Escape/“Got it”/backdrop dismissal, reload persistence, and opening the intent panel afterward. Screen-reader audio and real mobile devices were not tested.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.2.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

**适配 DeepSeek Harness 0.4.0-rc.1。** dsh-myintent 3.2.0 可在 DeepSeek Harness `0.4.0-rc.1` 与原 `0.3.0-rc.5` 系列上运行。意图面板、输入区文字条、命令、工具与条件首稿提醒继续工作。已保存的记录、要求、方向主题、回执、核对结果、权限边界与会话格式都不变。

**首次使用的一张感谢卡。** 安装后第一次加载页面时，会显示一张小卡片，问你要不要到 GitHub 给项目点个 Star。点「去 GitHub 点 Star」会在新标签页打开仓库；点「知道了」、关闭按钮或按 Escape 都可以关掉。关掉后会记在当前浏览器里，之后不再显示。点不点 Star 由你决定；卡片不发送消息，也不改动意图记录。打开期间它会盖在页面上，关掉后才能点击后面的内容。

**更新由你决定。** DSH 的插件管理可以检查已发布的新版本，由你手动更新；不会在后台自动安装插件更新。

**升级与兼容。** 请在可恢复的 DeepSeek Harness 配置中安装或升级：

```bash
dsh plugin --profile <配置名> add dsh-myintent@3.2.0
```

从 3.1.0 升级时，已保存的记录及其格式都不变。从 3.0.0 或更早版本升级时，已有记录仍可读取，不需要批量迁移；旧版可能看不到后续记录，在一段对话里使用过方向提醒或反馈后，请不要降级后继续同一对话。恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**验证。** 这份 14 文件的候选包通过了 109 项离线测试、语法与文档检查，并在隔离的官方 DSH `0.4.0-rc.1` 命令行环境中完成安装和移除。中文桌面真实浏览器检查确认了首次感谢卡、GitHub 链接属性、键盘焦点圈定、Escape／「知道了」／点背景关闭、刷新后不再显示，以及关闭后正常打开意图面板。未测试读屏播报与真实手机。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.2.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
