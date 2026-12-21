# dsh-myintent

**AI does the work. You steer. See the choices that matter and correct course.**
**AI 干活，你掌舵。看清关键选择和影响，在走偏时改方向。**

> Direction highlights and feedback are in development, not in the published version (2.0.0).
>
> 关键变化与做法反馈正在开发中，当前安装版尚不包含这些功能。

English | [简体中文](#简体中文)

## English

**See the key decisions and actions AI records, steer the work, and check what remains unverified.**

dsh-myintent is a DeepSeek Harness plugin that keeps one intent visible while you work.

Could removing a duplicate lose a signed page? Will a saved change survive sign-in? Raising these questions before handoff may reduce rework and loss.

Records can be incomplete. The plugin does not block or undo actions or run tests. An AI reply is not completion, and an AI check is not your acceptance.

**First draft, marked tentative.** When a task is clear and will produce a deliverable, the plugin guides the AI to record a starting draft in its normal reply: a summary goal, with explicit scope, constraints, and acceptance recorded separately as outcomes, boundaries, and criteria. It does not invent unsupported items or turn a guess into your decision. If an ambiguity could change the direction, the AI asks the key question first; greetings, explanations, and rounds with no change do not create a goal, and existing goals are not overwritten. An AI-created draft is labelled “AI draft” and never replaces your confirmation. Spot checks with two configured model routes in Chinese and English passed for drafting, clarification, corrections, and re-checks; model behavior is not guaranteed on every request.

**A clear first draft while the AI works.** When the AI is answering your first request and has not written its understanding yet, the pane says “No need to fill it in first. AI will write its understanding.” The main note reads: “Within a few minutes of the action starting, the AI will output its understanding of your intent and keep updating it. You can add your understanding at any time to guide the AI better.” Once a turn ends without a recorded intent — a greeting, an explanation, or a question back to you — that promise disappears and the pane switches to “No intent recorded for this turn.” You can still add your own understanding or ask the AI for a draft; you are never required to fill in a form first. The input strip carries the short version while the AI is running and the same neutral after-turn sentence when the turn ends without a goal.

**Review one consequence at a time.** The development version highlights the choice most likely to need your attention. Compare the current approach with an alternative. Ask for a check, suggest a change, or explicitly save a new requirement. See whether feedback arrived, what AI said and what evidence is still missing.

**Open without sending.** With the pane closed, look above the input for a consequence or a short summary of the goal. Opening the pane does not send anything or wake AI.

**Your decisions stay yours.** AI can suggest changes, report important actions and respond to feedback. It cannot approve its own suggestions. Changing the approach leaves your requirements alone. Editing a requirement is a separate user action.

**An AI check isn’t your acceptance: the plugin doesn’t run your tests, and important facts still need verification at the source.**

### Installation and status

Install `dsh-myintent@2.0.0` in a recoverable DeepSeek Harness profile. This package is independent of the prompt-only Skill. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, migration, and recovery.

**Coming from `dsh-intent-router` 1.x?** Remove the old package first, then install the new one in the same profile:

1. Remove the old package: `dsh plugin --profile <profile> remove dsh-intent-router`
2. Install the new package: `dsh plugin --profile <profile> add dsh-myintent@2.0.0`

The move from 1.x to 2.0.0 kept the stored format. The new direction feature uses additional records. Older versions may miss later records. Do not continue that conversation after downgrading.

---

## 简体中文

**不用翻长对话，看清 AI 记录的关键做法和操作，及时纠偏，核对哪些结果还没验证。**

dsh-myintent 是面向 DeepSeek Harness 的意图管理插件，让同一份意图在工作过程中一直可见。

同名合同，删哪份可能丢签字页？页面说保存成功，重登后还在吗？在交付前把这些问题问清楚，有机会少返工、少受损失。

记录可能不全。插件不会拦截、撤销操作，也不替你跑测试；AI 的回应不等于做完，核对不等于你的验收。

**首份草稿，明确标为暂定。** 任务目标明确、会产出交付物时，插件引导 AI 在正常回复里先记下一份可纠正的草稿：用概括的目标说明要交付什么，把明确的范围、约束和验收分别记成子目标、边界和完成标准；不编造没有依据的条目，也不把猜测当成你的决定。目标还有会改变方向的不明确处，先问关键问题；闲聊、纯解释和没有变化的轮次不建目标，已有目标也不会被覆盖。AI 自动写下的草稿标为「AI 暂定」，不代替你的确认。已在两条配置模型路线的中英文抽测中验证草稿、澄清、纠偏与重新核对；模型仍不保证每次请求都遵守指引。

**AI 动笔前，先给出清楚的等待说明。** AI 正在回答首条请求、还没写下理解时，面板会显示「不用先填，AI 会写出对你的理解」，并说明：AI将在行动开始的数分钟内输出对你意图的理解，并持续更新，你随时可以加入你的理解用于更好地引领AI。一轮结束后仍没有记录意图（例如问候、纯解释，或反过来等你澄清），这条承诺立即消失，面板改为「这一轮还没有写下意图」，说明 AI 可能还在澄清，或这一轮不需要单独记录，你可以补充自己的理解或让它先写草稿；不会用填表压力或虚假的进度催促你。输入区文字条在运行中显示简短版，回合结束后显示同一句中性说明。

**一次先看一个后果。** 开发版把最值得你看的选择放在前面。展开对比当前做法和另一种选择，直接要求补验、调整做法或另存为新要求。随后查看反馈有没有送达、AI 怎么回应、还差什么依据。

**打开不等于发送。** 收起右栏后，可以在输入框上方查看关键变化或目标摘要。点击打开不会保存、发消息或唤醒 AI。

**你的决定仍由你做主。** AI 能提建议、报告重要操作并回应反馈，但不能替你确认。只调整做法不会改写你的要求；要新增或修改要求，需由你另行选择。

**AI 核对不等于你的验收：插件不替你跑测试，重要事实仍要查原始资料。**

### 安装与状态

请在可以恢复的 DeepSeek Harness 配置中安装 `dsh-myintent@2.0.0`。此插件独立于纯提示词 Skill。兼容范围、迁移和恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**从 `dsh-intent-router` 1.x 迁移？** 请在同一配置里先移除旧包，再安装新包：

1. 移除旧包：`dsh plugin --profile <配置名> remove dsh-intent-router`
2. 安装新包：`dsh plugin --profile <配置名> add dsh-myintent@2.0.0`

从 1.x 升到 2.0.0 时，已保存记录的格式没有变。使用新功能后，旧版可能看不到后续记录，请不要降级后继续同一对话。
