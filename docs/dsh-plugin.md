# dsh-myintent for DeepSeek Harness (plugin)

This page is the module guide for the DeepSeek Harness (DSH) plugin in this repository. The
plugin in this repository is `dsh-myintent` 3.4.0 (MIT, targeting DeepSeek Harness
`^0.3.0-rc.5 || ^0.4.0-rc.1`). The [npm versions](https://www.npmjs.com/package/dsh-myintent?activeTab=versions)
and [GitHub releases](https://github.com/angel291592/dsh-myintent/releases) list published artifacts.
Match the package version to its `dsh-myintent@` tag, not the separate Skill's `v` tags. The
pre-2.0.0 package name `dsh-intent-router` and its `1.x` releases remain historical and are not
overwritten. See [Release status](#release-status).

The original prompt-only Skill in `skills/intent-router/` is a separate product. The plugin does
not require it, install it, or write `.intent/` files. Both can be present in the same repository.

## What the plugin adds

| Piece | Location | Purpose |
|---|---|---|
| Bundle manifest | `package.json`, `cordis.patch.yml` | Declares the DSH bundle, exports, host/client entries, locale and icon files, and a single inserted plugin row named `dsh-myintent`. |
| Host entry | `index.js`, `src/config.js`, `src/auto-update.js`, `src/contract.js`, `src/projection.js`, `src/observation.js`, `src/intervention.js`, `src/commands.js`, `src/tool.js`, `src/reminder.js` | Registers one session projection, one command, and one tool after the projection handle is ready, plus one conditional system-prompt section that exists only while a root session has no goal yet. It also owns the persistent `autoUpdate` preference and, when the host exposes the plugin manager, schedules background update checks. Classic mode (`evidencePilot: false`, the default) registers the original v2 projection, guidance, and first-draft reminder. The opt-in evidence pilot (available since 3.4.0) registers the v3 observation projection, pilot guidance, and the pre-step/tool-result listeners when the required host hooks are available, falling back to classic mode if registration fails. Pure ESM, no build step; the only runtime import is `@deepseek-ai/schemastery`, declared as a host-provided peer dependency. |
| Client entry | `client.js` | A single browser factory loaded through `window.__ModuleLoader__.load`. Its `module.inject` declares `slots` and `locale`; optional services, including `configForms`, are acquired through `ctx.inject` / `ctx.get`, so a missing sidebar leaves the dock usable and reports unavailable rather than throwing. It uses React and optionally `react-dom` to portal the support card above the host layout when available, falling back to an in-place overlay. It registers the plugin settings card through an optional `ctx.inject(['slots', 'locale', 'configForms'], ...)` when the form service is available. |
| Locale and icon | `locale/zh.json`, `locale/en.json`, `icon.svg` | Bilingual metadata (the display title is `dsh-myintent` in both languages) and a self-contained 36×36 SVG icon. |

The published files whitelist contains only `index.js`, `client.js`, `src`, `cordis.patch.yml`,
`locale/*.json`, and `icon.svg`; the staged package also contains `package.json`, `LICENSE`, and
its bilingual `README.md` from `docs/npm/README.md`. Everything under `docs/` (including this
page), `test/`, `evals/`, and `docs/plans/`, plus repository fixtures and session content, is not
packed into the bundle.

For a plugin-only npm package, do not publish a tarball packed directly from the working tree:
stage it from the same approved commit with `docs/npm/README.md` placed as the staged root
`README.md`, and take the other files from that commit's `package.json` `files` list plus
`LICENSE`. The repository-root `README.zh-CN.md` is intentionally not added to the plugin-only
package because the staged `README.md` already carries both languages. Earlier staged tarballs
were checked and installed in isolated profiles under the old package name; the evidence is in
[Release status](#release-status).

### Automated releases

Pushing an annotated tag named `dsh-myintent@<stable-version>` (for example
`dsh-myintent@3.1.0`, without a prerelease suffix) on a commit
already on `main` triggers `.github/workflows/release.yml`. The tag message must contain exactly
one `pack-content-sha256:<64 hex>` line for the payload, computed by `scripts/release.mjs build`;
`docs/releases/<tag>.md` supplies the public release notes. The workflow checks the tag commit,
runs the offline plugin and release-helper tests, packs raw Git blobs into a clean staged root,
verifies the annotated digest, and refuses occupied or backward npm versions. With the package's
npm Trusted Publisher bound to `angel291592/dsh-myintent` and workflow filename `release.yml`,
GitHub Actions publishes with OIDC and provenance, verifies the downloaded public tarball against
the locally built digest, and then publishes the GitHub Release with the same asset. No npm token
is stored in the repository. A failed pre-publish check stops before npm receives anything.

## Intent state

**Version 3.0.0.** This section describes the direction records, feedback, and v2 format added in
`dsh-myintent@3.0.0`. Published 2.0.0 and earlier do not include these capabilities; their
artifacts and historical verification remain under [Release status](#release-status).

DSH session logs are the only source of truth. The plugin registers the session projection
`intentRouter`, with cache state version `2` in 3.0.0 and later; 2.0.0 and earlier use version `1`.
It adds no custom session event type and does not call
`appendPluginRecord()`, write repository files, or store a second copy of the conversation. Its
conditional reminder is an ordinary DSH system-prompt section; DSH's own prompt admission records
`system/message` updates when sections change.

The public wire view exposes:

- `hasRequest`, `requestRef`, `mode`, `rev`, `contentRev`
- current items (`goal`, `outcome`, `boundary`, `criterion`, `question`) with source labels:
  `user` (you said), `confirmed` (confirmed), `verified` (checked, with a reference), and `ai`
  (AI tentative)
- pending `proposals` (comparison shown before applying), the latest `receipt`, `checks`, and
  non-recursive `history`
- once a report is accepted: `direction: { rev, topics, feedback? }`, a grouped
  `directionHistory`, and on forks `inheritedThrough`; `checksBlocked` marks checks paused by an
  unknown impact, and `incompatible: true` marks a record from an unknown newer format

`rev` is the editing baseline for requirements, proposals, and mode. Acknowledgment, checks,
receipt delivery, resends, and direction-only writes do not advance it. `contentRev` only changes
when effective requirements change. `direction.rev` (reported by the tool's `read` as
`directionRev`) advances once for each accepted report, new feedback, or AI response; duplicate
or no-op writes, resends, delivery updates, and pure checks leave it unchanged. Internal
deduplication records, tool-call correlations, and raw archived snapshots stay out of the wire
view and out of injected message text. The projection re-validates every recorded change with
the same pure contract used by the command and tool.

Messages without a direction keep the v1 format. The first accepted report moves later injected
messages and tool markers to v2, and that format stays active for the session even if the goal
changes. A v1 write is refused after v2 is active. An unknown newer format is shown read-only with
“Some records cannot be restored. Continue in a new conversation.” Existing v1 sessions are read
through the existing path without rewriting records or batch migration. After a conversation uses
v2, do not downgrade the plugin and continue that same conversation.

### User actions and receipts

User-only actions: `mode`, `edit`, `confirm`, `reject`, `accept`, `remove`, `undo`, `restart`,
`resend`, `feedback`, `retryFeedback`. The AI tool exposes only `read`, `propose`, `ack`, `check`,
`report`, and `respond`.

- A human change is committed only when the structured message with its own source kind is
  inserted into the agent inbox (`agent/inbox/spliced`). A queued or delivered message advances
  the receipt (`queued` → `entered` → `acknowledged`); a turn that ends without a response marks
  the still-unanswered receipt as `unanswered`. A missing queued message is shown as not
  delivered, and resend is available.
- `resend` keeps the business version and `changeId` but produces a new message id. The host
  refuses to resend while the old message is still queued, already entered processing
  (`entered`), or already acknowledged.
- `feedback` is advice about the current approach (`key`, `at`), bound to the current versions.
  It never changes requirements, approves an action, or stops work. Its own receipt records
  delivery (`queued` → `entered` → `unanswered`, or `acknowledged` after the AI responds) and is
  separate from the correction receipt. Sending uses an injected user message; only an explicit
  “Send and wake AI” choice asks the host to steer the running turn. Opening, typing, previewing,
  or cancelling sends nothing. New feedback replaces the previous pending one, while the older
  record and its late response cannot attach to the new feedback.
- `retryFeedback` resends only the latest, unchanged feedback using a new message id while
  keeping its business id and text. It is refused while the old message is queued or once it has
  entered processing or been answered. The interface distinguishes “Delivery not yet confirmed”,
  “Queued. Work may continue.”, “Not delivered”, “No reply this turn”, and “AI replied. Check the
  result.” Only a delivery matching the original queued snapshot advances the receipt, even if
  another topic has changed since. Delivery is not proof that the AI understood the feedback.
- `mode` changes only the session mode and `rev`, never confirmed requirements, receipts,
  checks, or work. It never wakes an idle session. Default mode is balanced for each new
  session; mode is kept across reloads and messages in that session.
- Confirming or accepting an item confirms and locks it. Editing confirms it with the lock
  selected by default; the user can clear that checkbox. The AI cannot change
  a goal, confirmed item, or locked item in place; it gets a pending proposal for the user.
  Rejected or removed item text cannot be silently re-added by the AI; the user can still add it
  explicitly.
- Editing, confirming, rejecting, accepting, removing, undoing, or restarting invalidates old
  checks when content changes. Missing check evidence is recorded as unverified; checks with an
  old content version are refused. Once direction records exist, checks also require the current
  direction version. Criteria affected by a new report, revised approach, execution, failure, or
  feedback are reset to unverified; an unresolved feedback or unknown impact blocks affected
  criteria from being marked `met`, and unknown impact shows `checksBlocked` with effective checks
  shown as unverified. A check is still only an AI report, not user acceptance.
- `undo` restores only the selected item as a new revision; it cannot rewind revisions and does
  not undo actions already executed. `restart` previews the old target and its affected items,
  archives them to history, clears checks and proposals, archives active direction topics, and
  keeps the mode.
- When effective requirements change, existing direction topics are frozen and archived as
  “Based on previous requirements”, with delivery bindings cleared; unresolved real impact stays
  visible as earlier impact to verify. New reports then build on the new requirements.
- Forked sessions inherit requirements, direction topics, and history up to the cut and mark them
  as inherited. They clear the parent's receipt, pending tool-call correlations, and in-flight
  feedback delivery state; parent and child then evolve independently without retroactive edits.

### AI tool and message contract

`intent_alignment` is registered with a raw JSON Schema for parameters and output, a
presentation-meta marker, and guidance in the tool-goal prompt section. Its actions are `read`,
`propose`, `ack`, `check`, `report`, and `respond`; `opId` is supplied by the host from the tool
call id. Successful writes return a short message and attach a structured `meta.intentRouter` post
containing the type, format version (`1`, or `2` once direction data exists), baseline, and
complete business snapshot. The projection accepts an AI change only after correlating the tool
call id with a successful result, re-running the pure decision logic, and re-checking the
baseline, content version, direction version when present, and post. Failed, forged, stale, or
late results do not change state.

- `read` adds `directionRev`, current topics, the active feedback, and compatibility flags. It
  never writes. `report` records one material topic: `kind` (`choice`, `operation`, or `gap`),
  `stage` (`planned`, `reported`, `partial`, `failed`, `unknown`, or `withdrawn`), `risk`
  (`routine`, `consequential`, or `irreversible`), short `subject`, `summary`, `impact`,
  `affected` criterion ids or `"unknown"`, and optional `why`, `alternative`, `evidence`, or
  `feedbackId` when following up on answered feedback. Routine reports are not stored, no-ops
  produce no marker, and a goal must exist before a report is accepted. `affected: "unknown"`
  pauses overall check coverage instead of clearing unrelated data.
- `respond` accepts only a delivered, current `feedbackId` and states the `impact`: what stops,
  what stays, how existing work is affected, and what in-flight work remains unverified. It is a
  reply, not execution or proof. A later revised approach is another `report`; results are
  checked separately. `report`, `respond`, and later checks must send the latest `baseRev`,
  `contentRev`, and `directionRev`, and stale versions are refused.
- `feedback` and `retryFeedback` remain user-only. AI reports and responses never confirm items,
  approve actions, stop other work, or turn a plan into a completed result.

Injected context messages use a dedicated source kind and a deterministic message id. The source
carries the structured request/post as metadata; correction text carries the change id, versions,
a short diff, and still-active constraints, while feedback carries the quoted feedback, current
approach, and active boundaries. Mode changes pass only the mode and versions. The main agent is
told to read before continuing and acknowledge corrections with the impact on existing work; the
plugin never claims that teammates or work in progress have stopped. A receipt only records that
the AI acknowledged understanding, and a delivered feedback still requires an explicit response.

### First-draft guidance

The first-draft flow adds no action, field, event type, background turn, store, or extra model
request of its own. `GUIDANCE` in `src/tool.js` instructs the model to use the existing `read` and `propose` actions
as follows:

- For a clear request that will produce a deliverable, in the same normal reply, read current
  intent first, then make one `propose` with a summary `goal` before doing side-effecting work or
  giving the final delivery. Read-only fact checks may come first; the user does not fill a form.
  Record explicit variable scope or sub-results as separate `outcome` items, explicit user
  constraints as separate `boundary` items, and derivable acceptance checks as `criterion` items.
  Record only what the request or checked facts support; do not invent items or put these three
  kinds into the goal text. The order-export example separates the export-plan goal, the checked-
  rows outcome, the two boundaries (no phone numbers, no code), and the sample-based criterion.
- If an ambiguity could change the direction, ask the existing single key question first and do
  not guess a goal. Once the same turn's answer is sufficient, draft in that turn. Greetings, pure
  explanations, rounds with no change, background messages, and teammate messages do not trigger
  a draft; missing attachments or small talk do not justify placeholder goals.
- If `read` already shows a goal (user-written, old session, or inherited), skip initial drafting.
  Later task changes follow the existing proposal rules. A first draft must include an explicit
  `goal` item so the contract does not fall back to copying the raw request, and omits `source` so
  the contract records `ai`, unlocked and unconfirmed. After a successful proposal, only re-read
  to verify what actually took effect; do not claim it was recorded from the tool's acknowledgment
  text alone.
- On a version conflict, re-read at most once and retry the proposal only once if there is still
  no goal and the user is still asking the same clear task. If a concurrent writer has already
  established a goal, stop drafting immediately. Other failures, or a retry that still did not
  land, must not wake the model or modify existing data. State truthfully that the goal has not
  been recorded when that affects current work, and leave manual entry available. Work with no
  other blocker may continue; actions awaiting a necessary decision do not.

**Conditional host reminder (3.1.0).** While a root session has no goal yet, `registerDraftReminder()`
in `src/reminder.js` contributes the `myintent:first-draft-reminder` section to DSH's ordinary
system-prompt assembly, ordered just after `team:policy` and `tool:team-fit`. This includes the
first model step, when DSH is assembling the system prompt before the new user message has been
committed to the session projection. It asks the model to call `read` and then `propose` before
other tool calls when a deliverable request is clear enough, and keeps the same exceptions for
greetings, pure explanations, unchanged rounds, and unanswered direction questions. It is
evaluated from the projection state at each assembly and returns empty text once any goal exists,
when there is no session, for subagent sessions (`header.delegationDepth > 0`), when
`intent_alignment` is unavailable in that scope, or when the state cannot be read or is an unknown
newer format. Registering it neither changes projection state nor writes plugin records; DSH may
record its normal `system/message` section admissions in the session log. It does not intercept,
wrap, or block tools and adds no model call, turn, inbox message, timer, or polling.

The tool guidance and the conditional reminder are model-facing advice, not enforced host behavior.
Offline bridge tests check the tool behavior, the reminder's state conditions, and assertions on
the guidance text; they do not prove that a real model follows it.
The same applies to the direction guidance: the model is told to report material choices and
operations, pause affected risky work for the actual decision and required approvals even when
recording fails, respond to delivered feedback, and label claims as AI-reported. The plugin does
not enforce that pause, detect every action, or verify a response. No real-model or live desktop
behavior is claimed for this update before it is tested. The initial user message still only
records the raw request. Until a goal actually exists, the dock and pane show the short waiting
copy only while the turn is running and switch to the neutral after-turn copy once it ends;
neither state creates or saves a goal.

### Opt-in evidence pilot (released in 3.4.0)

`dsh-myintent@3.4.0` includes the optional, off-by-default pilot (`evidencePilot: false` in
`src/config.js`); earlier releases, including 3.3.0, do not. Classic mode is unchanged.
Enabling the pilot requires explicit configuration and a plugin reload; the plugin settings card
shows **Try correction alerts** / **试用纠偏提醒** with the separate toggle **Try change and
failure alerts** / **试用改口与失败提醒**, off by default, and tells the user that a reload is
required after saving.
If the host lacks the required hooks or pilot registration fails, the plugin falls back to classic
mode and never claims the pilot is active.

- **Reduced automatic prompting, same core rules.** Pilot mode registers the `intentRouter`
  projection with state version `3` and `wire.summary: false`, while `core` still runs the
  existing `src/projection.js` and `contract.decide`. The tool uses the shorter
  `PILOT_GUIDANCE` in `src/tool.js`, which asks the model to use `intent_alignment` mainly for
  deliverables or requirement changes while keeping the same authority, tool-shape, safety and
  privacy rules as classic guidance. Its `read` returns review status and prior claim ids/results
  only; prior evidence text is not exposed to the model. The conditional first-draft reminder is
  not registered in this mode. Classic mode
  keeps the v2 projection and state format. A session that wrote v3 pilot state should not be
  continued with an older plugin.
- **Read-only observation.** `src/observation.js` replays DSH session events alongside the core
  state and keeps a bounded `watch` (at most `64` pending and settled target tool-call records in
  total). It recognizes only `write`, `edit`, `apply_patch`, `pwsh`, `job_output`, and `job_kill`;
  classifies completed, error, and uncertain outcomes conservatively; and records malformed,
  duplicate, mismatched, or overflowed receipts for recognized target calls as `unknown` (unrelated
  results with unknown call ids are ignored). A user correction marks
  currently non-empty criteria for re-checking in the display. Previously claimed `met` or
  `missed` results stay in the authoritative state but are shown as `unverified`, with the old
  claims listed under `advice.priorClaims`. `advice` has the fixed shape
  `{ v, needsReview, priorClaims, attemptIssue, unavailable }` and never changes requirements,
  checks, receipts, guard facts, logs, or permissions. Seed/restart events reset the watch;
  malformed watch data and incompatible or unavailable states degrade to `unavailable: true` rather
  than guessing, while bounded inherited prefixes are consumed by count and clear when exhausted.
  Hostile or malformed input whose content cannot be read safely also degrades to unavailable;
  observation never turns such an error into a confident "no correction" result.
- **Conservative next-step reminders.** When the host exposes them, `src/intervention.js` listens
  to `tools/result` and `agent/pre-step`. It keeps only a small in-memory classification, never
  tool input, output text, or files, and only for a tool call still pending in the projection;
  a live classification is merged only after its matching committed settlement is observed. Each
  pre-step awaits `next()` exactly once and, when a real requirement change or a relevant
  failure/uncertain outcome applies, appends at most one `user` message with
  `source.kind: 'myintent-advice'` and fixed advice text (re-check only related work; verify
  uncertain results and state the gap). It deduplicates by review sequence and risk key and skips
  subagents, non-root or unauthorized sessions, host/nested results, aborted steps, non-natural
  steps, hidden tools, unavailable or incompatible state, and panel corrections that would only
  repeat themselves. It never blocks a tool, mutates a result, retries, wakes the model, schedules
  a timer, or writes session/plugin records. The message is advice only: a model may ignore it,
  and no measured correction rate is claimed.
- **Interface and evidence.** The dock and pane consume pilot `view.advice` only when the pilot is
  enabled: stale check claims display as unverified with a review note, and prior correction or
  failure alerts use fixed bilingual copy, without raw tool output. Turning the pilot off restores
  the classic behavior; advice already delivered to a conversation stays in its log. Offline tests
  cover watch replay, conservative downgrades, bounded live classification, pre-step advice
  gating and deduplication (including real-host continuation steps without a new user message),
  client rendering structure, the settings toggle, a temporary real workspace, and replay of
  recorded session shapes; they do not establish a live browser, host, or model outcome.

## Interface behavior

**Version 3.4.0 interface.** Source inspection and offline tests with a lightweight React tree do
not establish live rendered pixels, contrast, or screen-reader output. [Release status](#release-status)
records the environment and limits of the checks actually performed. The 3.0.0 interface and
earlier are historical.

The client registers:

- a `conversation.input.dock` list entry (`id: dsh-myintent`, order `30`) that shows the
  always-available strip while the pane is not visible, with a guided entry button and the existing
  mode selector;
- a second `conversation.input.dock` entry (`id: dsh-myintent-welcome`, order `31`) rendering the
  first-use support card (“We’d appreciate your support” / “希望得到您的支持”). When `react-dom`'s `createPortal` is available it mounts on
  `document.body` above the host layout; otherwise it renders in place. Dismissal is stored in the browser under
  `dsh-myintent.welcome.v1`; it is not written into a session, projection, or DSH settings file.
  If browser storage is unavailable, dismissal still hides the card for the current mounted view;
- a `sidebar.right.pane.tab` entry with key `dsh-myintent` and one sidebar tab type whose
  kind is `intent-router`.

Both use the same editor content. The panel and strip are disabled without a session id, so no
old session is written when no main session is on screen.

- **First-use support card.** The welcome slot renders a modal card above the page when this
  browser has no stored dismissal (`dsh-myintent.welcome.v1`). “Star on GitHub” is a plain link to
  the public repository with `target="_blank"` and `rel="noopener noreferrer"`; it does not send
  a chat message, save an intent, or wake the AI. The card says “We’d appreciate your support” /
  “希望得到您的支持”, and “Your support helps the creator keep improving this plugin. Please
  consider starring it on GitHub—it only takes a moment.” / “您的支持能让创作者持续优化这个插件。
  欢迎到 GitHub 点个星，只需一小会儿。”. “Maybe later” / “以后再说”, the close button, Escape, or clicking
  the backdrop dismisses the card and stores the dismissal locally. If storage is unavailable,
  dismissal still hides the card for the mounted view. While open, focus starts on the GitHub
  link, Tab and Shift+Tab stay within the card's controls, and focus outside it returns to the
  link; closing restores the element focused before opening when it is still connected. It uses
  the same host theme tokens as the pane. It is a separate dock entry, so it never replaces the
  intent strip or another plugin's slot.
- **One entry, two layers.** The collapsed strip shows the most important change; the pane is the
  expanded view. When direction records exist, the current approach comes first, while the
  requirements stay available under a collapsed "Your requirements · <goal>" group; editing or a
  pending undo opens that group. The old goal section is no longer required to be the only large
  type focus. With no direction records, topics, or history, the earlier first-use, waiting,
  after-turn, proposal, editing, and evidence flows are unchanged, and no direction field is
  invented.
- **Collapsed reminder.** Without a focus topic, the strip keeps its original prefix, optional
  source badge, single-line goal/boundary summary, pending marker, entry button, and mode select.
  With a current topic it shows the stage and risk in words and an icon (for example "AI plan",
  "Action reported by AI. Check its impact.", "AI reports partial completion", "AI reports
  failure. Some changes may have taken effect.", "Outcome unknown", or "Plan withdrawn. Past
  actions are not undone."), the consequence, a count of other topics and proposals, and one named
  action such as "Change the ranking", "Ask AI to verify saving", "Ask AI to check the impact", or
  "View current approach" for long or feedback-bound items. Opening, selecting, typing, or
  cancelling never saves, sends, or wakes the AI. A visible pane is not duplicated. Without a
  session the strip stays disabled; while loading it keeps the loading copy. The waiting and
  after-turn copy is unchanged when no goal exists.
- **Focus order.** The pane and strip share one focus choice. Pending irreversible plans come
  first, then reported partial, failed, or still-unverified impacts, then undelivered or
  unanswered feedback, then gaps and missed checks, then other changes. Unread comes before seen
  at the same level and newer before older; ordinary progress does not displace an older
  unresolved risk. Folding a risk leaves a compact reminder until it is revisited. A pending
  proposal stays visible and is not hidden behind the reminder. The
  text says "Only recorded highlights appear here. Some may be missing." and never reports a
  green overall "safe" score.
- **Expanded current approach.** The selected topic shows its stage label, subject, and
  consequence as the main heading; the previous summary when different ("Before"), the current
  summary ("Current approach"), and an alternative when recorded. It also shows a warning that
  feedback does not stop, approve, or undo actions and other work may continue, the unknown-impact
  pause when checks are blocked, and the absence of criteria when none exist. Reason, alternative
  evidence, and related checks sit under "Reason and evidence", labelled as AI-provided and not
  your acceptance. Other topics open from "N more changes", grouped by topic key; "Recent
  changes" groups archived summaries with their first/last value and count. Topics and archived
  views are marked "Inherited from the original conversation" or "Based on previous
  requirements" where applicable; unresolved earlier impact stays visible as "Earlier impact to
  verify".
- **Feedback and drafts.** The primary action opens an in-place feedback editor for that topic.
  "Change this approach only" changes how the AI works, not your requirements. The optional
  "Add a required outcome" or "Add a constraint" path offers a boundary or outcome with the full
  preview "Keep existing requirements and check again after adding: ...", and only an explicit
  confirmation sends a separate requirement edit. A new message warns "This replaces your last
  feedback. Sent messages cannot be recalled."; the replaced feedback and any late reply never
  attach to the new one. Sending uses the latest versions; plain "Send feedback" queues a message
  without waking, and "Send and wake AI" explicitly steers the running turn. Feedback status uses
  words and icons: "Delivery not yet confirmed", "Queued. Work may continue.", "Not delivered",
  "Delivered. Waiting for a reply.", "No reply this turn", and "AI replied. Check the result."
  Resend is offered only for feedback confirmed not delivered or still unanswered. An AI impact
  reply is shown as a reply, not proof that work changed or stopped.
- **Draft safety and errors.** Drafts keep their starting revision and are isolated by session
  and topic. They survive switching layouts and are cleared on a matching receipt, explicit
  cancellation, or plugin unload. An archived topic cannot receive new feedback: resume its
  draft and compare with a current approach or explicitly add a requirement instead.
  Enter inserts a newline and IME composition does not submit; Escape cancels and returns focus.
  A changed topic says "The approach or requirements changed. Compare them first. Your draft is
  here." while keeping the draft, and never replays it automatically. New important changes show
  "Another important change needs attention" for an explicit switch without stealing an edit in
  progress. Version conflicts, permission and
  session problems, invalid input, duplicate requirements, missing items, pending differences,
  reused operation ids, queued resends, cancellation, and send failures map to distinct safe
  messages. Sensitive-looking direction input is rejected with "Summarize the change without
  paths or sensitive details." / "请只写做法和影响，去掉路径和敏感内容。" without echoing it;
  that filter is not a guarantee against disclosure. Send failures keep the draft so the user can retry; other editing
  errors keep it and offer Back to comparison or Dismiss. An unknown newer record shows the
  read-only notice "Some records cannot be restored. Continue in a new conversation."
- **Requirements, proposals, and checks.** Goals, outcomes, boundaries, criteria, questions,
  source labels, semantic `<del>`/`<ins>` proposal comparisons, Keep/Use/Edit choices, More →
  Remove/Undo, restart/remove previews, mode, receipts, resend, and history remain reachable.
  Saving a requirement edit invalidates affected checks and archives direction topics as based on
  old requirements. Pending proposals stay ahead of the requirement list. A changed item clears
  its pending suggestion; rejecting one draft still offers undo. The check summary counts current
  criterion results, not completed work, using symbols and words as well as color. Missing or
  expired results are unchecked; when impact is unknown, the bar explains that prior checks do
  not count until the scope is clear and shows results as unverified. No criteria shows "No
  criteria yet. Add one below." Opening the summary focuses the first missed or first current
  criterion, and evidence opens under each checked row. "AI reports a match. Verify it yourself."
  and "AI found a mismatch" are AI reports, never user acceptance.
- **Waiting, after-turn, and empty states.** Before the first request the pane offers "Write the
  goal" / "写下目标", a short draft guide and example, and no waiting copy. On a first request
  without a goal, while the turn runs, the pane shows "No need to fill it in first. AI will write
  its understanding." / "不用先填，AI 会写出对你的理解", the full honest note "Once the AI starts
  working on the task, its understanding will appear here and keep updating. A pure explanation or
  a clarifying question may not get its own record. You can add your understanding at any time to
  guide the AI better." / "AI开始处理后，会把对任务的理解写在这里并持续更新；如果只是问答、解释或还在澄清，也可能不单独记录。你随时可以补充自己的理解来引导AI。", and only the
  secondary "Add my understanding" / "补充我的理解" action. Once the turn ends without a goal, it
  switches to "No intent recorded for this turn" / "这一轮还没有写下意图" with a neutral
  explanation and the same secondary action; neither state promises a draft within minutes. The dock
  text shows "The AI's understanding will appear here once it drafts one" / "AI 理解任务后会写在这里" while waiting,
  and its note repeats the full waiting or after-turn sentence below the strip. While loading, a CSS-only
  spinner is hidden from assistive technology.
- **Accessibility and theme.** Native buttons, details, selects, radios, and textareas are used.
  Focus stays visible; opening a topic moves focus to the approach region; editors receive focus;
  an undo prompt focuses its confirm button; errors scroll into view and return focus. One polite
  live region announces only a newly added concern, and local save/send failures are announced in
  place. Risk is never carried by color alone. Colors use host `--dsw-alias-*` tokens through
  local `--ir-*` aliases and `color-mix`; no literal theme colors are introduced. Typography and
  spacing inherit the host; controls keep at least 36px height and coarse pointers raise hit
  areas to 44px. Containers narrow in the same way for sidebar and inline use; long consequences
  wrap, and the 600/520/380px breakpoints reduce spacing and settings first. Motion is limited and
  disabled under `prefers-reduced-motion`. Actual widths, themes, zoom, focus order, and
  screen-reader output still require a rendered window check.
- **Coexistence and cleanup.** The projection ignores unrelated events, team messages, task
  titles, file/terminal tabs, and model/tool events that are not this plugin's own. The client
  does not replace other dock entries or tabs. Unmount removes subscriptions and pane visibility.
  Switching sessions isolates drafts, selection and folded markers in memory; plugin disposal
  clears them. The intent UI has no timers or polling; the only background timer belongs to
  automatic updates and stops with the plugin.

### Automatic updates

The host does not update plugins by itself. `dsh-myintent` does so through the host's public
plugin-manager interfaces:

- **Preference.** `src/config.js` declares `autoUpdate` as a boolean Schemastery `Config` field,
  default `true` and `volatile()` so DSH's settings form writes it live. The host persists it in the
  profile's plugin config row; no new file, session event, or content store is created. The settings
  card registers through `configForms` in `plugins.bundle.config` under key `dsh-myintent`, reads
  the live value, and writes changes through the host form's `mutate` API. If the form has not
  loaded or the write fails, the switch stays unchanged and reports the failure.
- **Schedule.** After the plugin applies and the scheduler has started, the first check is
  scheduled for 30 seconds later; subsequent checks run every 6 hours. Failed checks or installs
  retry with backoff from 1 minute up to 30 minutes. Checks do not overlap, and timers are cleaned
  up when the plugin disposes. Turning the switch off takes effect at the next scheduled wakeup:
  no new check or install starts, and an already-running check or install is allowed to finish.
- **Eligibility.** A candidate must come from the host `pluginManager` service returned by
  `ctx.get('pluginManager')`: `listVersions('dsh-myintent', undefined, signal)`. It must carry the
  `latest` dist-tag, be a non-prerelease, non-deprecated stable version
  newer than the running version, and be reported compatible. Incompatible versions, other tags,
  prereleases, and non-bundle targets are skipped. A host that does not expose these interfaces is
  reported as automatic-update-unavailable and stays on manual updates; the rest of the plugin is
  unaffected.
- **Install and outcome.** The chosen version is installed via
  `pluginManager.updateBundle('dsh-myintent', version, { requestId })`; when the listing supplies a
  registry string, it is passed as `request.registry`. Success logs whether
  the host applied it immediately or requires a restart, and automatic checks stop for that process
  so the same update is not started twice. Failures log a short bounded code/target-safe reason
  (never the full URL, timeout identity, credential, or stack); the retry timer handles the next
  attempt. Manual updates remain available on the Plugins page.
- **Network and privacy.** Update checks and downloads go only through the host plugin manager
  (normally to the configured npm registry); the plugin makes no independent registry request,
  telemetry request, or analytics call. Update metadata is not added to session records or intent
  state.

## Data, authority, and privacy

- **Session content stays in DSH.** Intent state, history, evidence references, and impact notes
  live in the session projection derived from the DSH log. The direction topics,
  archived snapshots, and feedback delivery records are derived there too. The plugin adds no
  analytics, telemetry, external service request, or separate content store of intent data. The
  only outside request is automatic-update metadata/downloading through the host plugin manager
  when the switch is on. Feedback exists only as a
  local draft until sent; once sent, its text and delivery messages become part of DSH session
  messages and logs. Input may already be in session logs, and the sensitive-text filter is not
  a guarantee against disclosure.
- **Calling authority.** The `/ir-intent` command authorizes the actual calling agent through the
  host agent tree and refuses subagents, forged session payloads, and cross-session writes. The
  tool authorizes the actual executing session's root agent and refuses subagent execution.
  Writes are serialized per session and re-checked after an asynchronous wait; stale baselines
  conflict instead of overwriting. Feedback and feedback resend are command-only user actions;
  a delivered feedback message does not carry execution permission. The plugin does not change
  DSH permissions or approvals.
- **User vs AI.** The AI cannot perform user-only actions, confirm itself, unlock protected
  items, or bypass the host command for ordering, removal, restart, mode changes, or feedback.
  `report` records a plan, action, outcome, or gap as AI-provided information; `respond` is only
  a reply. Neither grants permission, changes requirements, stops other work, or proves that an
  action completed. The pane's confirmation is not host tool approval and does not answer a
  separate host question card. Sending feedback does not pause or undo the affected action;
  required approvals still come from the host.
- **Trust boundary.** Text, references, and evidence are model/user-provided data shown as
  escaped plain text; the UI never executes references, opens URLs automatically, or injects HTML.
  A report, response, or check with evidence is still an AI report, not independent proof or a
  system confirmation; confirm important facts at the source. Records from an unknown newer
  format stay read-only and accept no new writes.
- **Scope.** Installing the plugin affects every session in that DSH profile, not only one
  project. That is ordinary profile-plugin scope. Disabling or uninstalling it does not delete
  DSH sessions or their logs; historical intent data remains part of session records.

## Install from npm, verification, and recovery

### Release status

**Published 3.4.0 — 2026-12-31.** npm `latest` is `dsh-myintent@3.4.0`, and the public, non-draft,
non-prerelease, latest GitHub Release is
[dsh-myintent@3.4.0](https://github.com/angel291592/dsh-myintent/releases/tag/dsh-myintent%403.4.0).
The annotated tag object `8eaf915b9a919371e3b98d64dee51ba60376fb9e` peels to commit
`cca6c21f8cff530b96ce33df14c7641bc783d996`. [CI run 52791847830](https://github.com/angel291592/dsh-myintent/actions/runs/52791847830)
passed offline-gate on that full commit, and [release run 52792089156](https://github.com/angel291592/dsh-myintent/actions/runs/52792089156)
completed attempt 1 with every step successful, including raw-blob build, npm Trusted Publishing,
registry verification, and GitHub Release publication.

- **Published artifact and provenance.** npm reports 18 files; the downloaded public tarball is
  93,682 bytes with SHA-256
  `f3ab1a3702fa99af25459532596902cbedeb7c1abd9a15d6b5723ea4edb982d7`, SHA-1
  `189165ccdfdfc05dd106001ec2d8342b116d9499`, and integrity
  `sha512-+tKZ0R6c1XDBRkoiDDXsKtGz7xbm08xqAh95TjbkEtOKncKkFOIqu0ztdmhiyS1dMAjWtSugyNmG3iXjq/40ZA==`.
  The GitHub Release asset has the same name, size, and SHA-256 digest. npm names `GitHub Actions`
  (`npm-oidc-no-reply@github.com`) as the publisher; the SLSA provenance names repository
  `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@3.4.0`, commit `cca6c21f8cff530b96ce33df14c7641bc783d996`, and invocation
  `https://github.com/angel291592/dsh-myintent/actions/runs/52792089156/attempts/1`. The tag content
  digest is `199f9025bb6c40319b4500c931dbd983113ae4bba8067e0423585bdf39271a97`; the provenance
  subject SHA-512 digest
  `fad299d11e9cd570c1464a220c35ec2ad1b3ef16e6d3cc6a021f794e36e412d38a9dc2a414e22abb4ced766862c92d5d3008d6b52ba0c8d986de25e3abfe3464`
  matches the downloaded tarball.
- **Candidate tests and isolated official-CLI installation.** The packaged candidate is commit
  `913ffef8eae00f5f5cc2d89651f8bf588e9f0278`; the final tagged commit adds documentation and
  release records only, and rebuilding its tarball reproduced the same 18-file, 93,682-byte digest.
  Twelve syntax checks, all eight Node suites (**156/156**), the offline documentation and
  front-matter checks, `git diff --check`, and a separately written acceptance suite frozen before
  the final fixes (**32/32** across five files) passed. A packaged DeepSeek Harness `0.4.0-rc.2`
  host with a local scripted model endpoint loaded the pilot, injected its guidance, delivered the
  reminder in an outgoing model request, allowed the tool call to complete unblocked, and kept
  classic mode unchanged. The official DSH `0.4.0-rc.2` CLI installed both the candidate tarball
  and the public npm package into fresh process-local profiles: the manifest reported version
  `3.4.0`, engine range `^0.3.0-rc.5 || ^0.4.0-rc.1`, and 18 files; `client.js` SHA-256 was
  `87694d31f0eda25dc3d439e2633f61218f6b64c890b908b7278b7c0cf0b77f06`, `src/observation.js`
  SHA-256 was `e0d803514cd605a4dfe80e3a53d8b93664f57a3aa5b040a5c39c4c1c8e2bb033`,
  `src/intervention.js` SHA-256 was
  `234450a4d6beeaf4793083b2d43d73db17ca75e7e444123b52970adf114308f9`, and `--dump-config`
  included the `dsh-myintent` layer. Removing the plugin cleared the dependency and layer. Full
  details are in the [3.4.0 release notes](releases/dsh-myintent@3.4.0.md).

**Published 3.3.0 — 2026-12-27.** npm `latest` is `dsh-myintent@3.3.0`, and the public, non-draft,
non-prerelease, latest GitHub Release is
[dsh-myintent@3.3.0](https://github.com/angel291592/dsh-myintent/releases/tag/dsh-myintent%403.3.0).
The annotated tag object `33dcae7dbb2fb4196d74600fc3645d6d6288222d` peels to commit
`9582464acc2de7bc35a65f57ad150a016173eeb5`. [CI run 52094601966](https://github.com/angel291592/dsh-myintent/actions/runs/52094601966)
passed offline-gate on that full commit, and [release run 52094723408](https://github.com/angel291592/dsh-myintent/actions/runs/52094723408)
completed attempt 1 with every step successful, including raw-blob build, npm Trusted Publishing,
registry verification, and GitHub Release publication.

- **Published artifact and provenance.** npm reports 16 files; the downloaded public tarball is
  80,797 bytes with SHA-256
  `234449eb61a7a5bdbc1f6def0320986cfe7072fca70110c341ef036a8bccdf17`, SHA-1
  `c69fb6f320e9e60f6b58dc54c6da835f3483ac74`, and integrity
  `sha512-8JbS+6OKOrOUDLn6HGIav+0K7nZ7O7z3Bcp+416i9xGTXNyTbs+tpjLwWaFc47ATko37WyaLAye1UHsHKnxoQA==`.
  The GitHub Release asset has the same name, size, and SHA-256 digest. npm names `GitHub Actions`
  (`npm-oidc-no-reply@github.com`) as the publisher; the SLSA provenance names repository
  `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@3.3.0`, and commit `9582464`. The tag content digest is
  `cea9af43b74d6dd9e13cd5e76df6f45cf8a4cc548a7f1c8667c530dfe66e9fbe`.
- **Candidate tests and isolated official-CLI installation.** The packaged candidate is commit
  `27dd9e981a3449950ccec8086e2a5024d1be5de7`; the final tagged commit adds documentation and
  release records only, and rebuilding its tarball reproduced the same 16-file, 80,797-byte digest.
  Ten runtime/helper syntax checks, all five pre-release Node suites (**124/124**, including 16
  updater cases and the registered plugin-entry test), the release-helper checks (**5/5**), the
  Python self-test, documentation and front-matter gates, and `git diff --check` passed. The
  official DSH `0.4.0-rc.1` CLI installed both the candidate tarball and the public npm package
  into fresh process-local profiles: the manifest reported `3.3.0`, engine range
  `^0.3.0-rc.5 || ^0.4.0-rc.1`, 16 files, and `client.js` SHA-256
  `f0c5d4188627d970295c92c545f23d9c4ecdd3a679294ce29664aea5342c1fbf`. In a real browser trial the
  settings card defaulted to on, switching off persisted across a reload, switching on saved, and
  the new support-card copy appeared. A real replacement by a newer stable version could not yet
  be observed because 3.3.0 is the newest stable; the deterministic plugin-manager tests cover that
  path, and the next stable release will exercise it in the background. Full details are in the
  [3.3.0 release notes](releases/dsh-myintent@3.3.0.md).

**Published 3.2.0 — 2026-12-27.** npm `latest` is `dsh-myintent@3.2.0`, and the public, non-draft,
non-prerelease, latest GitHub Release is
[dsh-myintent@3.2.0](https://github.com/angel291592/dsh-myintent/releases/tag/dsh-myintent%403.2.0).
The annotated tag object `73c4cb7d3fc97dcd4b9b249b39d7b479795c5740` peels to commit
`42f822bab97f44da0c0932bfd972fb6d2a7cba5d`. [CI run 52080272942](https://github.com/angel291592/dsh-myintent/actions/runs/52080272942)
passed offline-gate on that full commit, and [release run 52080389791](https://github.com/angel291592/dsh-myintent/actions/runs/52080389791)
completed attempt 1 with every step successful, including raw-blob build, npm Trusted Publishing,
registry verification, and GitHub Release publication.

- **Published artifact and provenance.** npm reports 14 files; the downloaded public tarball is
  73,322 bytes with SHA-256
  `787405b1cc258f256f8906c0be23471ac19d9de9048ddedbc41e29217615abca`, SHA-1
  `5da88b311daa39ab7dc7dc03cf2d46d34729287b`, and integrity
  `sha512-f4xxRmHfF15b62E/Mv6rLRwGQic/bBDyiDzBu91z4hfmtfd26/n9MxTPrB7u5BiJ5r1W8aNkJpB9G0k6ykyj6w==`.
  The GitHub Release asset has the same name, size, and SHA-256 digest. npm names `GitHub Actions`
  (`npm-oidc-no-reply@github.com`) as the publisher; the SLSA provenance names repository
  `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@3.2.0`, and commit `42f822bab97f44da0c0932bfd972fb6d2a7cba5d`. The tag
  content digest is `47a24dd49568b436a8d7dd99dcb92158908f8a9559f09db468b5078e9d91e3e3`.
- **Candidate tests and isolated official-CLI installation.** The packaged candidate is commit
  `3529d0e8155fced02be57051bb1321684558a027`; the final tagged commit adds documentation and
  release records only, and rebuilding its tarball reproduced the same 14-file, 73,322-byte digest.
  Eight runtime/helper syntax checks, all five Node suites (**109/109**: 104 runtime and UI tests
  plus 5 release-helper tests), the Python self-test, front-matter and documentation gates, and
  `git diff --check` passed. The official DSH `0.4.0-rc.1` CLI installed the candidate tarball into a
  fresh process-local `DSH_HOME` profile: the manifest reported `3.2.0` with engine range
  `^0.3.0-rc.5 || ^0.4.0-rc.1`, 14 files (including `src/reminder.js`), `client.js` SHA-256
  `4a40274e3d44fd1e1dd623116386a93545a555bacb528a7336c10096bf39e029`, and `dsh-myintent` in the
  profile's bundle list. Removing it cleared the dependency, bundle entry, installed package
  directory, and lockfile reference. A second isolated profile installed the public npm package
  through the official CLI; its dependency list, manifest, engine range, 14 files, and `client.js`
  digest matched, and `npm pack` returned the published tarball size and digests above.
- **Rendered browser check.** On an isolated DSH `0.4.0-rc.1` web profile (headless Chrome, Chinese
  desktop UI at 1418×902), empty browser storage showed the welcome card, the GitHub link exposed
  `https://github.com/angel291592/dsh-myintent` with `_blank` and `noopener noreferrer`, initial focus
  landed on the Star link, and Tab/Shift+Tab cycled among the three controls. Escape, “Got it”, and a
  backdrop click dismissed the card; closing stored the dismissal and a reload did not show it again.
  The modal sat above the host layout while open, and the intent panel opened normally after
  dismissal. Light and dark host theme tokens were checked in the rendered card. Screen-reader
  announcements, a real mobile device, and every browser were not tested.

**Published 3.1.0 — 2026-12-24.** npm `latest` is `dsh-myintent@3.1.0`, and the public,
non-draft, non-prerelease, latest GitHub Release is [dsh-myintent@3.1.0](https://github.com/angel291592/dsh-myintent/releases/tag/dsh-myintent%403.1.0).
The annotated tag object `b6c6539272c5945c5e9779e7fa4a7c07e37578ad` peels to commit
`fc78df2e61e987a29d4afbb6d3a4a38b6106c544`. [CI run 51498301358](https://github.com/angel291592/dsh-myintent/actions/runs/51498301358)
passed offline-gate on that full commit, and [release run 51498429848](https://github.com/angel291592/dsh-myintent/actions/runs/51498429848)
completed attempt 1 with every step successful, including raw-blob build, npm Trusted Publishing,
registry verification, and GitHub Release publication.

- **Published artifact and provenance.** npm reports 14 files; the downloaded tarball is 70,642
  bytes with SHA-256 `056881d13795cb51c378519ba5c166f5c4b54bcd2f792ed10a8a89e81f45500f`, SHA-1
  `91f6e5af17b23b49a8f69865b9d57c89e1d418a3`, and integrity
  `sha512-KXkL+HeJegRF8is0x7xZLCwMQlvO+ywy8h5hiiNahkaLS7qAzdTrpJaD3kkDucuaY1L2Xf1LJ8f/dztYJtAOcA==`.
  The GitHub Release asset has the same name, size (70,642 bytes), and SHA-256 digest. npm names
  `GitHub Actions` as the OIDC publisher; the SLSA provenance names repository
  `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@3.1.0`, and commit `fc78df2e61e987a29d4afbb6d3a4a38b6106c544`. The tag
  content digest is `d19c21e564a0e230d7e82e5d12167c0d11005e0e090f54e5d72a8b1ccef5d4c0`.
- **Fresh installation from the public registry.** A new process-local DSH `0.3.0-rc.5` profile
  installed `dsh-myintent@3.1.0` from npm with the official `dsh plugin` CLI. The manifest showed
  version `3.1.0`, `engines.dsh = ^0.3.0-rc.5`, and 14 files; `client.js` had SHA-256
  `f605bdb96ee5e93ba4f2a559d19dbaeab46222824b1668686a492511b4ccf568`, `src/reminder.js` was present,
  and the composed configuration included the `dsh-myintent` layer. Removal succeeded and the
  package directory, manifest dependency, and composed layer were gone. No daily profile was
  modified by this check.
- **3.1.0 build and offline verification.** On Windows, the candidate passed eight runtime/helper
  syntax checks, all five Node suites (**103/103**), the Python self-test, frontmatter,
  documentation checks, and `git diff --check`. `scripts/release.mjs build` from `fc78df2`
  reproduced the published tarball identity above.
- **Real-model spot checks and their limits.** Three runs on the final candidate used DSH
  `0.3.0-rc.5` in an isolated headless test home/profile and a currently configured
  `deepseek-v4.1-flash` route. An earlier trial caught a timing issue: DSH assembles the system
  prompt before committing the new user message to the projection, so a reminder gated on an
  already-projected request was absent on the first step. The section was corrected to cover root
  sessions with no goal yet (subagents excluded) and re-tested:
  - A clear Chinese text-deliverable request first called `intent_alignment` `read`, then
    `propose` on step 2 before any other tool, then verified with `read` and `check`; the
    projection held seven AI-authored items. The first system message contained
    `myintent:first-draft-reminder` at order 602; after the goal existed, DSH recorded the
    withdrawal notice “The earlier instructions from myintent:first-draft-reminder no longer apply.”
  - A greeting produced no tool calls and a normal reply; its projection kept zero items and
    created no placeholder goal.
  - A file-deliverable request again called `intent_alignment` `read` and `propose` before `read`,
    `glob`, and `apply_patch`. Those ordinary tools completed normally, `notice.md` was created and
    read back, and `sample.txt` stayed intact; the projection held a seven-item AI draft and two
    AI-reported checks.

  These are single-run observations on one configured route, not a guarantee that every model or
  request obeys the reminder. Subagent exclusion and unavailable-tool behavior are covered by the
  offline fake-host tests, not a live subagent run. Rendered desktop pixels, keyboard and
  screen-reader behavior of the changed copy were not re-verified in a live window; client tests
  establish copy and structure only. Those checks did not modify the daily desktop profile.
- **Daily desktop profile, updated after verification.** The running desktop profile was then moved
  from 3.0.0 to the published 3.1.0 through the official plugin manager (remove, then install; both
  reported `applied`). The profile dependency and installed manifest name `3.1.0` with
  `engines.dsh = ^0.3.0-rc.5`; `client.js` SHA-256
  `f605bdb96ee5e93ba4f2a559d19dbaeab46222824b1668686a492511b4ccf568` matches the public artifact,
  and `src/reminder.js` is present. In a live desktop session with no goal yet, the next model step
  received the conditional reminder; the model called `intent_alignment` `read` then `propose`, and
  the projection then held nine AI-authored items. After the goal existed, DSH recorded “The
  earlier instructions from myintent:first-draft-reminder no longer apply.” This is one local live
  observation, not a guarantee for every model or request.

Historical record for 3.0.0 and earlier follows. **3.0.0 was published on 2026-12-21.** npm
`latest` was then `dsh-myintent@3.0.0`, and the public,
non-draft, non-prerelease GitHub Release was [dsh-myintent@3.0.0](https://github.com/angel291592/dsh-myintent/releases/tag/dsh-myintent%403.0.0).
The annotated tag object `48452446bfe0775595f739cc6640b29555099a15` peels to commit
`0cc88ef6bc827823278a763fa01c994be617cb96`. The [CI run](https://github.com/angel291592/dsh-myintent/actions/runs/50763889101)
and [release run](https://github.com/angel291592/dsh-myintent/actions/runs/50764100927) both
completed successfully on attempt 1, including the release workflow's syntax, plugin, release-helper,
raw-blob build, npm publish, registry verification, and GitHub Release steps.

- **Published artifact and provenance.** npm reports 13 files and 69,369 bytes. The downloaded
  tarball has SHA-256 `941a270e1e9a922cdc0a8e90d89a93d16fed67dc77fe151409905b771c7af753`, SHA-1
  `8774117e6e4f3837d36887159c7304248b611efd`, and integrity
  `sha512-P7iZg0Zsh3Tk2Cajoo/MpRFXYy8tQO00bwYjAkU6Eqta3sGP1xDJ0l2cq30YtSpyLyzwXcY7PEti86ly5IcJ9g==`.
  The GitHub Release asset has the same name, size, and SHA-256 digest. npm metadata names
  `GitHub Actions` as the OIDC publisher. The SLSA provenance names repository
  `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@3.0.0`, and commit `0cc88ef6bc827823278a763fa01c994be617cb96`; its
  subject digest is SHA-512 `3fb89983466c8774e4d826a3a28fcca51157632f2d40ed346f062302453a12ab5adec18fd710c9d25d9cab7d18b52a722f2cf05dc63b3c4b62f3a972e48709f6`.
- **Fresh installation from the public registry.** A new process-local DSH `0.3.0-rc.4` profile
  installed `dsh-myintent@3.0.0` from npm using the official `dsh plugin` CLI. The installed
  manifest showed the expected version and 13 files, `client.js` had SHA-256
  `596af57bfff4ef866f3b1647b2e67413298240e5ee39ab5728a6db341e2c81b1`, and the composed configuration
  included the `dsh-myintent` layer. Removal succeeded and the package link, manifest dependency,
  and composed layer were gone. The local candidate tarball passed the same install/remove check.
  No daily profile was used for installation or testing.

**3.0.0 build and offline verification.** The packaged content is identical to the audited
`f57e9eed72a0f0646df80b811623a242b3b38a10` build; the later documentation commit changed no packaged
file. On Windows, the build passed seven runtime/helper syntax checks, all five
Node suites (**101/101**), the Python self-test (175/175), frontmatter, documentation checks,
and `git diff --check`. `scripts/release.mjs build` rebuilt the published artifact identity above;
its tag content digest is `4dfc303883ca180cf91ab9b73f8a8968c13abdf5b3239dc6d63f9d2abf1902c1`.

- **Real-model spot checks and their limit.** A greeting and an advisory ordering request ran
  through a currently configured real model route in an isolated `0.3.0-rc.4` headless profile.
  Neither used intent tools. A clear fictional cleanup-plan task with two same-name contracts
  recorded AI-authored requirements, reported a planned consequential choice about possibly
  losing a signature page, wrote only the new plan file in an isolated scratch directory, read it
  back, and submitted evidence-bearing AI checks. The stored direction had `direction.rev = 1`,
  one planned choice topic with its alternative and affected criteria, and three `met` AI-reported
  checks. Before succeeding, the model made four malformed intent-tool calls in the same run and
  spent 16 model rounds in total. The tool guidance and invalid-argument replies were then made
  explicit about permitted fields, nested `report`, and one corrected retry. **That revised wording
  was not re-tested against a live model before publication.** These are single-run observations,
  not reliability or safety-rate evidence; they do not verify the deleted-file scenario on real
  documents.
- **Rendered interface not verified.** The isolated web server loaded the candidate scripts, but
  automated observation of the new window returned only an empty accessibility structure and
  screenshot capture failed with `WINDOW_CHANGED`. A control web profile without this plugin
  behaved the same way in that browser window. Rendered pane/dock layout, pixels, contrast,
  responsive wrapping, keyboard focus, screen-reader output, and live feedback delivery in the web
  UI remain unverified for 3.0.0. Offline client tests establish structure only. The 2.0.0 desktop
  checks below are historical and are not evidence for this interface.

Historical record for 2.0.0 and earlier, as of **2026-12-18**, on Windows:

- **Published 2.0.0 (repository renamed to `angel291592/dsh-myintent`):** npm `latest` was
  `dsh-myintent@2.0.0`, and the public, non-draft, non-prerelease, latest GitHub Release is
  `dsh-myintent@2.0.0`. The annotated tag object `ea9998b3ffdf7e1f3eb5b6664b340207fabe437b` peels
  to commit `20b7aec03f94523e57f4ac265cadee2222b0a315`; its message contains exactly one
  `pack-content-sha256:0297c6f09d8c2749bd2f6227a02f4594d19d8e214d680a1a2f533bafe5af93b3` line.
  The [release workflow run](https://github.com/angel291592/dsh-myintent/actions/runs/50299068692)
  attempt 1 completed every step. npm and GitHub serve the same 13-file, 55,210-byte tarball with
  SHA-256 `d2b8f07b199465cbc42107c86a49ebcfbdf0988771d84dd43f52ac917d993c29`, SHA-1
  `14e0053f04488c35b97dfa7ca6e9768fdad2c781`, and integrity
  `sha512-2SVHXFyJMatLa+0lNYY2kKmGwe6iOAIPwPRKry0IUrNEPhHYtypIlc5+2l3OEje+edN99Patz5j5Yg5jr/P3jA==`.
  npm metadata names `GitHub Actions` as the OIDC publisher; its SLSA provenance points to
  repository `angel291592/dsh-myintent`, workflow `.github/workflows/release.yml`, ref
  `refs/tags/dsh-myintent@2.0.0`, and the same commit. The [CI run](https://github.com/angel291592/dsh-myintent/actions/runs/50259997326)
  also succeeded on that full commit.
- **2.0.0 verification:** seven runtime/helper files passed syntax checks; the five Node suites
  passed **83/83** (78 contract/projection/bridge/bundle plus 5 release-helper tests including the
  committed-byte package build); the Python self-test, frontmatter and documentation gates and
  `git diff --check` passed. A fresh isolated DSH `0.3.0-rc.3` profile installed
  `dsh-myintent@2.0.0` from npm, composed the `dsh-myintent` layer, held 13 files with `client.js`
  SHA-256 `2d1ab2e26c2986b5e9bc71835f2bc4796d75809090257587a1f72c47964b609d`, then removed the
  package and layer cleanly. The Windows desktop profile was switched through DSH's plugin
  manager to the published npm `dsh-myintent@2.0.0` (exact dependency, 13 files, matching client
  hash).
- **Live desktop interaction and limits:** In new fictional DSH `0.3.0-rc.3` desktop sessions the
  accessibility tree showed the redesigned pane and dock. During a pure greeting, the waiting title,
  exact Chinese sentence, and secondary "补充我的理解" action appeared while the turn was running
  (observed about 1.1 s), then switched after the turn ended without a goal to "这一轮还没有写下意图"
  and the neutral explanation (about 3.9 s). On a clear fictional order-export request, the waiting
  copy returned (about 0.8 s), and an AI draft then appeared (about 12.3 s) with the current
  understanding summary, check result, goal/outcome/boundary/criterion sections, conditional value
  note and history; hiding the pane showed the goal dock summary and mode selector. Final
  title-icon sizing, removal of the duplicated subtitle, and `role="status"` announcements are
  covered by the offline tests. Repeated screenshot captures reported that the window changed
  during capture, so no pixel capture is claimed; the old screenshots were removed and
  `screenshots.json` is empty.
  Pixel contrast in light/dark themes, narrow-width wrapping, English desktop rendering, coarse
  pointer sizing and screen-reader audio were not verified in a rendered window.
- **Plugin directory update (open at this writing):** [awesome-dsh-plugin PR #24400](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24400)
  replaces `data/plugins/angel291592__Intent-Router.yml` with
  `data/plugins/angel291592__dsh-myintent.yml`, updates its `url` and `name`, and keeps the
  `session` category and bilingual descriptions. The PR is open and mergeable; its upstream
  check was queued when this record was written, and the fork has no permission to merge it.
  Until upstream merges and rebuilds, the old directory page and its npm association can lag.

**Historical evidence for `dsh-intent-router` 1.1.0 and earlier** (old package name; retained as
history, not as a claim about `dsh-myintent` 2.0.0):

- **Historical — published `dsh-intent-router@1.1.0`:** npm `latest` was `dsh-intent-router@1.1.0`
  at the time of that release, and the public,
  non-draft, non-prerelease GitHub Release was `dsh-intent-router@1.1.0` on the annotated
  tag at commit `c043d28fce9f7daf0091a6336733565acc627287`. npm and GitHub serve the same
  13-file, 52,269-byte tarball with SHA-256
  `73776929de04a8ca0418f6cb5678921448516e443ed6ad2ff008a86254f425b7`, matching the annotated
  tag's `pack-content-sha256` `cf0e69b89c699cfa8b5aa96b69b4132efe5b0b918ae24286739f9d1c4203f398`.
  The [release workflow run](https://github.com/angel291592/dsh-myintent/actions/runs/50074763964)
  completed every step. npm metadata names `GitHub Actions` as the OIDC publisher and its SLSA
  provenance points to `.github/workflows/release.yml` at the tag. A fresh isolated DSH
  `0.3.0-rc.3` profile installed `dsh-intent-router@1.1.0` from npm, composed the plugin layer,
  matched the installed client bytes, and removed it cleanly.
- **Historical — desktop plugin source (`dsh-intent-router@1.1.0`):** The Windows Desktop profile was switched from a linked local checkout
  to the published npm package `dsh-intent-router@1.1.0` through DSH plugin management. The
  installed package has the 13 published files, its `client.js` matches the source, DSH lists the
  source as `dsh-intent-router@1.1.0`, and the plugin reloaded live with its `read` action still
  working. The profile now records the npm version as a registry-installed bundle eligible for
  DSH update checks.
- **Historical — plugin directory (1.1.0 era):** [awesome-dsh-plugin PR #24005](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/24005)
  was merged on 2026-12-17 UTC (merge commit `619f08d5cebbf80f15e1157173e94ccea5a62d4c`), and
  the plugin had a directory page under the old repository name `angel291592/Intent-Router`
  under `session` (Sessions & Messages). At this check the nightly npm-link probe and the published
  market catalog had not refreshed since the merge, so the page can temporarily show only the
  GitHub install source and "no verified npm package linked" while npm already hosts
  `dsh-intent-router@1.1.0`. The directory name `angel291592/Intent-Router` is the repository
  name; the npm package name is `dsh-intent-router`.
- **Historical — 1.1.0 offline verification:** All six runtime files passed syntax checks and the four Node suites passed
  **72/72**. These include source-aware comparisons, stale checks, grouped actions, and
  rejecting two drafts then restoring just the second. The staged 13-file archive installed
  and uninstalled in an isolated DSH `0.3.0-rc.3` web profile. The installed client matched
  the source byte for byte, and the plugin layer appeared on install and disappeared on removal.
- **Historical — 1.1.0 desktop interaction:** In a new Chinese desktop conversation we opened the dock,
  checked the first-use example, wrote and edited a fictional goal, verified the change preview
  and save receipt, used More → Undo and confirmed that the original returned. Adding a criterion
  displayed one unchecked item; opening details focused that row. These were live control and
  position checks, not a screenshot comparison. The separate web sign-in was not completed.
  The proposal choices and rejection cases were tested offline. Browser theme/width combinations,
  screen-reader output and live model responses were not independently retested for 1.1.0.

**Historical evidence for `dsh-intent-router` 1.0.0 and earlier** (old package name; pre-2.0.0
plugin screenshots were removed from the repository when the 2.0.0 interface replaced them):

- **1.0.0 offline verification:** `node --check` passes for `index.js`, `client.js`, and the four
  files under `src/`; the four Node suites pass **66/66** (0 fail, 0 skip), up from the 53-test
  baseline. The 13 added tests cover the guidance and existing tool sequences, bilingual copy and
  dictionary parity, dock states/entry/fallback/CSS declarations, panel guidance,
  manifest/repository/package metadata, and the plugin-only README. These tests use in-memory host
  fixtures, stubs, and a lightweight hook tree; they check text, props, handlers, and CSS
  declarations only. `evals/run.py --check-docs` passes all five groups; `--selftest`,
  `--check-frontmatter`, and `git diff --check` pass.
- **Staged package and isolated install:** the 1.0.0 tarball was packed from the approved commit
  only, using its `package.json` `files`, `LICENSE`, and `docs/npm/README.md` as the staged root
  `README.md`. It contains 13 files and no plans, repository docs, tests, evaluation data, chat,
  local state, or credentials. The installed DSH CLI accepted
  `dsh plugin --profile <isolated> add <tarball>` with exit 0 in isolated profiles; the profile
  dependency referenced the tarball, the installed package reported version `1.0.0`, and
  `--dump-config` contained the `dsh-intent-router` layer. The DSH `0.3.0-rc.3` isolated web
  profile loaded the plugin with no browser console errors.
- **Published artifacts:** npm serves `dsh-intent-router@1.0.0` with 13 files, matching integrity
  and shasum, and the repository back-link. A fresh isolated DSH `0.3.0-rc.3` profile installed
  the registry version with `dsh plugin --profile <isolated> add dsh-intent-router@1.0.0`; the
  plugin loaded in the isolated web UI with no console errors and uninstalled cleanly while the
  recorded session file remained. The GitHub Release `dsh-intent-router@1.0.0` is public,
  non-draft and non-prerelease, targets commit `f942671c3d5af78cf061435ce42e0d2b7b02907c`, and
  carries the same tarball (asset SHA-256 `8309844f18405dc0ad1302a29364c495e9699c948ec45f3097db472ddd0b76d8`).
- **Live browser checks:** in the installed isolated web profile, Chromium/Edge checks covered
  Chinese and English, light and dark themes, wide and narrow containers, and long Chinese and
  English summaries. At wide container widths (measured about 737–781 CSS px), the grid columns
  measured exactly 3:2 (60.0% summary share). Long summary text stayed on one line with
  `text-overflow: ellipsis`; the full summary remained in the DOM and hover title. At narrow
  viewports (390, 360, and 320 CSS px), the short label appeared, controls wrapped onto a second
  line, and page/root/dock horizontal overflow measured 0. Tab traversal reached the entry button
  and Enter opened the pane without sending a message. A manual goal written in the pane stayed
  intact, and a live-model check in a second isolated profile opened the
  pane once on the first request, preserved all boundaries when only the scope was edited, showed
  the queued receipt change to acknowledged with impact, expired old checks, and recorded new
  evidence-bearing checks at the new content version. Screen-reader announcements and
  Electron-shell pixel comparisons were not verified.
- **Real-model spot checks:** two configured model routes were tested separately in isolated
  headless profiles with clean workspace and skill isolation. On clear Chinese and English
  order-export requests, both routes called `read → propose → read → check` with no tool errors
  before final delivery. The stored draft had a single summary goal, a positive-scope outcome,
  separate boundary items for excluding phone numbers, not writing code, and not creating files,
  and scope-agnostic criteria; all were `source=ai` and `locked=false`. Greetings triggered no
  intent tool or goal. An ambiguous request triggered a key question and no goal; after a
  clarifying reply, one route drafted in that same turn. A user-written goal remained
  confirmed/locked while AI-proposed items were added. In the long-run correction checked in the
  real pane, the assistant acknowledged the exact change with its impact, kept every boundary and
  criterion, did not rewrite other items, and delivered a revised plan for the new scope. These
  are spot checks, not a guarantee that every model response follows the guidance.
- **Historical 0.1.0 evidence:** earlier DSH `0.3.0-rc.3` profile installation, disable, remove,
  and reinstall checks, real `read`/`propose`/`check`, mode switching, and the
  `remote.commands` binding fix belong to version `0.1.0`; they are not counted as 1.0.0 evidence.
  Version `1.0.0` is published on npm and GitHub Releases; the directory entry added later covers
  the repository.

### Install and inspect

The current release is `dsh-myintent@3.4.0`. It is verified on DeepSeek Harness `0.4.0-rc.2`
(manifest range `^0.3.0-rc.5 || ^0.4.0-rc.1`) and adds optional correction alerts, off by default,
in the plugin settings.
The conditional first-draft reminder, honest waiting copy, direction, feedback, automatic updates,
and v2 behavior are unchanged.
Installation checks below are run only against a candidate built from the verified commit.

Use a recoverable profile for any trial. Install 3.4.0 with
`dsh plugin --profile <profile> add dsh-myintent@3.4.0`. To upgrade from `dsh-myintent` 3.3.0, 3.2.0, or 3.1.0,
install 3.4.0 in the same profile; saved records and their format are unchanged. To upgrade from 3.0.0 or earlier,
install 3.4.0 in the same profile; saved records remain readable. To upgrade from
`dsh-intent-router` 1.x, remove the old package first
(`dsh plugin --profile <profile> remove dsh-intent-router`), then install
`dsh-myintent@3.4.0`. No batch migration, record rewriting, or per-conversation feature switch is
required. Do not install both package names together.

**Uninstalling the plugin is not the same as rolling back a conversation:** uninstalling stops
its registrations and preserves session logs, while an older plugin may not understand records
written in the v2 format. Once a conversation has used direction records or feedback, do not
downgrade and continue that same conversation; keep it with a compatible version. Only a fresh
conversation or one confirmed to contain v1-only records can be used to test an older version.
Older releases, including `dsh-myintent@2.0.0` and `dsh-intent-router@1.1.0` or `@1.0.0`, remain
on npm and in GitHub Releases as history; they predate the 3.0.0 direction features. They are not
overwritten. Do not edit profile files by hand or copy plugin files into DSH.

1. Use a DSH profile you can restore. Confirm DSH satisfies the manifest range
   (`^0.3.0-rc.5 || ^0.4.0-rc.1`; 3.4.0 is verified on `0.4.0-rc.2`, and earlier releases on `0.3.0-rc.5`, `0.3.0-rc.4`, and `0.3.0-rc.3`) and record the
   disable/uninstall path.
2. Load only the artifact prepared and verified for that trial. Confirm the command exits 0, the
   profile dependency and bundle layer name `dsh-myintent` are present, and the installed
   package version matches the requested release (`3.4.0`).
3. Open a **new** conversation. Check:
    - on a first page load with empty browser storage for this site, the one-time support card
      (“We’d appreciate your support” / “希望得到您的支持”) appears; its GitHub link opens the repository in a new tab with `noopener noreferrer`,
      “Maybe later”/close/Escape/backdrop dismiss it, focus stays inside while open and returns after
      closing, and a reload in the same browser does not show it again; a blocked storage write
      must still dismiss it for the current mounted view;
    - without a session the dock keeps its disabled guidance and during loading it keeps the
      loading copy; with a first message and no goal it shows "The AI's understanding will appear
      here once it drafts one" / "AI 理解任务后会写在这里" together with the full waiting note
      only while the turn is actually running, then switches to "No intent recorded for this
     turn" / "这一轮还没有写下意图" with the neutral quiet note once the turn ends;
   - the dock shows the fixed intent label and source, a single-line summary at real width with its
     full text still available, a separate pending marker, the wide or short entry label, and the
     existing mode selector; in an approved wide layout check the summary is about 60% and in
     320–390 CSS px narrow layouts check wrapping without horizontal overflow;
   - the entry button opens the right-sidebar pane or the same-session inline editor without
     sending, saving, or waking the AI, and a visible pane is not duplicated by the dock;
    - `/ir-intent` is listed and `intent_alignment` is registered; the title, description, and icon
      match the `dsh-myintent` metadata and icon; existing conversations and ordinary chat still
      work.
    - the plugin settings card shows **Automatic updates** / **自动更新**, defaults to on, and an
      explicit toggle persists across reload; when the host lacks the plugin-manager interfaces, the
      log reports automatic updates unavailable and manual update remains usable.
    - the settings card also shows **Try correction alerts** / **试用纠偏提醒** with the switch
      **Try change and failure alerts** / **试用改口与失败提醒**, off by default; an explicit
      toggle persists and the card says a plugin reload is required after saving. In classic mode
      the existing first-draft reminder and panel behavior remain available.
4. Run foreground cases with fictional inputs: the first live request
   opens the pane at most once; existing tabs are not replaced; refresh/reopen does not replay the
   auto-open; team board, task title, terminal, and subagent tabs continue to work. Check that a
    clear deliverable gets a verified `AI draft` before side-effecting work or final delivery,
    greetings create no goal, existing goals are not overwritten, and a correction reaches the
    next main-agent step and is acknowledged; undo affects only the selected item and content
    changes invalidate old checks. A greeting whose turn ends with no goal must replace the
    waiting note with the neutral after-turn copy. Use only fictional inputs and keep model
    calls within the approved route, account, count, and cost scope.
5. Stop or uninstall the plugin; confirm the dock, pane, command, and tool are gone, no new
   prompt hint remains, and existing sessions stay usable with their records intact.

If `application` is not `applied`, follow the returned next step rather than forcing an override
or editing configuration. Do not test the real workflow with a fake UI or stub model.

### Offline checks

Run from the repository root:

```bash
node --check index.js
node --check client.js
node --check src/contract.js
node --check src/projection.js
node --check src/observation.js
node --check src/intervention.js
node --check src/commands.js
node --check src/tool.js
node --check src/reminder.js
node --check src/config.js
node --check src/auto-update.js
node --check scripts/release.mjs
node --test test/contract.test.js test/projection.test.js test/observation.test.js test/intervention.test.js test/bridge.test.js test/bundle.test.js test/auto-update.test.js
node --test test/release.test.js
npm pack --dry-run --json --ignore-scripts
```

The tests cover contract protection, source labels, version conflicts, idempotency, concurrent
writes, authorization and cancellation, projection replay and caching, fork behavior, tool
correlation, locale parity, package contents, client registration, settings-card availability,
update eligibility/scheduling/failure redaction, send-error mapping, manual
fallback, and auto-open suppression. They also cover the opt-in, off-by-default evidence pilot:
v3 observation replay, conservative check downgrades, bounded live tool-result classification,
pre-step advice gating and deduplication, pilot tool guidance, client rendering, and the
separate settings toggle. The pilot is released in 3.4.0, off by default, and has no measured correction rate.
`test/release.test.js` builds the package from committed
raw Git blobs, so it passes only after the candidate with the new manifest is committed; use an
independent `scripts/release.mjs build --rev <commit> --out <fresh-empty-dir>` for the release
artifact rather than packing the working tree. These tests do not replace a real-profile or
browser check.

Repository Skill checks (they cover the original Skill documentation, not the plugin runtime):

```bash
uv run --with pyyaml --with jsonschema python evals/run.py --selftest
uv run --with pyyaml --with jsonschema python evals/run.py --check-frontmatter skills/intent-router/SKILL.md
uv run --with pyyaml --with jsonschema python evals/run.py --check-docs
```

Do not run paid model evaluations as part of a plugin check.

### Recovery

- Prefer DSH's plugin manager: disable or uninstall `dsh-myintent` and confirm the dock,
  pane, command, and tool registrations are gone.
- To move between package lines, remove the installed package first (`dsh-myintent` when rolling
  back, or `dsh-intent-router` when upgrading), then install the other one in the same profile.
  Old versions remain on npm and in GitHub Releases; rolling back to `dsh-intent-router@1.1.0`
  does not bring back the 2.0.0 interface or waiting copy, and no release before 3.0.0 provides
  the direction features.
- **Do not downgrade after v2 records exist.** Uninstalling stops the plugin from writing new
  state, but it does not convert session records back to v1. If a conversation has already used
  `report`, `feedback`, `respond`, or another v2 write, stop new writes and keep its log for a
  compatible version; an older plugin such as 2.0.0 ignores v2 records and must not
  continue writing in that conversation. Use only a fresh or confirmed v1-only conversation to
  test an older version. Rolling back the plugin cannot undo actions already executed or restore
  deleted data.
- The plugin writes nothing to the repository, user configuration files outside DSH's normal
  plugin management, or `.intent/`. Do not delete DSH sessions, old Skill files, or user data to
  recover.
- If a candidate release is replaced, keep the prior profile state or bundle location noted
  before install and restore it through the plugin manager. Never overwrite other users'
  session files or clear session logs.
- Existing session logs may contain intent records from the plugin, including v1 or v2 records.
  Disabling the plugin stops its projection, command, and UI; it does not rewrite or delete
  history. If newer records are present, read them only with a compatible plugin version.

## Compatibility and coexistence

- **DSH version.** Manifest engine is `^0.3.0-rc.5 || ^0.4.0-rc.1`; 3.4.0 is verified on `0.4.0-rc.2`, 3.3.0 and 3.2.0 are also verified on `0.4.0-rc.1`, 3.1.0 is verified on `0.3.0-rc.5`, 3.0.0
  package installation was checked on `0.3.0-rc.4`, and earlier releases on `0.3.0-rc.3`; see
  [Release status](#release-status). If the installed host rejects the version or a required
  service (`sessionProjections`, `commands`, `tools`, `systemPrompt`) is missing, the plugin should
  not be forced; check the host version and dependency declarations instead.
- **Record formats and downgrade.** Records without direction stay in v1, including all records
  written by 2.0.0 and earlier. The first accepted report switches later records to v2
  and v1 writes are refused thereafter. The cache version change only invalidates cached views;
  it does not migrate session events. An unknown newer format is shown read-only. After v2 is
  used, do not return that conversation to an older plugin and keep working in it.
- **With the original Skill.** Both can be installed together. The Skill still reads/writes
  `.intent/` under its own instructions; the plugin ignores those files and uses project/session
  services only. The plugin does not install the Skill or register its prompt-only behavior.
- **Other plugins and team features.** Team chat, task boards, titles, files, terminals, and
  unrelated session events are ignored. When the sidebar is open or has tabs, the plugin keeps
  its strip/copy and does not take over those surfaces.
- **Reload and fork.** Reload relies on DSH restoring layout/tabs and repopulating projection
  state from the session log; client-side auto-open starts from a fresh baseline and does not
  treat restored content as a new event. A fork inherits requirements, direction topics, and
  history up to the cut, marks them as inherited, clears receipt state, pending tool-call
  correlations, and in-flight feedback delivery state, and never retroactively edits the parent.
  Records that cannot be validated are not applied as successes.

## Copy drafts for distribution

**3.0.0 distribution drafts.** These drafts describe MyIntent 3.0.0 for distribution steps. The
examples are illustrative, not user testimonials, measured results, or evidence from the original
Skill. A listing or post still depends on each channel’s rules and review.

- **Name and tagline:** MyIntent · AI 方向盘 / “MyIntent — Steer AI as it works”.
- **Short description (Chinese):** 不用翻长对话，看清 AI 记录的关键做法和操作，及时纠偏，核对哪些结果还没验证。
- **Short description (English):** See the key decisions and actions AI records, steer the work, and check what remains unverified.
- **Public first-screen sentence (Chinese):** AI 干活，你掌舵。看清关键选择和影响，在走偏时改方向。
- **Public first-screen sentence (English):** AI does the work. You steer. See the choices that matter and correct course.
- **Example (Chinese):** 同名合同，删哪份可能丢签字页？页面说保存成功，重登后还在吗？在交付前把这些问题问清楚，有机会少返工、少受损失。
- **Example (English):** Could removing a duplicate lose a signed page? Will a saved change survive sign-in? Raising these questions before handoff may reduce rework and loss.
- **Adjacent boundary (Chinese):** 记录可能不全。插件不会拦截、撤销操作，也不替你跑测试；AI 的回应不等于做完，核对不等于你的验收。
- **Adjacent boundary (English):** Records can be incomplete. The plugin does not block or undo actions or run tests. An AI reply is not completion, and an AI check is not your acceptance.
- **Visuals:** use only a clean demonstration session. Pre-2.0.0 plugin screenshots were removed
  from the repository when the 2.0.0 interface replaced them; do not present them or a
  synthetic screen as a capture of the 3.0.0 interface. New real captures
  are added only after they are actually taken and are recorded under [Release status](#release-status);
  until then, keep the example in text. The plugin does not run that demonstration’s tests, and
  important facts still need source verification.
