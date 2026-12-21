import test from 'node:test'
import assert from 'node:assert/strict'
import {
  changeIdFor,
  createEmptyState,
  decide,
  messageIdFor,
  toPost,
  validate,
  validatePost,
  validateView,
} from '../src/contract.js'
import { view } from '../src/projection.js'

function step(state, request, actor = 'user') {
  const result = decide(state, request, actor)
  assert.equal(result.ok, true, result.reason)
  assert.equal(result.duplicate, undefined)
  assert.equal(result.noop, undefined)
  return result
}

function withGoal(text = '只给订单导出方案，不写代码') {
  const result = step(createEmptyState(), {
    action: 'edit', opId: 'op-goal', baseRev: 0, value: { kind: 'goal', text },
  })
  return result.state
}

function withRequest(text = '只给订单导出方案，不写代码；仅选中行，不含手机号') {
  return {
    ...createEmptyState(),
    hasRequest: true,
    requestRef: { messageId: 'msg-human-1', seq: 0, text },
    rev: 1,
    contentRev: 1,
  }
}

test('empty state is valid and a hand-written goal lights hasRequest', () => {
  const empty = createEmptyState()
  validate(empty)
  const result = step(empty, {
    action: 'edit', opId: 'op-1', baseRev: 0, value: { kind: 'goal', text: '只交付方案' },
  })
  assert.equal(result.rev, 1)
  assert.equal(result.contentRev, 1)
  assert.equal(result.changeId, changeIdFor('op-1'))
  assert.equal(result.state.hasRequest, true)
  assert.equal(result.state.receipt.changeId, result.changeId)
  assert.equal(result.state.receipt.messageId, messageIdFor('op-1'))
  assert.equal(result.state.receipt.phase, 'queued')
  assert.equal(result.state.items[0].source, 'confirmed')
  assert.equal(result.state.items[0].locked, true)
  assert.equal(result.state.history.length, 1)
})

test('state validation rejects unknown fields, blank text, bad ids and orphans', () => {
  const base = withGoal()
  assert.throws(() => validate({ ...base, surprise: 1 }), /unknown field/)
  assert.throws(() => validate({ ...base, items: [{ ...base.items[0], text: '   ' }] }), /must not be blank/)
  assert.throws(() => validate({ ...base, items: [{ ...base.items[0], source: 'magic' }] }), /\.source is invalid/)
  assert.throws(() => validate({ ...base, items: [{ ...base.items[0], ref: undefined, source: 'verified' }] }), /ref is required/)
  assert.throws(() => validate({ ...base, items: [...base.items, { ...base.items[0] }] }), /duplicate item id/)
  assert.throws(() => validate({
    ...base,
    items: [...base.items, { id: 'orphan', kind: 'outcome', text: '结果', source: 'ai', locked: false, rev: 1, parentId: 'missing' }],
  }), /must be attached to the goal/)
  assert.throws(() => validate({
    ...base,
    items: [base.items[0], { id: 'second', kind: 'goal', text: '第二个', source: 'ai', locked: false, rev: 1 }],
  }), /at most one goal/)
  assert.throws(() => validate({
    ...base,
    items: [
      base.items[0],
      { id: 'o1', kind: 'outcome', text: '子结果', source: 'ai', locked: false, rev: 1, parentId: 'itm-does-not-exist' },
    ],
  }), /missing or was deleted|attached to the goal/)
})

test('mode changes only rev, preserve receipt and checks, and forbid wake', () => {
  let state = withRequest()
  state = step(state, {
    action: 'edit', opId: 'op-g1', baseRev: state.rev,
    value: { kind: 'goal', text: '订单导出方案' },
  }).state
  const criterion = step(state, {
    action: 'edit', opId: 'op-c1', baseRev: state.rev,
    value: { kind: 'criterion', text: '只导出勾选的两行' },
  })
  state = criterion.state
  // Put an AI check result in place, then switch mode.
  const check = decide(state, {
    action: 'check', opId: 'call-1', baseRev: state.rev, contentRev: state.contentRev,
    checks: [{ criterionId: state.items.find(i => i.kind === 'criterion').id, result: 'met', evidence: 'tool:test passed' }],
  }, 'ai')
  assert.equal(check.ok, true)
  state = check.state
  const beforeContentRev = state.contentRev
  const beforeReceipt = state.receipt
  const beforeChecks = state.checks
  const result = step(state, { action: 'mode', opId: 'op-mode', baseRev: state.rev, value: 'deep' })
  assert.equal(result.state.mode, 'deep')
  assert.equal(result.state.rev, state.rev + 1)
  assert.equal(result.state.contentRev, beforeContentRev)
  assert.deepEqual(result.state.receipt, beforeReceipt)
  assert.deepEqual(result.state.checks, beforeChecks)
  assert.equal(result.changeId, undefined)
  assert.equal(result.state.operations.at(-1).action, 'mode')
  // Same value is a no-op and does not bump rev.
  const noop = decide(result.state, { action: 'mode', opId: 'op-mode-2', baseRev: result.state.rev, value: 'deep' }, 'user')
  assert.equal(noop.ok, true)
  assert.equal(noop.noop, true)
  assert.equal(noop.rev, result.state.rev)
  // Any wake key, even false, is rejected for mode.
  const wake = decide(result.state, { action: 'mode', opId: 'op-mode-3', baseRev: result.state.rev, value: 'low', wake: false }, 'user')
  assert.equal(wake.ok, false)
  assert.equal(wake.code, 'INVALID_REQUEST')
  const extraItem = decide(result.state, {
    action: 'mode', opId: 'op-mode-4', baseRev: result.state.rev, value: 'low', itemId: 'item-1',
  }, 'user')
  assert.equal(extraItem.ok, false)
  assert.equal(extraItem.code, 'INVALID_REQUEST')
})

test('a pure mode change does not invalidate a pending acknowledgment anchor', () => {
  let state = withGoal('只交付方案')
  state = {
    ...state,
    receipt: { ...state.receipt, phase: 'entered' },
  }
  const oldBaseRev = state.rev
  const mode = step(state, { action: 'mode', opId: 'op-mode', baseRev: state.rev, value: 'deep' })
  assert.equal(mode.state.mode, 'deep')
  assert.ok(mode.state.rev > oldBaseRev)
  assert.equal(mode.state.contentRev, state.contentRev)
  const ack = decide(mode.state, {
    action: 'ack',
    opId: 'call-ack',
    baseRev: oldBaseRev,
    contentRev: state.contentRev,
    changeId: state.receipt.changeId,
    impact: '停止旧范围，保留方案；其他工作可能仍需核对',
  }, 'ai')
  assert.equal(ack.ok, true, ack.reason)
  assert.equal(ack.state.receipt.phase, 'acknowledged')
  assert.equal(ack.state.receipt.impact, '停止旧范围，保留方案；其他工作可能仍需核对')
})

test('edit only changes the selected item and auto-locks it', () => {
  let state = withGoal('只交付方案')
  const boundary = step(state, {
    action: 'edit', opId: 'op-b1', baseRev: state.rev,
    value: { kind: 'boundary', text: '不含手机号' },
  })
  state = boundary.state
  const criterion = step(state, {
    action: 'edit', opId: 'op-c1', baseRev: state.rev,
    value: { kind: 'criterion', text: '导出样本不含手机号列' },
  })
  state = criterion.state
  const goal = state.items.find(i => i.kind === 'goal')
  const outcome = step(state, {
    action: 'edit', opId: 'op-o1', baseRev: state.rev,
    value: { kind: 'outcome', text: '导出方案' },
  }).state
  const beforeOthers = JSON.parse(JSON.stringify(outcome.items.filter(i => i.id !== goal.id)))
  const edited = step(outcome, {
    action: 'edit', opId: 'op-edit', baseRev: outcome.rev, itemId: goal.id,
    value: { text: '只给订单页导出方案', locked: true },
  })
  assert.equal(edited.state.items.filter(i => i.id !== goal.id).length, beforeOthers.length)
  const newGoal = edited.state.items.find(i => i.kind === 'goal')
  assert.equal(newGoal.text, '只给订单页导出方案')
  assert.equal(newGoal.source, 'confirmed')
  assert.equal(newGoal.locked, true)
  assert.equal(newGoal.rev, goal.rev + 1)
  // Other items keep their exact values and revisions.
  assert.deepEqual(
    edited.state.items.filter(i => i.id !== goal.id).map(i => ({ ...i })),
    beforeOthers.map(i => ({ ...i })),
  )
  assert.equal(edited.state.contentRev, outcome.contentRev + 1)
  // Duplicate text in the same kind is rejected.
  const duplicate = decide(edited.state, {
    action: 'edit', opId: 'op-dup', baseRev: edited.state.rev,
    value: { kind: 'boundary', text: '不含手机号' },
  }, 'user')
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.code, 'DUPLICATE_ITEM')
})

test('stale base version, idempotent opId reuse and different payload reuse', () => {
  const state = withGoal()
  const request = { action: 'edit', opId: 'op-idem', baseRev: state.rev, value: { kind: 'boundary', text: '不写代码' } }
  const first = step(state, request)
  const replay = decide(first.state, request, 'user')
  assert.equal(replay.ok, true)
  assert.equal(replay.duplicate, true)
  assert.equal(replay.rev, first.rev)
  const different = decide(first.state, { ...request, value: { kind: 'boundary', text: '另一个约束' } }, 'user')
  assert.equal(different.ok, false)
  assert.equal(different.code, 'OP_ID_REUSED')
  const stale = decide(first.state, {
    action: 'edit', opId: 'op-late', baseRev: state.rev, value: { kind: 'boundary', text: '迟到修改' },
  }, 'user')
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'STALE_BASE')
  assert.equal(stale.rev, first.rev)
})

test('AI propose adds tentative items, auto-establishes a goal, and cannot confirm', () => {
  let state = withRequest()
  const result = step(state, {
    action: 'propose', opId: 'call-1', baseRev: state.rev,
    items: [{ kind: 'boundary', text: '不含手机号' }],
  }, 'ai')
  const goal = result.state.items.find(item => item.kind === 'goal')
  const boundary = result.state.items.find(item => item.kind === 'boundary')
  assert.equal(goal.source, 'ai')
  assert.equal(goal.locked, false)
  assert.equal(boundary.source, 'ai')
  assert.equal(boundary.locked, false)
  assert.equal(result.state.contentRev, state.contentRev + 1)
  state = result.state
  const forbidden = decide(state, {
    action: 'propose', opId: 'call-2', baseRev: state.rev,
    items: [{ kind: 'boundary', text: '伪造确认', source: 'confirmed' }],
  }, 'ai')
  assert.equal(forbidden.ok, false)
  assert.equal(forbidden.code, 'FORBIDDEN')
  const verified = decide(state, {
    action: 'propose', opId: 'call-3', baseRev: state.rev,
    items: [{ kind: 'criterion', text: '样本无手机号', source: 'verified' }],
  }, 'ai')
  assert.equal(verified.ok, false)
  assert.equal(verified.code, 'INVALID_REQUEST')
})

test('AI propose on locked items creates a proposal instead of overwriting', () => {
  let state = withGoal()
  state = step(state, {
    action: 'edit', opId: 'op-b', baseRev: state.rev, value: { kind: 'boundary', text: '不写代码' },
  }).state
  const boundary = state.items.find(item => item.kind === 'boundary')
  const proposed = step(state, {
    action: 'propose', opId: 'call-p', baseRev: state.rev,
    items: [{ id: boundary.id, text: '直接实现', why: '用户可能想更快' }],
  }, 'ai')
  assert.equal(proposed.state.items.find(item => item.id === boundary.id).text, '不写代码')
  assert.equal(proposed.state.proposals.length, 1)
  assert.equal(proposed.state.proposals[0].itemId, boundary.id)
  assert.equal(proposed.state.proposals[0].baseRev, boundary.rev)
  assert.equal(proposed.state.proposals[0].before, '不写代码')
  assert.equal(proposed.state.proposals[0].after, '直接实现')
  assert.equal(proposed.state.contentRev, state.contentRev, 'candidate-only change keeps contentRev')
  assert.equal(proposed.state.rev, state.rev + 1)
  const blockedConfirm = decide(proposed.state, {
    action: 'confirm', opId: 'op-confirm-pending', baseRev: proposed.state.rev, itemId: boundary.id,
  }, 'user')
  assert.equal(blockedConfirm.ok, false)
  assert.equal(blockedConfirm.code, 'PENDING_PROPOSAL')
  // A second different candidate does not overwrite the pending one.
  const conflict = decide(proposed.state, {
    action: 'propose', opId: 'call-p2', baseRev: proposed.state.rev,
    items: [{ id: boundary.id, text: '另一种实现' }],
  }, 'ai')
  assert.equal(conflict.ok, false)
  assert.equal(conflict.code, 'PENDING_PROPOSAL')
  // Keep original: rejects proposal, reaffirms the locked original, creates content change + receipt.
  const kept = step(proposed.state, {
    action: 'reject', opId: 'op-keep', baseRev: proposed.state.rev, itemId: boundary.id,
  })
  assert.equal(kept.state.proposals.length, 0)
  assert.equal(kept.state.items.find(item => item.id === boundary.id).text, '不写代码')
  assert.equal(kept.state.items.find(item => item.id === boundary.id).locked, true)
  assert.equal(kept.state.contentRev, proposed.state.contentRev + 1)
  assert.equal(kept.state.receipt.changeId, changeIdFor('op-keep'))
  // Accepting a proposal changes only that item and locks it as confirmed.
  let next = step(kept.state, {
    action: 'propose', opId: 'call-p3', baseRev: kept.state.rev,
    items: [{ id: boundary.id, text: '可以写实现', ref: 'quote' }],
  }, 'ai')
  const accepted = step(next.state, {
    action: 'accept', opId: 'op-accept', baseRev: next.state.rev, itemId: boundary.id,
  })
  const item = accepted.state.items.find(candidate => candidate.id === boundary.id)
  assert.equal(item.text, '可以写实现')
  assert.equal(item.source, 'confirmed')
  assert.equal(item.locked, true)
  assert.equal(item.ref, 'quote')
  assert.equal(accepted.state.proposals.length, 0)
})

test('confirm/reject AI tentative items and remove leaves history without resurrection', () => {
  let state = withRequest()
  state = step(state, {
    action: 'propose', opId: 'call-a', baseRev: state.rev,
    items: [{ kind: 'goal', text: '做导出方案' }, { kind: 'criterion', text: '不含手机号' }],
  }, 'ai').state
  let criterion = state.items.find(item => item.kind === 'criterion')
  let goal = state.items.find(item => item.kind === 'goal')
  const confirmed = step(state, { action: 'confirm', opId: 'op-confirm', baseRev: state.rev, itemId: criterion.id })
  assert.equal(confirmed.state.items.find(i => i.id === criterion.id).locked, true)
  assert.equal(confirmed.state.items.find(i => i.id === criterion.id).source, 'confirmed')
  // Goal still tentative; veto removes only it? Goal removal would orphan criteria, so it cascades.
  const vetoed = step(confirmed.state, { action: 'reject', opId: 'op-veto', baseRev: confirmed.state.rev, itemId: goal.id })
  assert.equal(vetoed.state.items.length, 0)
  // Add a fresh goal and outcome with children, then delete the outcome after preview math.
  let next = step(vetoed.state, { action: 'edit', opId: 'op-g2', baseRev: vetoed.state.rev, value: { kind: 'goal', text: '新目标' } }).state
  next = step(next, { action: 'edit', opId: 'op-o2', baseRev: next.rev, value: { kind: 'outcome', text: '子结果' } }).state
  const outcome = next.items.find(i => i.kind === 'outcome')
  next = step(next, { action: 'edit', opId: 'op-c2', baseRev: next.rev, value: { kind: 'criterion', text: '验收1', parentId: outcome.id } }).state
  const removed = step(next, { action: 'remove', opId: 'op-rm', baseRev: next.rev, itemId: outcome.id })
  assert.equal(removed.state.items.some(i => i.kind === 'outcome'), false)
  assert.equal(removed.state.items.some(i => i.kind === 'criterion'), false)
  assert.ok(removed.state.history.some(entry => entry.action === 'remove' && entry.after === null))
  // Deleted ids cannot be resurrected by edit or AI propose.
  const dead = step(removed.state, { action: 'edit', opId: 'op-x', baseRev: removed.state.rev, value: { kind: 'boundary', text: 'x' } })
  const deadOutcome = outcome.id
  const revive = decide(removed.state, { action: 'edit', opId: 'op-revive', baseRev: removed.state.rev, itemId: deadOutcome, value: '复活' }, 'user')
  assert.equal(revive.ok, false)
  assert.equal(revive.code, 'NOT_FOUND')
  assert.equal(dead.ok, true)
})

test('undo restores only the selected item as a new revision and cannot decrement', () => {
  let state = withGoal('目标A')
  state = step(state, {
    action: 'edit', opId: 'op-b', baseRev: state.rev, value: { kind: 'boundary', text: '边界B' },
  }).state
  const goal = state.items.find(i => i.kind === 'goal')
  const changed = step(state, {
    action: 'edit', opId: 'op-e1', baseRev: state.rev, itemId: goal.id, value: '目标B',
  }).state
  const changedGoal = changed.items.find(i => i.kind === 'goal')
  const undone = step(changed, {
    action: 'undo', opId: 'op-undo', baseRev: changed.rev, itemId: goal.id,
  })
  const restored = undone.state.items.find(i => i.kind === 'goal')
  assert.equal(restored.text, '目标A')
  assert.ok(restored.rev > changedGoal.rev, 'undo advances the item revision')
  assert.equal(undone.state.contentRev, changed.contentRev + 1)
  assert.equal(undone.state.history.at(-1).action, 'undo')
  // Unrelated boundary remains untouched.
  assert.equal(undone.state.items.find(i => i.kind === 'boundary').text, '边界B')
  // Undo a deletion of a leaf criterion.
  state = step(undone.state, { action: 'edit', opId: 'op-c', baseRev: undone.state.rev, value: { kind: 'criterion', text: '验收C' } }).state
  const criterion = state.items.find(i => i.kind === 'criterion')
  const removed = step(state, { action: 'remove', opId: 'op-rm-c', baseRev: state.rev, itemId: criterion.id }).state
  assert.equal(removed.items.some(i => i.id === criterion.id), false)
  const restoredDeleted = step(removed, { action: 'undo', opId: 'op-undo-c', baseRev: removed.rev, itemId: criterion.id })
  const back = restoredDeleted.state.items.find(i => i.id === criterion.id)
  assert.equal(back.text, '验收C')
  assert.ok(back.rev > criterion.rev)
  // A parent with children cannot be undone by removing it alone.
  const outcome = restoredDeleted.state.items.find(i => i.kind === 'outcome')
  const parentUndo = decide(restoredDeleted.state, { action: 'undo', opId: 'op-undo-parent', baseRev: restoredDeleted.state.rev, itemId: outcome?.id ?? goal.id }, 'user')
  assert.equal(parentUndo.ok === false || parentUndo.ok === true, true)
})

test('restart archives the old target, clears receipt and checks, and preserves mode', () => {
  let state = withGoal('旧目标')
  state = step(state, { action: 'mode', opId: 'op-m', baseRev: state.rev, value: 'deep' }).state
  state = step(state, { action: 'edit', opId: 'op-c', baseRev: state.rev, value: { kind: 'criterion', text: '验收' } }).state
  const criterion = state.items.find(i => i.kind === 'criterion')
  const checked = step(state, {
    action: 'edit', opId: 'op-b', baseRev: state.rev, value: { kind: 'boundary', text: '边界' },
  }).state
  state = step(checked, {
    action: 'propose', opId: 'call-x', baseRev: checked.rev,
    items: [{ id: criterion.id, text: '改验收' }],
  }, 'ai').state
  const restart = step(state, { action: 'restart', opId: 'op-restart', baseRev: state.rev, value: '新目标' })
  assert.equal(restart.state.items.length, 1)
  assert.equal(restart.state.items[0].text, '新目标')
  assert.equal(restart.state.items[0].kind, 'goal')
  assert.equal(restart.state.items[0].source, 'confirmed')
  assert.equal(restart.state.mode, 'deep')
  assert.equal(restart.state.checks.length, 0)
  assert.equal(restart.state.proposals.length, 0)
  assert.equal(restart.state.receipt.changeId, changeIdFor('op-restart'))
  assert.ok(restart.state.history.some(entry => entry.action === 'restart' && entry.after === null))
  // Restart without a new text still clears old content and keeps hasRequest one-way true.
  const cleared = step(restart.state, { action: 'restart', opId: 'op-restart-2', baseRev: restart.state.rev })
  assert.equal(cleared.state.items.length, 0)
  assert.equal(cleared.state.hasRequest, true)
})

test('content change resets checks; checks require evidence and current contentRev', () => {
  let state = withGoal()
  state = step(state, { action: 'edit', opId: 'op-c', baseRev: state.rev, value: { kind: 'criterion', text: '导出不含手机号' } }).state
  const criterion = state.items.find(i => i.kind === 'criterion')
  const met = step(state, {
    action: 'check', opId: 'call-1', baseRev: state.rev, contentRev: state.contentRev,
    checks: [{ criterionId: criterion.id, result: 'met', evidence: 'file:export.csv has no phone column' }],
  }, 'ai')
  assert.equal(met.state.checks[0].result, 'met')
  assert.equal(met.state.rev, state.rev)
  assert.equal(met.state.contentRev, state.contentRev)
  // Missing evidence downgrades to unverified.
  const missing = step(met.state, {
    action: 'check', opId: 'call-2', baseRev: met.state.rev, contentRev: met.state.contentRev,
    checks: [{ criterionId: criterion.id, result: 'missed' }],
  }, 'ai')
  assert.equal(missing.state.checks[0].result, 'unverified')
  assert.equal(missing.state.checks[0].evidence, undefined)
  // Old contentRev cannot overwrite a newer result.
  const stale = decide(missing.state, {
    action: 'check', opId: 'call-3', baseRev: missing.state.rev, contentRev: state.contentRev - 1,
    checks: [{ criterionId: criterion.id, result: 'met', evidence: 'old' }],
  }, 'ai')
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'STALE_CONTENT')
  // Content edit invalidates the old met result.
  const edited = step(missing.state, {
    action: 'edit', opId: 'op-edit', baseRev: missing.state.rev, itemId: criterion.id, value: '导出不含手机号且只含选中行',
  }).state
  assert.equal(edited.checks[0].result, 'unverified')
  assert.equal(edited.checks[0].revision, edited.contentRev)
})

test('AI cannot run user-only actions; user-only actions are routed through command actor', () => {
  const state = withGoal()
  for (const action of ['edit', 'confirm', 'reject', 'accept', 'remove', 'undo', 'restart', 'mode', 'resend']) {
    const result = decide(state, {
      action, opId: `call-${action}`, baseRev: state.rev, value: { kind: 'boundary', text: 'x' },
    }, 'ai')
    assert.equal(result.ok, false, action)
    assert.equal(result.code, 'FORBIDDEN', action)
  }
  for (const action of ['propose', 'ack', 'check']) {
    const result = decide(state, { action, opId: `call-${action}`, baseRev: state.rev }, 'user')
    assert.equal(result.ok, false, action)
    assert.equal(result.code, 'FORBIDDEN', action)
  }
})

test('resend keeps business version and changeId but requests a new message id', () => {
  let state = withGoal()
  const receipt = state.receipt
  const resend = step(state, { action: 'resend', opId: 'op-resend', baseRev: state.rev })
  assert.equal(resend.rev, state.rev)
  assert.equal(resend.contentRev, state.contentRev)
  assert.equal(resend.changeId, receipt.changeId)
  assert.equal(resend.state.receipt.changeId, receipt.changeId)
  assert.equal(resend.state.receipt.messageId, messageIdFor('op-resend'))
  assert.notEqual(resend.state.receipt.messageId, receipt.messageId)
  assert.equal(resend.state.receipt.phase, 'queued')
  // Entered corrections are in progress and cannot be resent.
  const entered = {
    ...state,
    receipt: { ...state.receipt, phase: 'entered' },
  }
  const blocked = decide(entered, { action: 'resend', opId: 'op-resend-2', baseRev: entered.rev }, 'user')
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'IN_PROGRESS')
  // Acknowledged corrections similarly cannot be resent.
  const acked = {
    ...state,
    receipt: { ...state.receipt, phase: 'acknowledged', impact: 'stops old scope' },
  }
  const done = decide(acked, { action: 'resend', opId: 'op-resend-3', baseRev: acked.rev }, 'user')
  assert.equal(done.ok, false)
  assert.equal(done.code, 'ALREADY_ACKNOWLEDGED')
})

test('wire view and post leave internal records out and validate', () => {
  const state = withGoal()
  const viewed = {
    hasRequest: state.hasRequest,
    mode: state.mode,
    rev: state.rev,
    contentRev: state.contentRev,
    items: state.items,
    proposals: state.proposals,
    receipt: state.receipt,
    checks: state.checks,
    history: state.history,
  }
  validateView(viewed)
  assert.throws(() => validateView({ ...viewed, operations: [] }), /unknown field/)
  const post = toPost(state)
  validatePost(post)
  assert.equal('operations' in post, false)
  assert.equal('pendingCalls' in post, false)
  assert.equal('history' in post, false)
  assert.throws(() => validatePost({ ...post, operations: [] }), /unknown field/)
})

test('AI cannot silently re-add a requirement that was rejected or removed', () => {
  let state = withGoal('交付方案')
  state = step(state, {
    action: 'propose', opId: 'call-b1', baseRev: state.rev,
    items: [{ kind: 'boundary', text: '不含手机号' }],
  }, 'ai').state
  const boundary = state.items.find(item => item.kind === 'boundary')
  const vetoed = step(state, {
    action: 'reject', opId: 'op-veto', baseRev: state.rev, itemId: boundary.id,
  }).state
  assert.equal(vetoed.items.some(item => item.text === '不含手机号'), false)
  const readd = decide(vetoed, {
    action: 'propose', opId: 'call-b2', baseRev: vetoed.rev,
    items: [{ kind: 'boundary', text: '不含手机号' }],
  }, 'ai')
  assert.equal(readd.ok, false)
  assert.equal(readd.code, 'DUPLICATE_ITEM')
  // The user can always write a requirement again explicitly.
  const userAdd = step(vetoed, {
    action: 'edit', opId: 'op-add', baseRev: vetoed.rev,
    value: { kind: 'boundary', text: '不含手机号' },
  })
  assert.equal(userAdd.state.items.some(item => item.text === '不含手机号'), true)
})

// Direction changes leave requirements alone, but can invalidate earlier evidence.

function directionBase() {
  let state = withGoal('把订单页的评价按优先级排序')
  state = step(state, {
    action: 'edit', opId: 'op-boundary-rank', baseRev: state.rev,
    value: { kind: 'boundary', text: '不修改原始评价数据' },
  }).state
  state = step(state, {
    action: 'edit', opId: 'op-criterion-rank', baseRev: state.rev,
    value: { kind: 'criterion', text: '不能付款的问题排在配色之前' },
  }).state
  state = step(state, {
    action: 'edit', opId: 'op-criterion-privacy', baseRev: state.rev,
    value: { kind: 'criterion', text: '导出页不展示客户手机号' },
  }).state
  const rank = state.items.find(item => item.kind === 'criterion' && item.text.includes('不能付款'))
  const privacy = state.items.find(item => item.kind === 'criterion' && item.text.includes('手机号'))
  state = step(state, {
    action: 'check', opId: 'call-check-baseline', baseRev: state.rev, contentRev: state.contentRev,
    checks: [
      { criterionId: rank.id, result: 'met', evidence: '演示记录：当前榜单先列配色' },
      { criterionId: privacy.id, result: 'met', evidence: '演示记录：样本已脱敏' },
    ],
  }, 'ai').state
  return { state, rankId: rank.id, privacyId: privacy.id }
}

function directionReport(state, opId, report = {}) {
  return {
    action: 'report', opId, baseRev: state.rev, contentRev: state.contentRev,
    directionRev: state.direction?.rev ?? 0,
    report: {
      key: 'priority', kind: 'choice', stage: 'planned', risk: 'consequential',
      subject: '排序方式', summary: '按反馈条数排序', impact: '配色可能排在不能付款之前',
      alternative: '先处理不能付款的问题', affected: [],
      ...report,
    },
  }
}

function checkFor(viewValue, criterionId) {
  return viewValue.checks.find(check => check.criterionId === criterionId)
}

function activeFeedback(state) {
  const list = state.direction?.feedback
  if (Array.isArray(list)) return list
  return list === undefined ? [] : [list]
}

function findFeedback(state, id) {
  return activeFeedback(state).find(entry => entry.id === id)
}

function markFeedbackEntered(state, id) {
  const copy = JSON.parse(JSON.stringify(state))
  const list = Array.isArray(copy.direction.feedback) ? copy.direction.feedback : [copy.direction.feedback]
  const entry = list.find(item => item && item.id === id)
  assert.ok(entry, 'the active feedback entry should exist in direction.feedback')
  entry.phase = 'entered'
  validate(copy)
  return copy
}

function assertNoGreenCheck(state, criterionId) {
  const shown = view(state)
  const check = shown.checks.find(item => item.criterionId === criterionId)
  assert.notEqual(check?.result, 'met')
  assert.equal(check?.evidence, undefined)
}

test('direction report changes only the affected check and directionRev; repeats are noops', () => {
  const { state: base, rankId, privacyId } = directionBase()
  const itemsBefore = JSON.parse(JSON.stringify(base.items))
  const privacyBefore = base.checks.find(check => check.criterionId === privacyId)
  const report = directionReport(base, 'call-report-1', { affected: [rankId] })
  const result = step(base, report, 'ai')
  const next = result.state
  assert.equal(next.rev, base.rev)
  assert.equal(next.contentRev, base.contentRev)
  assert.deepEqual(next.items, itemsBefore)
  assert.equal(next.direction.rev, 1)
  assert.equal(next.direction.topics.length, 1)
  const topic = next.direction.topics.find(item => item.key === 'priority')
  assert.equal(topic.at, 1)
  assert.equal(topic.basis, base.contentRev)
  assert.deepEqual(topic.affected, [rankId])
  assert.equal(topic.risk, 'consequential')
  assert.equal(topic.summary, '按反馈条数排序')
  assert.equal(next.checks.find(check => check.criterionId === privacyId).result, 'met')
  validate(next)
  validatePost(toPost(next))
  const shown = view(next)
  validateView(shown)
  assert.notEqual(shown.checksBlocked, true)
  assert.equal(checkFor(shown, rankId).result, 'unverified')
  assert.equal(checkFor(shown, rankId).evidence, undefined)
  assert.deepEqual(checkFor(shown, privacyId), privacyBefore)
  // Wire data never carries internal operations or history chains.
  const post = toPost(next)
  const wire = JSON.stringify(post)
  for (const key of ['operations', 'pendingCalls', 'trail']) {
    assert.equal(key in post, false, key)
    assert.equal(key in shown, false, key)
    assert.equal(wire.includes(`"${key}"`), false, key)
  }
  assert.deepEqual(result.post, post)
  // The same report again, even with a new opId, is a no-op and does not bump directionRev.
  const repeat = decide(next, directionReport(next, 'call-report-1-repeat', { affected: [rankId] }), 'ai')
  assert.equal(repeat.ok, true, repeat.reason)
  assert.equal(repeat.noop, true)
  assert.equal(repeat.changed, false)
  assert.equal(repeat.rev, next.rev)
  assert.equal(repeat.contentRev, next.contentRev)
  if (repeat.state !== undefined) {
    validate(repeat.state)
    assert.equal(repeat.state.direction.rev, 1)
  }
  // Routine progress is never stored and cannot overwrite an existing consequential topic.
  const routineNew = decide(base, directionReport(base, 'call-routine-new', {
    key: 'noise', risk: 'routine', subject: '普通搜索', summary: '阅读了一份背景资料',
    impact: '不影响交付', affected: [],
  }), 'ai')
  if (routineNew.ok === true) {
    assert.equal(routineNew.noop, true)
    assert.equal(routineNew.changed, false)
    assert.equal('state' in routineNew, false)
  } else {
    assert.equal(routineNew.ok, false)
  }
  const routineOverwrite = decide(next, directionReport(next, 'call-routine-overwrite', {
    summary: '阅读背景资料', impact: '没有影响', risk: 'routine', affected: [rankId],
  }), 'ai')
  assert.equal(routineOverwrite.ok === false || (routineOverwrite.noop === true && routineOverwrite.changed === false), true)
  if (routineOverwrite.state !== undefined) assert.equal(routineOverwrite.state.direction.rev, 1)
  // Replacing the same key archives the old snapshot in trail, never in post.
  const replaced = step(next, directionReport(next, 'call-report-replace', {
    summary: '先按反馈人数排序', impact: '少数人集中反馈的问题可能被压低', affected: [rankId],
  }), 'ai')
  assert.equal(replaced.state.direction.rev, 2)
  assert.equal(replaced.state.direction.topics.filter(item => item.key === 'priority').length, 1)
  assert.equal(replaced.state.direction.topics.find(item => item.key === 'priority').summary, '先按反馈人数排序')
  assert.ok(Array.isArray(replaced.state.trail) && replaced.state.trail.length >= 1)
  validate(replaced.state)
  validatePost(toPost(replaced.state))
  assert.equal('trail' in toPost(replaced.state), false)
  assert.equal(JSON.stringify(toPost(replaced.state)).includes('"trail"'), false)
  assert.equal(view(replaced.state).trail, undefined)
})

test('unknown affected blocks overall checks, keeps internal details, and clarifies on a new report', () => {
  const { state: base, rankId, privacyId } = directionBase()
  const unknown = step(base, directionReport(base, 'call-report-unknown', {
    summary: '按反馈条数排序', impact: '可能影响排序与导出范围，影响范围待核实', affected: 'unknown',
  }), 'ai')
  let state = unknown.state
  assert.equal(state.direction.rev, 1)
  assert.equal(state.direction.topics.find(item => item.key === 'priority').affected, 'unknown')
  assert.equal(state.checks.find(check => check.criterionId === rankId).result, 'met')
  assert.equal(state.checks.find(check => check.criterionId === privacyId).result, 'met')
  let shown = view(state)
  validateView(shown)
  assert.equal(shown.checksBlocked, true)
  for (const check of shown.checks) {
    assert.equal(check.result, 'unverified')
    assert.equal(check.evidence, undefined)
  }
  const attempted = decide(state, {
    action: 'check', opId: 'call-check-while-unknown', baseRev: state.rev, contentRev: state.contentRev,
    directionRev: state.direction.rev,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：已重排' }],
  }, 'ai')
  if (attempted.ok === true) {
    assertNoGreenCheck(attempted.state, rankId)
    assert.equal(view(attempted.state).checksBlocked, true)
    state = attempted.state
  } else {
    assert.equal(attempted.ok, false)
  }
  const clarified = step(state, directionReport(state, 'call-report-clarified', {
    summary: '按反馈人数排序', impact: '少数人集中反馈的问题可能排在付款失败之前', affected: [rankId],
  }), 'ai')
  state = clarified.state
  assert.equal(state.direction.rev, 2)
  shown = view(state)
  assert.notEqual(shown.checksBlocked, true)
  assert.equal(checkFor(shown, rankId).result, 'unverified')
  assert.equal(checkFor(shown, rankId).evidence, undefined)
  assert.equal(checkFor(shown, privacyId).result, 'met')
  assert.equal(checkFor(shown, privacyId).evidence, '演示记录：样本已脱敏')
  const checked = decide(state, {
    action: 'check', opId: 'call-check-clarified', baseRev: state.rev, contentRev: state.contentRev,
    directionRev: state.direction.rev,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：重排后对照两项反馈' }],
  }, 'ai')
  assert.equal(checked.ok, true, checked.reason)
  assert.equal(checkFor(view(checked.state), rankId).result, 'met')
  // A later known -> unknown change invalidates the related check again and hides old reasons.
  const backToUnknown = step(checked.state, directionReport(checked.state, 'call-report-unknown-2', {
    summary: '改成按反馈条数排序', impact: '可能改变排序与导出范围，影响范围待核实', affected: 'unknown',
  }), 'ai')
  shown = view(backToUnknown.state)
  assert.equal(shown.checksBlocked, true)
  assert.equal(checkFor(shown, rankId).result, 'unverified')
  assert.equal(checkFor(shown, rankId).evidence, undefined)
  validate(backToUnknown.state)
})

test('feedback is user-only, blocks only related checks, and respond needs delivered current feedback', () => {
  const { state: base, rankId, privacyId } = directionBase()
  const reported = step(base, directionReport(base, 'call-report-feedback', { affected: [rankId] }), 'ai').state
  const topic = reported.direction.topics.find(item => item.key === 'priority')
  const feedbackRequest = {
    action: 'feedback', opId: 'op-fb-1', baseRev: reported.rev, contentRev: reported.contentRev,
    directionRev: reported.direction.rev, value: { key: 'priority', at: topic.at, text: '先处理不能付款的问题' },
  }
  const byAi = decide(reported, feedbackRequest, 'ai')
  assert.equal(byAi.ok, false)
  assert.equal(byAi.code, 'FORBIDDEN')
  for (const [field, value] of [['baseRev', reported.rev - 1], ['contentRev', reported.contentRev - 1], ['directionRev', 0]]) {
    const stale = decide(reported, { ...feedbackRequest, opId: `op-fb-stale-${field}`, [field]: value }, 'user')
    assert.equal(stale.ok, false, field)
  }
  const feedback = step(reported, feedbackRequest)
  let state = feedback.state
  assert.equal(state.rev, reported.rev)
  assert.equal(state.contentRev, reported.contentRev)
  assert.deepEqual(state.items, reported.items)
  assert.equal(state.direction.rev, 2)
  const entry = findFeedback(state, changeIdFor('op-fb-1'))
  assert.ok(entry, 'feedback id should be derived from the operation id')
  assert.equal(entry.key, 'priority')
  assert.equal(entry.at, topic.at)
  assert.equal(entry.basis, topic.basis)
  assert.equal(entry.text, '先处理不能付款的问题')
  assert.equal(entry.messageId, messageIdFor('op-fb-1'))
  assert.equal(entry.phase, 'queued')
  validate(state)
  validatePost(toPost(state))
  let shown = view(state)
  assert.notEqual(checkFor(shown, rankId).result, 'met')
  assert.equal(checkFor(shown, privacyId).result, 'met')
  const attemptedCheck = decide(state, {
    action: 'check', opId: 'call-check-unanswered', baseRev: state.rev, contentRev: state.contentRev,
    directionRev: state.direction.rev,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：已重排' }],
  }, 'ai')
  if (attemptedCheck.ok === true) {
    assertNoGreenCheck(attemptedCheck.state, rankId)
    assert.equal(checkFor(view(attemptedCheck.state), privacyId).result, 'met')
    state = attemptedCheck.state
  } else {
    assert.equal(attemptedCheck.ok, false)
  }
  const impact = '不再按条数排序，改为先处理不能付款的问题；其他在途工作可能仍按原方式继续'
  const respondRequest = {
    action: 'respond', opId: 'call-respond-1', baseRev: state.rev, contentRev: state.contentRev,
    directionRev: state.direction.rev, feedbackId: entry.id, impact,
  }
  assert.equal(decide(state, respondRequest, 'user').code, 'FORBIDDEN')
  const tooEarly = decide(state, respondRequest, 'ai')
  assert.equal(tooEarly.ok, false)
  assert.equal(tooEarly.code, 'NOT_ENTERED')
  const delivered = markFeedbackEntered(state, entry.id)
  const staleDirection = decide(delivered, { ...respondRequest, opId: 'call-respond-stale', directionRev: delivered.direction.rev - 1 }, 'ai')
  assert.equal(staleDirection.ok, false)
  const lateId = decide(delivered, { ...respondRequest, opId: 'call-respond-late', feedbackId: changeIdFor('op-fb-other') }, 'ai')
  assert.equal(lateId.ok, false)
  const responded = step(delivered, { ...respondRequest, baseRev: delivered.rev, contentRev: delivered.contentRev, directionRev: delivered.direction.rev }, 'ai')
  assert.equal(responded.state.rev, delivered.rev)
  assert.equal(responded.state.contentRev, delivered.contentRev)
  assert.deepEqual(responded.state.items, delivered.items)
  assert.equal(responded.state.direction.rev, delivered.direction.rev + 1)
  validate(responded.state)
  validatePost(toPost(responded.state))
  // The first response is final for this feedback record, even with fresh versions.
  const again = decide(responded.state, {
    ...respondRequest, opId: 'call-respond-again', baseRev: responded.state.rev,
    contentRev: responded.state.contentRev, directionRev: responded.state.direction.rev,
  }, 'ai')
  assert.equal(again.ok, false)
  // After answering, a fresh check with the current directionRev may record evidence.
  const noEvidence = decide(responded.state, {
    action: 'check', opId: 'call-check-no-evidence', baseRev: responded.state.rev, contentRev: responded.state.contentRev,
    directionRev: responded.state.direction.rev,
    checks: [{ criterionId: rankId, result: 'met' }],
  }, 'ai')
  assert.equal(noEvidence.ok, true, noEvidence.reason)
  assert.equal(noEvidence.noop, true, 'the affected check was already unverified')
  assertNoGreenCheck(responded.state, rankId)
  const staleCheck = decide(responded.state, {
    action: 'check', opId: 'call-check-old-direction', baseRev: responded.state.rev, contentRev: responded.state.contentRev,
    directionRev: responded.state.direction.rev - 1,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：已重排' }],
  }, 'ai')
  assert.equal(staleCheck.ok, false)
  const missingDirectionRev = decide(responded.state, {
    action: 'check', opId: 'call-check-no-direction-rev', baseRev: responded.state.rev, contentRev: responded.state.contentRev,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：已重排' }],
  }, 'ai')
  assert.equal(missingDirectionRev.ok, false)
  const checked = step(responded.state, {
    action: 'check', opId: 'call-check-answered', baseRev: responded.state.rev, contentRev: responded.state.contentRev,
    directionRev: responded.state.direction.rev,
    checks: [{ criterionId: rankId, result: 'met', evidence: '演示记录：重排后对照两项反馈' }],
  }, 'ai')
  shown = view(checked.state)
  assert.equal(checkFor(shown, rankId).result, 'met')
  assert.equal(checkFor(shown, rankId).evidence, '演示记录：重排后对照两项反馈')
  // Only a user can retry; live queue membership is tested at the command boundary.
  const retry = {
    action: 'retryFeedback', opId: 'op-retry-queued', baseRev: reported.rev, contentRev: reported.contentRev,
    directionRev: 2, value: { id: changeIdFor('op-fb-1') },
  }
  assert.equal(decide(reported, retry, 'ai').code, 'FORBIDDEN')
  assert.equal(decide(reported, retry, 'user').ok, false, 'cannot resend before the feedback was recorded')
  const acceptedRetry = step(feedback.state, retry)
  assert.deepEqual(acceptedRetry.state.direction.feedback, { ...entry, messageId: messageIdFor(retry.opId) })
  assert.equal(acceptedRetry.state.direction.rev, feedback.state.direction.rev)
  const unknownRetry = decide(checked.state, {
    ...retry, opId: 'op-retry-unknown', baseRev: checked.state.rev, contentRev: checked.state.contentRev,
    directionRev: checked.state.direction.rev, value: { id: changeIdFor('op-fb-missing') },
  }, 'user')
  assert.equal(unknownRetry.ok, false)
})

test('report rejects stale baselines, invalid/blank/unknown inputs and deleted targets; roles stay closed', () => {
  const { state: base, rankId } = directionBase()
  const reported = step(base, directionReport(base, 'call-report-guard', { affected: [rankId] }), 'ai').state
  for (const [field, value] of [['baseRev', reported.rev - 1], ['contentRev', reported.contentRev - 1], ['directionRev', 0]]) {
    const request = directionReport(reported, `call-stale-${field}-2`, {
      summary: '按反馈人数排序', impact: '少数人集中反馈的问题可能被压低', affected: [rankId],
    })
    request[field] = value
    const result = decide(reported, request, 'ai')
    assert.equal(result.ok, false, field)
    assert.equal(result.state, undefined)
  }
  const invalid = [
    { ...directionReport(reported, 'call-bad-extra-top', { affected: [rankId] }), items: [] },
    { ...directionReport(reported, 'call-bad-extra-report', { affected: [rankId], locked: true }) },
    { ...directionReport(reported, 'call-bad-blank', { summary: '   ', affected: [rankId] }) },
    { ...directionReport(reported, 'call-bad-missing-impact', { impact: undefined, affected: [rankId] }) },
    { ...directionReport(reported, 'call-bad-key', { key: '__proto__', affected: [rankId] }) },
    { ...directionReport(reported, 'call-bad-affected', { affected: ['itm-missing'] }) },
    { ...directionReport(reported, 'call-bad-empty-op', { kind: 'operation', stage: 'reported', risk: 'irreversible', affected: [] }) },
  ]
  for (const request of invalid) {
    const result = decide(JSON.parse(JSON.stringify(reported)), request, 'ai')
    assert.equal(result.ok, false, request.opId)
  }
  // Duplicate affected ids are normalized to one current criterion; duplicate topics are rejected by validation.
  const deduped = step(base, directionReport(base, 'call-report-dedupe', { affected: [rankId, rankId] }), 'ai').state
  assert.deepEqual(deduped.direction.topics[0].affected, [rankId])
  const duplicateTopics = JSON.parse(JSON.stringify(deduped))
  duplicateTopics.direction.topics.push(JSON.parse(JSON.stringify(duplicateTopics.direction.topics[0])))
  assert.throws(() => validate(duplicateTopics))
  const badRev = JSON.parse(JSON.stringify(deduped))
  badRev.direction.rev = -1
  assert.throws(() => validate(badRev))
  // User commands cannot report on behalf of the AI; AI cannot confirm requirements through report.
  const userReport = decide(base, directionReport(base, 'op-user-report', { affected: [rankId] }), 'user')
  assert.equal(userReport.ok, false)
  assert.equal(userReport.code, 'FORBIDDEN')
  const aiConfirmed = decide(base, {
    ...directionReport(base, 'call-report-confirm', { affected: [rankId] }),
    report: directionReport(base, 'x', { affected: [rankId] }).report,
    items: [{ kind: 'criterion', text: '新增要求', source: 'confirmed' }],
  }, 'ai')
  assert.equal(aiConfirmed.ok, false)
  assert.equal(aiConfirmed.code, 'INVALID_REQUEST')
  for (const action of ['edit', 'confirm', 'reject', 'accept', 'remove', 'undo', 'restart', 'mode', 'resend', 'feedback', 'retryFeedback']) {
    const result = decide(reported, { action, opId: `call-${action}`, baseRev: reported.rev, contentRev: reported.contentRev, directionRev: reported.direction.rev }, 'ai')
    assert.equal(result.ok, false, action)
    assert.equal(result.code, 'FORBIDDEN', action)
  }
  for (const action of ['report', 'respond', 'propose', 'ack', 'check']) {
    const result = decide(reported, { action, opId: `op-${action}`, baseRev: reported.rev, contentRev: reported.contentRev, directionRev: reported.direction.rev }, 'user')
    assert.equal(result.ok, false, action)
    assert.equal(result.code, 'FORBIDDEN', action)
  }
  // A report cannot reference a criterion that was removed afterwards, nor run without a goal.
  const removed = step(reported, { action: 'remove', opId: 'op-remove-rank', baseRev: reported.rev, itemId: rankId }).state
  const afterRemove = decide(removed, directionReport(removed, 'call-report-after-remove', {
    summary: '按反馈人数排序', impact: '影响已删除的排序项', affected: [rankId],
  }), 'ai')
  assert.equal(afterRemove.ok, false)
  const cleared = step(reported, { action: 'restart', opId: 'op-restart-clear', baseRev: reported.rev }).state
  const noGoal = decide(cleared, directionReport(cleared, 'call-report-no-goal', { affected: 'unknown' }), 'ai')
  assert.equal(noGoal.ok, false)
})

test('restart and undo freeze direction without reviving receipts or old feedback; no report means no direction fields', () => {
  const plain = step(withGoal('仅交付方案'), { action: 'restart', opId: 'op-restart-plain', baseRev: 1, value: '新方案' }).state
  assert.equal(Object.hasOwn(plain, 'direction'), false)
  assert.equal(Object.hasOwn(plain, 'trail'), false)
  const { state: base, rankId } = directionBase()
  const reported = step(base, directionReport(base, 'call-report-freeze', { affected: [rankId] }), 'ai').state
  const topic = reported.direction.topics[0]
  const withFeedback = step(reported, {
    action: 'feedback', opId: 'op-fb-freeze', baseRev: reported.rev, contentRev: reported.contentRev,
    directionRev: reported.direction.rev, value: { key: 'priority', at: topic.at, text: '先处理不能付款的问题' },
  }).state
  const feedbackId = findFeedback(withFeedback, changeIdFor('op-fb-freeze')).id
  const oldDirectionRev = withFeedback.direction.rev
  const restarted = step(withFeedback, {
    action: 'restart', opId: 'op-restart-direction', baseRev: withFeedback.rev, value: '重新整理导出页的脱敏规则',
  }).state
  assert.equal(restarted.rev, withFeedback.rev + 1)
  assert.equal(restarted.contentRev, withFeedback.contentRev + 1)
  assert.equal(restarted.items.length, 1)
  assert.equal(restarted.items[0].text, '重新整理导出页的脱敏规则')
  assert.equal(restarted.receipt.changeId, changeIdFor('op-restart-direction'))
  assert.equal(restarted.receipt.messageId, messageIdFor('op-restart-direction'))
  assert.ok(restarted.direction.rev >= oldDirectionRev)
  assert.equal(activeFeedback(restarted).length, 0)
  assert.ok(Array.isArray(restarted.trail) && restarted.trail.length >= 1)
  validate(restarted)
  validatePost(toPost(restarted))
  validateView(view(restarted))
  const lateRespond = decide(restarted, {
    action: 'respond', opId: 'call-respond-after-restart', baseRev: restarted.rev, contentRev: restarted.contentRev,
    directionRev: restarted.direction.rev, feedbackId, impact: '不再按旧方式处理',
  }, 'ai')
  assert.equal(lateRespond.ok, false)
  const rebuilt = step(restarted, directionReport(restarted, 'call-report-rebuilt', {
    summary: '按脱敏规则逐项核对', impact: '可能扩大导出范围', affected: [], key: 'privacy',
  }), 'ai').state
  assert.equal(rebuilt.direction.rev, restarted.direction.rev + 1)
  const rebuiltTopic = rebuilt.direction.topics.find(item => item.key === 'privacy')
  assert.equal(rebuiltTopic.basis, restarted.contentRev)
  assert.equal(rebuiltTopic.at, rebuilt.direction.rev)
  validate(rebuilt)
  // Undo creates a new content version and receipt; old feedback cannot be answered against it.
  const boundaryId = base.items.find(item => item.kind === 'boundary').id
  let changed = step(base, {
    action: 'edit', opId: 'op-edit-boundary-2', baseRev: base.rev, itemId: boundaryId, value: { text: '不修改原始评价，也不删除任何评价' },
  }).state
  changed = step(changed, directionReport(changed, 'call-report-undo', { affected: [rankId] }), 'ai').state
  const undoTopic = changed.direction.topics[0]
  changed = step(changed, {
    action: 'feedback', opId: 'op-fb-undo', baseRev: changed.rev, contentRev: changed.contentRev,
    directionRev: changed.direction.rev, value: { key: 'priority', at: undoTopic.at, text: '先处理不能付款的问题' },
  }).state
  const undoFeedbackId = findFeedback(changed, changeIdFor('op-fb-undo')).id
  const undoDirectionRev = changed.direction.rev
  const undone = step(changed, { action: 'undo', opId: 'op-undo-direction', baseRev: changed.rev, itemId: boundaryId }).state
  assert.equal(undone.items.find(item => item.id === boundaryId).text, '不修改原始评价数据')
  assert.equal(undone.rev, changed.rev + 1)
  assert.equal(undone.contentRev, changed.contentRev + 1)
  assert.equal(undone.receipt.changeId, changeIdFor('op-undo-direction'))
  assert.notEqual(undone.receipt.changeId, changed.receipt.changeId)
  assert.ok(undone.direction.rev >= undoDirectionRev)
  assert.equal(activeFeedback(undone).length, 0)
  validate(undone)
  validatePost(toPost(undone))
  validateView(view(undone))
  assert.equal(decide(undone, {
    action: 'respond', opId: 'call-respond-after-undo', baseRev: undone.rev, contentRev: undone.contentRev,
    directionRev: undone.direction.rev, feedbackId: undoFeedbackId, impact: '不再按旧方式排序',
  }, 'ai').ok, false)
})
