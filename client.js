window.__ModuleLoader__.load({
  id: 'dsh-myintent',
  factory(require) {
    const React = require('react')
    let createPortal = null
    try {
      const ReactDOM = require('react-dom')
      if (ReactDOM !== null && ReactDOM !== undefined && typeof ReactDOM.createPortal === 'function') createPortal = ReactDOM.createPortal
    } catch { /* the welcome card can still render inside its slot subtree */ }
    const h = React.createElement
    const {
      useState, useEffect, useRef, useMemo, useCallback, useId,
    } = React

    const NS = 'intentRouter'
    const TAB_ID = 'dsh-myintent'
    const TAB_KIND = 'intent-router'
    const MODES = ['deep', 'balance', 'low']

    const HOST_TEXT = {
      conflict: 'Content changed; compare and save again.',
      unavailable: 'This session cannot change intent right now.',
      input: 'The intent request is invalid.',
      duplicate: 'An equivalent requirement already exists; edit the existing item.',
      notFound: 'That requirement is no longer there; refresh and try again.',
      pending: 'Resolve the pending difference for this item first.',
      reused: 'That operation id was already used with different content.',
      queued: 'That change is still queued; it was not sent again.',
      cancelled: 'The operation was cancelled.',
      send: 'The change could not be saved. Please retry.',
    }
    const HOST_CATEGORY = new Map([
      [HOST_TEXT.conflict, 'conflict'],
      [HOST_TEXT.unavailable, 'permission'],
      [HOST_TEXT.input, 'input'],
      [HOST_TEXT.duplicate, 'duplicate'],
      [HOST_TEXT.notFound, 'notFound'],
      [HOST_TEXT.pending, 'pending'],
      [HOST_TEXT.reused, 'reused'],
      [HOST_TEXT.queued, 'queued'],
      [HOST_TEXT.cancelled, 'cancelled'],
      [HOST_TEXT.send, 'send'],
    ])

    const zh = {
      title: 'dsh-myintent',
      'route.title': '当前方向',
      'route.intro': '只列已记录的关键变化，可能有遗漏。',
      'route.planned': 'AI 的计划',
      'route.underway': 'AI 暂定',
      'route.reported': 'AI 报告已操作，影响待核实',
      'route.partial': 'AI 报告部分完成',
      'route.failed': 'AI 报告失败，可能已有部分改动',
      'route.unknown': '执行情况不明',
      'route.withdrawn': '计划已撤下，不等于撤销操作',
      'route.gap': '还缺验证',
      'route.inherited': '从原对话继承',
      'route.incompatible': '无法还原这段对话的部分记录，请在新对话继续。',
      'route.other': '还有 {count} 项变化',
      'route.next': '另一种做法',
      'route.before': '此前做法',
      'route.previous': '此前影响待核实：{text}',
      'route.earlier': '此前影响待核实',
      'route.oldRisk': '查看此前未核实的影响',
      'route.notStarted': '这里只有计划，不能确认操作是否已开始。',
      'route.unchanged': '这条反馈已记下。请查看送达情况，不必重复发送。',
      'route.detailsChanged': '这项做法刚更新，请对比后再发。',
      'route.recheck': '请再核对实际结果',
      'route.evidence': 'AI 已提供依据，待你核实',
      'route.feedbackFor': '你对“{subject}”的反馈',
      'route.checkSummary': '查看核对依据',
      'route.resume': '继续编辑草稿：{subject}',
      'route.archived': '原做法已归档，不能再向它发送反馈。等新做法出现后再对比，或选择新增要求。',
      'route.attach': '对比并改为反馈给“{subject}”：{summary}',
      'route.unconfirmed': '尚未确认送达，返回草稿',
      'route.why': '查看原因与依据',
      'route.source': 'AI 提供的依据，不等于你的验收',
      'route.missing': '尚无核对依据。',
      'route.blocked': '影响范围待核实，先前的核对暂不作数。',
      'route.noCriteria': '还没有核对标准，可在下方补充。',
      'route.adjust': '调整{subject}',
      'route.verify': '要求验证{subject}',
      'route.inspect': '要求核对影响',
      'route.details': '查看当前方向',
      'route.longRisk': '这项操作可能难以恢复，请先查看完整影响。',
      'route.warn': '反馈不会叫停、批准或撤销操作。其他工作可能仍在继续。',
      'route.ask': '你希望怎么改？',
      'route.scope': '这次调整影响什么？',
      'route.method': '只调整这次做法',
      'route.boundary': '新增一条必须遵守的限制',
      'route.outcome': '新增一个需要交付的结果',
      'route.methodNote': '只给 AI 提反馈，不改你的要求。',
      'route.ruleNote': '保留原要求，新增后重新核对：{text}',
      'route.replace': '这将替换上条反馈。已发出的消息无法撤回。',
      'route.send': '发送反馈',
      'route.save': '确认新增要求',
      'route.wake': '发送并唤醒 AI',
      'route.sent': '正在核实是否已记下，草稿仍保留。',
      'route.safe': '请只写做法和影响，去掉路径和敏感内容。',
      'route.conflict': '做法或要求变了。请对比新内容，草稿已保留。',
      'route.rebase': '已对比，继续编辑',
      'route.delivery': '送达情况待确认',
      'route.queued': '已排队，原操作可能继续',
      'route.entered': '已进入对话，等待 AI 回应',
      'route.undelivered': '未送达',
      'route.unanswered': '本轮未回应',
      'route.acknowledged': 'AI 已回应，结果待核实',
      'route.resend': '重新发送反馈',
      'route.recent': '最近变化',
      'route.old': '按旧要求，待重看',
      'route.new': '另有重要变化，请查看',
      'route.yours': '你的要求',
      'route.verifyAgain': '请核实“{subject}”的实际结果，并说明还有哪些没有验证。',
      'route.checkFacts': '先核实“{subject}”影响了什么，只报告结果，不自行恢复。',
      'route.met': 'AI 核对相符，仍需你核实',
      'route.missed': 'AI 核对不符',
      'route.changes': '已记录 {count} 次变化',
      'route.collapse': '收起这条提醒',
      'route.savedOnly': '已记入要求，AI 还未收到',
      'advice.change': '可能有新要求，之前的核对仅供参考',
      'advice.attempt': '本轮有操作报错，请核实影响',
      'advice.unknown': '本轮操作结果不明，请核实影响',
      'advice.unavailable': '暂时无法核实',
      'advice.noRecord': '暂无记录，可按需补充',
      'advice.met': 'AI 自述符合，未独立验证',
      'advice.missed': 'AI 自述不符，未独立验证',
      'advice.unverified': '尚未验证',
      'advice.prior': '此前的核对仅供参考',
      'advice.unavailableBody': '暂时无法核实这段执行情况，请重新核对后再判断。',
      'advice.review': '这些核对是 AI 先前的说明，不是独立验证。',
      'pilotSettings.title': '试用纠偏提醒',
      'pilotSettings.toggle': '试用改口与失败提醒',
      'pilotSettings.help': '减少自动记录，提醒可能遗漏；关闭可恢复原模式，已送出的提醒仍在会话中',
      'pilotSettings.loading': '正在读取试用设置…',
      'pilotSettings.unavailable': '暂时无法读取试用设置。',
      'pilotSettings.saving': '正在保存…',
      'pilotSettings.saved': '已保存；重新加载插件后启用。',
      'pilotSettings.savedOff': '已保存；重新加载插件后关闭。',
      'pilotSettings.failed': '保存失败，请稍后重试。',
      subtitle: '看清 AI 理解的目标和边界，随时纠正并核对结果',
      'welcome.title': '希望得到您的支持',
      'welcome.body': '您的支持能让创作者持续优化这个插件。欢迎到 GitHub 点个星，只需一小会儿。',
      'welcome.star': '去 GitHub 点星',
      'welcome.later': '以后再说',
      'welcome.close': '关闭',
      'autoUpdate.title': '自动更新',
      'autoUpdate.toggle': '自动保持这个插件为最新版本',
      'autoUpdate.help': 'DSH 启动后不久检查一次新版本，之后每 6 小时检查一次；发现新版本会在后台通过插件管理器安装。部分更新立即生效，其余在重启 DSH 后完成。关闭后可在「插件」页手动更新。',
      'autoUpdate.loading': '正在读取设置…',
      'autoUpdate.unavailable': '暂时无法读取自动更新设置。',
      'autoUpdate.saving': '正在保存…',
      'autoUpdate.saved': '已保存，设置已生效。',
      'autoUpdate.failed': '保存失败，请稍后重试。',
      modeGroup: '提问模式',
      'mode.deep': '深问',
      'mode.balance': '平衡',
      'mode.low': '少问',
      sessionOnly: '仅本会话 · 从 AI 下一步起',
      startAfterChat: '开始对话后可切换',
      loading: '载入中…',
      'source.user': '你说过',
      'source.confirmed': '已确认',
      'source.verified': '已查到',
      'source.ai': 'AI 暂定',
      locked: '已锁定',
      'source.ref': '查看出处',
      'request.said': '你说过',
      'request.attachments': '（含附件）',
      expand: '展开',
      collapse: '收起',
      'sections.goal': '想要的结果',
      'sections.outcomes': '子结果',
      'sections.boundaries': '不能变',
      'sections.criteria': '怎样才算对',
      'sections.questions': '待澄清',
      'sections.proposals': '需要你看一眼',
      'sections.receipt': '本次纠偏',
      'sections.history': '历史',
      'empty.noGoal': '说说你想得到什么',
      'empty.writeGoal': '写下目标',
      'empty.draftGuide': '说清任务后，AI 可以先写一份草稿，你也可以自己写。',
      'empty.waitingTitle': '不用先填，AI 会写出对你的理解',
      'empty.waitingBody': 'AI开始处理后，会把对任务的理解写在这里并持续更新；如果只是问答、解释或还在澄清，也可能不单独记录。你随时可以补充自己的理解来引导AI。',
      'empty.unrecordedTitle': '这一轮还没有写下意图',
      'empty.unrecordedBody': 'AI 可能还在澄清问题，或这一轮不需要单独记录。你可以直接补充自己的理解，或让它先写一份草稿。',
      'empty.addUnderstanding': '补充我的理解',
      'empty.noItems': '还没有要求。',
      'add.outcome': '添加子结果',
      'add.boundary': '添加不能变',
      'add.criterion': '添加验收',
      'add.question': '添加待澄清',
      edit: '修改',
      confirm: '确认',
      reject: '否决',
      remove: '删除',
      undo: '撤回',
      keepOriginal: '保持原意',
      acceptChange: '改成新要求',
      editOwn: '编辑',
      startNew: '开始新目标',
      undoNote: '撤回只恢复选中条，不会撤回已执行的操作；已开始的工作请在宿主中停止。',
      confirmUndo: '确认撤回',
      cancel: '取消',
      'proposal.said': '你说：',
      'proposal.confirmedBefore': '已确认：',
      'proposal.verifiedBefore': '原记录：',
      'proposal.aiBefore': 'AI 原理解：',
      'proposal.currentBefore': '原内容：',
      'proposal.willDo': 'AI 拟做：',
      'proposal.why': '原因：',
      'proposal.defaultWhy': 'AI 提出了与原内容不同的理解。',
      'proposal.needDecision': '需要你决定',
      'proposal.ref': '查看出处',
      'editor.titleEdit': '修改要求',
      'editor.titleAdd': '添加要求',
      'editor.titleRestart': '开始新目标',
      'editor.old': '旧值',
      'editor.new': '新值',
      'editor.current': '当前值',
      'editor.placeholder': '写下要求…',
      'editor.newPreview': '对照新值',
      'editor.impact': '保存后只改这一条，其他要求逐字保留；旧验收核对失效，AI 下一步读取。',
      'editor.goalPlaceholder': '说说你想得到什么',
      'editor.save': '保存并纠正',
      'editor.saveAdd': '保存',
      'editor.delete': '删除这条要求',
      'editor.deleteConfirm': '删除后将失去：',
      'editor.deleteButton': '确认删除',
      'editor.keepLocked': '锁定这条要求',
      'editor.wake': '保存后立即让 AI 回应',
      'editor.wakeHint': '空闲时会开启一次回复。',
      'editor.unchanged': '内容没有变化',
      'editor.empty': '请填写要求',
      'editor.restartPreview': '以下内容会归入历史：',
      'editor.restartNote': '保留当前模式，切断待回应与验收关联。',
      'editor.restartPlaceholder': '写下新目标（可稍后补充）',
      'editor.restartConfirm': '开始新目标',
      'editor.parent': '关联到',
      'editor.parentGoal': '主目标',
      'save.stale': '内容已更新，请对照后再保存',
      'receipt.queued': '已保存 · 等 AI 下一步读取',
      'receipt.entered': '已进入本轮输入 · 等 AI 回应',
      'receipt.acknowledged': 'AI 已回应 · 查看调整',
      'receipt.unanswered': '已保存 · 尚未回应',
      'receipt.undelivered': '已保存 · 未送达',
      'receipt.superseded': '内容已更新，之前的更正记录不再适用。',
      'receipt.impact': 'AI 说明的影响：',
      'receipt.ackNote': '只表示 AI 确认了理解，不代表已经执行；其他工作可能仍按原要求进行，可在宿主中停止。',
      resend: '重发',
      resendWake: '立即让 AI 回应',
      queuedNote: '仍在队列，不会重复发送。',
      'checks.unverified': '未核对',
      'checks.met': 'AI 核对：符合',
      'checks.missed': 'AI 核对：不符',
      'checks.evidence': '查看依据',
      'checks.version': '所核内容版本 {version}',
      'checks.notAcceptance': 'AI 核对不等于你的验收',
      'checks.unverifiedNote': '还没有可用于当前内容的依据；内容更新后旧依据会失效。',
      'history.empty': '还没有修改记录',
      'history.version': '版本 {version}',
      'history.user': '你',
      'history.ai': 'AI',
      'history.added': '新增',
      'history.deleted': '已删除',
      'history.unchanged': '重申',
      'history.sep': '：',
      'action.edit': '修改',
      'action.confirm': '确认',
      'action.reject': '否决',
      'action.accept': '采纳',
      'action.remove': '删除',
      'action.undo': '撤回',
      'action.restart': '开始新目标',
      'action.propose': 'AI 更新理解',
      'action.mode': '切换模式',
      'action.resend': '重发',
      'dock.prefix': '意图：',
      'dock.sep': '｜',
      'dock.noGoal': '还没有目标',
      'dock.divergence': '有分歧',
      'dock.loading': '载入中…',
      'dock.start': '开始对话后可切换',
      'dock.closeInline': '收起',
      'dock.open': '查看意图',
      'dock.refineWide': '优化意图，少走弯路',
      'dock.refineShort': '优化意图',
      'dock.waitingShort': 'AI 理解任务后会写在这里',
      'dock.unrecordedShort': '这一轮还没有写下意图',
      'dock.modeAria': '切换提问模式',
      fixedSummary: '当前理解',
      fixedNoBoundaries: '尚未写边界',
      'value.title': '别只点「继续」。先看清 AI 理解了什么。',
      'value.body': '看见 AI 已记录的子目标、边界和完成标准。哪里理解偏了，直接改那一条；哪里想清楚了，就补进去。持续维护同一份意图，帮 AI 跟上你的决定、少猜少返工，再用它核对交付。',
      'errors.permission': '当前会话暂不能修改意图',
      'errors.conflict': '内容已更新，请对照后再保存',
      'errors.input': '请求内容有误，请检查后重试',
      'errors.duplicate': '已有相同的要求，请直接修改现有条目',
      'errors.notFound': '这条要求已不存在，请刷新后再试',
      'errors.pending': '请先处理这条要求的待定差异',
      'errors.unavailable': '会话暂不可用，请稍后重试',
      'errors.send': '发送失败，请重试',
      'errors.reused': '该操作与已有请求冲突，请刷新后再试',
      'errors.queued': '仍在队列，不会重复发送',
      'errors.cancelled': '操作已取消',
      'errors.empty': '请填写要求',
      'errors.retry': '重试',
      'errors.back': '返回对照',
      'errors.dismiss': '关闭',
      'announce.saved': '已保存并提交',
      'announce.mode': '提问模式已切换',
      'announce.removed': '已删除并提交',
      'announce.undo': '已撤回并提交',
      'item.attachedTo': '针对：{text}',
      'review.title': '先看这次变化',
      'review.count': '{count} 处待决定',
      'review.more': '更多',
      'review.original': '查看我的原话',
      'review.draft': '符合你的想法就确认，有偏差就直接修改。',
      'review.example': '例如：写一份订单导出方案，只导出勾选的订单。',
      'review.exampleLabel': '可以这样描述任务',
      'review.checks': 'AI 核对结果',
      'review.met': '{count} 项符合',
      'review.missed': '{count} 项不符',
      'review.unverified': '{count} 项未核对',
      'review.waiting': '还没有核对结果。交付时，可请 AI 逐条核对。',
      'review.rows': '查看核对明细',
      'review.mode.deep': '逐项厘清范围和验收方式',
      'review.mode.balance': '只问影响方向的关键问题',
      'review.mode.low': '可撤回的细节先按惯例处理',
      'review.saving': '正在提交…',
      'review.editEffect': '保存后将以你的修改为准，不再保留这条待选建议。',
      'review.rejectGroup': '否决这组要求',
      'review.rejectEffect': '否决会一并移除以下内容，包括已确认的子项。',
      'review.undoBlocked': '这条要求下还有其他内容，不能单独撤回新增操作。',
      'review.rejected': '已否决：{text}',
      'review.firstMiss': '不符：{text}',
    }

    const en = {
      title: 'dsh-myintent',
      'route.title': 'Current approach',
      'route.intro': 'Only recorded highlights appear here. Some may be missing.',
      'route.planned': 'AI plan',
      'route.underway': 'AI suggestion',
      'route.reported': 'Action reported by AI. Check its impact.',
      'route.partial': 'AI reports partial completion',
      'route.failed': 'AI reports failure. Some changes may have taken effect.',
      'route.unknown': 'Outcome unknown',
      'route.withdrawn': 'Plan withdrawn. Past actions are not undone.',
      'route.gap': 'Not yet verified',
      'route.inherited': 'Inherited from the original conversation',
      'route.incompatible': 'Some records cannot be restored. Continue in a new conversation.',
      'route.other': '{count} more changes',
      'route.next': 'Alternative',
      'route.before': 'Previous approach',
      'route.previous': 'Earlier impact to verify: {text}',
      'route.earlier': 'Earlier impact to verify',
      'route.oldRisk': 'Review unresolved earlier impact',
      'route.notStarted': 'This is a plan. The action may already have started.',
      'route.unchanged': 'Already recorded. Check delivery instead of sending again.',
      'route.detailsChanged': 'The approach was just updated. Compare it before sending.',
      'route.recheck': 'Ask for another check',
      'route.evidence': 'Evidence supplied by AI. Verify it yourself.',
      'route.feedbackFor': 'Your feedback on “{subject}”',
      'route.checkSummary': 'View check evidence',
      'route.resume': 'Resume draft: {subject}',
      'route.archived': 'The original approach was archived. Wait to compare a new approach or choose to add a requirement.',
      'route.attach': 'Compare and address this draft to “{subject}”: {summary}',
      'route.unconfirmed': 'Delivery not confirmed. Return to draft',
      'route.why': 'Reason and evidence',
      'route.source': 'Evidence reported by AI, not your acceptance',
      'route.missing': 'No evidence provided yet.',
      'route.blocked': 'The impact is unclear. Earlier checks do not apply yet.',
      'route.noCriteria': 'No criteria yet. Add one below.',
      'route.adjust': 'Change {subject}',
      'route.verify': 'Ask AI to verify {subject}',
      'route.inspect': 'Ask AI to check the impact',
      'route.details': 'View current approach',
      'route.longRisk': 'This may be hard to undo. Review the full impact first.',
      'route.warn': 'Feedback does not stop, approve or undo actions. Other work may continue.',
      'route.ask': 'What would you change?',
      'route.scope': 'What should this change affect?',
      'route.method': 'Change this approach only',
      'route.boundary': 'Add a constraint',
      'route.outcome': 'Add a required outcome',
      'route.methodNote': 'Send feedback without changing your requirements.',
      'route.ruleNote': 'Keep existing requirements and check again after adding: {text}',
      'route.replace': 'This replaces your last feedback. Sent messages cannot be recalled.',
      'route.send': 'Send feedback',
      'route.save': 'Confirm new requirement',
      'route.wake': 'Send and wake AI',
      'route.sent': 'Checking whether this was recorded. Your draft is still here.',
      'route.safe': 'Summarize the change without paths or sensitive details.',
      'route.conflict': 'The approach or requirements changed. Compare them first. Your draft is here.',
      'route.rebase': 'Compared, continue editing',
      'route.delivery': 'Delivery not yet confirmed',
      'route.queued': 'Queued. Work may continue.',
      'route.entered': 'Delivered. Waiting for a reply.',
      'route.undelivered': 'Not delivered',
      'route.unanswered': 'No reply this turn',
      'route.acknowledged': 'AI replied. Check the result.',
      'route.resend': 'Resend feedback',
      'route.recent': 'Recent changes',
      'route.old': 'Based on previous requirements',
      'route.new': 'Another important change needs attention',
      'route.yours': 'Your requirements',
      'route.verifyAgain': 'Please check the actual result of “{subject}” and say what is still unverified.',
      'route.checkFacts': 'Check the impact of “{subject}”. Report findings only. Do not restore anything.',
      'route.met': 'AI reports a match. Verify it yourself.',
      'route.missed': 'AI found a mismatch',
      'route.changes': '{count} recorded changes',
      'route.collapse': 'Collapse this reminder',
      'route.savedOnly': 'Saved as a requirement. Not delivered yet.',
      'advice.change': 'New instructions may affect earlier checks',
      'advice.attempt': 'An operation reported an error. Check its impact.',
      'advice.unknown': 'An operation result is unclear. Check its impact.',
      'advice.unavailable': 'Verification unavailable',
      'advice.noRecord': 'No record yet. Add one if useful.',
      'advice.met': 'AI reports a match, not independently verified',
      'advice.missed': 'AI reports a mismatch, not independently verified',
      'advice.unverified': 'Not yet verified',
      'advice.prior': 'Earlier checks for reference only',
      'advice.unavailableBody': 'This execution detail cannot be checked right now. Check again before relying on it.',
      'advice.review': 'These checks are the AI’s earlier reports, not independent verification.',
      'pilotSettings.title': 'Try correction alerts',
      'pilotSettings.toggle': 'Try change and failure alerts',
      'pilotSettings.help': 'Fewer automatic records. Alerts may miss issues. Turning this off restores classic mode; past alerts remain.',
      'pilotSettings.loading': 'Reading trial settings…',
      'pilotSettings.unavailable': 'Trial settings are not available right now.',
      'pilotSettings.saving': 'Saving…',
      'pilotSettings.saved': 'Saved; reload the plugin to enable.',
      'pilotSettings.savedOff': 'Saved; reload the plugin to turn it off.',
      'pilotSettings.failed': 'Could not save. Please try again.',
      subtitle: 'See the goal and boundaries the AI understands, correct them, and check the result.',
      'welcome.title': 'We’d appreciate your support',
      'welcome.body': 'Your support helps the creator keep improving this plugin. Please consider starring it on GitHub—it only takes a moment.',
      'welcome.star': 'Star on GitHub',
      'welcome.later': 'Maybe later',
      'welcome.close': 'Close',
      'autoUpdate.title': 'Automatic updates',
      'autoUpdate.toggle': 'Keep this plugin up to date automatically',
      'autoUpdate.help': 'Checks for a newer version shortly after DSH starts and every 6 hours, then installs it through the plugin manager. Some updates apply right away; others finish after you restart DSH. Turn this off to update manually from the Plugins page.',
      'autoUpdate.loading': 'Reading settings…',
      'autoUpdate.unavailable': 'Automatic update settings are not available right now.',
      'autoUpdate.saving': 'Saving…',
      'autoUpdate.saved': 'Saved. This setting is now active.',
      'autoUpdate.failed': 'Could not save. Please try again.',
      modeGroup: 'Questioning mode',
      'mode.deep': 'Deep ask',
      'mode.balance': 'Balanced',
      'mode.low': 'Ask less',
      sessionOnly: 'This session only · From the AI’s next step',
      startAfterChat: 'Start a conversation to switch modes',
      loading: 'Loading…',
      'source.user': 'You said',
      'source.confirmed': 'Confirmed',
      'source.verified': 'Verified',
      'source.ai': 'AI draft',
      locked: 'Locked',
      'source.ref': 'View source',
      'request.said': 'You said',
      'request.attachments': ' (with attachments)',
      expand: 'Expand',
      collapse: 'Collapse',
      'sections.goal': 'Desired result',
      'sections.outcomes': 'Sub-results',
      'sections.boundaries': 'Can’t change',
      'sections.criteria': 'What counts as right',
      'sections.questions': 'Needs clarity',
      'sections.proposals': 'Needs your look',
      'sections.receipt': 'Latest correction',
      'sections.history': 'History',
      'empty.noGoal': 'Say what you want to get',
      'empty.writeGoal': 'Write the goal',
      'empty.draftGuide': 'Once the task is clear, AI can draft a starting point. You can also write your own.',
      'empty.waitingTitle': 'No need to fill it in first. AI will write its understanding.',
      'empty.waitingBody': 'Once the AI starts working on the task, its understanding will appear here and keep updating. A pure explanation or a clarifying question may not get its own record. You can add your understanding at any time to guide the AI better.',
      'empty.unrecordedTitle': 'No intent recorded for this turn',
      'empty.unrecordedBody': 'The AI may still be clarifying, or this turn may not need one. Add your understanding, or ask the AI to draft it.',
      'empty.addUnderstanding': 'Add my understanding',
      'empty.noItems': 'No requirements yet.',
      'add.outcome': 'Add sub-result',
      'add.boundary': 'Add constraint',
      'add.criterion': 'Add acceptance check',
      'add.question': 'Add question',
      edit: 'Edit',
      confirm: 'Confirm',
      reject: 'Reject',
      remove: 'Delete',
      undo: 'Undo',
      keepOriginal: 'Keep my meaning',
      acceptChange: 'Use the new request',
      editOwn: 'Edit',
      startNew: 'Start new goal',
      undoNote: 'Undo restores only the selected item and does not undo actions already executed; stop started work in the host.',
      confirmUndo: 'Undo item',
      cancel: 'Cancel',
      'proposal.said': 'You: ',
      'proposal.confirmedBefore': 'Confirmed: ',
      'proposal.verifiedBefore': 'Recorded: ',
      'proposal.aiBefore': 'AI previously understood: ',
      'proposal.currentBefore': 'Current: ',
      'proposal.willDo': 'AI proposes: ',
      'proposal.why': 'Why: ',
      'proposal.defaultWhy': 'The AI proposed a different understanding from the current content.',
      'proposal.needDecision': 'Needs your decision',
      'proposal.ref': 'View source',
      'editor.titleEdit': 'Edit requirement',
      'editor.titleAdd': 'Add requirement',
      'editor.titleRestart': 'Start a new goal',
      'editor.old': 'Current',
      'editor.new': 'New',
      'editor.current': 'Current',
      'editor.placeholder': 'Write the requirement…',
      'editor.newPreview': 'New value preview',
      'editor.impact': 'Only this item changes; other requirements stay word for word. Old acceptance checks expire and the AI reads it on its next step.',
      'editor.goalPlaceholder': 'Say what you want to get',
      'editor.save': 'Save and correct',
      'editor.saveAdd': 'Save',
      'editor.delete': 'Delete this requirement',
      'editor.deleteConfirm': 'Deleting will remove:',
      'editor.deleteButton': 'Delete',
      'editor.keepLocked': 'Lock this requirement',
      'editor.wake': 'Have the AI respond immediately after saving',
      'editor.wakeHint': 'Starts one reply when the session is idle.',
      'editor.unchanged': 'No change',
      'editor.empty': 'Enter a requirement',
      'editor.restartPreview': 'These items move to history:',
      'editor.restartNote': 'The current mode stays; pending replies and checks are detached.',
      'editor.restartPlaceholder': 'Write the new goal (optional for now)',
      'editor.restartConfirm': 'Start new goal',
      'editor.parent': 'Attach to',
      'editor.parentGoal': 'Main goal',
      'save.stale': 'Content changed; compare and save again',
      'receipt.queued': 'Saved · Waiting for the AI’s next step',
      'receipt.entered': 'Entered this turn’s input · Waiting for the AI',
      'receipt.acknowledged': 'AI responded · Review the effect',
      'receipt.unanswered': 'Saved · No response yet',
      'receipt.undelivered': 'Saved · Not delivered',
      'receipt.superseded': 'Content changed; the earlier correction no longer applies.',
      'receipt.impact': 'AI’s stated impact:',
      'receipt.ackNote': 'This only confirms the AI’s understanding, not that anything ran; other work may still follow the old requirement and can be stopped in the host.',
      resend: 'Send again',
      resendWake: 'Have the AI respond now',
      queuedNote: 'Still queued; it will not be sent twice.',
      'checks.unverified': 'Unchecked',
      'checks.met': 'AI check: met',
      'checks.missed': 'AI check: missed',
      'checks.evidence': 'View evidence',
      'checks.version': 'Checked against content version {version}',
      'checks.notAcceptance': 'An AI check is not your acceptance',
      'checks.unverifiedNote': 'No evidence applies to the current content yet; old evidence expires when content changes.',
      'history.empty': 'No changes yet',
      'history.version': 'Version {version}',
      'history.user': 'You',
      'history.ai': 'AI',
      'history.added': 'Added',
      'history.deleted': 'Deleted',
      'history.unchanged': 'Reaffirmed',
      'history.sep': ': ',
      'action.edit': 'Edit',
      'action.confirm': 'Confirm',
      'action.reject': 'Reject',
      'action.accept': 'Adopt',
      'action.remove': 'Delete',
      'action.undo': 'Undo',
      'action.restart': 'Start new goal',
      'action.propose': 'AI updates understanding',
      'action.mode': 'Switch mode',
      'action.resend': 'Send again',
      'dock.prefix': 'Intent: ',
      'dock.sep': ' | ',
      'dock.noGoal': 'No goal yet',
      'dock.divergence': 'Needs review',
      'dock.loading': 'Loading…',
      'dock.start': 'Start a conversation to switch modes',
      'dock.closeInline': 'Collapse',
      'dock.open': 'View intent',
      'dock.refineWide': 'Refine intent, cut rework',
      'dock.refineShort': 'Refine intent',
      'dock.waitingShort': "The AI's understanding will appear here once it drafts one",
      'dock.unrecordedShort': 'No intent recorded for this turn',
      'dock.modeAria': 'Switch questioning mode',
      fixedSummary: 'Current understanding',
      fixedNoBoundaries: 'No boundaries yet',
      'value.title': 'Don’t just click Continue. See what the AI understood.',
      'value.body': 'See the outcomes, boundaries, and definition of done the AI has recorded. Correct what it got wrong and add what you’ve figured out. Keep one intent up to date to help AI follow your decisions, reduce guesswork and rework, and check the result against it.',
      'errors.permission': 'This session cannot change intent right now',
      'errors.conflict': 'Content changed; compare and save again',
      'errors.input': 'The request is invalid; check it and try again',
      'errors.duplicate': 'An equivalent requirement already exists; edit the existing item',
      'errors.notFound': 'That requirement is no longer there; refresh and try again',
      'errors.pending': 'Resolve the pending difference for this item first',
      'errors.unavailable': 'The session is unavailable; try again shortly',
      'errors.send': 'Sending failed; please retry',
      'errors.reused': 'That operation conflicts with an earlier request; refresh and try again',
      'errors.queued': 'Still queued; it will not be sent twice',
      'errors.cancelled': 'The operation was cancelled',
      'errors.empty': 'Enter a requirement',
      'errors.retry': 'Retry',
      'errors.back': 'Back to comparison',
      'errors.dismiss': 'Dismiss',
      'announce.saved': 'Saved and submitted',
      'announce.mode': 'Questioning mode switched',
      'announce.removed': 'Deleted and submitted',
      'announce.undo': 'Undone and submitted',
      'item.attachedTo': 'For: {text}',
      'review.title': 'Review changes first',
      'review.count': 'To decide: {count}',
      'review.more': 'More',
      'review.original': 'View my original request',
      'review.draft': 'Confirm what looks right. Edit anything the AI misunderstood.',
      'review.example': 'Draft an order export plan. Include only the orders I select.',
      'review.exampleLabel': 'Try a request like this',
      'review.checks': 'AI checks',
      'review.met': 'Met: {count}',
      'review.missed': 'Missed: {count}',
      'review.unverified': 'Unchecked: {count}',
      'review.waiting': 'No checks yet. Ask the AI to check each item at delivery.',
      'review.rows': 'View check details',
      'review.mode.deep': 'Clarify scope and checks in detail',
      'review.mode.balance': 'Ask only when the answer changes the plan',
      'review.mode.low': 'Use conventions for reversible details',
      'review.saving': 'Submitting…',
      'review.editEffect': 'Saving your edit replaces the pending suggestion for this item.',
      'review.rejectGroup': 'Reject this group',
      'review.rejectEffect': 'Rejecting removes all items below, including any confirmed children.',
      'review.undoBlocked': 'This item has children, so adding it cannot be undone on its own.',
      'review.rejected': 'Rejected: {text}',
      'review.firstMiss': 'Missed: {text}',
    }

    const marks = {
      route: 'M5 21V11q0-4 4-4h11m-4-4 4 4-4 4M5 15q0-3 4-3h2q3 0 3 3v5m-3-3 3 3 3-3',
      risk: 'M12 3 2 20h20ZM12 9v4m0 3v.3',
      intent: 'M10 17H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2M7 7h4M7 10h1M12 7h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm1 7 2 2 3-4',
      branch: 'M7 16V8m0 6c0-5 10 0 10-6M4 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0m10 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
      edit: 'm4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1 1-5zm10-10 4 4M13 20h8',
      plus: 'M5 12h14M12 5v14',
      check: 'm4.5 12 5 5 10-11',
      cross: 'm6 6 12 12m0-12L6 18',
      lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2m6 4v3',
      clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
      back: 'M4 11h10a6 6 0 0 1 0 12M4 11l5-5m-5 5 5 5',
      next: 'm9 6 6 6-6 6',
      star: 'm12 3 2.8 5.7 6.3 .9-4.6 4.4 1.1 6.3L12 17.3 6.4 20.3l1.1-6.3L2.9 9.6l6.3-.9Z',
    }
    function mark(name) {
      return h('svg', {
        className: 'ir-icon', viewBox: '0 0 24 24', width: 16, height: 16,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
      }, h('path', { d: marks[name] }))
    }

    const CSS = `
.ir-root {
  --ir-ink: var(--dsw-alias-label-primary);
  --ir-note: var(--dsw-alias-label-secondary);
  --ir-pen: var(--dsw-alias-brand-primary);
  --ir-paper: var(--dsw-alias-bg-base);
  --ir-raised: color-mix(in srgb, var(--ir-ink) 4%, var(--ir-paper));
  --ir-fold: color-mix(in srgb, var(--ir-ink) 5%, var(--ir-paper));
  --ir-wash: color-mix(in srgb, var(--ir-ink) 6%, var(--ir-paper));
  --ir-line: var(--dsw-alias-border-l2);
  --ir-rule: var(--dsw-alias-border-l1);
  --ir-accepted: var(--dsw-alias-state-success-primary);
  --ir-review: var(--dsw-alias-state-warn-primary);
  --ir-missed: var(--dsw-alias-state-error-primary);
  --ir-muted: var(--dsw-alias-state-idle-primary);
  --ir-text-sm: .875em;
  --ir-text-md: 1em;
  --ir-text-lg: 1.15em;
  --ir-text-xl: 1.3em;
  container-type: inline-size;
  box-sizing: border-box;
  color: var(--ir-ink);
  font-family: inherit;
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.5;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ir-root *, .ir-root *::before, .ir-root *::after { box-sizing: border-box; }
.ir-root.ir-pane, .ir-root.ir-inline { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.ir-pane { flex: 1 1 auto; height: 100%; padding: 0; gap: 0; background: var(--ir-paper); }
.ir-inline { border: 1px solid var(--ir-line); border-radius: 16px; background: var(--ir-raised); padding: 0; gap: 0; max-height: min(74vh, 780px); }
.ir-sticky-head { flex: none; display: flex; flex-direction: column; gap: 10px; padding: 14px 20px 12px; background: var(--ir-paper); border-bottom: 1px solid var(--ir-rule); }
.ir-inline .ir-sticky-head { background: var(--ir-paper); }
.ir-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 20px; display: flex; flex-direction: column; gap: 20px; scroll-padding: 12px; }
.ir-scroll > * { flex-shrink: 0; min-width: 0; }
.ir-section-block, .ir-request { min-width: 0; }
.ir-titlebar { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px 8px; }
.ir-title-block { display: flex; flex-direction: column; gap: 2px; flex: 1 1 12em; min-width: 0; }
.ir-title { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 650; line-height: 1.4; color: var(--ir-ink); }
.ir-title .ir-icon { width: 32px; height: 32px; padding: 6px; border-radius: 10px; background: var(--ir-wash); color: var(--ir-pen); }
.ir-subtitle { padding-inline-start: 40px; font-size: 12px; font-weight: 400; line-height: 1.45; color: var(--ir-note); }
.ir-icon { display: inline-block; vertical-align: middle; flex: none; }
.ir-mode-row, .ir-mode-caption { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 4px 8px; }
.ir-top { display: grid; gap: 6px; }
.ir-mode-label { font-size: var(--ir-text-sm); font-weight: 500; color: var(--ir-note); }
.ir-modes-wide { display: inline-flex; flex-wrap: wrap; border-radius: 12px; padding: 3px; gap: 2px; background: var(--ir-fold); }
.ir-modes-narrow { display: none; align-items: center; }
.ir-mode { position: relative; display: inline-flex; align-items: center; justify-content: center; min-height: 36px; padding: 4px 12px; border-radius: 8px; font-size: var(--ir-text-sm); font-weight: 500; color: var(--ir-note); cursor: pointer; user-select: none; }
.ir-mode input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.ir-mode:hover { color: var(--ir-ink); }
.ir-mode.is-active { background: var(--dsw-alias-bg-layer-1); color: var(--ir-ink); font-weight: 600; box-shadow: 0 1px 2px color-mix(in srgb, var(--ir-ink) 10%, transparent), inset 0 0 0 1px var(--ir-rule); }
.ir-mode:has(input:focus-visible), .ir-mode:focus-within { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
.ir-mode:has(input:disabled) { cursor: not-allowed; opacity: 0.45; }
.ir-modes-narrow select, .ir-dock-mode { padding: 4px 8px; }
.ir-modes-narrow select:focus-visible, .ir-dock-mode:focus-visible, .ir-root button:focus-visible, .ir-root summary:focus-visible, .ir-root textarea:focus-visible { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
.ir-mode-caption { font-size: 12px; color: var(--ir-note); }
.ir-root select { min-height: 36px; max-width: 100%; font: inherit; border-radius: 8px; background: var(--ir-fold); border: 1px solid var(--ir-line); color: var(--ir-ink); cursor: pointer; }
.ir-root select:disabled { opacity: .45; cursor: not-allowed; }
.ir-root select:focus-visible, .ir-section:focus-visible { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
.ir-root select:not(:disabled):hover { border-color: var(--ir-line); }
.ir-notice { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 8px 12px; border: 1px solid var(--ir-rule); border-inline-start: 3px solid var(--ir-line); border-radius: 10px; background: var(--ir-raised); font-size: var(--ir-text-sm); color: var(--ir-ink); }
.ir-notice-error { border-inline-start-color: var(--ir-missed); }
.ir-notice-warn { border-inline-start-color: var(--ir-review); }
.ir-notice-text { flex: 1 1 auto; min-width: 0; }
.ir-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.ir-root button, .ir-root summary {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-height: 36px; max-width: 100%; border-radius: 12px; padding: 0 12px;
  font: inherit; font-size: 1em; font-weight: 500; line-height: 1.4; cursor: pointer; color: var(--ir-ink);
  background: var(--ir-button, transparent); border: 1px solid var(--ir-edge, transparent);
  transition: transform 120ms cubic-bezier(.23,1,.32,1), background-color 120ms ease, border-color 120ms ease, color 120ms ease;
  touch-action: manipulation;
}
.ir-root summary { list-style: none; justify-content: flex-start; color: var(--ir-note); }
.ir-root summary::-webkit-details-marker { display: none; }
.ir-root details:not(.ir-more) > summary::before { content: ''; display: inline-block; width: 7px; height: 7px; margin: 0 8px 0 2px; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(-45deg); flex: none; }
.ir-root details[open]:not(.ir-more) > summary::before { transform: rotate(45deg); }
.ir-root button:disabled { cursor: not-allowed; opacity: .45; }
.ir-root .ir-btn-primary { --ir-button: var(--ir-pen); --ir-edge: var(--ir-pen); background: var(--ir-pen); border-color: var(--ir-pen); color: var(--ir-paper); font-weight: 650; }
.ir-root .ir-btn-accent { --ir-button: var(--ir-wash); --ir-edge: var(--ir-line); background: var(--ir-wash); border-color: var(--ir-line); color: var(--ir-ink); font-weight: 600; }
.ir-root .ir-btn-secondary { --ir-button: var(--ir-raised); --ir-edge: var(--ir-line); background: var(--ir-raised); border-color: var(--ir-line); color: var(--ir-ink); }
.ir-root .ir-btn-ghost, .ir-root .ir-btn-link { --ir-button: transparent; --ir-edge: transparent; background: transparent; border-color: transparent; color: var(--ir-note); }
.ir-root .ir-btn-link { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--ir-line); }
.ir-root .ir-btn-danger { --ir-button: transparent; --ir-edge: transparent; background: transparent; border-color: transparent; color: color-mix(in srgb, var(--ir-missed) 68%, var(--ir-ink)); }
.ir-root button:enabled:hover, .ir-root summary:hover { background: color-mix(in srgb, var(--ir-ink) 7%, var(--ir-button, transparent)); border-color: var(--ir-line); }
.ir-root button.ir-btn-danger:enabled:hover, .ir-root summary.ir-btn-danger:hover { background: color-mix(in srgb, var(--ir-missed) 10%, transparent); border-color: color-mix(in srgb, var(--ir-missed) 30%, transparent); }
.ir-root button:enabled:active, .ir-root summary:active { transform: scale(.97); }
.ir-root .ir-row-actions button, .ir-root .ir-row-actions summary, .ir-root .ir-btn-ghost, .ir-root .ir-btn-link, .ir-root .ir-jump, .ir-root .ir-ref summary, .ir-root .ir-details summary { min-height: 30px; border-radius: 8px; padding: 0 10px; font-size: var(--ir-text-sm); }
.ir-more { margin-inline-start: auto; min-width: 0; max-width: 100%; }
.ir-more[open] { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ir-more[open] > summary .ir-icon { transform: rotate(90deg); }
.ir-reject[open] { flex-basis: 100%; }
.ir-reject[open] .ir-preview-list { margin: 8px 0; }
.ir-said-text { padding: 8px 12px; border-inline-start: 2px solid var(--ir-line); color: var(--ir-note); }
.ir-said { min-width: 0; }
.ir-said-text, .ir-item-text { white-space: pre-wrap; }
.ir-clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.ir-fixed-summary { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border-inline-start: 2px solid var(--ir-pen); background: var(--ir-raised); }
.ir-fixed-line { display: flex; gap: 8px; min-width: 0; align-items: baseline; }
.ir-goal-line { align-items: center; }
.ir-goal-line .ir-fixed-text { font-size: var(--ir-text-md); font-weight: 500; color: var(--ir-ink); flex: 1 1 auto; }
.ir-goal-line .ir-source { flex-shrink: 0; }
.ir-fixed-label { flex: 0 0 auto; color: var(--ir-note); font-size: var(--ir-text-sm); }
.ir-fixed-text { min-width: 0; flex: 1 1 auto; color: var(--ir-note); font-size: var(--ir-text-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ir-section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.ir-section-head { display: flex; align-items: center; justify-content: space-between; gap: 4px 8px; flex-wrap: wrap; }
.ir-section-head h3 { display: flex; align-items: center; gap: 8px; margin: 0; font-size: var(--ir-text-lg); font-weight: 650; color: var(--ir-ink); }
.ir-muted { font-size: var(--ir-text-sm); color: var(--ir-note); font-weight: 400; }
.ir-goal-section { background: var(--ir-raised); border: 1px solid var(--ir-rule); border-radius: 18px; padding: 18px; box-shadow: 0 1px 2px color-mix(in srgb, var(--ir-ink) 6%, transparent); }
.ir-goal-section .ir-section-head h3 { font-size: var(--ir-text-sm); font-weight: 600; color: var(--ir-note); }
.ir-item { display: flex; flex-direction: column; gap: 6px; padding: 10px 0; min-width: 0; border-inline-start: 0; }
.ir-item + .ir-item { border-top: 1px solid color-mix(in srgb, var(--ir-rule) 70%, transparent); }
.ir-item:focus { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
.ir-item-goal { border-left: 0; }
.ir-item-head { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.ir-item-main { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; min-width: 0; }
.ir-item-text { flex: 1 1 12em; min-width: 0; }
.ir-item-goal .ir-item-text { font-size: var(--ir-text-xl); font-weight: 650; line-height: 1.45; letter-spacing: -0.01em; }
.ir-item-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: var(--ir-text-sm); color: var(--ir-note); }
.ir-source, .ir-lock, .ir-dock-pending, .ir-dock-prefix { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.ir-source, .ir-dock-pending { border-radius: 999px; padding: 2px 8px; font-size: var(--ir-text-sm); font-weight: 500; line-height: 1.4; background: color-mix(in srgb, var(--ir-signal, var(--ir-muted)) 10%, transparent); color: var(--ir-ink); }
.ir-source::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--ir-signal, var(--ir-muted)); flex: none; }
.ir-source-confirmed, .ir-source-verified { --ir-signal: var(--ir-accepted); }
.ir-source-ai, .ir-dock-pending { --ir-signal: var(--ir-review); }
.ir-source-user { --ir-signal: var(--ir-pen); }
.ir-lock { font-size: var(--ir-text-sm); color: var(--ir-note); }
.ir-lock .ir-icon { width: 13px; height: 13px; }
.ir-ref { display: inline; }
.ir-ref summary { cursor: pointer; color: var(--ir-note); }
.ir-ref-body, .ir-evidence-body { margin: 4px 0 0; padding: 6px 8px; border-radius: 8px; background: var(--ir-fold); white-space: pre-wrap; font-family: inherit; font-size: var(--ir-text-sm); max-height: 12em; overflow: auto; }
.ir-overview { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--ir-rule); border-radius: 14px; background: var(--ir-raised); }
.ir-scale { display: flex; gap: 4px; height: 6px; margin-top: 4px; }
.ir-scale > span { min-width: 4px; border-radius: 999px; background: var(--ir-signal); }
.ir-legend, .ir-check-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; font-variant-numeric: tabular-nums; font-size: var(--ir-text-sm); }
.ir-legend { justify-content: space-between; }
.ir-tone-met { --ir-signal: var(--ir-accepted); }
.ir-tone-missed { --ir-signal: var(--ir-missed); }
.ir-tone-unverified { --ir-signal: var(--ir-muted); }
.ir-legend > span, .ir-check { display: inline-flex; align-items: center; gap: 4px; font-weight: 500; }
.ir-legend .ir-icon, .ir-check .ir-icon { color: var(--ir-signal); stroke-width: 2.4; }
.ir-first-miss { border-inline-start: 2px solid var(--ir-missed); padding-inline-start: 8px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: var(--ir-text-sm); }
.ir-root .ir-jump { align-self: flex-start; color: var(--ir-note); text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--ir-line); background: transparent; }
.ir-check-note { flex: 1 0 100%; font-size: var(--ir-text-sm); }
.ir-evidence, .ir-ref, .ir-ref-body { min-width: 0; max-width: 100%; }
.ir-evidence[open] { flex-basis: 100%; }
.ir-review { gap: 12px; }
.ir-review h3 .ir-icon { color: var(--ir-review); width: 20px; height: 20px; }
.ir-proposal { display: grid; grid-template-columns: minmax(0,1fr); gap: 10px; padding: 16px; border: 1px solid var(--ir-rule); border-inline-start: 3px solid var(--ir-review); border-radius: 14px; background: var(--ir-raised); }
.ir-proposal-line { display: grid; grid-template-columns: minmax(0, 5.5em) minmax(0, 1fr); align-items: baseline; gap: 4px 8px; white-space: pre-wrap; }
.ir-proposal-label { font-size: var(--ir-text-sm); font-weight: 500; color: var(--ir-note); }
.ir-before { font-weight: 400; }
.ir-after { font-weight: 600; }
.ir-pill { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px; font-size: var(--ir-text-sm); font-weight: 500; color: var(--ir-ink); }
.ir-pill-warn { background: color-mix(in srgb, var(--ir-review) 14%, transparent); }
.ir-editor { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--ir-line); border-radius: 14px; background: var(--ir-raised); }
.ir-editor-title { font-size: var(--ir-text-md); font-weight: 650; color: var(--ir-ink); }
.ir-editor-old, .ir-editor-new { display: flex; flex-direction: column; gap: 4px; }
.ir-editor-label { font-size: var(--ir-text-sm); font-weight: 600; color: var(--ir-note); }
.ir-editor-value { white-space: pre-wrap; padding: 6px 8px; border-radius: 8px; background: var(--ir-fold); font-size: var(--ir-text-sm); max-height: 12em; overflow: auto; }
.ir-diff-del { text-decoration: line-through; background: color-mix(in srgb, var(--ir-missed) 12%, transparent); border-radius: 3px; }
.ir-diff-ins { text-decoration: underline; text-underline-offset: 3px; background: color-mix(in srgb, var(--ir-accepted) 15%, transparent); border-radius: 3px; font-weight: 600; }
.ir-editor textarea { width: 100%; min-height: 5em; resize: vertical; font: inherit; font-size: var(--ir-text-md); color: var(--ir-ink); background: var(--ir-paper); border: 1px solid var(--ir-line); border-radius: 10px; padding: 10px 12px; }
.ir-editor textarea:focus-visible { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
.ir-editor select { font: inherit; font-size: var(--ir-text-sm); padding: 4px 8px; border-radius: 8px; border: 1px solid var(--ir-line); background: var(--ir-paper); color: var(--ir-ink); }
.ir-checkbox { display: inline-flex; align-items: center; gap: 6px; font-size: var(--ir-text-sm); color: var(--ir-note); }
.ir-checkbox input { width: 16px; height: 16px; margin: 0; accent-color: var(--ir-pen); }
.ir-field { display: flex; flex-direction: column; gap: 4px; font-size: var(--ir-text-sm); color: var(--ir-note); }
.ir-lost-list, .ir-preview-list { margin: 0; padding-left: 1.3em; white-space: pre-wrap; display: flex; flex-direction: column; gap: 2px; }
.ir-receipt { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 1px solid var(--ir-rule); border-inline-start: 3px solid var(--ir-muted); border-radius: 12px; background: var(--ir-raised); }
.ir-receipt:has(.ir-receipt-ack) { border-inline-start-color: var(--ir-accepted); }
.ir-receipt:has(.ir-receipt-warn) { border-inline-start-color: var(--ir-review); }
.ir-receipt:has(.ir-receipt-pending) { border-inline-start-color: var(--ir-muted); }
.ir-receipt-status { display: flex; align-items: center; gap: 6px; font-size: var(--ir-text-sm); font-weight: 600; color: var(--ir-ink); }
.ir-receipt-status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--ir-signal, var(--ir-muted)); flex: none; }
.ir-receipt-ack { --ir-signal: var(--ir-accepted); }
.ir-receipt-pending { --ir-signal: var(--ir-muted); }
.ir-receipt-warn { --ir-signal: var(--ir-review); }
.ir-rejected { gap: 4px 8px; }
.ir-details { font-size: var(--ir-text-sm); }
.ir-details summary { cursor: pointer; color: var(--ir-note); }
.ir-history-list { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 0; }
.ir-history-row { display: flex; flex-direction: column; gap: 2px; padding-left: 10px; border-left: 2px solid var(--ir-rule); }
.ir-history-meta { font-size: var(--ir-text-sm); color: var(--ir-note); }
.ir-history-change { white-space: pre-wrap; font-size: var(--ir-text-md); line-height: 1.4; }
.ir-empty { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 0; color: var(--ir-note); }
.ir-loading { flex-direction: row; align-items: center; gap: 8px; }
.ir-spinner { width: 16px; height: 16px; flex: none; border-radius: 50%; border: 2px solid var(--ir-fold); border-top-color: var(--ir-pen); animation: ir-spin .9s linear infinite; }
.ir-empty-title { color: var(--ir-ink); font-size: var(--ir-text-lg); font-weight: 650; line-height: 1.4; }
.ir-start { display: grid; grid-template-columns: minmax(0,1fr); gap: 12px; padding: 20px; border: 1px solid var(--ir-rule); border-radius: 16px; background: var(--ir-raised); }
.ir-start .ir-empty { gap: 8px; padding: 0; }
.ir-start .ir-empty > .ir-icon { width: 24px; height: 24px; padding: 10px; border-radius: 12px; background: var(--ir-fold); color: var(--ir-pen); box-sizing: content-box; }
.ir-waiting { border-inline-start: 3px solid var(--ir-review); }
.ir-waiting .ir-empty > .ir-icon { color: var(--ir-review); background: color-mix(in srgb, var(--ir-review) 10%, transparent); animation: ir-breathe 2.8s ease-in-out infinite; }
.ir-after-turn { border-inline-start: 3px solid var(--ir-line); }
.ir-after-turn .ir-empty > .ir-icon { color: var(--ir-note); background: var(--ir-fold); }
.ir-waiting-note { font-size: var(--ir-text-md); font-weight: 500; line-height: 1.65; color: var(--ir-ink); max-width: 44em; text-wrap: pretty; }
.ir-after-turn-note { font-size: var(--ir-text-md); font-weight: 400; line-height: 1.65; color: var(--ir-note); max-width: 44em; text-wrap: pretty; }
.ir-empty-guide { font-size: var(--ir-text-md); line-height: 1.65; }
.ir-empty-guide { color: var(--ir-ink); }
.ir-example { display: grid; gap: 4px; padding: 8px 10px 8px 12px; border-inline-start: 1px solid var(--ir-line); border-radius: 0 8px 8px 0; background: var(--ir-fold); font-size: var(--ir-text-sm); color: var(--ir-ink); }
.ir-example strong { font-weight: 600; color: var(--ir-note); font-size: var(--ir-text-sm); }
.ir-value { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-left: 2px solid var(--ir-line); border-radius: 0 10px 10px 0; background: transparent; font-size: var(--ir-text-sm); line-height: 1.65; color: var(--ir-note); }
.ir-value-title { font-weight: 600; color: var(--ir-ink); }
.ir-value-body { margin: 0; line-height: 1.65; }
.ir-footer-actions { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 4px; }
.ir-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@keyframes ir-breathe { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
@keyframes ir-spin { to { transform: rotate(360deg); } }
.ir-dock-root { display: flex; flex-direction: column; gap: 6px; container-name: ir-dock; }
.ir-dock { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); align-items: center; gap: 6px 8px; padding: 6px 8px 6px 12px; border: 1px solid var(--ir-line); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 1px 2px color-mix(in srgb, var(--ir-ink) 6%, transparent); }
.ir-dock-main { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ir-dock-prefix { flex: 0 0 auto; white-space: nowrap; color: var(--ir-note); font-weight: 500; }
.ir-dock-source { flex: 0 0 auto; }
.ir-dock-text { flex: 0 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--ir-ink); font-weight: 500; }
.ir-dock-pending { flex: 0 0 auto; white-space: nowrap; font-weight: 600; color: var(--ir-ink); }
.ir-dock-side { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }
.ir-dock-open { flex: 0 0 auto; white-space: nowrap; text-align: center; }
.ir-dock-prefix .ir-icon { color: var(--ir-pen); width: 16px; height: 16px; padding: 5px; border-radius: 8px; background: var(--ir-fold); box-sizing: content-box; }
.ir-dock-pending .ir-icon { color: var(--ir-review); }
.ir-dock-waiting .ir-dock { border-color: color-mix(in srgb, var(--ir-review) 30%, var(--ir-line)); }
.ir-root .ir-dock-open { --ir-button: var(--ir-pen); --ir-edge: var(--ir-pen); background: var(--ir-pen); border-color: var(--ir-pen); color: var(--ir-paper); font-weight: 650; font-size: 1em; }
.ir-root .ir-dock-mode { font-size: 1em; background: transparent; border-color: transparent; border-radius: 8px; padding: 4px 8px; }
.ir-root .ir-dock-mode:not(:disabled):hover { background: var(--ir-fold); border-color: transparent; }
.ir-dock-cta-short { display: none; }
.ir-dock-mode { max-width: 8em; min-width: 0; }
.ir-dock-note { display: flex; align-items: flex-start; gap: 8px; padding: 8px 12px; border-inline-start: 2px solid var(--ir-review); border-radius: 10px; background: color-mix(in srgb, var(--ir-review) 6%, var(--ir-paper)); font-size: var(--ir-text-md); font-weight: 400; line-height: 1.5; color: var(--ir-ink); overflow-wrap: anywhere; }
.ir-dock-note > span { flex: 1 1 auto; min-width: 0; }
.ir-dock-note .ir-icon { color: var(--ir-review); width: 18px; height: 18px; margin-top: 3px; }
.ir-dock-note-quiet { border-inline-start-color: var(--ir-line); background: var(--ir-raised); }
.ir-dock-note-quiet .ir-icon { color: var(--ir-note); }
.ir-dock-error { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; font-size: var(--ir-text-sm); color: var(--ir-ink); background: var(--ir-raised); border: 1px solid var(--ir-missed); border-radius: 10px; }
.ir-dock-inline { padding: 0; border: 0; background: transparent; display: block; }
.ir-direction { display: grid; gap: 12px; min-width: 0; overflow-wrap: anywhere; }
.ir-direction h2 { margin: 0; font-size: var(--ir-text-xl); font-weight: 650; line-height: 1.45; text-wrap: pretty; }
.ir-direction p { margin: 0; }
.ir-route-label { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--ir-note); font-size: var(--ir-text-sm); font-weight: 600; }
.ir-route-label .ir-icon { color: var(--ir-pen); }
.ir-route-risk .ir-icon { color: var(--ir-review); }
.ir-route-pair { display: grid; gap: 0; padding-block: 4px; }
.ir-route-point { display: grid; gap: 3px; position: relative; margin-inline-start: 6px; padding: 0 0 14px 20px; }
.ir-route-point:last-child { padding-bottom: 0; }
.ir-route-point:not(:last-child)::after { content: ''; position: absolute; inset-inline-start: -1px; top: 12px; bottom: -6px; border-inline-start: 2px solid var(--ir-line); }
.ir-route-point::before { content: ''; position: absolute; inset-inline-start: -5px; top: 6px; width: 6px; height: 6px; border-radius: 50%; border: 2px solid var(--ir-note); background: var(--ir-paper); }
.ir-route-point:last-child::before { border-color: var(--ir-pen); background: var(--ir-pen); }
.ir-route-point strong { font-weight: 600; }
.ir-route-warning, .ir-direction-receipt { display: grid; gap: 5px; padding: 10px 12px; font-size: var(--ir-text-sm); border-radius: 8px; background: color-mix(in srgb, var(--ir-review) 9%, var(--ir-paper)); }
.ir-direction-receipt { background: var(--ir-fold); font-size: var(--ir-text-md); }
.ir-direction-editor { display: grid; gap: 10px; min-width: 0; }
.ir-direction-editor textarea { margin-top: 6px; width: 100%; min-height: 6em; box-sizing: border-box; resize: vertical; border-radius: 8px; border: 1px solid var(--ir-line); padding: 10px; color: var(--ir-ink); background: var(--ir-fold); font: inherit; }
.ir-direction-editor select { width: 100%; padding: 6px 8px; }
.ir-route-rows { border-top: 1px solid var(--ir-rule); padding-top: 6px; }
.ir-route-rows > summary { font-weight: 600; color: var(--ir-ink); }
.ir-route-rows > div { margin: 8px 0; overflow-wrap: anywhere; }
.ir-direction .ir-actions button, .ir-root .ir-route-dock .ir-dock-open { white-space: normal; overflow-wrap: anywhere; padding-block: 6px; }
.ir-route-dock .ir-dock-main { display: grid; gap: 2px; overflow-wrap: anywhere; }
.ir-route-dock .ir-dock-text { white-space: normal; overflow: visible; text-overflow: clip; }
.ir-route-dock .ir-dock-pending { white-space: normal; font-size: var(--ir-text-sm); }
.ir-root .ir-route-dock { grid-template-columns: minmax(0, 1fr) fit-content(44%); padding-block: 10px; }
.ir-guided .ir-item-goal .ir-item-text { font-size: var(--ir-text-md); }
.ir-guided .ir-goal-section { padding: 8px 0; border: 0; border-radius: 0; box-shadow: none; background: transparent; }
.ir-guided .ir-top { padding: 0; }
.ir-guided .ir-sticky-head { gap: 6px; }
.ir-guided .ir-scroll > .ir-route-rows[open] { display: flex; flex-direction: column; gap: 12px; }
.ir-root .ir-direction :focus-visible, .ir-root .ir-direction:focus-visible { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
@container (max-width: 380px) {
  .ir-modes-wide { display: none; }
  .ir-modes-narrow { display: inline-flex; }
  .ir-scroll { padding: 14px; gap: 16px; }
  .ir-sticky-head { padding: 12px 14px 10px; }
  .ir-subtitle { display: none; }
  .ir-proposal, .ir-start { padding: 14px; }
  .ir-goal-section { padding: 14px; }
  .ir-proposal-line { grid-template-columns: minmax(0,1fr); }
  .ir-notice { flex-wrap: wrap; }
  .ir-notice-text { flex-basis: 100%; }
  .ir-root .ir-actions button { padding-inline: 8px; }
  .ir-row-actions { column-gap: 4px; }
  .ir-mode-caption { gap: 0 8px; }
}
@container ir-dock (max-width: 600px) {
  .ir-dock-cta-wide { display: none; }
  .ir-dock-cta-short { display: inline; }
}
@container ir-dock (max-width: 520px) {
  .ir-dock { grid-template-columns: minmax(0, 1fr); }
  .ir-root .ir-route-dock { grid-template-columns: minmax(0, 1fr); }
  .ir-dock-side { justify-content: flex-start; }
}
@container ir-dock (max-width: 380px) {
  .ir-dock-prefix .ir-icon, .ir-dock-pending .ir-icon { display: none; }
  .ir-dock-main { gap: 4px; }
  .ir-dock-source, .ir-dock-pending { padding-inline: 6px; }
}
@media (pointer: coarse) {
  .ir-root button, .ir-root summary, .ir-root .ir-mode, .ir-root select, .ir-root .ir-checkbox, .ir-root .ir-row-actions button, .ir-root .ir-row-actions summary, .ir-root .ir-btn-link, .ir-root .ir-btn-ghost, .ir-root .ir-ref summary, .ir-root .ir-details summary { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .ir-root * { transition: none !important; animation: none !important; }
  .ir-root button:enabled:active, .ir-root summary:active { transform: none; }
}
.ir-welcome {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 72%, transparent);
  container-type: normal;
}
.ir-welcome-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  width: min(100%, 420px);
  padding: 24px;
  border: 1px solid var(--ir-line);
  border-radius: 20px;
  background: var(--ir-paper);
  box-shadow: 0 20px 60px color-mix(in srgb, var(--ir-ink) 20%, transparent);
}
.ir-welcome-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--ir-pen) 12%, var(--ir-paper));
  color: var(--ir-pen);
}
.ir-welcome-badge .ir-icon { width: 22px; height: 22px; }
.ir-welcome-title {
  margin: 2px 0 0;
  font-size: var(--ir-text-lg);
  font-weight: 650;
  line-height: 1.35;
  color: var(--ir-ink);
}
.ir-welcome-body {
  margin: 0;
  font-size: var(--ir-text-md);
  line-height: 1.65;
  color: var(--ir-note);
  max-width: 30em;
  text-wrap: pretty;
}
.ir-welcome-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
}
.ir-root .ir-welcome-star, .ir-root .ir-welcome-later {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid transparent;
  border-radius: 12px;
  font: inherit;
  font-size: var(--ir-text-md);
  font-weight: 600;
  line-height: 1.4;
  text-decoration: none;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 120ms cubic-bezier(.23,1,.32,1), background-color 120ms ease, border-color 120ms ease;
}
.ir-root .ir-welcome-star {
  background: var(--ir-pen);
  border-color: var(--ir-pen);
  color: var(--ir-paper);
}
.ir-root .ir-welcome-star:hover {
  background: color-mix(in srgb, var(--ir-pen) 88%, var(--ir-ink));
  border-color: var(--ir-pen);
  color: var(--ir-paper);
}
.ir-root .ir-welcome-star:active { transform: scale(.97); }
.ir-root .ir-welcome-later {
  background: var(--ir-raised);
  border-color: var(--ir-line);
  color: var(--ir-ink);
}
.ir-root .ir-welcome-later:hover {
  background: color-mix(in srgb, var(--ir-ink) 6%, var(--ir-raised));
  border-color: var(--ir-line);
}
.ir-root .ir-welcome-close {
  position: absolute;
  inset-block-start: 12px;
  inset-inline-end: 12px;
  width: 36px;
  height: 36px;
  min-height: 36px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--ir-note);
}
.ir-root .ir-welcome-close:hover { color: var(--ir-ink); }
.ir-welcome-star:focus-visible, .ir-welcome-later:focus-visible { outline: 2px solid var(--ir-pen); outline-offset: 2px; }
@media (max-width: 440px) {
  .ir-welcome { padding: 14px; }
  .ir-welcome-card { padding: 20px; }
  .ir-welcome-actions > * { flex: 1 1 100%; }
}
@media (pointer: coarse) {
  .ir-root .ir-welcome-close, .ir-root .ir-welcome-star, .ir-root .ir-welcome-later { min-height: 44px; }
}`

    function createObservable(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot() { return value },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(next) {
          if (Object.is(value, next)) return
          value = next
          for (const listener of [...listeners]) {
            try { listener() } catch { /* a stale subscriber must not block others */ }
          }
        },
      }
    }

    function createUiStore() {
      const pane = new Map()
      const inline = new Map()
      const route = new Map()
      const paneEntry = (sessionId) => {
        let entry = pane.get(sessionId)
        if (entry === undefined) {
          entry = { count: 0, source: createObservable(false) }
          pane.set(sessionId, entry)
        }
        return entry
      }
      const inlineEntry = (sessionId) => {
        let entry = inline.get(sessionId)
        if (entry === undefined) {
          entry = { open: false, source: createObservable(false) }
          inline.set(sessionId, entry)
        }
        return entry
      }
      return {
        directionUi(sessionId) {
          if (!route.has(sessionId)) route.set(sessionId, { drafts: new Map(), seen: new Map() })
          return route.get(sessionId)
        },
        paneSource(sessionId) { return paneEntry(sessionId).source },
        enterPane(sessionId) {
          const entry = paneEntry(sessionId)
          entry.count += 1
          if (entry.count === 1) entry.source.set(true)
          const inlineState = inline.get(sessionId)
          if (inlineState !== undefined && inlineState.open) {
            inlineState.open = false
            inlineState.source.set(false)
          }
        },
        leavePane(sessionId) {
          const entry = pane.get(sessionId)
          if (entry === undefined) return
          entry.count = Math.max(0, entry.count - 1)
          if (entry.count === 0) entry.source.set(false)
        },
        inlineSource(sessionId) { return inlineEntry(sessionId).source },
        setInline(sessionId, open) {
          const entry = inlineEntry(sessionId)
          entry.open = Boolean(open)
          entry.source.set(entry.open)
        },
        dispose() {
          for (const entry of pane.values()) entry.source.set(false)
          for (const entry of inline.values()) entry.source.set(false)
          pane.clear()
          inline.clear()
          route.clear()
        },
      }
    }

    function feedbackStatus(feedback, inbox) {
      if (!feedback) return null
      const queues = [inbox?.['next-turn'], inbox?.['next-step']]
      const known = queues.every(Array.isArray)
      const queued = known && queues.some(queue => queue.some(m => m?.id === feedback.messageId))
      const phase = feedback.phase === 'queued' ? !known ? 'delivery' : queued ? 'queued' : 'undelivered' : feedback.phase
      return { phase, retry: known && !queued && ['undelivered', 'unanswered'].includes(phase) }
    }

    function relatedChecks(topic, view) {
      if (view.checksBlocked || !Array.isArray(topic.affected)) return []
      return view.checks.filter(c => topic.affected.includes(c.criterionId) && c.revision === view.contentRev && c.evidence?.trim())
    }

    function advicePrimaryKey(view) {
      const advice = view?.advice
      if (!advice || advice.v !== 1) return null
      if (advice.unavailable === true) return 'advice.unavailable'
      if (advice.attemptIssue === 'error') return 'advice.attempt'
      if (advice.attemptIssue === 'unknown') return 'advice.unknown'
      if (advice.needsReview === true) return 'advice.change'
      if (Array.isArray(advice.priorClaims) && advice.priorClaims.length > 0) return 'advice.prior'
      return null
    }

    function topicStage(topic, view) {
      if (topic.kind === 'gap') {
        const checks = relatedChecks(topic, view)
        if (checks.some(c => c.result === 'missed')) return 'missed'
        if (checks.length && checks.length === topic.affected.length && checks.every(c => c.result === 'met')) return 'met'
        return 'gap'
      }
      if (topic.openImpact && topic.evidence && topic.stage === 'reported') return 'evidence'
      return topic.kind === 'choice' && topic.stage === 'planned' ? 'underway' : topic.stage
    }

    function consequence(topic, view) {
      const stage = topicStage(topic, view)
      if (stage === 'met' || stage === 'missed') return relatedChecks(topic, view).find(c => c.result === stage).evidence
      return topic.impact
    }

    // Shared ordering prevents a dock reminder from opening on a different decision.
    function pickFocus(view, inbox, ui) {
      const d = view?.direction
      const adviceKey = advicePrimaryKey(view)
      if (!d?.topics.length) {
        return {
          topics: [],
          adviceKey,
          adviceFocus: adviceKey !== null && !(Array.isArray(view?.proposals) && view.proposals.length > 0),
        }
      }
      const status = feedbackStatus(d.feedback, inbox)
      const score = topic => {
        if (topic.risk === 'irreversible' && topic.stage === 'planned') return 0
        if (topic.openImpact || ['partial', 'failed'].includes(topic.stage)) return 1
        if (d.feedback?.key === topic.key && ['undelivered', 'unanswered'].includes(status.phase)) return 2
        if (['gap', 'missed'].includes(topicStage(topic, view)) || relatedChecks(topic, view).some(c => c.result === 'missed')) return 4
        return topic.stage === 'withdrawn' ? 6 : 5
      }
      const seen = topic => ui?.seen.get(topic.key) === topic.at && d.feedback?.key !== topic.key
      const topics = [...d.topics].sort((a, b) => score(a) - score(b) || Number(seen(a)) - Number(seen(b)) || b.at - a.at)
      // Folding a risk reduces its footprint, never its priority relative to lower-stakes work.
      const candidate = topics.find(topic => score(topic) <= 1 || !seen(topic))
      const first = candidate && view.proposals.length && score(candidate) > 2 ? null : candidate
      const adviceFocus = adviceKey !== null && !(first && score(first) <= 2)
        && !(Array.isArray(view.proposals) && view.proposals.length > 0)
      return {
        topics, first, status, adviceKey, adviceFocus,
        foldedRisk: first && seen(first) ? first : null,
      }
    }

    function routeAction(t, topic) {
      if (topic.openImpact) return t('route.inspect')
      return t(topic.kind === 'gap' ? 'route.verify' : 'route.adjust', { subject: topic.subject })
    }

    let opCounter = 0
    function newOpId() {
      opCounter += 1
      try {
        if (globalThis.crypto !== undefined && typeof globalThis.crypto.randomUUID === 'function') {
          return `op-${globalThis.crypto.randomUUID()}`
        }
      } catch { /* fall through */ }
      return `op-${Date.now().toString(36)}-${opCounter}-${Math.random().toString(36).slice(2, 10)}`
    }

    function categoryForHostText(text) {
      if (typeof text === 'string') return HOST_CATEGORY.get(text) ?? 'send'
      return 'send'
    }

    function shortText(text, limit) {
      const normalized = typeof text === 'string' ? text.trim().replace(/\s+/gu, ' ') : ''
      return normalized.length > limit ? `${normalized.slice(0, limit - 1)}…` : normalized
    }

    function comparisonParts(before, after) {
      const left = typeof before === 'string' ? before : ''
      const right = typeof after === 'string' ? after : ''
      const shortest = Math.min(left.length, right.length)
      let prefix = 0
      while (prefix < shortest && left[prefix] === right[prefix]) prefix += 1
      let suffix = 0
      while (suffix < shortest - prefix && left[left.length - 1 - suffix] === right[right.length - 1 - suffix]) suffix += 1
      const prefixText = left.slice(0, prefix)
      const removed = left.slice(prefix, left.length - suffix)
      const added = right.slice(prefix, right.length - suffix)
      const leftSuffix = suffix === 0 ? '' : left.slice(left.length - suffix)
      const rightSuffix = suffix === 0 ? '' : right.slice(right.length - suffix)
      return {
        before: [
          prefixText,
          removed.length > 0 ? h('del', { className: 'ir-diff-del', key: 'del' }, removed) : null,
          leftSuffix,
        ],
        after: [
          prefixText,
          added.length > 0 ? h('ins', { className: 'ir-diff-ins', key: 'ins' }, added) : null,
          rightSuffix,
        ],
        changed: removed.length > 0 || added.length > 0,
      }
    }

    function snapshotKey(item) {
      if (item === null || item === undefined) return 'null'
      return [
        item.id, item.kind, item.text, item.source, item.locked, item.rev,
        item.parentId ?? '', item.ref ?? '',
      ].join('\u0000')
    }

    function childrenToRemove(items, item) {
      const removed = new Set([item.id])
      if (item.kind === 'goal') {
        for (const candidate of items) removed.add(candidate.id)
      } else if (item.kind === 'outcome') {
        let changed = true
        while (changed) {
          changed = false
          for (const candidate of items) {
            if (candidate.parentId !== undefined && removed.has(candidate.parentId) && !removed.has(candidate.id)) {
              removed.add(candidate.id)
              changed = true
            }
          }
        }
      }
      return items.filter(candidate => removed.has(candidate.id))
    }

    function IntentContent({
      view, inbox, sessionId, running, t, send, inline, onClose, directionUi,
    }) {
      const [editing, setEditing] = useState(null)
      const [pendingUndo, setPendingUndo] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [announce, setAnnounce] = useState({ text: '', key: 0 })
      const [expandedTexts, setExpandedTexts] = useState(() => new Set())
      const [requestExpanded, setRequestExpanded] = useState(false)
      const aliveRef = useRef(true)
      const busyRef = useRef(false)
      const rowRefs = useRef(new Map())
      const criteriaRef = useRef(null)
      const requirementsRef = useRef(null)
      const pendingFocusRef = useRef(null)
      const editorRef = useRef(null)
      const deleteCancelRef = useRef(null)
      const errorRef = useRef(null)
      const undoButtonRef = useRef(null)
      const radioName = `ir-mode-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
      const announceResult = useCallback((text) => {
        setAnnounce(previous => ({ text, key: previous.key + 1 }))
      }, [])

      useEffect(() => {
        aliveRef.current = true
        return () => { aliveRef.current = false }
      }, [])
      useEffect(() => {
        if (editing !== null) {
          const el = editorRef.current
          if (el && typeof el.focus === 'function') el.focus()
        }
      }, [editing?.type, editing?.itemId, editing?.kind, editing?.deleting])
      useEffect(() => {
        if (editing?.deleting !== true) return
        const el = deleteCancelRef.current
        if (el && typeof el.focus === 'function') el.focus()
      }, [editing?.deleting, editing?.itemId])
      useEffect(() => {
        if (busy || editing !== null) return
        const id = pendingFocusRef.current
        if (id === null) return
        pendingFocusRef.current = null
        const el = rowRefs.current.get(id)
        if (el && typeof el.focus === 'function') el.focus()
      }, [busy, editing, view])
      useEffect(() => {
        if (error === null) return
        const el = errorRef.current
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' })
      }, [error])
      useEffect(() => {
        if (pendingUndo === null) return
        const el = undoButtonRef.current
        if (el && typeof el.focus === 'function') el.focus()
      }, [pendingUndo])

      const items = view?.items ?? []
      const goal = items.find(item => item.kind === 'goal')
      const hasSession = sessionId !== undefined && sessionId !== null
      const viewReady = view !== undefined && view !== null
      const waitingForUnderstanding = hasSession && viewReady && goal === undefined && view.hasRequest === true && running === true
      const unrecordedAfterTurn = hasSession && viewReady && goal === undefined && view.hasRequest === true && running !== true
      const outcomes = items.filter(item => item.kind === 'outcome')
      const boundaries = items.filter(item => item.kind === 'boundary')
      const criteria = items.filter(item => item.kind === 'criterion')
      const questions = items.filter(item => item.kind === 'question')
      const outcomeTitle = new Map(outcomes.map(item => [item.id, item.text]))
      const hasCurrentReceipt = view?.receipt !== undefined && view.receipt.revision === view.contentRev
      const receipt = hasCurrentReceipt ? view.receipt : undefined
      const route = useMemo(() => directionUi ?? { drafts: new Map(), seen: new Map() }, [directionUi, sessionId])
      const [, refreshRoute] = useState(0)
      const directionRef = useRef(null)
      const adviceRef = useRef(null)
      const inputRef = useRef(null)
      const d = view?.direction
      const { topics, first, status, foldedRisk, adviceKey, adviceFocus } = pickFocus(view, inbox, route)
      const feedback = d?.feedback
      const selected = topics.find(topic => topic.key === route.selected)
      const draft = route.drafts.get(route.selected)
      const topic = draft ? selected ?? draft.topic : selected ?? (foldedRisk ? null : first)
      const savedDrafts = [...route.drafts.values()].filter(other => other !== draft)
      const previousImpact = (view?.directionHistory ?? []).filter(row => row.basis !== view.contentRev && row.last.openImpact)
      const guided = Boolean(topic || topics.length || savedDrafts.length || view?.directionHistory?.length)
      const draftStale = draft && (!goal || (draft.scope === 'method' && !selected) || (selected && draft.at !== selected.at)
        || draft.basis !== view?.contentRev || draft.version !== d?.rev || draft.base !== view?.rev)
      const refresh = () => refreshRoute(n => n + 1)
      const selectTopic = value => {
        if (value) route.seen.delete(value.key)
        route.selected = value?.key
        route.selectedAt = value?.at
        route.focus = true
        refresh()
      }
      const updateDraft = patch => {
        route.drafts.set(topic.key, { ...draft, ...patch })
        refresh()
      }
      const compareDraft = target => {
        if (target.key !== topic.key && route.drafts.has(target.key)) return
        route.drafts.delete(topic.key)
        route.drafts.set(target.key, { ...draft, topic: target, at: target.at, basis: view.contentRev,
          version: d.rev, base: view.rev, sent: null, wake: false })
        selectTopic(target)
      }
      const startFeedback = () => {
        const text = topic.openImpact ? t('route.checkFacts', { subject: topic.subject })
          : topic.kind === 'gap' ? t('route.verifyAgain', { subject: topic.subject }) : topic.alternative ?? ''
        route.selected = topic.key
        route.selectedAt = topic.at
        updateDraft({ topic, at: topic.at, basis: view.contentRev, version: d.rev, base: view.rev, text, scope: 'method', wake: false })
      }
      const cancelFeedback = () => {
        route.drafts.delete(topic.key)
        selectTopic(selected)
        setError(null)
      }
      useEffect(() => {
        if (route.focus && directionRef.current) {
          route.focus = false
          directionRef.current.focus()
        }
      })
      useEffect(() => {
        if (route.adviceFocus && adviceRef.current) {
          route.adviceFocus = false
          adviceRef.current.open = true
          if (typeof adviceRef.current.focus === 'function') adviceRef.current.focus()
        }
      })
      useEffect(() => {
        if (draft) inputRef.current?.focus()
      }, [route, draft?.topic?.key])
      useEffect(() => {
        // A successful command result alone does not prove that it reached the projection.
        for (const [key, pending] of route.drafts) {
          if (!pending.sent || (feedback?.messageId !== pending.sent && receipt?.messageId !== pending.sent)) continue
          route.drafts.delete(key)
          if (route.selected === key) {
            route.selected = undefined
            route.focus = true
          }
          refreshRoute(n => n + 1)
        }
      }, [route, draft, feedback?.messageId, receipt?.messageId])
      // Keeping the original also records “reject”, but does not remove a draft.
      const changes = receipt === undefined ? [] : view.history.filter(entry => entry.changeId === receipt.changeId)
      const rejected = changes.length === 1 && changes[0].action === 'reject' && changes[0].after === null
        ? changes[0].before : null

      const perform = useCallback(async (payload, options = {}) => {
        if (busyRef.current) return false
        busyRef.current = true
        setBusy(true)
        setError(null)
        let response
        try {
          response = await send(payload)
        } catch {
          response = { ok: false, category: 'send' }
        }
        if (!aliveRef.current) return false
        if (response !== undefined && response.ok === true) {
          if (options.focusItemId !== undefined) pendingFocusRef.current = options.focusItemId
          if (options.announceKey !== undefined) announceResult(t(options.announceKey))
          if (typeof options.onSuccess === 'function') options.onSuccess()
          setBusy(false)
          busyRef.current = false
          return true
        }
        const category = response?.category ?? 'send'
        setError({ category, payload, options, retryable: category === 'send' })
        announceResult(t(`errors.${category}`))
        setBusy(false)
        busyRef.current = false
        return false
      }, [send, t, announceResult])

      const changeMode = useCallback((mode) => {
        if (view === undefined || view === null || mode === view.mode || busyRef.current) return
        void perform({
          action: 'mode',
          opId: newOpId(),
          baseRev: view.rev,
          value: mode,
        }, { announceKey: 'announce.mode' })
      }, [perform, view])

      const openEdit = useCallback((item) => {
        setPendingUndo(null)
        setError(null)
        setEditing({
          type: 'edit',
          itemId: item.id,
          draft: item.text,
          originalText: item.text,
          originalLocked: item.locked,
          keepLocked: true,
          wake: false,
          deleting: false,
        })
      }, [])

      const openAdd = useCallback((kind, parentId) => {
        setPendingUndo(null)
        setError(null)
        setEditing({
          type: 'add',
          kind,
          parentId: parentId ?? '',
          draft: '',
          keepLocked: true,
          wake: false,
        })
      }, [])

      const openRestart = useCallback(() => {
        setPendingUndo(null)
        setError(null)
        setEditing({ type: 'restart', draft: '', wake: false })
      }, [])

      const closeEditor = useCallback(() => {
        setEditing(null)
        setError(null)
        setPendingUndo(null)
      }, [])

      const submitEditor = useCallback(async (editorOverride) => {
        const editor = editorOverride ?? editing
        if (editor === null || editor === undefined || view === null || view === undefined || busyRef.current) return
        if (editor.type === 'edit') {
          if (editor.deleting) return
          const text = editor.draft.trim()
          if (text.length === 0) {
            setError({ category: 'empty', retryable: false })
            announceResult(t('errors.empty'))
            return
          }
          const current = items.find(item => item.id === editor.itemId)
          if (current !== undefined && current.text === text && current.source === 'confirmed' && current.locked === editor.keepLocked && current.ref === undefined) {
            setEditing(null)
            pendingFocusRef.current = editor.itemId
            setError(null)
            return
          }
          const payload = {
            action: 'edit',
            opId: newOpId(),
            baseRev: view.rev,
            itemId: editor.itemId,
            value: { text, locked: editor.keepLocked },
          }
          if (editor.wake === true && !running) payload.wake = true
          await perform(payload, {
            focusItemId: editor.itemId,
            announceKey: 'announce.saved',
            onSuccess: () => { setEditing(null); setError(null) },
          })
          return
        }
        if (editor.type === 'add') {
          const text = editor.draft.trim()
          if (text.length === 0) {
            setError({ category: 'empty', retryable: false })
            announceResult(t('errors.empty'))
            return
          }
          const value = { kind: editor.kind, text, locked: editor.keepLocked }
          if (editor.parentId !== undefined && editor.parentId !== '') value.parentId = editor.parentId
          const payload = { action: 'edit', opId: newOpId(), baseRev: view.rev, value }
          if (editor.wake === true && !running) payload.wake = true
          await perform(payload, {
            announceKey: 'announce.saved',
            onSuccess: () => { setEditing(null); setError(null) },
          })
          return
        }
        if (editor.type === 'restart') {
          const text = editor.draft.trim()
          const payload = { action: 'restart', opId: newOpId(), baseRev: view.rev }
          if (text.length > 0) payload.value = text
          if (editor.wake === true && !running) payload.wake = true
          await perform(payload, {
            announceKey: 'announce.saved',
            onSuccess: () => { setEditing(null); setError(null); setPendingUndo(null) },
          })
        }
      }, [editing, perform, items, running, t, view, announceResult])

      const quickAction = useCallback((action, itemId, wake) => {
        if (view === null || view === undefined || busyRef.current) return
        const payload = { action, opId: newOpId(), baseRev: view.rev }
        if (itemId !== undefined) payload.itemId = itemId
        if (wake === true && !running) payload.wake = true
        const options = {
          focusItemId: itemId,
          announceKey: action === 'remove' ? 'announce.removed' : action === 'undo' ? 'announce.undo' : 'announce.saved',
        }
        if (action === 'remove') {
          options.onSuccess = () => { setEditing(null); setPendingUndo(null) }
        } else if (action === 'reject' && !view.proposals.some(proposal => proposal.itemId === itemId)) {
          const item = view.items.find(candidate => candidate.id === itemId)
          const single = item !== undefined && childrenToRemove(view.items, item).length === 1
          options.onSuccess = () => setPendingUndo(single ? itemId : null)
        } else {
          options.onSuccess = () => setPendingUndo(null)
        }
        void perform(payload, options)
      }, [perform, running, view])

      const confirmDelete = useCallback(() => {
        if (editing?.type !== 'edit') return
        const itemId = editing.itemId
        if (view === null || view === undefined || busyRef.current) return
        void perform({ action: 'remove', opId: newOpId(), baseRev: view.rev, itemId }, {
          announceKey: 'announce.removed',
          onSuccess: () => { setEditing(null); setPendingUndo(itemId) },
        })
      }, [editing, perform, view])

      const toggleText = useCallback((key) => {
        setExpandedTexts(previous => {
          const next = new Set(previous)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          return next
        })
      }, [])

      const retryError = useCallback(() => {
        if (error === undefined || error === null || error.payload === undefined) return
        void perform(error.payload, error.options ?? {})
      }, [error, perform])

      const renderSourceBadge = (item) => h(React.Fragment, null,
        h('span', { className: `ir-source ir-source-${item.source}` }, t(`source.${item.source}`)),
        item.ref !== undefined ? h('details', { className: 'ir-ref' },
          h('summary', null, t('source.ref')),
          h('div', { className: 'ir-ref-body' }, item.ref),
        ) : null,
      )

      const undoStatus = (itemId) => {
        if (view === null || view === undefined) return false
        const entries = view.history.filter(entry => entry.itemId === itemId && entry.action !== 'undo')
        if (entries.length === 0) return false
        const last = entries[entries.length - 1]
        const current = items.find(item => item.id === itemId)
        if (current === undefined) return last.after === null
        if (last.after === null) return false
        if (snapshotKey(last.after) !== snapshotKey(current)) return false
        if (last.before === null && childrenToRemove(items, current).length > 1) return 'hasChildren'
        return true
      }

      const renderEditing = () => {
        if (editing === null) return null
        if (editing.type === 'edit') {
          const current = items.find(item => item.id === editing.itemId)
          if (editing.deleting) {
            const lost = current === undefined ? [] : childrenToRemove(items, current)
            return h('div', {
              className: 'ir-editor',
              key: 'editor-delete',
              onKeyDown: event => {
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeEditor() }
              },
            },
              h('div', { className: 'ir-editor-title' }, t('editor.deleteConfirm')),
              h('ul', { className: 'ir-lost-list' }, lost.map(item => h('li', { key: item.id }, item.text))),
              h('div', { className: 'ir-actions' },
                h('button', { type: 'button', className: 'ir-btn-danger', disabled: busy || current === undefined, onClick: confirmDelete }, t('editor.deleteButton')),
                h('button', { type: 'button', ref: deleteCancelRef, className: 'ir-btn-secondary', disabled: busy, onClick: () => setEditing(previous => previous === null ? previous : { ...previous, deleting: false }) }, t('cancel')),
              ),
            )
          }
          const stale = current === undefined || current.text !== editing.originalText
          const currentText = current === undefined ? '' : current.text
          const parts = comparisonParts(currentText, editing.draft)
          return h('div', {
            className: 'ir-editor',
            key: 'editor-edit',
            onKeyDown: event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeEditor() }
            },
          },
            h('div', { className: 'ir-editor-title' }, t('editor.titleEdit')),
            stale ? h('div', { className: 'ir-notice ir-notice-warn', role: 'status' }, t('save.stale')) : null,
            h('div', { className: 'ir-editor-old' },
              h('span', { className: 'ir-editor-label' }, stale ? t('editor.current') : t('editor.old')),
              h('div', { className: 'ir-editor-value' }, current === undefined
                ? t('empty.noItems')
                : (editing.draft.length > 0 ? parts.before : currentText)),
            ),
            h('div', { className: 'ir-editor-new' },
              h('label', { className: 'ir-editor-label', htmlFor: undefined }, t('editor.new')),
              h('textarea', {
                ref: editorRef,
                'aria-label': t('editor.new'),
                value: editing.draft,
                readOnly: busy,
                onChange: event => setEditing(previous => previous === null ? previous : { ...previous, draft: event.target.value }),
              }),
            ),
            editing.draft.length > 0 && parts.changed ? h('div', { className: 'ir-editor-new' },
              h('span', { className: 'ir-editor-label' }, t('editor.newPreview')),
              h('div', { className: 'ir-editor-value' }, ...parts.after),
            ) : null,
            h('label', { className: 'ir-checkbox' },
              h('input', {
                type: 'checkbox',
                checked: editing.keepLocked,
                disabled: busy,
                onChange: event => setEditing(previous => previous === null ? previous : { ...previous, keepLocked: event.target.checked }),
              }),
              h('span', null, t('editor.keepLocked')),
            ),
            !running && sessionId !== undefined ? h('label', { className: 'ir-checkbox' },
              h('input', {
                type: 'checkbox',
                checked: editing.wake,
                disabled: busy,
                onChange: event => setEditing(previous => previous === null ? previous : { ...previous, wake: event.target.checked }),
              }),
              h('span', null, t('editor.wake')),
            ) : null,
            !running && sessionId !== undefined ? h('div', { className: 'ir-muted' }, t('editor.wakeHint')) : null,
            h('div', { className: 'ir-muted' }, t('editor.impact')),
            view.proposals.some(proposal => proposal.itemId === editing.itemId)
              ? h('div', { className: 'ir-notice ir-notice-warn' }, t('review.editEffect')) : null,
            h('div', { className: 'ir-actions' },
              h('button', { type: 'button', className: 'ir-btn-primary', disabled: busy || current === undefined, onClick: () => { void submitEditor() } }, t('editor.save')),
              h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: closeEditor }, t('cancel')),
              h('button', {
                type: 'button',
                className: 'ir-btn-ghost ir-btn-danger',
                disabled: busy || current === undefined,
                onClick: () => setEditing(previous => previous === null ? previous : { ...previous, deleting: true }),
              }, t('editor.delete')),
            ),
          )
        }
        if (editing.type === 'add') {
          const goalParentOptions = outcomes
          return h('div', {
            className: 'ir-editor',
            key: 'editor-add',
            onKeyDown: event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeEditor() }
            },
          },
            h('div', { className: 'ir-editor-title' }, editing.kind === 'goal' ? t('empty.writeGoal') : t(`add.${editing.kind}`)),
            h('textarea', {
              ref: editorRef,
              'aria-label': editing.kind === 'goal' ? t('empty.writeGoal') : t(`add.${editing.kind}`),
              placeholder: editing.kind === 'goal' ? t('editor.goalPlaceholder') : t('editor.placeholder'),
              value: editing.draft,
              readOnly: busy,
              onChange: event => setEditing(previous => previous === null ? previous : { ...previous, draft: event.target.value }),
            }),
            editing.kind !== 'goal' && editing.kind !== 'outcome' && goalParentOptions.length > 0
              ? h('label', { className: 'ir-field' },
                h('span', null, t('editor.parent')),
                h('select', {
                  value: editing.parentId ?? '',
                  disabled: busy,
                  onChange: event => setEditing(previous => previous === null ? previous : { ...previous, parentId: event.target.value }),
                },
                h('option', { value: '' }, t('editor.parentGoal')),
                goalParentOptions.map(outcome => h('option', { key: outcome.id, value: outcome.id }, shortText(outcome.text, 60))),
              ))
              : null,
            h('label', { className: 'ir-checkbox' },
              h('input', {
                type: 'checkbox',
                checked: editing.keepLocked,
                disabled: busy,
                onChange: event => setEditing(previous => previous === null ? previous : { ...previous, keepLocked: event.target.checked }),
              }),
              h('span', null, t('editor.keepLocked')),
            ),
            !running && sessionId !== undefined ? h('label', { className: 'ir-checkbox' },
              h('input', {
                type: 'checkbox',
                checked: editing.wake,
                disabled: busy,
                onChange: event => setEditing(previous => previous === null ? previous : { ...previous, wake: event.target.checked }),
              }),
              h('span', null, t('editor.wake')),
            ) : null,
            !running && sessionId !== undefined ? h('div', { className: 'ir-muted' }, t('editor.wakeHint')) : null,
            h('div', { className: 'ir-muted' }, t('editor.impact')),
            h('div', { className: 'ir-actions' },
              h('button', { type: 'button', className: 'ir-btn-primary', disabled: busy, onClick: () => { void submitEditor() } }, t('editor.saveAdd')),
              h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: closeEditor }, t('cancel')),
            ),
          )
        }
        // restart
        return h('div', {
          className: 'ir-editor',
          key: 'editor-restart',
          onKeyDown: event => {
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeEditor() }
          },
        },
          h('div', { className: 'ir-editor-title' }, t('editor.titleRestart')),
          h('div', { className: 'ir-muted' }, t('editor.restartNote')),
          items.length > 0 ? h('div', null,
            h('div', { className: 'ir-editor-label' }, t('editor.restartPreview')),
            h('ul', { className: 'ir-preview-list' }, items.map(item => h('li', { key: item.id }, item.text))),
          ) : null,
          h('textarea', {
            ref: editorRef,
            'aria-label': t('editor.restartPlaceholder'),
            placeholder: t('editor.restartPlaceholder'),
            value: editing.draft,
            readOnly: busy,
            onChange: event => setEditing(previous => previous === null ? previous : { ...previous, draft: event.target.value }),
          }),
          !running && sessionId !== undefined ? h('label', { className: 'ir-checkbox' },
            h('input', {
              type: 'checkbox',
              checked: editing.wake,
              disabled: busy,
              onChange: event => setEditing(previous => previous === null ? previous : { ...previous, wake: event.target.checked }),
            }),
            h('span', null, t('editor.wake')),
          ) : null,
          h('div', { className: 'ir-actions' },
            h('button', { type: 'button', className: 'ir-btn-primary', disabled: busy, onClick: () => { void submitEditor() } }, t('editor.restartConfirm')),
            h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: closeEditor }, t('cancel')),
          ),
        )
      }

      // Count only checks that still belong to a visible criterion at this content revision.
      const currentChecks = new Map((view?.checks ?? [])
        .filter(check => check.revision === view.contentRev)
        .map(check => [check.criterionId, check]))
      const resultOf = item => currentChecks.get(item.id)?.result ?? 'unverified'
      const renderOverview = () => {
        if (criteria.length === 0) return null
        const counts = { met: 0, missed: 0, unverified: 0 }
        for (const item of criteria) counts[resultOf(item)] += 1
        const groups = Object.entries(counts).filter(([, count]) => count > 0)
        const first = criteria.find(item => resultOf(item) === 'missed') ?? criteria[0]
        return h('section', { key: 'overview', className: 'ir-overview', 'aria-label': t('review.checks') },
          h('div', { className: 'ir-section-head' },
            h('h3', null, t('review.checks')),
            h('span', { className: 'ir-muted' }, t('checks.notAcceptance')),
          ),
          h('div', { className: 'ir-scale', 'aria-hidden': true },
            groups.map(([result, count]) => h('span', {
              key: result, className: `ir-tone-${result}`, style: { flex: count },
            })),
          ),
          h('div', { className: 'ir-legend' }, groups.map(([result, count]) => h('span', {
            key: result, className: `ir-tone-${result}`,
          }, mark(result === 'met' ? 'check' : result === 'missed' ? 'cross' : 'clock'), t(`review.${result}`, { count })))),
          counts.unverified === criteria.length ? h('div', { className: 'ir-muted' }, t('review.waiting')) : null,
          counts.missed > 0 ? h('div', { className: 'ir-first-miss' }, t('review.firstMiss', { text: first.text })) : null,
          h('button', {
            type: 'button', className: 'ir-btn-link ir-jump',
            onClick: () => {
              if (requirementsRef.current) requirementsRef.current.open = true
              const row = rowRefs.current.get(first.id) ?? criteriaRef.current
              row?.focus({ preventScroll: true })
              row?.scrollIntoView({ block: 'nearest' })
            },
          }, t('review.rows'), mark('next')),
        )
      }

      const renderCheck = (item) => {
        const check = currentChecks.get(item.id)
        const result = resultOf(item)
        return h('div', { className: 'ir-check-row' },
          h('span', { className: `ir-check ir-tone-${result}` },
            mark(result === 'met' ? 'check' : result === 'missed' ? 'cross' : 'clock'), t(`checks.${result}`)),
          result !== 'unverified' && check?.evidence !== undefined ? h('details', { className: 'ir-evidence' },
            h('summary', null, t('checks.evidence')),
            h('pre', { className: 'ir-evidence-body' }, check.evidence),
          ) : null,
        )
      }

      const renderItem = (item) => {
        const pendingProposal = view?.proposals?.some(proposal => proposal.itemId === item.id) === true
        if (editing?.type === 'edit' && editing.itemId === item.id) return pendingProposal ? null : renderEditing()
        const expanded = expandedTexts.has(item.id)
        const long = item.text.length > 120 || item.text.includes('\n')
        const parentTitle = item.parentId === undefined ? undefined : (item.parentId === goal?.id ? goal?.text : outcomeTitle.get(item.parentId))
        const actions = []
        const secondary = []
        if (!pendingProposal && !(item.source === 'confirmed' && item.locked === true)) {
          actions.push(h('button', {
            key: 'confirm',
            type: 'button',
            className: 'ir-btn-accent',
            disabled: busy,
            onClick: () => quickAction('confirm', item.id),
          }, mark('check'), t('confirm')))
        }
        actions.push(h('button', {
          key: 'edit',
          type: 'button',
          className: 'ir-btn-secondary',
          disabled: busy,
          onClick: () => openEdit(item),
        }, mark('edit'), t('edit')))
        if (!pendingProposal && item.source === 'ai' && !item.locked) {
          const affected = childrenToRemove(items, item)
          const reject = h('button', {
            key: 'reject',
            type: 'button',
            className: affected.length > 1 ? 'ir-btn-danger' : 'ir-btn-ghost',
            disabled: busy,
            onClick: () => quickAction('reject', item.id),
          }, t(affected.length > 1 ? 'review.rejectGroup' : 'reject'))
          actions.push(affected.length === 1 ? reject : h('details', { key: 'reject-group', className: 'ir-reject' },
            h('summary', null, t('reject')),
            h('div', { className: 'ir-muted' }, t('review.rejectEffect')),
            h('ul', { className: 'ir-preview-list' }, affected.map(entry => h('li', { key: entry.id }, entry.text))),
            reject,
          ))
        }
        secondary.push(h('button', {
          key: 'remove',
          type: 'button',
          className: 'ir-btn-ghost ir-btn-danger',
          disabled: busy,
          onClick: () => {
            setPendingUndo(null)
            setError(null)
            setEditing({
              type: 'edit',
              itemId: item.id,
              draft: item.text,
              originalText: item.text,
              originalLocked: item.locked,
              keepLocked: true,
              wake: false,
              deleting: true,
            })
          },
        }, t('remove')))
        const undo = undoStatus(item.id)
        if (undo === 'hasChildren') {
          secondary.unshift(h('span', { key: 'undo-reason', className: 'ir-muted' }, t('review.undoBlocked')))
        } else if (undo) {
          secondary.unshift(h('button', {
            key: 'undo',
            type: 'button',
            className: 'ir-btn-ghost',
            disabled: busy,
            onClick: () => { setPendingUndo(item.id); setError(null) },
          }, mark('back'), t('undo')))
        }
        return h('div', {
          key: item.id,
          className: `ir-item ir-item-${item.kind}`,
          'data-item-id': item.id,
          tabIndex: -1,
          ref: element => {
            if (element === null) rowRefs.current.delete(item.id)
            else rowRefs.current.set(item.id, element)
          },
        },
          h('div', { className: 'ir-item-head' },
            h('div', { className: 'ir-item-main' },
              h('span', { className: `ir-item-text${long && !expanded ? ' ir-clamp' : ''}` }, item.text),
              long ? h('button', {
                type: 'button',
                className: 'ir-btn-link',
                'aria-expanded': expanded,
                onClick: () => toggleText(item.id),
              }, expanded ? t('collapse') : t('expand')) : null,
            ),
            h('div', { className: 'ir-item-meta' },
              renderSourceBadge(item),
              item.locked ? h('span', { className: 'ir-lock' }, mark('lock'), t('locked')) : null,
              parentTitle !== undefined ? h('span', null, t('item.attachedTo', { text: shortText(parentTitle, 60) })) : null,
            ),
            h('div', { className: 'ir-actions ir-row-actions' }, actions,
              h('details', { className: 'ir-more' },
                h('summary', null, t('review.more'), mark('next')),
                h('div', { className: 'ir-actions' }, secondary),
              ),
            ),
          ),
          item.kind === 'criterion' ? renderCheck(item) : null,
        )
      }

      const renderProposal = (proposal) => {
        const why = proposal.why === 'proposed-change' ? t('proposal.defaultWhy') : proposal.why
        const parts = comparisonParts(proposal.before, proposal.after)
        const targetItem = items.find(candidate => candidate.id === proposal.itemId)
        const beforeKey = targetItem?.source === 'user'
          ? 'proposal.said'
          : targetItem?.source === 'confirmed'
            ? 'proposal.confirmedBefore'
            : targetItem?.source === 'verified'
              ? 'proposal.verifiedBefore'
              : targetItem?.source === 'ai'
                ? 'proposal.aiBefore'
                : 'proposal.currentBefore'
        const editingHere = editing?.type === 'edit' && editing.itemId === proposal.itemId && targetItem !== undefined
        return h('div', { className: 'ir-proposal', key: proposal.itemId },
          h('div', { className: 'ir-proposal-line ir-before' },
            h('span', { className: 'ir-proposal-label' }, t(beforeKey)),
            h('span', null, ...parts.before),
          ),
          h('div', { className: 'ir-proposal-line ir-after' },
            h('span', { className: 'ir-proposal-label' }, t('proposal.willDo')),
            h('span', null, ...parts.after),
          ),
          h('div', { className: 'ir-muted' }, t('proposal.why'), why),
          proposal.ref !== undefined ? h('details', { className: 'ir-details' },
            h('summary', null, t('proposal.ref')),
            h('div', { className: 'ir-ref-body' }, proposal.ref),
          ) : null,
          editingHere ? renderEditing() : h('div', { className: 'ir-actions' },
            h('button', { type: 'button', className: 'ir-btn-primary', disabled: busy, onClick: () => quickAction('reject', proposal.itemId) }, t('keepOriginal')),
            h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: () => quickAction('accept', proposal.itemId) }, t('acceptChange')),
            h('button', {
              type: 'button',
              className: 'ir-btn-ghost',
              disabled: busy,
              onClick: () => {
                const item = items.find(candidate => candidate.id === proposal.itemId)
                if (item !== undefined) openEdit(item)
              },
            }, mark('edit'), t('editOwn')),
          ),
        )
      }

      const renderReceipt = () => {
        if (view === null || view === undefined) return null
        if (view.receipt !== undefined && !hasCurrentReceipt) {
          return h('section', { className: 'ir-receipt ir-receipt-pending', 'aria-label': t('sections.receipt') },
            h('div', { className: 'ir-section-head' }, h('h3', null, t('sections.receipt'))),
            h('div', { className: 'ir-receipt-status ir-receipt-pending', role: 'status', 'aria-live': 'polite' }, t('receipt.superseded')),
          )
        }
        if (receipt === undefined) return null
        const inboxQueues = inbox !== undefined && inbox !== null ? [inbox['next-turn'] ?? [], inbox['next-step'] ?? []] : undefined
        const inQueue = inboxQueues === undefined ? undefined : inboxQueues.some(queue => queue.some(message => message?.id === receipt.messageId))
        let phase = receipt.phase
        if (phase === 'queued' && inQueue === false) phase = 'undelivered'
        const statusText = guided && phase === 'undelivered' ? t('route.savedOnly') : t(`receipt.${phase}`)
        const pending = phase !== 'acknowledged'
        const canResend = pending && inQueue === false && phase !== 'entered'
        const statusClass = phase === 'acknowledged' ? 'ir-receipt-ack' : (phase === 'undelivered' ? 'ir-receipt-warn' : 'ir-receipt-pending')
        return h('section', { className: 'ir-receipt', 'aria-label': t('sections.receipt') },
          h('div', { className: 'ir-section-head' },
            h('h3', null, t('sections.receipt')),
            pending && view.proposals.length > 0 ? h('span', { className: 'ir-pill ir-pill-warn' }, t('proposal.needDecision')) : null,
          ),
          h('div', { className: `ir-receipt-status ${statusClass}`, role: 'status', 'aria-live': 'polite' }, statusText),
          rejected && pendingUndo !== rejected.id ? h('div', { className: 'ir-actions ir-rejected' },
            h('span', null, t('review.rejected', { text: rejected.text })),
            h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy,
              onClick: () => { setPendingUndo(rejected.id); setError(null) },
            }, mark('back'), t('undo')),
          ) : null,
          phase === 'queued' && inQueue === true ? h('div', { className: 'ir-muted' }, t('queuedNote')) : null,
          phase === 'acknowledged' && receipt.impact !== undefined ? h('details', { className: 'ir-details' },
            h('summary', null, t('receipt.impact')),
            h('div', { className: 'ir-ref-body' }, receipt.impact),
          ) : null,
          phase === 'acknowledged' ? h('div', { className: 'ir-muted' }, t('receipt.ackNote')) : null,
          canResend ? h('div', { className: 'ir-actions' },
            h('button', {
              type: 'button',
              className: 'ir-btn-secondary',
              disabled: busy,
              onClick: () => quickAction('resend'),
            }, t('resend')),
            !running ? h('button', {
              type: 'button',
              className: 'ir-btn-primary',
              disabled: busy,
              onClick: () => quickAction('resend', undefined, true),
            }, t('resendWake')) : null,
          ) : null,
        )
      }

      const renderHistory = () => {
        if (view === null || view === undefined || view.history.length === 0) return null
        const groups = []
        const index = new Map()
        for (const entry of view.history) {
          const key = `${entry.changeId}\u0000${entry.revision}\u0000${entry.action}`
          let group = index.get(key)
          if (group === undefined) {
            group = { key, revision: entry.revision, action: entry.action, actor: entry.actor, entries: [] }
            index.set(key, group)
            groups.push(group)
          }
          group.entries.push(entry)
        }
        groups.reverse()
        return h('section', { className: 'ir-section', 'aria-label': t('sections.history') },
          h('details', { className: 'ir-details' },
            h('summary', null, mark('clock'), `${t('sections.history')} (${groups.length})`),
            h('div', { className: 'ir-history-list' }, groups.map(group => h('div', { className: 'ir-history-row', key: group.key },
              h('div', { className: 'ir-history-meta' },
                `${t('history.version', { version: group.revision })} · ${t(`history.${group.actor}`)} · ${t(`action.${group.action}`)}`,
              ),
              group.entries.map((entry, entryIndex) => {
                let text
                if (entry.before === null && entry.after !== null) text = `${t('history.added')}${t('history.sep')}${entry.after.text}`
                else if (entry.before !== null && entry.after === null) text = `${t('history.deleted')}${t('history.sep')}${entry.before.text}`
                else if (entry.before !== null && entry.after !== null && entry.before.text === entry.after.text) text = `${t('history.unchanged')}${t('history.sep')}${entry.after.text}`
                else text = `${entry.before?.text ?? ''} → ${entry.after?.text ?? ''}`
                return h('div', { className: 'ir-history-change', key: `${group.key}-${entryIndex}` }, text)
              }),
            ))),
          ),
        )
      }

      const renderRequest = () => {
        if (view?.requestRef === undefined) return null
        const text = view.requestRef.text
        const long = text.length > 120 || text.includes('\n')
        return h('details', { className: 'ir-said ir-details' },
          h('summary', null, t('review.original')),
          h('div', { className: `ir-said-text${long && !requestExpanded ? ' ir-clamp' : ''}` },
            text,
            view.requestRef.attachments === true ? h('span', { className: 'ir-muted' }, t('request.attachments')) : null,
          ),
          long ? h('button', {
            type: 'button',
            className: 'ir-btn-link',
            'aria-expanded': requestExpanded,
            onClick: () => setRequestExpanded(previous => !previous),
          }, requestExpanded ? t('collapse') : t('expand')) : null,
        )
      }

      const directionVersions = () => ({ baseRev: view.rev, contentRev: view.contentRev, directionRev: d.rev })
      const submitFeedback = async () => {
        if (busyRef.current || !draft || draftStale || !draft.text.trim() || draft.sent) return
        const opId = newOpId()
        const text = draft.text.trim().replace(/[\r\n]+/gu, ' ')
        const payload = draft.scope === 'method'
          ? { action: 'feedback', opId, ...directionVersions(), value: { key: topic.key, at: topic.at, text }, wake: draft.wake }
          : { action: 'edit', opId, baseRev: view.rev, value: { kind: draft.scope, text, locked: true }, wake: draft.wake }
        const sent = `ir-${opId}`
        updateDraft({ sent })
        const ok = await perform(payload, { direction: true })
        if (!ok && route.drafts.get(topic.key)?.sent === sent) updateDraft({ sent: null })
      }

      const renderDirectionEditor = () => {
        const method = draft.scope === 'method'
        const disabled = busy || Boolean(draft.sent)
        const unchanged = method && feedback?.key === topic.key && feedback.phase !== 'acknowledged'
          && feedback.text === draft.text.trim().replace(/\s+/gu, ' ')
        return h('div', { className: 'ir-direction-editor' },
          h('label', null, t('route.ask'), h('textarea', {
            ref: inputRef, disabled, value: draft.text, rows: 3,
            onChange: event => updateDraft({ text: event.target.value }),
            onKeyDown: event => {
              if (event.key === 'Escape' && !event.isComposing && !event.nativeEvent?.isComposing) cancelFeedback()
            },
          })),
          h('select', { 'aria-label': t('route.scope'), value: draft.scope, disabled,
            onChange: event => updateDraft({ scope: event.target.value }),
          }, ['method', 'boundary', 'outcome'].map(value => h('option', { key: value, value }, t(`route.${value}`)))),
          h('p', { className: 'ir-muted' }, method ? t('route.methodNote') : t('route.ruleNote', { text: draft.text })),
          method && feedback ? h('p', { className: 'ir-route-warning' }, t(unchanged ? 'route.unchanged' : 'route.replace'), ' ', feedback.text) : null,
          draftStale ? h('div', { className: 'ir-route-warning' },
            t('route.conflict'), h('div', null, t('route.before'), ' · ', draft.topic.summary),
            goal ? h('div', null, t('route.yours'), ' · ', goal.text) : null,
            !selected ? h('div', null, t('route.archived')) : null,
            goal && (selected || !method) ? h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy,
              onClick: () => compareDraft(topic),
            }, t('route.rebase')) : null,
            !selected && method ? topics.filter(other => !route.drafts.has(other.key)).map(other => h('button', {
              key: other.key, type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: () => compareDraft(other),
            }, t('route.attach', { subject: other.subject, summary: other.summary }))) : null,
          ) : null,
          h('label', { className: 'ir-checkbox' }, h('input', { type: 'checkbox', disabled, checked: draft.wake,
            onChange: event => updateDraft({ wake: event.target.checked }),
          }), t('route.wake')),
          draft.sent ? h('div', { role: 'status', className: 'ir-muted' }, t('route.sent')) : null,
          draft.sent && !busy ? h('button', { type: 'button', className: 'ir-btn-link',
            onClick: () => updateDraft({ sent: null, wake: false }),
          }, t('route.unconfirmed')) : null,
          h('div', { className: 'ir-actions' },
            h('button', { type: 'button', disabled: disabled || !draft.text.trim() || Boolean(draftStale || unchanged),
              className: 'ir-btn-primary ir-direction-send', onClick: submitFeedback,
            }, t(method ? 'route.send' : 'route.save')),
            h('button', { type: 'button', className: 'ir-btn-ghost', disabled: busy, onClick: cancelFeedback }, t('cancel')),
          ),
        )
      }

      const renderFeedback = () => !feedback ? null : h('div', { className: 'ir-direction-receipt' },
        h('div', { className: 'ir-muted' }, t('route.feedbackFor', { subject: topics.find(t => t.key === feedback.key).subject })),
        h('strong', null, t(`route.${status.phase}`)),
        h('p', null, feedback.text),
        feedback.impact ? h('p', { className: 'ir-muted' }, feedback.impact) : null,
        status.retry ? h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy,
          onClick: () => perform({ action: 'retryFeedback', opId: newOpId(), ...directionVersions(), value: { id: feedback.id } }),
        }, t('route.resend')) : null,
      )

      const renderDirection = () => {
        const others = topics.filter(t => t.key !== topic?.key && t.key !== foldedRisk?.key)
        const point = (label, value) => h('div', { className: 'ir-route-point' },
          h('span', { className: 'ir-muted' }, label), h('strong', null, value))
        const history = view.directionHistory ?? []
        const old = history.find(row => row.key === topic?.key && row.basis === topic?.basis)?.last
        const risk = topic && (topic.risk === 'irreversible' || topic.openImpact || ['partial', 'failed'].includes(topic.stage))
        const related = topic ? relatedChecks(topic, view) : []
        return h('section', { key: 'direction', className: 'ir-direction', tabIndex: -1, ref: directionRef, 'aria-label': t('route.title') },
          foldedRisk && foldedRisk.key !== topic?.key ? h('button', {
            type: 'button', className: 'ir-btn-secondary ir-folded-risk', onClick: () => selectTopic(foldedRisk),
          }, mark('risk'), t(foldedRisk.openImpact ? 'route.earlier' : 'route.planned'), ' · ', foldedRisk.openImpact?.summary ?? foldedRisk.impact) : null,
          !foldedRisk && topic && first && first.key !== topic.key ? h('button', {
            type: 'button', className: 'ir-btn-secondary', onClick: () => selectTopic(first),
          }, t('route.new'), ' · ', first.subject, ' · ', first.openImpact?.summary ?? first.impact) : null,
          savedDrafts.map(other => h('button', { key: other.topic.key, type: 'button', className: 'ir-btn-link ir-resume-draft',
            onClick: () => selectTopic(other.topic),
          }, t('route.resume', { subject: other.topic.subject }))),
          topic ? h(React.Fragment, null,
            h('div', { className: `ir-route-label${risk ? ' ir-route-risk' : ''}` }, mark(risk ? 'risk' : 'route'),
              topic.at <= view.inheritedThrough ? t('route.inherited') : null, t(draft && !selected ? 'route.old' : `route.${topicStage(topic, view)}`), ' · ', topic.subject),
            !draft && selected && route.selectedAt !== selected.at ? h('p', { className: 'ir-muted' }, t('route.detailsChanged')) : null,
            h('h2', null, consequence(topic, view)),
            topic.openImpact && topic.openImpact.at !== topic.at
              ? h('p', { className: 'ir-route-warning' }, t('route.previous', { text: topic.openImpact.summary })) : null,
            h('div', { className: 'ir-route-pair' },
              old && old.summary !== topic.summary ? point(t('route.before'), old.summary) : null,
              point(t('route.title'), topic.summary),
              topic.alternative ? point(t('route.next'), topic.alternative) : null,
            ),
            view.checksBlocked ? h('p', { className: 'ir-muted' }, t('route.blocked')) : null,
            !criteria.length ? h('p', { className: 'ir-muted' }, t('route.noCriteria')) : null,
            risk || draft ? h('p', { className: 'ir-route-warning' }, risk && topic.stage === 'planned' ? t('route.notStarted') : null, t('route.warn')) : null,
            draft ? renderDirectionEditor() : h('div', { className: 'ir-actions' },
              h('button', { type: 'button', className: 'ir-btn-primary ir-adjust', disabled: busy || editing !== null, onClick: startFeedback }, topicStage(topic, view) === 'met' ? t('route.recheck') : routeAction(t, topic)),
              feedback?.key !== topic.key ? h('button', { type: 'button', className: 'ir-btn-ghost', onClick: () => {
                route.seen.set(topic.key, topic.at)
                selectTopic(null)
              } }, t('route.collapse')) : null,
            ),
            h('details', { className: 'ir-route-rows', key: `evidence-${topic.at}` },
              h('summary', null, t('route.why')),
              topic.why ? h('div', null, topic.why) : null,
              h('div', { className: 'ir-muted' }, t(topic.evidence || related.length ? 'route.source' : 'route.missing')),
              topic.evidence ? h('div', null, topic.evidence) : null,
              related.map(c => h('div', { key: c.criterionId }, t(`route.${c.result}`), ' · ', c.evidence)),
            ),
          ) : null,
          renderFeedback(),
          previousImpact.length ? h('details', { className: 'ir-route-rows' }, h('summary', null, t('route.oldRisk')),
            previousImpact.map(row => h('div', { key: `${row.basis}:${row.key}` }, t('route.old'), ' · ', row.last.openImpact.summary)),
          ) : null,
          others.length ? h('details', { className: 'ir-route-rows' },
            h('summary', null, t('route.other', { count: others.length })),
            others.map(other => h('div', { key: other.key }, h('button', { type: 'button', className: 'ir-btn-secondary',
              onClick: () => selectTopic(other),
            }, other.subject, ' · ', other.impact))),
          ) : null,
          history.length ? h('details', { className: 'ir-route-rows' }, h('summary', null, t('route.recent')),
            [...history].reverse().map(row => h('div', { key: `${row.basis}:${row.key}` },
              h('div', { className: 'ir-muted' }, row.basis !== view.contentRev ? t('route.old') : t('route.changes', { count: row.count })),
              h('strong', null, row.last.subject), ' · ', row.first.summary,
              row.first.at !== row.last.at ? h('div', null, row.last.summary) : null,
              row.last.openImpact ? h('div', null, t('route.previous', { text: row.last.openImpact.summary })) : null,
              row.lastFeedback ? h('div', null, row.lastFeedback.text, row.lastFeedback.impact ? ` · ${row.lastFeedback.impact}` : '') : null,
            )),
          ) : null,
          h('p', { className: 'ir-muted' }, t('route.intro')),
        )
      }

      const renderAdvice = () => {
        const advice = view?.advice
        if (!advice || advice.v !== 1) return null
        const prior = Array.isArray(advice.priorClaims) ? advice.priorClaims : []
        const lines = []
        if (advice.needsReview === true) lines.push(t('advice.change'))
        if (advice.attemptIssue === 'error') lines.push(t('advice.attempt'))
        else if (advice.attemptIssue === 'unknown') lines.push(t('advice.unknown'))
        if (advice.unavailable === true) lines.push(t('advice.unavailable'))
        if (lines.length === 0 && prior.length === 0) return null
        const body = []
        if (advice.needsReview === true) body.push(h('p', { key: 'review' }, t('advice.review')))
        if (advice.unavailable === true) body.push(h('p', { key: 'unavailable' }, t('advice.unavailableBody')))
        if (prior.length > 0) {
          body.push(h('div', { key: 'prior' },
            h('strong', null, t('advice.prior')),
            prior.map((claim, index) => {
              const result = claim?.result === 'missed' ? 'missed' : claim?.result === 'met' ? 'met' : 'unverified'
              return h('div', { key: `claim-${index}` },
                t(`advice.${result}`), claim?.evidence ? ` · ${claim.evidence}` : null)
            }),
          ))
        }
        return h('details', { key: 'advice', ref: adviceRef, tabIndex: -1, className: 'ir-route-rows ir-advice' },
          h('summary', null, lines.join(' · ')),
          ...body,
        )
      }

      const modeDisabled = sessionId === undefined || sessionId === null || view === undefined || view === null || busy || Boolean(view?.incompatible)
      const modeValue = view?.mode ?? 'balance'
      const rootChildren = [
        h('style', { key: 'style' }, CSS),
        h('div', { key: 'titlebar', className: 'ir-titlebar' },
          h('div', { className: 'ir-title-block' },
            h('div', { className: 'ir-title', 'aria-description': t('subtitle') }, mark(guided ? 'route' : 'intent'), h('span', null, t(guided ? 'route.title' : 'title'))),
            guided ? null : h('div', { className: 'ir-subtitle' }, t('subtitle')),
          ),
          busy ? h('span', { className: 'ir-muted', role: 'status' }, t('review.saving')) : null,
          onClose !== undefined ? h('button', {
            type: 'button',
            className: 'ir-btn-ghost',
            disabled: busy,
            onClick: onClose,
          }, t('dock.closeInline')) : null,
        ),
        h('div', { key: 'top', className: 'ir-top' },
          h('div', { className: 'ir-mode-row' },
            h('span', { className: 'ir-mode-label' }, t('modeGroup')),
            h('div', { className: 'ir-modes-wide', role: 'radiogroup', 'aria-label': t('modeGroup') },
              MODES.map(mode => h('label', { key: mode, className: `ir-mode${modeValue === mode ? ' is-active' : ''}` },
                h('input', {
                  type: 'radio',
                  name: radioName,
                  value: mode,
                  checked: modeValue === mode,
                  disabled: modeDisabled,
                  onChange: () => changeMode(mode),
                }),
                h('span', null, t(`mode.${mode}`)),
              )),
            ),
            h('label', { className: 'ir-modes-narrow' },
              h('span', { className: 'ir-sr' }, t('modeGroup')),
              h('select', {
                value: modeValue,
                disabled: modeDisabled,
                'aria-label': t('modeGroup'),
                onChange: event => changeMode(event.target.value),
              }, MODES.map(mode => h('option', { key: mode, value: mode }, t(`mode.${mode}`)))),
            ),
          ),
          h('div', { className: 'ir-mode-caption' },
            sessionId === undefined || sessionId === null
              ? t('startAfterChat')
              : (view === undefined || view === null ? t('loading') : h(React.Fragment, null,
                h('span', null, t(`review.mode.${modeValue}`)), h('span', null, t('sessionOnly')))),
          ),
        ),
      ]
      if (view?.incompatible) return h('div', { className: 'ir-root ir-notice', role: 'alert' }, rootChildren[0], t('route.incompatible'))
      if (error !== null) {
        rootChildren.push(h('div', { key: 'error', ref: errorRef, className: 'ir-notice ir-notice-error', role: 'alert' },
          h('div', { className: 'ir-notice-text' }, t(error.options?.direction && error.category === 'input' ? 'route.safe' : `errors.${error.category}`)),
          h('div', { className: 'ir-actions' },
            error.retryable && !error.options?.direction && error.payload !== undefined ? h('button', {
              type: 'button',
              className: 'ir-btn-secondary',
              disabled: busy,
              onClick: retryError,
            }, t('errors.retry')) : null,
            h('button', {
              type: 'button',
              className: 'ir-btn-ghost',
              disabled: busy,
              onClick: () => {
                setError(null)
                if (editing !== null) {
                  const el = editorRef.current
                  if (el && typeof el.focus === 'function') el.focus()
                }
              },
            }, editing !== null ? t('errors.back') : t('errors.dismiss')),
          ),
        ))
      }
      if (pendingUndo !== null) {
        const undoTarget = items.find(item => item.id === pendingUndo) ??
          view?.history.findLast(entry => entry.itemId === pendingUndo && entry.after === null)?.before
        rootChildren.push(h('div', { key: 'undo', className: 'ir-notice ir-notice-warn', role: 'status' },
          h('div', { className: 'ir-notice-text' },
            undoTarget ? h('strong', null, rejected?.id === pendingUndo
              ? t('review.rejected', { text: undoTarget.text }) : undoTarget.text) : null,
            h('div', { className: 'ir-muted' }, t('undoNote')),
          ),
          h('div', { className: 'ir-actions' },
            h('button', { type: 'button', ref: undoButtonRef, className: 'ir-btn-secondary', disabled: busy, onClick: () => quickAction('undo', pendingUndo) }, t('confirmUndo')),
            h('button', { type: 'button', className: 'ir-btn-ghost', disabled: busy, onClick: () => setPendingUndo(null) }, t('cancel')),
          ),
        ))
      }
      if (sessionId !== undefined && sessionId !== null && (view === undefined || view === null)) {
        rootChildren.push(h('div', { key: 'loading', className: 'ir-empty ir-loading' },
          h('span', { className: 'ir-spinner', 'aria-hidden': true }),
          h('span', { className: 'ir-empty-title' }, t('loading'))))
      } else if (view !== undefined && view !== null) {
        if (editing?.type === 'restart') {
          rootChildren.push(h('div', { key: 'restart', className: 'ir-section' }, renderEditing()))
        } else {
          if (guided && (topic || foldedRisk)) rootChildren.push(renderDirection())
          if (view.proposals.length > 0) {
            rootChildren.push(h('div', { key: 'proposals', className: 'ir-section ir-review' },
              h('div', { className: 'ir-section-head' },
                h('h3', null, mark('branch'), t('review.title')),
                h('span', { className: 'ir-pill ir-pill-warn' }, t('review.count', { count: view.proposals.length })),
              ),
              view.proposals.map(renderProposal),
            ))
          }
          if (view.receipt !== undefined) {
            rootChildren.push(h('div', { key: 'receipt', className: 'ir-section-block' }, renderReceipt()))
          }
          if (guided && !topic && !foldedRisk) rootChildren.push(renderDirection())
          const adviceBlock = renderAdvice()
          if (adviceBlock !== null) rootChildren.push(adviceBlock)
          const requirementStart = rootChildren.length
          if (view.requestRef !== undefined) rootChildren.push(h('div', { key: 'request', className: 'ir-request' }, renderRequest()))
          if (!guided && goal !== undefined && criteria.length > 0) rootChildren.push(renderOverview())
          const showValue = !guided && goal !== undefined && !view.history?.some(entry => entry.actor === 'user')
          const valueBlock = showValue ? h('div', { key: 'value', className: 'ir-value' },
            h('div', { className: 'ir-value-title' }, t('value.title')),
            h('p', { className: 'ir-value-body' }, t('value.body')),
          ) : null
          if (goal === undefined) {
            if (waitingForUnderstanding || unrecordedAfterTurn) {
              const waiting = waitingForUnderstanding
              rootChildren.push(h('div', { key: 'goal-empty', className: `ir-section ir-start ${waiting ? 'ir-waiting' : 'ir-after-turn'}` },
                h('div', { className: 'ir-empty', role: 'status' },
                  mark(waiting ? 'clock' : 'intent'),
                  h('span', { className: 'ir-empty-title' }, waiting ? t('empty.waitingTitle') : t('empty.unrecordedTitle')),
                  h('span', { className: waiting ? 'ir-waiting-note' : 'ir-after-turn-note' },
                    waiting ? t('empty.waitingBody') : t('empty.unrecordedBody')),
                ),
                editing?.type === 'add' && editing.kind === 'goal'
                  ? renderEditing()
                  : h('div', { className: 'ir-actions' },
                    h('button', { type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: () => openAdd('goal') }, mark('edit'), t('empty.addUnderstanding')),
                  ),
              ))
            } else {
              rootChildren.push(h('div', { key: 'goal-empty', className: 'ir-section ir-start' },
                h('div', { className: 'ir-empty' },
                  mark('intent'),
                  h('span', { className: 'ir-empty-title' }, t('empty.noGoal')),
                  h('span', { className: 'ir-empty-guide' }, t('empty.draftGuide')),
                  view.advice ? h('span', { className: 'ir-empty-guide' }, t('advice.noRecord')) : null,
                  h('div', { className: 'ir-example' },
                    h('strong', null, t('review.exampleLabel')), h('span', null, t('review.example')),
                  ),
                ),
                editing?.type === 'add' && editing.kind === 'goal'
                  ? renderEditing()
                  : h('div', { className: 'ir-actions' },
                    h('button', { type: 'button', className: 'ir-btn-primary', disabled: busy, onClick: () => openAdd('goal') }, mark('edit'), t('empty.writeGoal')),
                  ),
              ))
            }
          } else {
            rootChildren.push(h('div', { key: 'goal-section', className: 'ir-section ir-goal-section' },
              h('div', { className: 'ir-section-head' },
                h('h3', null, t('sections.goal')),
                h('button', { type: 'button', className: 'ir-btn-link', disabled: busy, onClick: openRestart }, t('startNew')),
              ),
              goal.source === 'ai' && !view.proposals.length ? h('div', { className: 'ir-muted' }, t('review.draft')) : null,
              renderItem(goal),
              editing?.type === 'add' && editing.kind === 'goal' ? renderEditing() : null,
            ))
            const hasOutcomes = outcomes.length > 0 || (editing?.type === 'add' && editing.kind === 'outcome')
            if (hasOutcomes) {
              rootChildren.push(h('div', { key: 'outcomes', className: 'ir-section' },
                h('div', { className: 'ir-section-head' }, h('h3', null, t('sections.outcomes'))),
                outcomes.map(renderItem),
                editing?.type === 'add' && editing.kind === 'outcome' ? renderEditing() : null,
              ))
            }
            const hasBoundaries = boundaries.length > 0 || (editing?.type === 'add' && editing.kind === 'boundary')
            if (hasBoundaries) {
              rootChildren.push(h('div', { key: 'boundaries', className: 'ir-section' },
                h('div', { className: 'ir-section-head' }, h('h3', null, t('sections.boundaries'))),
                boundaries.map(renderItem),
                editing?.type === 'add' && editing.kind === 'boundary' ? renderEditing() : null,
              ))
            }
            const hasCriteria = criteria.length > 0 || (editing?.type === 'add' && editing.kind === 'criterion') || view.checks.length > 0
            if (hasCriteria) {
              rootChildren.push(h('div', { key: 'criteria', className: 'ir-section', ref: criteriaRef, tabIndex: -1 },
                h('div', { className: 'ir-section-head' },
                  h('h3', null, t('sections.criteria')),
                  currentChecks.size > 0 ? h('span', { className: 'ir-muted' }, t('checks.version', { version: view.contentRev })) : null,
                ),
                criteria.map(renderItem),
                editing?.type === 'add' && editing.kind === 'criterion' ? renderEditing() : null,
              ))
            }
            if (questions.length > 0 || (editing?.type === 'add' && editing.kind === 'question')) {
              rootChildren.push(h('div', { key: 'questions', className: 'ir-section' },
                h('div', { className: 'ir-section-head' }, h('h3', null, t('sections.questions'))),
                questions.map(renderItem),
                editing?.type === 'add' && editing.kind === 'question' ? renderEditing() : null,
              ))
            }
            if (editing?.type === 'add' && editing.kind === 'question' && questions.length === 0) {
              rootChildren.push(h('div', { key: 'question-editor', className: 'ir-section' }, renderEditing()))
            }
            if (editing === null) {
              rootChildren.push(h('div', { key: 'add-actions', className: 'ir-footer-actions' },
                ['outcome', 'boundary', 'criterion'].map(kind => h('button', {
                  key: kind, type: 'button', className: 'ir-btn-secondary', disabled: busy, onClick: () => openAdd(kind),
                }, mark('plus'), t(`add.${kind}`))),
              ))
            }
          }
          if (valueBlock !== null) rootChildren.push(valueBlock)
          if (guided && goal) {
            const detail = rootChildren.splice(requirementStart)
            rootChildren.push(h('details', { key: 'requirements', className: 'ir-route-rows', ref: requirementsRef,
              ...(editing !== null || pendingUndo !== null ? { open: true } : {}),
            }, h('summary', null, t('route.yours'), ' · ', goal.text), ...detail))
            if (criteria.length) {
              const missed = criteria.find(item => resultOf(item) === 'missed')
              rootChildren.push(h('details', { key: 'evidence', className: 'ir-route-rows' },
                h('summary', null, missed ? t('review.firstMiss', { text: missed.text }) : t('route.checkSummary')),
                renderOverview()))
            }
          }
          const historyBlock = goal === undefined && view.hasRequest === true ? null : renderHistory()
          if (historyBlock !== null) rootChildren.push(h('div', { key: 'history', className: 'ir-section-block' }, historyBlock))
        }
      }
      const fixedSummary = goal === undefined ? null : h('div', { className: 'ir-fixed-summary', 'aria-label': t('fixedSummary') },
        h('div', { className: 'ir-fixed-line ir-goal-line' },
          h('span', { className: 'ir-fixed-label' }, t('fixedSummary')),
          h('span', { className: `ir-source ir-source-${goal.source}` }, t(`source.${goal.source}`)),
          h('span', { className: 'ir-fixed-text', title: goal.text }, goal.text),
        ),
        h('div', { className: 'ir-fixed-line' },
          h('span', { className: 'ir-fixed-label' }, t('sections.boundaries')),
          h('span', { className: 'ir-fixed-text', title: boundaries.map(item => item.text).join('\n') },
            boundaries.length === 0 ? t('fixedNoBoundaries') : boundaries.map(item => shortText(item.text, 100)).join(' · ')),
        ),
      )
      const routeAnnouncement = topic
        ? `${t(`route.${topicStage(topic, view)}`)} · ${consequence(topic, view)}`
        : (adviceFocus && adviceKey ? t(adviceKey) : '')
      return h('div', { className: `ir-root ${inline ? 'ir-inline' : 'ir-pane'}${guided ? ' ir-guided' : ''}`, 'aria-busy': busy },
        rootChildren[0],
        h('div', { key: 'sticky-head', className: 'ir-sticky-head' }, rootChildren[1], guided ? null : rootChildren[2], guided ? null : fixedSummary),
        h('div', { key: 'scroll-body', className: 'ir-scroll' }, ...rootChildren.slice(3),
          guided ? h('details', { className: 'ir-route-rows' }, h('summary', null, t('modeGroup'), ' · ', t(`mode.${modeValue}`)), rootChildren[2]) : null),
        h('div', { key: guided ? 'route-announcement' : `announce-${announce.key}`, className: 'ir-sr', role: 'status', 'aria-live': 'polite' },
          h('span', { key: announce.key }, announce.text), routeAnnouncement, status ? t(`route.${status.phase}`) : null),
      )
    }

    function IntentPane(props) {
      const {
        sessionId, useProjection, useSession, useTabInfo, t, visibility, send, reportSidebarState,
      } = props
      const view = useProjection('intentRouter')
      const inbox = useProjection('inbox')
      const running = useSession(snapshot => Boolean(snapshot?.running))
      const tabInfo = useTabInfo()
      const visible = tabInfo.tab.visible
      useEffect(() => {
        if (!visible) return undefined
        visibility.enterPane(sessionId)
        return () => visibility.leavePane(sessionId)
      }, [visible, sessionId, visibility])
      useEffect(() => {
        reportSidebarState(tabInfo.sidebar.expanded)
      }, [reportSidebarState, tabInfo.sidebar.expanded])
      return h(IntentContent, {
        key: sessionId,
        directionUi: visibility.directionUi(sessionId),
        view,
        inbox,
        sessionId,
        running,
        t,
        send,
        inline: false,
        onClose: undefined,
      })
    }

    function IntentDock(props) {
      const {
        sessionId, useProjection, useSession, t, usePaneVisible, useInlineOpen,
        send, openManual, closeInline, directionUi,
      } = props
      const view = useProjection('intentRouter')
      const inbox = useProjection('inbox')
      const running = useSession(snapshot => Boolean(snapshot?.running))
      const paneVisible = usePaneVisible(value => value)
      const inlineOpen = useInlineOpen(value => value)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const busyRef = useRef(false)
      const aliveRef = useRef(true)
      useEffect(() => {
        aliveRef.current = true
        return () => { aliveRef.current = false }
      }, [])

      const changeMode = useCallback(async (mode) => {
        if (view === undefined || view === null || mode === view.mode || busyRef.current) return
        busyRef.current = true
        setBusy(true)
        setError(null)
        let response
        try {
          response = await send({ action: 'mode', opId: newOpId(), baseRev: view.rev, value: mode })
        } catch {
          response = { ok: false, category: 'send' }
        }
        if (!aliveRef.current) return
        if (response === undefined || response.ok !== true) setError(response?.category ?? 'send')
        setBusy(false)
        busyRef.current = false
      }, [send, view])

      if (paneVisible) return null
      if (view?.incompatible) return h('div', { className: 'ir-root ir-notice', role: 'alert' }, h('style', null, CSS), t('route.incompatible'))
      if (inlineOpen) {
        return h('div', { className: 'ir-root ir-dock-inline' },
          h(IntentContent, {
            key: sessionId,
            directionUi,
            view,
            inbox,
            sessionId,
            running,
            t,
            send,
            inline: true,
            onClose: closeInline,
          }),
        )
      }
      const noSession = sessionId === undefined || sessionId === null
      const viewReady = view !== undefined && view !== null
      const modeValue = view?.mode ?? 'balance'
      const goal = view?.items?.find(item => item.kind === 'goal')
      const boundary = view?.items?.find(item => item.kind === 'boundary')
      const waiting = !noSession && viewReady && goal === undefined && view.hasRequest === true && running === true
      const afterTurn = !noSession && viewReady && goal === undefined && view.hasRequest === true && running !== true
      const summary = noSession
        ? t('dock.start')
        : !viewReady
          ? t('dock.loading')
          : waiting
            ? t('dock.waitingShort')
            : afterTurn
              ? t('dock.unrecordedShort')
              : goal === undefined
                ? t('dock.noGoal')
                : (boundary === undefined ? goal.text : `${goal.text} · ${boundary.text}`)
      const pending = !noSession && viewReady && Array.isArray(view.proposals) && view.proposals.length > 0
      const { first, topics, status, adviceKey, adviceFocus } = pickFocus(view, inbox, directionUi)
      const adviceReminder = !noSession && adviceFocus && adviceKey !== null
      const reminder = !noSession && first && !adviceReminder
      const feedback = reminder && view.direction.feedback?.key === first.key ? status : null
      const openFocus = () => {
        if (directionUi) {
          if (!directionUi.drafts.has(directionUi.selected)) {
            if (first) directionUi.seen.delete(first.key)
            directionUi.selected = first?.key
            directionUi.selectedAt = first?.at
          }
          directionUi.focus = Boolean(first)
        }
        openManual()
      }
      const openAdvice = () => {
        if (directionUi) directionUi.adviceFocus = true
        openManual()
      }
      const earlier = reminder && first.openImpact && first.openImpact.at !== first.at
      const important = reminder && (earlier ? first.openImpact.summary : consequence(first, view))
      const actionLabel = reminder && (feedback || first.subject.length > 32 ? t('route.details') : routeAction(t, first))
      const note = adviceReminder
        ? null
        : waiting
          ? h('div', { key: 'dock-note', className: 'ir-dock-note', role: 'status' }, mark('clock'), h('span', null, t('empty.waitingBody')))
          : afterTurn
            ? h('div', { key: 'dock-note', className: 'ir-dock-note ir-dock-note-quiet', role: 'status' }, mark('intent'), h('span', null, t('empty.unrecordedBody')))
            : null
      return h('div', { className: `ir-root ir-dock-root${waiting ? ' ir-dock-waiting' : ''}` },
        h('style', null, CSS),
        h('div', { className: reminder || adviceReminder ? 'ir-dock ir-route-dock' : 'ir-dock' },
          reminder ? h('div', { className: 'ir-dock-main', role: 'status' },
            h('span', { className: 'ir-route-label' }, mark(first.risk === 'irreversible' ? 'risk' : 'route'),
              first.at <= view.inheritedThrough ? t('route.inherited') : null,
              t(earlier ? 'route.earlier' : `route.${topicStage(first, view)}`), feedback ? t(`route.${feedback.phase}`) : null),
            h('span', { className: 'ir-dock-text' }, important.length > 132
              ? t(first.risk === 'irreversible' ? 'route.longRisk' : 'route.details') : important),
            pending || topics.length > 1 ? h('span', { className: 'ir-dock-pending' }, t('route.other', { count: topics.length - 1 + view.proposals.length })) : null,
          ) : adviceReminder ? h('div', { className: 'ir-dock-main', role: 'status' },
            h('span', { className: 'ir-dock-prefix' }, mark('clock'), t('dock.prefix')),
            h('span', { className: 'ir-dock-text' }, t(adviceKey)),
            pending ? h('span', { className: 'ir-dock-pending' }, mark('branch'), t('dock.divergence')) : null,
          ) : h('div', { className: 'ir-dock-main' },
            h('span', { className: 'ir-dock-prefix' }, mark('intent'), t('dock.prefix')),
            noSession || goal === undefined ? null : h('span', { className: `ir-source ir-source-${goal.source} ir-dock-source` }, t(`source.${goal.source}`)),
            h('span', { className: 'ir-dock-text', title: summary }, summary),
            pending ? h('span', { className: 'ir-dock-pending' }, mark('branch'), t('dock.divergence')) : null,
          ),
          h('div', { className: 'ir-dock-side' },
            h('button', {
              type: 'button',
              className: 'ir-btn-accent ir-dock-open',
              disabled: noSession,
              onClick: reminder ? openFocus : adviceReminder ? openAdvice : openManual,
            },
              reminder ? actionLabel : adviceReminder ? t('route.details') : h('span', { className: 'ir-dock-cta-wide' }, t('dock.refineWide')),
              reminder || adviceReminder ? null : h('span', { className: 'ir-dock-cta-short' }, t('dock.refineShort')),
              mark('next'),
            ),
            h('select', {
              className: 'ir-dock-mode',
              'aria-label': t('dock.modeAria'),
              value: modeValue,
              disabled: noSession || !viewReady || busy,
              onChange: event => { void changeMode(event.target.value) },
            }, MODES.map(mode => h('option', { key: mode, value: mode }, t(`mode.${mode}`)))),
          ),
        ),
        note,
        error !== null ? h('div', { className: 'ir-dock-error', role: 'alert' },
          h('span', null, t(`errors.${error}`)),
          h('button', { type: 'button', className: 'ir-btn-link', onClick: () => setError(null) }, t('errors.dismiss')),
        ) : null,
      )
    }

    const WELCOME_SEEN_KEY = 'dsh-myintent.welcome.v1'
    const PROJECT_URL = 'https://github.com/angel291592/dsh-myintent'

    function hasSeenWelcome() {
      try {
        return window.localStorage.getItem(WELCOME_SEEN_KEY) === '1'
      } catch {
        return false
      }
    }

    function rememberWelcome() {
      try {
        window.localStorage.setItem(WELCOME_SEEN_KEY, '1')
      } catch { /* dismissing still hides the card in this view */ }
    }

    function IntentWelcome({ t }) {
      const [open, setOpen] = useState(() => !hasSeenWelcome())
      const closeRef = useRef(null)
      const starRef = useRef(null)
      const laterRef = useRef(null)
      const titleId = useId()
      const bodyId = useId()
      const dismiss = useCallback(() => {
        rememberWelcome()
        setOpen(false)
      }, [])

      useEffect(() => {
        if (!open) return undefined
        const previous = typeof document !== 'undefined' ? document.activeElement : null
        const controls = () => [closeRef.current, starRef.current, laterRef.current].filter(Boolean)
        const items = controls()
        const primary = starRef.current ?? items[0]
        if (primary !== undefined && typeof primary.focus === 'function') primary.focus()
        const onFocusIn = event => {
          const tabs = controls()
          if (tabs.length === 0 || tabs.includes(event.target)) return
          const fallback = starRef.current ?? tabs[0]
          if (typeof fallback.focus === 'function') fallback.focus()
        }
        const onKey = event => {
          if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
          else if (typeof event.stopPropagation === 'function') event.stopPropagation()
          if (event.key === 'Escape') {
            if (typeof event.preventDefault === 'function') event.preventDefault()
            dismiss()
            return
          }
          if (event.key !== 'Tab') return
          const tabs = controls()
          if (tabs.length === 0) return
          const active = typeof document !== 'undefined' ? document.activeElement : null
          const index = tabs.indexOf(active)
          const next = event.shiftKey
            ? tabs[index <= 0 ? tabs.length - 1 : index - 1]
            : tabs[index === -1 || index === tabs.length - 1 ? 0 : index + 1]
          if (typeof event.preventDefault === 'function') event.preventDefault()
          next.focus()
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('keydown', onKey, true)
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('focusin', onFocusIn, true)
        }
        return () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('keydown', onKey, true)
          }
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('focusin', onFocusIn, true)
          }
          if (previous !== null && typeof previous.focus === 'function') previous.focus()
        }
      }, [open, dismiss])

      if (!open) return null
      const overlay = h('div', {
        className: 'ir-root ir-welcome',
        onMouseDown: event => { if (event.target === event.currentTarget) dismiss() },
      },
        h('style', null, CSS),
        h('section', {
          className: 'ir-welcome-card',
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': titleId,
          'aria-describedby': bodyId,
        },
          h('button', {
            ref: closeRef,
            type: 'button',
            className: 'ir-welcome-close',
            'aria-label': t('welcome.close'),
            onClick: dismiss,
          }, mark('cross')),
          h('div', { className: 'ir-welcome-badge' }, mark('star')),
          h('h2', { id: titleId, className: 'ir-welcome-title' }, t('welcome.title')),
          h('p', { id: bodyId, className: 'ir-welcome-body' }, t('welcome.body')),
          h('div', { className: 'ir-actions ir-welcome-actions' },
            h('a', {
              ref: starRef,
              className: 'ir-btn-primary ir-welcome-star',
              href: PROJECT_URL,
              target: '_blank',
              rel: 'noopener noreferrer',
              onClick: dismiss,
            }, mark('star'), t('welcome.star')),
            h('button', { ref: laterRef, type: 'button', className: 'ir-welcome-later', onClick: dismiss }, t('welcome.later')),
          ),
        ),
      )
      return createPortal !== null && typeof document !== 'undefined' && document.body
        ? createPortal(overlay, document.body)
        : overlay
    }

    const SETTINGS_CSS = `
      .ir-settings {container-type:inline-size;display:grid;gap:12px;min-width:0;max-width:640px;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:14px;line-height:1.5}
      .ir-settings *,.ir-settings *::before {box-sizing:border-box}
      .ir-settings-title {margin:0;font-size:16px;line-height:24px;font-weight:600;overflow-wrap:anywhere}
      .ir-settings-card {display:flex;align-items:flex-start;justify-content:space-between;gap:20px;min-width:0;padding:16px 18px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));border-radius:12px;background:var(--dsw-alias-card-fill,transparent);transition:border-color .15s ease-out,opacity .15s ease-out}
      .ir-settings-card:not(.is-disabled):hover {border-color:var(--dsw-alias-border-l3,rgba(128,128,128,.45))}
      .ir-settings-card.is-disabled {opacity:.72}
      .ir-settings-copy {flex:1 1 auto;display:grid;gap:4px;min-width:0}
      .ir-settings-toggle {font-weight:600;cursor:pointer;overflow-wrap:anywhere}
      .ir-settings-card.is-disabled .ir-settings-toggle {cursor:default}
      .ir-settings-help {margin:0;color:var(--dsw-alias-label-secondary,inherit);font-size:13px;line-height:20px;overflow-wrap:anywhere;text-wrap:pretty}
      .ir-settings-control {flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:32px;min-height:32px;margin:-4px -4px 0 0;cursor:pointer}
      .ir-settings-card.is-disabled .ir-settings-control {cursor:not-allowed}
      .ir-settings-input {box-sizing:border-box;width:18px;height:18px;margin:0;accent-color:var(--dsw-alias-brand-primary,#4d6bfe);cursor:inherit}
      .ir-settings-input:disabled {cursor:not-allowed}
      .ir-settings-input:focus-visible {outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:3px;border-radius:4px}
      .ir-settings-status {margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,inherit)}
      .ir-settings-status.is-success {color:var(--dsw-alias-state-success-primary,inherit)}
      .ir-settings-status.is-error {color:var(--dsw-alias-state-error-primary,#c43c3c)}
      @container (max-width:360px) {.ir-settings-card {gap:12px;padding:14px}}
      @media (prefers-reduced-motion:reduce) {.ir-settings-card {transition:none}}
    `

    function IntentSettings({ t, view, form }) {
      const readSnapshot = () => {
        try {
          return typeof form?.getSnapshot === 'function' ? form.getSnapshot() : undefined
        } catch {
          return undefined
        }
      }
      const [snapshot, setSnapshot] = useState(readSnapshot)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState(null)
      const [pilotBusy, setPilotBusy] = useState(false)
      const [pilotNotice, setPilotNotice] = useState(null)
      const titleId = useId()
      const toggleId = useId()
      const helpId = useId()
      const pilotTitleId = useId()
      const pilotToggleId = useId()
      const pilotHelpId = useId()

      useEffect(() => {
        if (view !== 'page' || !form || typeof form.getSnapshot !== 'function' || typeof form.subscribe !== 'function') return undefined
        let active = true
        const sync = () => {
          if (active) setSnapshot(readSnapshot())
        }
        sync()
        let unsubscribe
        try {
          unsubscribe = form.subscribe(sync)
        } catch {
          return undefined
        }
        return () => {
          active = false
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      }, [form, view])

      if (view !== 'page') return null
      const ready = snapshot?.status === 'ready'
      const writable = ready && snapshot?.writable === true
      const checked = snapshot?.value?.autoUpdate !== false
      const disabled = !ready || !writable || busy || !form
      const pilotChecked = snapshot?.value?.evidencePilot === true
      const pilotDisabled = !ready || !writable || pilotBusy || !form

      const onToggle = async (event) => {
        const next = event.target.checked === true
        if (!form || typeof form.mutate !== 'function' || disabled) return
        setNotice(null)
        setBusy(true)
        try {
          const current = readSnapshot()
          if (!current || current.status !== 'ready' || current.writable !== true || !Number.isSafeInteger(current.revision)) {
            setNotice('failed')
            return
          }
          const saved = await form.mutate([{ op: 'set', path: ['autoUpdate'], value: next }], current.revision)
          setNotice(saved === true ? 'saved' : 'failed')
        } catch {
          setNotice('failed')
        } finally {
          setBusy(false)
        }
      }

      const onPilotToggle = async (event) => {
        const next = event.target.checked === true
        if (!form || typeof form.mutate !== 'function' || pilotDisabled) return
        setPilotNotice(null)
        setPilotBusy(true)
        try {
          const current = readSnapshot()
          if (!current || current.status !== 'ready' || current.writable !== true || !Number.isSafeInteger(current.revision)) {
            setPilotNotice('failed')
            return
          }
          const saved = await form.mutate([{ op: 'set', path: ['evidencePilot'], value: next }], current.revision)
          setPilotNotice(saved === true ? (next ? 'saved' : 'savedOff') : 'failed')
        } catch {
          setPilotNotice('failed')
        } finally {
          setPilotBusy(false)
        }
      }

      let statusKind = null
      let statusText = null
      if (!ready) {
        statusKind = 'info'
        statusText = snapshot?.status === 'loading' ? t('autoUpdate.loading') : t('autoUpdate.unavailable')
      } else if (busy) {
        statusKind = 'info'
        statusText = t('autoUpdate.saving')
      } else if (notice !== null) {
        statusKind = notice === 'failed' ? 'error' : notice === 'saved' ? 'success' : 'info'
        statusText = t(`autoUpdate.${notice}`)
      }
      let pilotStatusKind = null
      let pilotStatusText = null
      if (!ready) {
        pilotStatusKind = 'info'
        pilotStatusText = snapshot?.status === 'loading' ? t('pilotSettings.loading') : t('pilotSettings.unavailable')
      } else if (pilotBusy) {
        pilotStatusKind = 'info'
        pilotStatusText = t('pilotSettings.saving')
      } else if (pilotNotice !== null) {
        pilotStatusKind = pilotNotice === 'failed' ? 'error' : pilotNotice === 'saved' ? 'success' : 'info'
        pilotStatusText = t(`pilotSettings.${pilotNotice}`)
      }

      return h('section', { className: 'ir-settings', 'aria-labelledby': titleId },
        h('style', null, SETTINGS_CSS),
        h('h3', { id: titleId, className: 'ir-settings-title' }, t('autoUpdate.title')),
        ready ? h('div', { className: `ir-settings-card${!writable || busy ? ' is-disabled' : ''}` },
          h('div', { className: 'ir-settings-copy' },
            h('label', { htmlFor: toggleId, className: 'ir-settings-toggle' }, t('autoUpdate.toggle')),
            h('p', { id: helpId, className: 'ir-settings-help' }, t('autoUpdate.help')),
          ),
          h('label', { className: 'ir-settings-control' },
            h('input', {
              id: toggleId,
              className: 'ir-settings-input',
              type: 'checkbox',
              role: 'switch',
              checked,
              disabled,
              'aria-label': t('autoUpdate.toggle'),
              'aria-describedby': helpId,
              onChange: event => { void onToggle(event) },
            }),
          ),
        ) : null,
        statusText !== null ? h('p', {
          className: `ir-settings-status is-${statusKind}`,
          role: statusKind === 'error' ? 'alert' : 'status',
        }, statusText) : null,
        h('h3', { id: pilotTitleId, className: 'ir-settings-title' }, t('pilotSettings.title')),
        ready ? h('div', { className: `ir-settings-card${!writable || pilotBusy ? ' is-disabled' : ''}` },
          h('div', { className: 'ir-settings-copy' },
            h('label', { htmlFor: pilotToggleId, className: 'ir-settings-toggle' }, t('pilotSettings.toggle')),
            h('p', { id: pilotHelpId, className: 'ir-settings-help' }, t('pilotSettings.help')),
          ),
          h('label', { className: 'ir-settings-control' },
            h('input', {
              id: pilotToggleId,
              className: 'ir-settings-input',
              type: 'checkbox',
              role: 'switch',
              checked: pilotChecked,
              disabled: pilotDisabled,
              'aria-label': t('pilotSettings.toggle'),
              'aria-describedby': pilotHelpId,
              onChange: event => { void onPilotToggle(event) },
            }),
          ),
        ) : null,
        pilotStatusText !== null ? h('p', {
          className: `ir-settings-status is-${pilotStatusKind}`,
          role: pilotStatusKind === 'error' ? 'alert' : 'status',
        }, pilotStatusText) : null,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const store = createUiStore()
        const t = ctx.locale.bind(NS)
        let reportSidebar = () => {}
        let commandRemote

        const sendIntent = async (sessionId, payload) => {
          if (typeof sessionId !== 'string' || sessionId.length === 0) {
            return { ok: false, category: 'unavailable' }
          }
          const commands = commandRemote
            ?? ctx.get('remote.commands')
            ?? ctx.get('remote')?.commands
            ?? ctx.remote?.commands
          if (commands === undefined || typeof commands.execute !== 'function') {
            return { ok: false, category: 'unavailable' }
          }
          let response
          try {
            response = await commands.execute(sessionId, `/ir-intent ${JSON.stringify(payload)}`, [])
          } catch {
            return { ok: false, category: 'send' }
          }
          if (response === null || response === undefined || response.ok !== true) {
            const code = typeof response?.error?.code === 'string' ? response.error.code : ''
            if (/(?:UNAUTHORIZED|FORBIDDEN|PERMISSION)/iu.test(code)) return { ok: false, category: 'permission' }
            if (/(?:SESSION|NOT_FOUND|UNAVAILABLE)/iu.test(code)) return { ok: false, category: 'unavailable' }
            return { ok: false, category: 'send' }
          }
          const value = response.value
          if (value === null || value === undefined || typeof value !== 'object' || value.result === undefined) {
            return { ok: false, category: 'input' }
          }
          if (value.result.kind === 'error') {
            return { ok: false, category: categoryForHostText(value.result.text) }
          }
          return { ok: true, text: value.result.text }
        }

        const openManual = (sessionId) => {
          if (typeof sessionId !== 'string' || sessionId.length === 0) return
          const sidebar = ctx.get('sidebarRight')
          if (sidebar !== undefined && typeof sidebar.openTab === 'function'
            && typeof sidebar.mounted?.getSnapshot === 'function'
            && sidebar.mounted.getSnapshot() === sessionId) {
            try {
              sidebar.openTab(TAB_KIND, { revealIfOpened: true })
              store.setInline(sessionId, false)
              return
            } catch { /* fall back to the inline editor */ }
          }
          store.setInline(sessionId, true)
        }

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'intent-router: dictionaries')
        ctx.effect(() => () => store.dispose(), 'intent-router: ui resources')
        ctx.inject(['remote', 'remote.commands'], (scope) => {
          const commands = scope.get('remote.commands') ?? scope.remote?.commands
          if (commands !== undefined && typeof commands.execute === 'function') commandRemote = commands
          scope.effect(() => () => { commandRemote = undefined }, 'intent-router: remote commands')
        })

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: TAB_ID,
          order: 30,
          locale: NS,
          inject: sessionId => ({
            directionUi: store.directionUi(sessionId),
            hooks: {
              paneVisible: store.paneSource(sessionId),
              inlineOpen: store.inlineSource(sessionId),
            },
            send: payload => sendIntent(sessionId, payload),
            openManual: () => openManual(sessionId),
            closeInline: () => store.setInline(sessionId, false),
          }),
        }, IntentDock))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: 'dsh-myintent-welcome',
          order: 31,
          locale: NS,
          inject: () => ({ t }),
        }, IntentWelcome))

        ctx.inject(['slots', 'locale', 'sidebarRight', 'sidebarRightTabs', 'sessions'], (scope) => {
          const sidebar = scope.get('sidebarRight')
          const tabs = scope.get('sidebarRightTabs')
          const sessions = scope.get('sessions')
          if (sidebar === undefined || tabs === undefined || sessions === undefined) return
          const scopeT = scope.locale.bind(NS)
          scope.effect(() => tabs.register({
            id: TAB_ID,
            kind: TAB_KIND,
            priority: 'extension',
            title: () => scopeT('title'),
          }), 'intent-router: sidebar tab type')

          scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: sessionId => ({
              visibility: store,
              send: payload => sendIntent(sessionId, payload),
              openManual: () => openManual(sessionId),
              reportSidebarState: expanded => reportSidebar(sessionId, expanded),
            }),
          }, IntentPane))

          const tracks = new Map()
          let observedSession
          let observedFace
          let stopFace
          let stopMounted
          let stopOpenTabs
          let stopList

          const trackOf = (sessionId) => {
            let track = tracks.get(sessionId)
            if (track === undefined) {
              track = { initialized: false, hasRequest: false, attempted: false, suppressed: false, seenExpanded: false }
              tracks.set(sessionId, track)
            }
            return track
          }

          const isExpanded = () => {
            try { return sidebar.isExpanded() === true } catch { return false }
          }
          const isFullscreen = () => {
            try { return sidebar.isFullscreen() === true } catch { return false }
          }
          const maybeAutoOpen = (sessionId, track) => {
            if (track.suppressed) return
            if (sidebar.mounted.getSnapshot() !== sessionId) return
            const wide = typeof window !== 'undefined'
              && (typeof window.innerWidth === 'number'
                ? window.innerWidth >= 1024
                : typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches)
            if (!wide) return
            if (isExpanded() || isFullscreen()) return
            let openTabs = []
            try { openTabs = sidebar.tabsIn(sessionId) } catch { openTabs = [] }
            if (Array.isArray(openTabs) && openTabs.length > 0) return
            try {
              sidebar.openTabIn(sessionId, TAB_KIND)
            } catch {
              track.suppressed = true
            }
          }

          const observeActive = (sessionId) => {
            if (sessionId !== observedSession) {
              if (typeof stopFace === 'function') stopFace()
              stopFace = undefined
              observedFace = undefined
              observedSession = sessionId
            }
            if (sessionId === undefined) return
            const binding = sessions.binding(sessionId)
            const face = binding?.session?.projections?.faceOf?.('intentRouter')
            if (face === undefined || face === observedFace) return
            if (typeof stopFace === 'function') stopFace()
            observedFace = face
            let first = true
            const handle = () => {
              const snapshot = face.getSnapshot()
              if (snapshot === null || snapshot === undefined || typeof snapshot !== 'object' || typeof snapshot.hasRequest !== 'boolean') return
              if (sidebar.mounted.getSnapshot() !== sessionId) return
              if (sessions.binding(sessionId)?.session?.projections?.faceOf?.('intentRouter') !== face) return
              const track = trackOf(sessionId)
              const expandedNow = isExpanded()
              if (expandedNow) track.seenExpanded = true
              if (first) {
                first = false
                track.hasRequest = snapshot.hasRequest
                if (!track.initialized) track.initialized = true
                if (track.seenExpanded && !expandedNow && !track.attempted) track.suppressed = true
                return
              }
              const wasRequest = track.hasRequest
              track.hasRequest = snapshot.hasRequest
              if (!wasRequest && snapshot.hasRequest === true) {
                if (track.attempted) return
                track.attempted = true
                if (track.suppressed) return
                if (track.seenExpanded && !expandedNow) {
                  track.suppressed = true
                  return
                }
                maybeAutoOpen(sessionId, track)
              }
            }
            try {
              stopFace = face.subscribe(handle)
              handle()
            } catch {
              stopFace = undefined
            }
          }

          const handleInventory = () => {
            const sessionId = sidebar.mounted.getSnapshot()
            if (sessionId === undefined) return
            if (observedSession !== undefined && sessionId !== observedSession) return
            const track = trackOf(sessionId)
            const expandedNow = isExpanded()
            if (expandedNow) track.seenExpanded = true
            else if (track.seenExpanded && !track.attempted) track.suppressed = true
          }

          const syncActive = () => {
            const sessionId = sidebar.mounted.getSnapshot()
            observeActive(sessionId)
            handleInventory()
          }

          reportSidebar = (sessionId, expanded) => {
            const track = trackOf(sessionId)
            if (expanded) track.seenExpanded = true
            else if (track.seenExpanded && !track.attempted) track.suppressed = true
          }

          stopMounted = sidebar.mounted.subscribe(syncActive)
          if (typeof sidebar.openTabs?.subscribe === 'function') {
            stopOpenTabs = sidebar.openTabs.subscribe(handleInventory)
          }
          if (typeof sessions.list?.subscribe === 'function') {
            stopList = sessions.list.subscribe(() => {
              if (observedSession !== undefined) observeActive(observedSession)
            })
          }
          scope.effect(() => () => {
            if (typeof stopMounted === 'function') stopMounted()
            if (typeof stopOpenTabs === 'function') stopOpenTabs()
            if (typeof stopList === 'function') stopList()
            if (typeof stopFace === 'function') stopFace()
            tracks.clear()
            reportSidebar = () => {}
          }, 'intent-router: auto-open observer')
          syncActive()
        })

        ctx.inject(['slots', 'locale', 'configForms'], (scope) => {
          const forms = scope.configForms ?? scope.get('configForms')
          const form = typeof forms?.get === 'function' ? forms.get('dsh-myintent') : undefined
          if (form === undefined || form === null) return
          scope.slots.inject('plugins.bundle.config', () => scope.slots.register({
            name: 'plugins.bundle.config',
            id: 'dsh-myintent-settings',
            key: 'dsh-myintent',
            locale: NS,
            inject: () => ({ t, form }),
          }, IntentSettings))
        })
      },
    }
  },
})
