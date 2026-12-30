# dsh-myintent

**AI does the work. You steer. See the choices that matter and correct course.**
**AI 干活，你掌舵。看清关键选择和影响，在走偏时改方向。**

English | [简体中文](#简体中文)

## English

**See the key decisions and actions AI records, steer the work, and check what remains unverified.**

dsh-myintent is a DeepSeek Harness plugin that keeps one intent visible while you work.

Could removing a duplicate lose a signed page? Will a saved change survive sign-in? Raising these questions before handoff may reduce rework and loss.

Records can be incomplete. The plugin does not block or undo actions or run tests. An AI reply is not completion, and an AI check is not your acceptance.

**First draft, marked tentative.** When a task is clear and will produce a deliverable, the plugin guides the AI to record a starting draft in its normal reply: a summary goal, with explicit scope, constraints, and acceptance recorded separately as outcomes, boundaries, and criteria. It does not invent unsupported items or turn a guess into your decision. If an ambiguity could change the direction, the AI asks the key question first; greetings, explanations, and rounds with no change do not create a goal, and existing goals are not overwritten. An AI-created draft is labelled “AI draft” and never replaces your confirmation. While a root session has no goal yet—including the first step before DSH commits the user message to the projection—a short conditional reminder in the system prompt asks the model to draft before other tool calls; it withdraws once a goal exists, is not shown to subagents, and never blocks tools or adds a model request. Model behavior is still guidance, not a guarantee on every request.

**An honest note while the AI works.** When the AI is answering your first request and has not written its understanding yet, the pane says “No need to fill it in first. AI will write its understanding.” The main note reads: “Once the AI starts working on the task, its understanding will appear here and keep updating. A pure explanation or a clarifying question may not get its own record. You can add your understanding at any time to guide the AI better.” Once a turn ends without a recorded intent — a greeting, an explanation, or a question back to you — the note switches to “No intent recorded for this turn.” You can still add your own understanding or ask the AI for a draft; you are never required to fill in a form first. The input strip carries “The AI's understanding will appear here once it drafts one” while the AI is running and the same neutral after-turn sentence when the turn ends without a goal. Neither promises a draft within minutes.

**A one-time support card.** On the first page load after installing, a small support card says “We’d appreciate your support” and “Your support helps the creator keep improving this plugin. Please consider starring it on GitHub—it only takes a moment.” “Star on GitHub” opens the repository in a new tab; “Maybe later”, the close button, Escape, or the backdrop dismisses the card. Dismissal is remembered in that browser, so it is not shown again there. Starring is optional; the card sends no message and leaves your intent records untouched. While it is open, it covers the page and pauses clicks behind it.

**Automatic updates, under your control.** In DSH versions that provide the plugin manager interfaces, the plugin checks for a newer stable `latest` release about 30 seconds after DSH starts and then every 6 hours. When one is available, it asks DSH’s plugin manager to install it in the background; some updates take effect immediately and others finish after a restart. Only stable releases tagged `latest` that are compatible bundles are eligible; prereleases, deprecated versions, and incompatible versions are skipped. A failed check or install retries with backoff from 1 to 30 minutes, and an update already in flight is not started twice. The **Automatic updates** switch appears in the plugin’s settings and is on by default. Turning it off takes effect at the next scheduled check without a restart: no new check or install starts, and one already running is allowed to finish. You can still update manually from the Plugins page. The check runs only while the plugin is enabled, and it does not change intent records or permission rules.

**Optional correction alerts (off by default).** The plugin’s settings include **Try correction alerts** with the switch **Try change and failure alerts**. When enabled and the plugin is reloaded, it reduces automatic draft prompts and may add a short reminder to re-check related work after a possible requirement change or an uncertain tool failure. It does not block or undo actions, run tests, or change saved requirements on its own; reminders are guidance only and may miss issues. Its correction benefit has not been measured in a controlled trial. Classic mode remains the default; turning the switch off restores classic behavior, and alerts already delivered stay in the conversation.

**Review one consequence at a time.** MyIntent highlights the choice most likely to need your attention. Compare the current approach with an alternative. Ask for a check, suggest a change, or explicitly save a new requirement. See whether feedback arrived, what AI said and what evidence is still missing.

**Open without sending.** With the pane closed, look above the input for a consequence or a short summary of the goal. Opening the pane does not send anything or wake AI.

**Your decisions stay yours.** AI can suggest changes, report important actions and respond to feedback. It cannot approve its own suggestions. Changing the approach leaves your requirements alone. Editing a requirement is a separate user action.

**An AI check isn’t your acceptance: the plugin doesn’t run your tests, and important facts still need verification at the source.**

### Installation and status

Install `dsh-myintent@3.4.0` in a recoverable DeepSeek Harness profile (DSH `^0.3.0-rc.5 || ^0.4.0-rc.1`). This package is independent of the prompt-only Skill. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, migration, and recovery.

**Coming from `dsh-intent-router` 1.x?** Remove the old package first, then install the new one in the same profile:

1. Remove the old package: `dsh plugin --profile <profile> remove dsh-intent-router`
2. Install the new package: `dsh plugin --profile <profile> add dsh-myintent@3.4.0`

Upgrading from `dsh-myintent` 3.3.0, 3.2.0, or 3.1.0 keeps saved records and their format unchanged. Upgrading from 3.0.0 or earlier keeps saved records readable; no batch migration is needed. Older versions may miss later records. Do not continue that conversation after downgrading once direction features were used. With **Automatic updates** on (the default), the plugin updates itself in the background through DSH’s plugin manager when a compatible stable release is available; you can also update manually from the Plugins page.

---

## 简体中文

**不用翻长对话，看清 AI 记录的关键做法和操作，及时纠偏，核对哪些结果还没验证。**

dsh-myintent 是面向 DeepSeek Harness 的意图管理插件，让同一份意图在工作过程中一直可见。

同名合同，删哪份可能丢签字页？页面说保存成功，重登后还在吗？在交付前把这些问题问清楚，有机会少返工、少受损失。

记录可能不全。插件不会拦截、撤销操作，也不替你跑测试；AI 的回应不等于做完，核对不等于你的验收。

**首份草稿，明确标为暂定。** 任务目标明确、会产出交付物时，插件引导 AI 在正常回复里先记下一份可纠正的草稿：用概括的目标说明要交付什么，把明确的范围、约束和验收分别记成子目标、边界和完成标准；不编造没有依据的条目，也不把猜测当成你的决定。目标还有会改变方向的不明确处，先问关键问题；闲聊、纯解释和没有变化的轮次不建目标，已有目标也不会被覆盖。AI 自动写下的草稿标为「AI 暂定」，不代替你的确认。只要主会话还没有目标——包括首条用户消息尚未进入投影的第一步——系统提示里就会多一条简短的条件提醒，请模型在调用其他工具前先写草稿；目标出现后自动撤回，子代理看不到，不阻塞工具，也不增加模型请求。模型是否遵守仍属引导，不保证每次请求都照做。

**AI 动笔前，给出如实的等待说明。** AI 正在回答首条请求、还没写下理解时，面板会显示「不用先填，AI 会写出对你的理解」，并说明：「AI开始处理后，会把对任务的理解写在这里并持续更新；如果只是问答、解释或还在澄清，也可能不单独记录。你随时可以补充自己的理解来引导AI。」一轮结束后仍没有记录意图（例如问候、纯解释，或反过来等你澄清），面板改为「这一轮还没有写下意图」，说明 AI 可能还在澄清，或这一轮不需要单独记录，你可以补充自己的理解或让它先写草稿；不会用填表压力或虚假的进度催促你。输入区文字条在运行中显示「AI 理解任务后会写在这里」，回合结束后显示同一句中性说明；都不再承诺几分钟内必然写出。

**首次使用的一张支持卡。** 安装后第一次加载页面时，会显示一张小卡片，写着「希望得到您的支持」和「您的支持能让创作者持续优化这个插件。欢迎到 GitHub 点个星，只需一小会儿。」点「去 GitHub 点星」会在新标签页打开仓库；点「以后再说」、关闭按钮、按 Escape 或点击背景都可以关掉。关掉后会记在当前浏览器里，之后不再显示。点不点 Star 由你决定；卡片不会发送消息，也不改动你的意图记录。打开期间它会盖在页面上，关掉后才能点击后面的内容。

**自动更新，由你掌握。** 在提供插件管理器接口的 DSH 版本中，插件会在 DSH 启动约 30 秒后检查一次新版本，之后每 6 小时检查一次。发现可用的新版后，会通过 DSH 的插件管理器在后台安装；有些更新立即生效，有些在重启 DSH 后完成。只有带 `latest` 标签的稳定正式版、且是兼容的插件包才会自动安装；预发布、已弃用或不兼容的版本会跳过。检查或安装失败会按 1 分钟起步、最长 30 分钟的间隔重试，已在进行的更新不会重复启动。插件设置里有「自动更新」开关，默认开启；关闭后不用重启，下一轮不再检查或安装，已经开始的操作会自然结束，仍可在「插件」页手动更新。检查只在插件启用期间运行，不会改动意图记录或权限规则。

**可选的纠偏提醒（默认关闭）。** 插件设置里有「试用纠偏提醒」和开关「试用改口与失败提醒」。开启并重新加载插件后，它会减少自动起草提示，并在要求可能变化或工具结果不确定时，简短提醒你重新检查相关工作。它不会拦截或撤销操作、不替你跑测试，也不会自行改写已保存的要求；提醒只是提示，可能漏掉问题。它的纠偏效果尚未经过对照试验验证。经典模式仍是默认方式；关闭开关即恢复原来的模式，已经送出的提醒仍留在会话中。

**一次先看一个后果。** MyIntent 把最值得你看的选择放在前面。展开对比当前做法和另一种选择，直接要求补验、调整做法或另存为新要求。随后查看反馈有没有送达、AI 怎么回应、还差什么依据。

**打开不等于发送。** 收起右栏后，可以在输入框上方查看关键变化或目标摘要。点击打开不会保存、发消息或唤醒 AI。

**你的决定仍由你做主。** AI 能提建议、报告重要操作并回应反馈，但不能替你确认。只调整做法不会改写你的要求；要新增或修改要求，需由你另行选择。

**AI 核对不等于你的验收：插件不替你跑测试，重要事实仍要查原始资料。**

### 安装与状态

请在可以恢复的 DeepSeek Harness 配置中安装 `dsh-myintent@3.4.0`（DSH `^0.3.0-rc.5 || ^0.4.0-rc.1`）。此插件独立于纯提示词 Skill。兼容范围、迁移和恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**从 `dsh-intent-router` 1.x 迁移？** 请在同一配置里先移除旧包，再安装新包：

1. 移除旧包：`dsh plugin --profile <配置名> remove dsh-intent-router`
2. 安装新包：`dsh plugin --profile <配置名> add dsh-myintent@3.4.0`

从 `dsh-myintent` 3.3.0、3.2.0 或 3.1.0 升级时，已保存的记录及其格式不变。从 3.0.0 或更早版本升级时，已保存的记录仍可读取，不需要批量迁移；旧版可能看不到后续记录，请不要在一段用过方向功能的对话上降级续写。开启「自动更新」（默认开启）后，插件会发现兼容的稳定新版并在后台通过 DSH 的插件管理器安装；也可以在「插件」页手动更新。
