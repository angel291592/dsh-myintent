## dsh-myintent 3.0.0 · AI 干活，你掌舵

### English

**Direction, separate from your requirements.** dsh-myintent 3.0.0 helps you stay oriented during long work. When the AI records a key choice, a consequential action, or a missing verification, the pane brings that consequence forward instead of showing a step-by-step log. You can compare the current approach with an alternative, ask the AI to verify the result, send feedback about the approach, or explicitly add a requirement.

**A reply is not completion.** Feedback shows whether it was queued or delivered, whether the AI answered, and that the result still needs checking. A queued message does not mean work has stopped, and an acknowledgment is not proof that anything ran. Records may be incomplete: the plugin does not automatically observe every action, block or undo operations, or replace required approvals. Verify important facts and results at the source.

**Your requirements remain yours.** An approach and a requirement are recorded separately. Feedback changes the approach without rewriting your requirements. AI can propose, report and respond, but cannot confirm its own suggestion. When requirements or feedback change, affected checks return to unverified instead of staying green. Unknown impact pauses the overall check summary while preserving unrelated evidence.

**Upgrade and rollback.** Install `dsh-myintent@3.0.0` in a recoverable DeepSeek Harness profile. If `dsh-intent-router` is installed, remove it first; no batch migration or per-conversation switch is required. Existing v1 records remain readable. The first accepted direction report switches later records in that conversation to the v2 format. Older plugins may ignore those later records, so after using direction features, keep the conversation with a compatible version instead of downgrading it. Uninstalling the plugin is not the same as rolling back a conversation.

```sh
dsh plugin --profile <profile> add dsh-myintent@3.0.0
```

The plugin targets DeepSeek Harness `^0.3.0-rc.2`; its package installation was checked on `0.3.0-rc.4`. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, privacy, recovery, and the verification limits of this release.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.0.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

### 简体中文

**方向与要求分开。** dsh-myintent 3.0.0 帮助你在长任务中随时看清当下。AI 记录关键选择、重要操作或还缺少的验证时，面板会先呈现这个后果，不把逐步流水铺给你。你可以对照当前做法与另一种选择，要求 AI 核实结果，就做法发送反馈，或明确新增一条要求。

**回应不等于做完。** 反馈会显示是否已排队或送达、AI 是否已经回应，以及实际结果是否还需要核对。消息已排队不代表工作已经停下，AI 的回应也不是执行证明。记录可能不全：插件不会自动识别每一次操作，也不会拦截、撤销操作或替代所需的审批。重要事实与结果仍要查原始资料。

**你的要求仍由你做主。** AI 的做法和你的要求分开记录。反馈只改变做法，不会顺手改写要求。AI 能提建议、报告和回应，但不能确认自己的猜测。要求或反馈改变后，受影响的核对会回到未验证，不会继续保持绿色；影响范围不明时，整体核对概述暂停，无关依据仍保留。

**升级与回退。** 请在可恢复的 DeepSeek Harness 配置中安装 `dsh-myintent@3.0.0`。如装有 `dsh-intent-router`，请先移除；无需批量迁移或逐对话开关。已有的 v1 记录仍可读取。首次接受的方向报告会让这段对话的后续记录使用 v2 格式。旧版插件可能忽略这些后续记录；使用过方向功能后，请不要降级继续同一对话。卸载插件也不等于回退对话。

```sh
dsh plugin --profile <profile> add dsh-myintent@3.0.0
```

插件支持 DeepSeek Harness `^0.3.0-rc.2`，已在 `0.3.0-rc.4` 上检查包安装。兼容范围、隐私、恢复办法和本版本仍待验证的部分见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.0.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
