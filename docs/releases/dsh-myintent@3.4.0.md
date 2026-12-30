## dsh-myintent 3.4.0 · 可选纠偏提醒，默认关闭

**Optional correction alerts, off by default.** dsh-myintent 3.4.0 adds a **Try correction alerts** setting with a separate **Try change and failure alerts** switch, off by default. Turn it on for a session and reload the plugin to give it a try; turn it off and reload to return to the previous behavior. When enabled, the plugin watches for two signals: you change your request in conversation (for example, saying not to use one approach and to use another), or a tool step reports a failure. It may then show one short reminder in the conversation asking the assistant to check whether the saved requirements still match or whether the current state is complete before continuing. It does not block actions, undo changes, edit requirements, run tests, or start automatic intent drafting right away. A reminder is only a hint that something might have been missed; some cases may be missed or the reminder may be unnecessary. Correction effectiveness has not been measured in a controlled study. Classic mode remains the default and its behavior is unchanged.

**What stays the same.** Intent records, permissions, approvals, feedback, checks, saved record formats, automatic updates, tool behavior, and compatibility with DeepSeek Harness `0.4.0-rc.1` are unchanged. The setting applies to new turns after the plugin reload; the settings card explains that a reload is required after saving. Turning the feature off stops new correction alerts; reminders already shown stay in the conversation history.

### Upgrade / install

```bash
dsh plugin --profile <profile> add dsh-myintent@3.4.0
```

Upgrading from 3.3.0, 3.2.0, or 3.1.0 keeps saved records and their format. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, settings behavior, and recovery.

**Turning it off or rolling back.** Turn off **Try change and failure alerts** in the plugin settings and reload the plugin. To return to the previous release, uninstall 3.4.0 and install 3.3.0. Saved records and session formats are unchanged.

### Verification

Before publication, the implementation passed 12 syntax checks, all eight Node test files (**156/156**), the offline documentation and front-matter checks, and `git diff --check`. A separate acceptance suite frozen before the final fixes passed **32/32** across five files, covering memory and classifier cases, authority and version rules, tool and evidence pairing, pilot replay and host behavior, and a real temporary workspace. A packaged DeepSeek Harness `0.4.0-rc.1` host with a local scripted model endpoint loaded the pilot, injected its system-prompt guidance, delivered the reminder in the outgoing model request, allowed the tool call to complete unblocked, and left classic mode unchanged. Remaining release verification and publication facts are recorded below once measured.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.4.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

## dsh-myintent 3.4.0 · 可选纠偏提醒，默认关闭

**可选纠偏提醒，默认关闭。** dsh-myintent 3.4.0 在插件设置中新增「试用纠偏提醒」，其中单独的「试用改口与失败提醒」开关默认关闭。在会话中打开该开关并重新加载插件后即可试用；关闭并重新加载即可恢复之前的行为。开启后，插件会留意两种信号：你在对话中改变要求（例如改口说不用某种做法、改用另一种），或某个工具步骤报告失败。这时它可能会在对话里显示一条简短提醒，请助手检查已保存的要求是否仍然对得上，或当前状态是否已经完整。它不会拦截操作、撤销更改、改写要求、运行测试，也不会立刻开始自动起草意图。提醒只提示「可能漏了」，有些情况可能识别不到，或者这条提醒其实没必要；纠偏效果尚未经过对照研究测量。经典模式仍是默认模式，行为不变。

**保持不变的部分。** 意图记录、权限、审批、反馈、核对、保存记录格式、自动更新、工具行为，以及对 DeepSeek Harness `0.4.0-rc.1` 的兼容性都不变。该设置在插件重新加载后对新回合生效；设置卡会说明保存后需要重新加载。关闭功能后不再出现新的纠偏提醒；此前已经发出的提醒会留在对话记录里。

### 升级 / 安装

```bash
dsh plugin --profile <配置名> add dsh-myintent@3.4.0
```

从 3.3.0、3.2.0 或 3.1.0 升级时，已保存的记录及其格式不变。兼容范围、设置行为与恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**关闭或回退。** 在插件设置里关闭「试用改口与失败提醒」并重新加载插件。若要回到上一个版本，卸载 3.4.0 后安装 3.3.0。已保存的记录和会话格式不变。

### 验证

发布前，实现通过了 12 项语法检查、全部八套 Node 测试（**156/156**）、离线文档与前置元信息检查，以及 `git diff --check`。一份在最终修复前冻结的独立验收套件通过了 **32/32**，覆盖五份文件：内存与分类器场景、权限与版本规则、工具与证据配对、试运行回放与宿主行为，以及真实临时工作区。打包后的 DeepSeek Harness `0.4.0-rc.1` 宿主配合本地脚本化模型端点加载了试运行模式，注入了系统提示指导，在发往模型的请求中送出了提醒，允许工具调用无阻塞完成，并确认经典模式保持不变。其余发布验证与发布事实将在实际测得后记录在下方。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.4.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
