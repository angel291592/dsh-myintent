## dsh-myintent 3.1.0 · 意图更早出现，说明更如实

### English

**A reminder that retires itself.** dsh-myintent 3.1.0 adds a short conditional reminder to the ordinary DSH system prompt while a root session has no goal yet, including the first step before DSH commits a new user message to the session projection. It asks the model to read the current intent and propose its first draft before other tool calls rather than postponing it until after reconnaissance, delegation, or edits. The same exceptions remain: greetings, pure explanations, unchanged rounds, and tasks still waiting on the user's answer do not create a goal. Once any goal exists, the reminder disappears from later prompts.

**Guidance, not interference.** The reminder adds no tool, permission, approval, turn, model request, inbox message, timer, or polling. It is hidden for subagents, when the intent tool is unavailable in that scope, when state cannot be read, or when the session uses an unknown newer format. It does not block or wrap tools, and the model's compliance is still advisory rather than guaranteed.

**An honest waiting message.** The pane and input strip no longer promise that the AI will write its understanding “within minutes.” They now say that the understanding appears once the AI starts working and keeps updating, that a pure explanation or clarifying question may not get its own record, and that you can add your understanding at any time. After a turn ends without a goal, the neutral “No intent recorded for this turn” note remains.

**Upgrade and compatibility.** dsh-myintent 3.1.0 targets DeepSeek Harness `^0.3.0-rc.5` and was verified on `0.3.0-rc.5`. Existing records, requirements, direction topics, receipts, checks, permissions, and session formats are unchanged. Install or upgrade in a recoverable profile:

```sh
dsh plugin --profile <profile> add dsh-myintent@3.1.0
```

If `dsh-intent-router` 1.x is installed, remove it first. After a conversation has used direction records or feedback, do not downgrade that conversation to an older plugin. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, recovery, verification evidence, and limits.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.1.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

### 简体中文

**会自己退场的提醒。** dsh-myintent 3.1.0 在主会话还没有目标时——包括首条用户消息尚未进入会话投影的第一步——往 DSH 正常的系统提示里加一条简短的条件提醒：请模型在调用其他工具前先读取当前意图、提交首份草稿，不要等到侦察、委派或修改之后才补。原有例外不变：问候、纯解释、没有变化的轮次，以及还在等用户回答方向问题的任务，都不建占位目标。目标一旦出现，这条提醒就从后续提示中消失。

**是引导，不干扰运行。** 这条提醒不新增工具、权限、审批、回合、模型请求、收件箱消息、定时器或轮询；子代理、当前范围看不到意图工具、读取状态失败或会话是未知的更新格式时不出现；它不拦截、不包装工具，模型是否照做仍是引导而非强制。

**不再承诺时间的等待说明。** 面板和输入区不再承诺 AI 会在「数分钟内」写出理解，而是说明 AI 开始处理后会写下并持续更新，纯解释或澄清可能不单独记录，你随时可以补充自己的理解。一轮结束仍无目标时，保留中性的「这一轮还没有写下意图」说明。

**升级与兼容。** dsh-myintent 3.1.0 面向 DeepSeek Harness `^0.3.0-rc.5`，已在 `0.3.0-rc.5` 上核验。已有记录、要求、方向主题、回执、核对结果、权限边界和会话格式都不变。请在可恢复的配置中安装或升级：

```sh
dsh plugin --profile <profile> add dsh-myintent@3.1.0
```

如装有 `dsh-intent-router` 1.x，请先移除。一段对话用过方向记录或反馈后，不要降级回旧版继续同一对话。兼容范围、恢复办法、验证证据与限制见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.1.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
