# dsh-myintent

**Many turns in, do you still know what the AI thinks you want?**
**聊了几十轮，你还知道 AI 以为你要什么吗？**

See the outcomes, boundaries, and definition of done the AI has recorded. Correct what it got wrong and add what you’ve figured out. Keep one intent up to date to help AI follow your decisions, reduce guesswork and rework, and check the result against it.

看见 AI 已记录的子目标、边界和完成标准。哪里理解偏了，直接改那一条；哪里想清楚了，就补进去。持续维护同一份意图，帮 AI 跟上你的决定、少猜少返工，再用它核对交付。

dsh-myintent is a DeepSeek Harness plugin for managing intent after the request: see what the
AI has recorded in the pane, correct one requirement, and check the delivered result against the
same intent. What you see is the understanding and proposed edits the AI has recorded, not its
private thinking or step-by-step execution progress. The original prompt-only Skill remains
available under [`skills/intent-router/`](../skills/intent-router/SKILL.md).

## The mistake to look for

> **You said “aim for Friday.” The AI wrote “confirmed for Friday.”**
>
> **你说「争取周五上线」，AI 却在周报里写成了「周五确定上线」。**

An AI can turn its own guess into a decision you never made. The plugin keeps the original
words, AI assumptions, and checked evidence separate so you can catch it before delivery.

AI 会把自己的猜测当成你没做过的决定。插件把原话、AI 假设和已查到的依据分开，让你有机会在交付前发现。

## Try a status update

| What you said / 你说的 | What gets written / 容易被写成 | How to check / 怎样核对 |
|---|---|---|
| “Aim for Friday; must pass acceptance first; it hasn’t passed yet, don’t promise a date.” /「争取周五上线，必须先通过验收。现在还没通过，别承诺日期。」 | “Confirmed for Friday.” /「周五确定上线。」 | Compare “aim” with “confirmed” and keep the acceptance precondition; one sentence should read “We aim to ship Friday, provided acceptance passes.” / 对照「争取」与「确定」，保留验收前提；压成一句应为「我们争取周五上线，前提是验收通过。」 |

In the pane, the user changes the date item to “Friday is a target, not a promise” and keeps “must pass acceptance first.” The user did not ask the AI to promise a date.

在右栏，用户把日期这一条改为「周五是目标，不是承诺」，并保留「必须先通过验收」；最终一句话仍然带着验收通过的前提。

Full walkthrough: [English](../README.md#example-weekly) · [简体中文](../README.zh-CN.md#example-weekly)

## Try the order-export example

“Export checked rows only, no phone numbers, no code.” With 10 orders, 8 filtered, and 2 checked,
testing only “the file downloads” still passes if all 10 are exported. Halfway through, you do not
have to scroll through the chat or blindly click Continue: change the scope item in the pane
from “the 2 checked rows” to “the 8 filtered rows,” while “no phone numbers” and “no code” stay
in place. The final check uses the updated scope: export the 8 filtered orders, not the 2 checked
ones or all 10, with no phone-number column and no code written.

「给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码。」共 10 笔、筛选后 8 笔、勾选 2 笔时，只测“能下载”会让导出 10 笔也通过。做到一半，不必翻遍聊天或盲点「继续」：在面板把范围从「勾选的 2 笔」改成「筛选出的 8 笔」，「不含手机号」「不写代码」保持不变。最终按更新后的范围验收：导出筛选出的 8 笔，不是勾选的 2 笔或全部 10 笔，且仍无手机号列、不写任何代码。

Full walkthrough: [English](../README.md#example-coding) · [简体中文](../README.zh-CN.md#example-coding)

These are illustrative examples, not real user testimonials or measured experiments.

以上是示例场景，不是真实用户评价或对照数据。

**An AI check isn’t your acceptance: the plugin doesn’t run your tests, and important facts still need verification at the source.**

**AI 核对不等于你的验收：插件不替你跑测试，重要事实仍要查原始资料。**

## Install

**MyIntent — Steer AI as it works (3.4.0).** Review the key choices AI records, ask about possible losses, and check what still needs verification. A report may be incomplete; feedback does not block or undo actions. Older versions may miss later records. After using direction highlights or feedback, do not downgrade and continue the same conversation.

**MyIntent · AI 方向盘（3.4.0）。** 查看 AI 记录的关键选择，追问可能的损失，核对还有什么没验证。记录可能不全，反馈不会拦截或撤销操作。旧版可能看不到后续记录；使用过方向提醒或反馈后，请不要降级后继续同一对话。

**3.4.0** adds an optional correction mode, off by default, in the plugin’s settings under **Try correction alerts** with the switch **Try change and failure alerts**. When enabled and the plugin is reloaded, it reduces automatic draft prompts and may add a short reminder to re-check related work after a possible requirement change or an uncertain tool failure. It does not block or undo actions, run tests, or change saved requirements; reminders are guidance only and may miss issues. Its correction benefit has not been measured in a controlled trial. Classic mode remains the default, and turning the switch off restores classic behavior while alerts already delivered stay in the conversation. Intent records, permissions, automatic updates, and session formats are unchanged.

**3.4.0** 在插件设置中新增可选的纠偏模式，默认关闭，设置卡片是「试用纠偏提醒」，开关是「试用改口与失败提醒」。开启并重新加载插件后，它会减少自动起草提示，并在要求可能变化或工具结果不确定时，简短提醒重新检查相关工作。它不会拦截或撤销操作、不替你跑测试，也不会自行改写已保存的要求；提醒只是提示，可能漏掉问题。纠偏效果尚未经过对照试验验证。经典模式仍是默认方式；关闭开关即恢复原来的模式，已经送出的提醒仍留在会话中。意图记录、权限、自动更新与会话格式均未改变。

**3.3.0** adds an **Automatic updates** switch, on by default, in the plugin’s settings. While the plugin is enabled, it checks for a compatible stable `latest` release about 30 seconds after DSH starts and then every 6 hours, and asks DSH’s plugin manager to install it in the background; some updates take effect immediately and others after a restart. Prereleases, deprecated versions, incompatible versions, and non-bundle targets are skipped. Failed checks retry with backoff from 1 to 30 minutes. Turning the switch off takes effect at the next scheduled check: no new check or install starts, and one already running is allowed to finish. Manual updates remain available. The first-use card now says “We’d appreciate your support” and asks for a GitHub star in a more sincere tone, with “Maybe later” as its dismiss action. Intent records, permissions, and session formats are unchanged.

**3.3.0** 在插件设置中新增「自动更新」开关，默认开启。插件启用期间，会在 DSH 启动约 30 秒后检查一次兼容的稳定 `latest` 版本，之后每 6 小时检查一次，并通过 DSH 的插件管理器在后台安装；有些更新立即生效，有些在重启后完成。预发布、已弃用、不兼容或非插件包目标会被跳过。检查失败会按 1 到 30 分钟逐步重试。关闭开关后不用重启，下一轮不再检查或安装，已经开始的操作会自然结束，仍可手动更新。首次使用卡片改为更恳切的「希望得到您的支持」与「您的支持能让创作者持续优化这个插件」，关闭按钮改为「以后再说」。意图记录、权限与会话格式均未改变。

DSH itself does not install plugin updates automatically; this plugin does so through DSH’s public plugin-manager interfaces. Automatic updates require a compatible DSH version with those interfaces. If they are unavailable, the plugin reports that automatic updates are unavailable in its log and manual update remains available.

DSH 宿主本身不会自动安装插件更新；本插件通过其公开的插件管理器接口自行完成。自动更新要求 DSH 版本提供这些接口；若当前版本不支持，插件会在日志中说明自动更新不可用，手动更新仍可使用。

**3.2.0** runs on DeepSeek Harness `0.4.0-rc.1` as well as the previously supported `0.3.0-rc.5` line. Its manifest now includes `0.4.0-rc.1` in the compatibility range; the intent pane, commands, tool, and saved records keep the 3.1.0 behavior. It also adds a one-time first-use card that asks for a GitHub star. “Star on GitHub” opens the repository in a new tab; closing, Escape, or “Got it” dismisses the card and remembers the choice in that browser. Starring is optional; the card sends no message and leaves intent records untouched. That release offered manual updates only.

**3.2.0** 同时支持 DeepSeek Harness `0.4.0-rc.1` 与原先的 `0.3.0-rc.5` 系列；清单的兼容范围加入了 `0.4.0-rc.1`，意图面板、命令、工具与已保存记录保持 3.1.0 的行为。它还新增了一张一次性的首次使用卡片，询问是否到 GitHub 给项目点星；点「去 GitHub 点 Star」会在新标签页打开仓库，关闭、按 Escape 或点「知道了」会记住选择。该版本只支持手动更新。

**3.1.0** targets DSH `^0.3.0-rc.5` and adds a conditional first-draft reminder. While a root session has no goal yet—including the first step before DSH commits the user message to the projection—DSH's normal system-prompt assembly carries one short section asking the model to `read` and `propose` before other tools; it withdraws when a goal exists, is hidden for subagents or when the tool is unavailable, and adds no tool blocking, event type, timer, wake-up, or extra model request. The waiting note no longer promises output “within minutes”; it explains that the AI writes its understanding after it starts, and that pure explanations or clarifying questions may not get a record. Existing 3.0.0 direction records, permissions, and session formats are unchanged.

**3.1.0** 面向 DSH `^0.3.0-rc.5`，新增条件首稿提醒：只要主会话还没有目标——包括首条用户消息尚未进入投影的第一步——DSH 正常的系统提示装配就会多一段简短提醒，请模型在调用其他工具前先 `read`、再 `propose`；有目标后自动撤回，子代理或当前范围看不到工具时不出现，不阻塞工具、不新增事件类型、定时器或唤醒，也不增加模型请求或轮次。等待说明不再承诺「数分钟内」写出，而是如实说明 AI 开始处理后会把理解写在这里，纯解释或澄清可能不单独记录。3.0.0 的方向记录、权限边界与会话格式均不变。

**3.0.0** adds an approach separate from your requirements: see what the AI plans or reports doing, compare an alternative, send feedback, follow delivery and the response, and check whether earlier evidence still applies. Resolve the current direction in the same session without flooding the pane with a full activity log.

**3.0.0** 把 AI 的做法与你的要求分开：看清它打算做什么、已经报告做了什么，对照另一种选择，发送反馈并查看是否送达、AI 如何回应，以及先前的核对依据是否还有效。你可以在同一会话里处理当前方向，不必翻完整工作流水。

**2.0.0** gives the first draft a clear waiting message: while the AI is answering your first
request and has not written its intent yet, the pane says “No need to fill it in first. AI will
write its understanding.” and explains that the AI will share its understanding within a few
minutes of the action starting and keep updating it. When a turn ends without a goal—a greeting,
an explanation, or a question back to you—the promise disappears and the pane switches to “No
intent recorded for this turn.” The input strip shows the short waiting sentence only while the
turn is running, then the neutral after-turn sentence. The pane has been redesigned around one
large focus—the current understanding—with a compact header summary, quieter mode controls,
receipts whose status is carried by words, a dot, and a colored edge, and a reduced-motion
layout that uses only host theme colors. The value note appears only while the AI has drafted a
goal and you have not yet added your own history; empty history is not shown.

**2.0.0** 在 AI 动笔前给出清楚的等待说明：AI 正在回答首条请求、尚未写下意图时，面板显示「不用先填，AI 会写出对你的理解」，并说明 AI 将在行动开始的数分钟内输出对意图的理解并持续更新。一轮结束仍无目标时（问候、纯解释，或反过来等你澄清），承诺立即消失，改为「这一轮还没有写下意图」。输入区文字条只在运行中显示简短等待句，随后显示中性的回合后说明。面板重做为以「当前理解」为唯一大焦点的版式：标题栏保留紧凑摘要，提问模式更安静，回执用文字、圆点和状态色边共同表示状态，并尊重减少动态效果的系统设置；颜色只来自宿主主题。引导价值说明只在已有 AI 目标且你还没有补充自己的历史时出现；空历史不再显示。

Install `dsh-myintent@3.4.0` in a recoverable profile. Coming from `dsh-myintent` 3.3.0, 3.2.0, or 3.1.0, install the
new version in the same profile; saved records and their format are unchanged. Coming from
`dsh-myintent` 3.0.0 or earlier? If `dsh-intent-router` is present, run
`dsh plugin --profile <profile> remove dsh-intent-router`, then
`dsh plugin --profile <profile> add dsh-myintent@3.4.0`. Saved records remain readable; the first
direction record switches later records to a newer format. Test an older version only in a new
conversation or one with old-format records only; do not downgrade a conversation after using direction features.

请在可恢复的配置中安装 `dsh-myintent@3.4.0`。从 `dsh-myintent` 3.3.0、3.2.0 或 3.1.0 升级时，在同一配置里安装新版即可，
已保存的记录及其格式不变。从 `dsh-myintent` 3.0.0 或更早版本升级时，若装有 `dsh-intent-router`，
先用 `dsh plugin --profile <配置名> remove dsh-intent-router` 移除旧包，再运行
`dsh plugin --profile <配置名> add dsh-myintent@3.4.0`。已保存的记录仍可读取；首次写入方向记录后，
后续记录使用新格式。要试用旧版，请用新对话或确认只有旧格式记录的对话；使用过方向功能后，不要降级续写同一对话。

[npm](https://www.npmjs.com/package/dsh-myintent) · [GitHub Releases](https://github.com/angel291592/dsh-myintent/releases) · [Verification by version / 各版本实测](dsh-plugin.md)

A DSH plugin affects the whole profile, so note how to disable or uninstall it first.
安装插件影响整个 profile，请先记下停用或卸载方法。

- [npm install steps and plugin overview](../README.md#dsh-install) · [中文](../README.zh-CN.md#dsh-install)
- [Plugin runtime, compatibility, recovery, and verification](dsh-plugin.md)

## The original Skill

Everything below this line describes the prompt-only **Skill**, not the plugin: its checks,
evaluation numbers, and `npx skills add` install command are Skill-only evidence.

<a id="what-it-looks-like"></a>
### What the Skill looks like

Three passes, in compiler order: **Parse** the request into a draft spec, **Resolve** every open
question by looking it up or asking, then **Typecheck and emit** — route, ask, or halt.

![Probe](assets/demo-1-probe.png)

![Ask](assets/demo-2-question.png)

![Spec](assets/demo-3-spec.png)

<a id="get-it"></a>
### Get the Skill

```bash
npx skills add angel291592/dsh-myintent
```

| | |
|---|---|
| **[README](https://github.com/angel291592/dsh-myintent/blob/main/README.md)** | What it is, what "installed" changes in the diff, backends, quick start |
| **[README (中文)](https://github.com/angel291592/dsh-myintent/blob/main/README.zh-CN.md)** | 中文说明 |
| **[SKILL.md 中文导读](zh-CN/skill-guide.md)** | 逐节解释 SKILL.md 为什么这么写、删掉会发生什么 |
| **[SKILL.md](../skills/intent-router/SKILL.md)** | The English single source — the only executable version |
| **[Evals](https://github.com/angel291592/dsh-myintent/tree/main/evals)** | Cases, runner, and the published reports |
| **[CHANGELOG](https://github.com/angel291592/dsh-myintent/blob/main/CHANGELOG.md)** | Release history and verification results |

## Writing

- **[Why agents guess your intent: eighteen decidable cases](articles/why-agents-guess-intent.en.md)** —
  how "it guessed wrong" becomes decidable, why one hallucinated citation fails the whole suite, and the
  contamination check that invalidated an entire run. ([中文](articles/why-agents-guess-intent.zh-CN.md))

## Discuss

Questions and design discussions belong in
[Discussions](https://github.com/angel291592/dsh-myintent/discussions); bugs in
[Issues](https://github.com/angel291592/dsh-myintent/issues). Security reports go through
[private advisories](https://github.com/angel291592/dsh-myintent/security/advisories/new), never a
public issue.
