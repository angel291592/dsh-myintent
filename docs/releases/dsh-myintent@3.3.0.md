## dsh-myintent 3.3.0 · 自动更新，以及更恳切的支持邀请

**Automatic updates, built in.** dsh-myintent 3.3.0 adds an **Automatic updates** switch in the plugin settings, on by default. While the plugin is enabled, it checks for a newer compatible stable `latest` release about 30 seconds after DSH starts and then every 6 hours, and asks DSH’s plugin manager to install it in the background. Some updates take effect immediately and others finish after a restart. Prereleases, deprecated versions, incompatible versions, and non-bundle targets are skipped; failures retry with backoff from 1 to 30 minutes, and an update already in flight is not started twice. Turning the switch off takes effect without a restart at the next scheduled check: no new check or install starts, and one already running is allowed to finish. Manual updates on the Plugins page still work. The intent records, permissions, session formats, and DSH 0.4.0-rc.1 compatibility stay unchanged.

**A more sincere first-use card.** The one-time card now says “We’d appreciate your support” and “Your support helps the creator keep improving this plugin. Please consider starring it on GitHub—it only takes a moment.” “Star on GitHub” opens the repository in a new tab; “Maybe later”, the close button, Escape, or the backdrop dismisses it and remembers that choice in the browser. Starring remains optional and never affects your intent records.

### Upgrade / install

```bash
dsh plugin --profile <profile> add dsh-myintent@3.3.0
```

Upgrading from 3.2.0 or 3.1.0 keeps saved records and their format. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, automatic-update behavior, and recovery.

**When background updates are unavailable.** Hosts that do not expose the plugin-manager interfaces, and copies not installed through the plugin manager, skip background updates and keep manual updates available. Update checks and downloads go only through DSH’s plugin manager to the registry it is configured to use; no telemetry is sent, and no intent or session data is added. To stop future checks, turn off **Automatic updates** in the plugin settings. To roll back, uninstall 3.3.0 and install 3.2.0. Saved records and session formats are unchanged.

### Verification

Before publication, the candidate passed all five pre-release offline test files, including 16 updater cases covering timing, stable-version filtering, backoff, timeouts, disable and dispose behavior, concurrent instances, and the registered plugin entry. It was installed in an isolated DSH 0.4.0-rc.1 profile with the official plugin command: the settings card defaulted to on, switching off persisted across a reload, switching back on saved successfully, and the new support-card copy appeared. At publication, 3.3.0 is the newest stable release, so a background replacement by a newer stable version had not yet been observed; that end-to-end path is covered by the deterministic plugin-manager tests and will be exercised by the next stable release. Publication results are recorded under Release status in the plugin guide.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.3.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

## dsh-myintent 3.3.0 · 自动更新，以及更恳切的支持邀请

**自动更新，内置完成。** dsh-myintent 3.3.0 在插件设置中新增「自动更新」开关，默认开启。插件启用期间，会在 DSH 启动约 30 秒后检查是否有兼容的稳定 `latest` 新版，之后每 6 小时检查一次，并通过 DSH 的插件管理器在后台安装。有些更新立即生效，有些在重启 DSH 后完成。预发布、已弃用、不兼容或非插件包目标会被跳过；失败会按 1–30 分钟逐步重试，已在进行的更新不会重复启动。关闭开关后不用重启，下一轮不再检查或安装，已经开始的操作会自然结束；仍可在「插件」页手动更新。意图记录、权限、会话格式及对 DSH 0.4.0-rc.1 的兼容保持不变。

**更恳切的首次使用卡片。** 一次性支持卡现在写着「希望得到您的支持」和「您的支持能让创作者持续优化这个插件。欢迎到 GitHub 点个星，只需一小会儿。」点「去 GitHub 点星」会在新标签页打开仓库；点「以后再说」、关闭按钮、按 Escape 或点击背景都可以关掉，并在当前浏览器记住选择。点星完全自愿，也不会影响你的意图记录。

### 升级 / 安装

```bash
dsh plugin --profile <配置名> add dsh-myintent@3.3.0
```

从 3.2.0 或 3.1.0 升级时，已保存的记录及其格式不变。兼容范围、自动更新行为与恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**后台更新不可用时。** 宿主未提供插件管理器接口，或当前副本不是通过插件管理器安装时，会跳过后台更新，仍可在「插件」页手动更新。检查与下载只通过 DSH 的插件管理器访问它配置的更新源；不发送遥测，也不写入意图或会话数据。关闭插件设置里的「自动更新」开关可停止后续检查；如需回退，可卸载 3.3.0 后安装 3.2.0。已保存的记录和会话格式不变。

### 验证

发布前，候选版本通过了全部五套预发布离线测试，其中 16 个自动更新用例覆盖了定时、稳定版筛选、失败退避、超时、关闭与卸载、并发实例以及插件入口注册。候选已在隔离的 DSH 0.4.0-rc.1 配置中用官方插件命令安装：设置卡默认开启，关闭后刷新仍保持，重新开启保存成功，新的支持卡文案正常显示。发布时 3.3.0 是最新稳定版，因此尚未观察到由更高稳定版触发的后台替换安装；该路径由确定性的插件管理器测试覆盖，并会在下一次稳定版发布时实际经过。发布结果记录在插件说明的 Release status 中。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.3.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
