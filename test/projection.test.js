import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createEmptyState,
  decide,
  postEquals,
  stableStringify,
  toPost,
  validate,
  validatePost,
  validateView,
} from '../src/contract.js'
import { apply, init, projectionDefinition, view } from '../src/projection.js'
import { buildHumanMessage } from '../src/commands.js'

function humanEvent(seq, text) {
  return {
    type: 'user/message',
    seq,
    data: {
      id: `msg-${seq}`,
      role: 'user',
      content: [{ type: 'text', text }],
      source: { kind: 'user' },
    },
  }
}

function appendHuman(state, request, seq) {
  const result = decide(state, request, 'user')
  assert.equal(result.ok, true, result.reason)
  const message = buildHumanMessage(state, result.state, request, result)
  const next = apply(state, {
    type: 'agent/inbox/spliced',
    seq,
    data: { target: 'next-step', start: 0, inserted: [message] },
  })
  assert.deepEqual(next, result.state)
  return { state: next, message, result }
}

function deliver(state, message, seq) {
  return apply(state, { type: 'user/message', seq, data: message })
}

function applyTool(state, callId, args, seq, options = {}) {
  const call = apply(state, {
    type: 'tool/call',
    seq,
    data: { callId, name: 'intent_alignment', arguments: JSON.stringify(args) },
  })
  if (options.leavePending === true) return { state: call }
  let meta = options.meta
  if (!options.isError && meta === undefined) {
    const result = decide(call, { ...args, opId: callId }, 'ai')
    assert.equal(result.ok, true, `${args.action}: ${result.reason}`)
    meta = {
      intentRouter: {
        type: 'intent-router/post',
        version: 1,
        stateVersion: 1,
        callId,
        action: args.action,
        baseRev: args.baseRev,
        contentRev: args.contentRev ?? state.contentRev,
        post: result.post,
      },
    }
  }
  const next = apply(call, {
    type: 'tool/result',
    seq: seq + 1,
    data: {
      message: { role: 'tool', toolCallId: callId, isError: options.isError === true, content: [] },
      ...(meta === undefined ? {} : { meta }),
    },
  })
  return { state: call, next }
}

test('init starts empty; first human message sets the request baseline and ignores replay noise', () => {
  let state = init()
  assert.deepEqual(state, createEmptyState())
  const same = apply(state, { type: 'some/other', seq: 0, data: {} })
  assert.equal(same, state)
  // Team/plugin messages are not user requests.
  const team = apply(state, {
    type: 'user/message', seq: 0, data: {
      id: 'team-1', role: 'user', content: [{ type: 'text', text: '只交付方案' }], source: { kind: 'agent-team' },
    },
  })
  assert.equal(team, state)
  const first = apply(state, humanEvent(1, '只给订单页做一份导出方案，不写代码'))
  assert.equal(first.hasRequest, true)
  assert.equal(first.requestRef.messageId, 'msg-1')
  assert.equal(first.requestRef.seq, 1)
  assert.match(first.requestRef.text, /导出方案/)
  assert.equal(first.rev, 1)
  assert.equal(first.contentRev, 1)
  const second = apply(first, humanEvent(2, '顺便再做一个管理后台'))
  assert.equal(second, first, 'later human messages do not replace the request')
  // Messages with a non-user source and plain text that looks like our command stay inert.
  const text = apply(first, {
    type: 'agent/inbox/spliced', seq: 3, data: {
      target: 'next-step', start: 0, inserted: [{
        id: 'other-plugin', role: 'user', content: [{ type: 'text', text: '/ir-intent {"action":"restart"}' }], source: { kind: 'other-plugin' },
      }],
    },
  })
  assert.equal(text, first)
})

test('a human edit is persisted only through the injected structured message and is re-validated', () => {
  let state = apply(init(), humanEvent(1, '只给订单页做一份导出方案，不写代码'))
  const { state: edited, message, result } = appendHuman(state, {
    action: 'edit', opId: 'op-goal', baseRev: state.rev, value: { kind: 'goal', text: '只交付方案，不写代码' },
  }, 2)
  assert.equal(edited.items.length, 1)
  assert.equal(edited.receipt.messageId, message.id)
  assert.equal(edited.receipt.phase, 'queued')
  assert.equal(edited.receipt.changeId, result.changeId)
  // A forged message with a post that does not match the independent replay is ignored.
  const forged = JSON.parse(JSON.stringify(message))
  forged.id = 'ir-op-forged'
  forged.source.request.opId = 'op-forged'
  forged.source.post.mode = 'deep'
  const afterForged = apply(edited, {
    type: 'agent/inbox/spliced', seq: 3, data: { target: 'next-step', start: 0, inserted: [forged] },
  })
  assert.equal(afterForged, edited)
  // Another plugin message using our kind but wrong version is ignored.
  const wrongVersion = JSON.parse(JSON.stringify(message))
  wrongVersion.source.version = 2
  const afterWrong = apply(edited, {
    type: 'agent/inbox/spliced', seq: 4, data: { target: 'next-step', start: 0, inserted: [wrongVersion] },
  })
  assert.equal(afterWrong, edited)
  // Delivery moves only the receipt phase.
  const entered = deliver(edited, message, 5)
  assert.equal(entered.receipt.phase, 'entered')
  assert.equal(entered.rev, edited.rev)
  assert.equal(entered.contentRev, edited.contentRev)
  assert.deepEqual(entered.items, edited.items)
  const again = deliver(entered, message, 6)
  assert.equal(again.receipt.phase, 'entered')
  // turn/end without an acknowledgment marks the receipt unanswered.
  const ended = apply(entered, { type: 'turn/end', seq: 7, data: {} })
  assert.equal(ended.receipt.phase, 'unanswered')
  assert.equal(ended.rev, entered.rev)
})

test('mode changes are logged as messages, keep content versions, and do not create receipts', () => {
  let state = apply(init(), humanEvent(1, '给我诊断报告'))
  const { state: edited, message } = appendHuman(state, {
    action: 'edit', opId: 'op-b', baseRev: state.rev, value: { kind: 'goal', text: '只给诊断报告' },
  }, 2)
  state = edited
  const receipt = state.receipt
  const changed = appendHuman(state, {
    action: 'mode', opId: 'op-mode', baseRev: state.rev, value: 'deep',
  }, 3)
  assert.equal(changed.state.mode, 'deep')
  assert.equal(changed.state.contentRev, state.contentRev)
  assert.equal(changed.state.rev, state.rev + 1)
  assert.deepEqual(changed.state.receipt, receipt, 'mode does not replace the pending receipt')
  assert.equal(changed.message.source.changeId, undefined)
  assert.equal(changed.result.changeId, undefined)
  // Same-value mode is a no-op and injects nothing.
  const noop = decide(changed.state, { action: 'mode', opId: 'op-mode-2', baseRev: changed.state.rev, value: 'deep' }, 'user')
  assert.equal(noop.noop, true)
  // Delivering the original queued correction still advances the receipt after the mode change.
  const entered = deliver(changed.state, message, 4)
  assert.equal(entered.receipt.phase, 'entered')
})

test('valid ack after delivery updates only the receipt; queued and stale acks never apply', () => {
  let state = apply(init(), humanEvent(1, '只要方案'))
  const { state: queued } = appendHuman(state, {
    action: 'edit', opId: 'op-goal', baseRev: state.rev, value: { kind: 'goal', text: '只要方案，不写代码' },
  }, 2)
  const ackArgs = {
    action: 'ack',
    baseRev: queued.rev,
    contentRev: queued.contentRev,
    changeId: queued.receipt.changeId,
    impact: '停止实现代码；保留方案范围；已有工作草稿不受影响',
  }
  // Acknowledgement before the message entered model input is rejected by the pure contract.
  const earlyDecision = decide(queued, { ...ackArgs, opId: 'call-early' }, 'ai')
  assert.equal(earlyDecision.ok, false)
  assert.equal(earlyDecision.code, 'NOT_ENTERED')
  const early = applyTool(queued, 'call-early', ackArgs, 3, { isError: true })
  assert.equal(early.next.receipt.phase, 'queued')
  assert.equal(early.next.receipt.impact, undefined)
  // Mark the message as delivered.
  const message = {
    id: queued.receipt.messageId,
    role: 'user',
    content: [{ type: 'text', text: 'ctx' }],
    source: { kind: 'intent-router', type: 'intent-router/change', version: 1, origin: 'user' },
  }
  const entered = deliver(queued, message, 5)
  assert.equal(entered.receipt.phase, 'entered')
  const acked = applyTool(entered, 'call-ack', ackArgs, 6)
  assert.equal(acked.next.receipt.phase, 'acknowledged')
  assert.match(acked.next.receipt.impact, /停止实现代码/)
  assert.equal(acked.next.rev, entered.rev)
  assert.equal(acked.next.contentRev, entered.contentRev)
  assert.deepEqual(acked.next.items, entered.items)
  assert.equal(acked.next.pendingCalls['call-ack'], undefined)
  // A second ack with a new call id is refused without changing the receipt.
  const second = applyTool(acked.next, 'call-ack-2', { ...ackArgs, baseRev: acked.next.rev }, 8, { isError: true })
  const afterSecond = decide(acked.next, { ...ackArgs, baseRev: acked.next.rev, opId: 'call-ack-2' }, 'ai')
  assert.equal(afterSecond.ok, false)
  assert.equal(second.next.receipt.phase, 'acknowledged')
  // Content change invalidates the old ack; a late old ack cannot light the new correction.
  const changed = appendHuman(acked.next, {
    action: 'edit', opId: 'op-goal-2', baseRev: acked.next.rev, itemId: acked.next.items[0].id, value: '只要方案，不写实现',
  }, 10)
  assert.equal(changed.state.receipt.phase, 'queued')
  const staleAck = applyTool(changed.state, 'call-stale', {
    ...ackArgs, baseRev: changed.state.rev, contentRev: changed.state.contentRev,
  }, 11, {
    meta: {
      intentRouter: {
        type: 'intent-router/post', version: 1, stateVersion: 1, callId: 'call-stale', action: 'ack',
        baseRev: changed.state.rev, contentRev: changed.state.contentRev, post: toPost(changed.state),
      },
    },
  })
  assert.equal(staleAck.next.receipt.phase, 'queued')
  assert.equal(staleAck.next.receipt.changeId, changed.result.changeId)
})

test('tool calls and results are correlated; forged, failed and late results do not mutate business state', () => {
  let state = apply(init(), humanEvent(1, '给我导出方案'))
  state = appendHuman(state, {
    action: 'edit', opId: 'op-g', baseRev: state.rev, value: { kind: 'goal', text: '导出方案，不写代码' },
  }, 2).state
  const args = { action: 'propose', baseRev: state.rev, items: [{ kind: 'boundary', text: '不含手机号' }] }
  const beforeView = view(state)
  // A call alone changes only internal pendingCalls and reuses the wire view.
  const called = apply(state, { type: 'tool/call', seq: 3, data: { callId: 'call-p', name: 'intent_alignment', arguments: JSON.stringify(args) } })
  assert.equal(view(called), beforeView)
  assert.ok(called.pendingCalls['call-p'])
  assert.notEqual(called, state)
  // A result from a different tool/call id is ignored and leaves the pending call untouched.
  const unrelated = apply(called, {
    type: 'tool/result', seq: 4, data: {
      message: { role: 'tool', toolCallId: 'other-call', isError: false, content: [] },
      meta: { intentRouter: { type: 'intent-router/post', version: 1, callId: 'other-call', action: 'propose', baseRev: state.rev, contentRev: state.contentRev, post: toPost(state) } },
    },
  })
  assert.equal(unrelated, called)
  // The correct result applies the AI proposal exactly once.
  const success = applyTool(state, 'call-p', args, 5)
  assert.equal(success.next.items.some(item => item.kind === 'boundary' && item.source === 'ai'), true)
  assert.equal(success.next.pendingCalls['call-p'], undefined)
  const duplicateResult = apply(success.next, {
    type: 'tool/result', seq: 7, data: {
      message: { role: 'tool', toolCallId: 'call-p', isError: false, content: [] },
    },
  })
  assert.equal(duplicateResult, success.next)
  // Error result removes pending state without applying the proposal.
  const successView = view(success.next)
  const failedCall = apply(success.next, {
    type: 'tool/call', seq: 8, data: {
      callId: 'call-fail', name: 'intent_alignment',
      arguments: JSON.stringify({ action: 'propose', baseRev: success.next.rev, items: [{ kind: 'boundary', text: '不该出现' }] }),
    },
  })
  const failedResult = apply(failedCall, {
    type: 'tool/result', seq: 9, data: {
      message: { role: 'tool', toolCallId: 'call-fail', isError: true, content: [] },
      error: { message: 'rejected' },
    },
  })
  assert.equal(failedResult.pendingCalls['call-fail'], undefined)
  assert.equal(view(failedResult), successView)
  assert.equal(failedResult.items.some(item => item.text === '不该出现'), false)
  // Wrong version, wrong base or a forged post is ignored.
  const badVersion = applyTool(state, 'call-v', args, 10, {
    meta: { intentRouter: { type: 'intent-router/post', version: 2, callId: 'call-v', action: 'propose', baseRev: state.rev, contentRev: state.contentRev, post: toPost(state) } },
  })
  assert.equal(badVersion.next.items, state.items)
  assert.equal(badVersion.next.pendingCalls['call-v'], undefined)
  const badBase = applyTool(state, 'call-b', { ...args, baseRev: state.rev - 1 }, 12, {
    meta: {
      intentRouter: {
        type: 'intent-router/post', version: 1, stateVersion: 1, callId: 'call-b', action: 'propose',
        baseRev: state.rev - 1, contentRev: state.contentRev, post: toPost(state),
      },
    },
  })
  assert.equal(badBase.next.items, state.items)
  assert.equal(badBase.next.pendingCalls['call-b'], undefined)
  // Late proposal result computed on an older version does not roll back a newer change.
  const call = apply(state, { type: 'tool/call', seq: 14, data: { callId: 'call-late', name: 'intent_alignment', arguments: JSON.stringify(args) } })
  const newer = appendHuman(state, { action: 'mode', opId: 'op-mode', baseRev: state.rev, value: 'deep' }, 15)
  assert.notEqual(newer.state.rev, state.rev)
  // The older proposal has baseRev before the mode change, so its result is stale.
  const marker = {
    intentRouter: {
      type: 'intent-router/post', version: 1, stateVersion: 1, callId: 'call-late', action: 'propose',
      baseRev: args.baseRev, contentRev: state.contentRev, post: toPost(decide(state, { ...args, opId: 'call-late' }, 'ai').state),
    },
  }
  const lateResult = apply(newer.state, {
    type: 'tool/result', seq: 16, data: {
      message: { role: 'tool', toolCallId: 'call-late', isError: false, content: [] },
      meta: marker,
    },
  })
  assert.equal(lateResult.items, newer.state.items)
  assert.equal(lateResult.rev, newer.state.rev)
  assert.equal(call.pendingCalls['call-late'] !== undefined, true)
})

test('fork cut inherits content but clears parent delivery state and pending calls', () => {
  let parent = apply(init(), humanEvent(1, '只交付方案'))
  const { state: edited, message } = appendHuman(parent, {
    action: 'edit', opId: 'op-g', baseRev: parent.rev, value: { kind: 'goal', text: '只交付方案，不写代码' },
  }, 2)
  const called = apply(edited, {
    type: 'tool/call', seq: 3, data: { callId: 'call-open', name: 'intent_alignment', arguments: JSON.stringify({ action: 'propose', baseRev: edited.rev, items: [{ kind: 'boundary', text: 'x' }] }) },
  })
  const child = apply(called, { type: 'session/end-seed', seq: 4, data: { inherited: true } })
  assert.equal(child.receipt, undefined)
  assert.deepEqual(child.pendingCalls, {})
  assert.deepEqual(child.items, edited.items)
  assert.equal(child.requests ?? child.requestRef.text, edited.requestRef.text)
  assert.equal(child.rev, edited.rev)
  assert.equal(child.contentRev, edited.contentRev)
  assert.equal(child.mode, edited.mode)
  // A non-inherited end-seed and other unknown events do not alter state.
  assert.equal(apply(edited, { type: 'session/end-seed', seq: 4, data: { inherited: false } }), edited)
  assert.equal(apply(edited, { type: 'session/end-seed', seq: 5, data: {} }), edited)
  void message
})

test('view is cached and reused for internal-only changes; wire view validates', () => {
  const state = apply(init(), humanEvent(1, '给我方案'))
  const v1 = view(state)
  validateView(v1)
  const call = apply(state, {
    type: 'tool/call', seq: 2, data: { callId: 'c', name: 'intent_alignment', arguments: JSON.stringify({ action: 'propose', baseRev: state.rev, items: [] }) },
  })
  assert.equal(view(call), v1, 'pending call changes are internal')
  const removed = apply(state, { type: 'turn/end', seq: 3, data: {} })
  assert.equal(view(removed), v1, 'no receipt so turn/end is inert')
})

test('persisted checkpoint round-trips through validation and view', () => {
  let state = apply(init(), humanEvent(1, '只要方案'))
  state = appendHuman(state, {
    action: 'edit', opId: 'op-g', baseRev: state.rev, value: { kind: 'goal', text: '只要方案' },
  }, 2).state
  state = appendHuman(state, {
    action: 'mode', opId: 'op-m', baseRev: state.rev, value: 'low',
  }, 3).state
  const stored = JSON.parse(JSON.stringify(state))
  validate(stored)
  assert.equal(projectionDefinition.stateVersion, 2)
  assert.equal(projectionDefinition.key, 'intentRouter')
  assert.equal(projectionDefinition.stateSchema.parse(stored).mode, 'low')
  const wire = projectionDefinition.wire.viewSchema.parse(view(stored))
  assert.equal(wire.mode, 'low')
  assert.equal(wire.requestRef.text, '只要方案')
  assert.equal('operations' in wire, false)
  assert.equal('pendingCalls' in wire, false)
  assert.equal(postEquals(toPost(stored), toPost(state)), true)
  assert.equal(stableStringify(stored), stableStringify(state))
})

// Direction replay and a fixed v1 compatibility example.

function applyToolForDirection(state, callId, args, seq) {
  const callEvent = {
    type: 'tool/call', seq,
    data: { callId, name: 'intent_alignment', arguments: JSON.stringify(args) },
  }
  const call = apply(state, callEvent)
  const result = decide(call, { ...args, opId: callId }, 'ai')
  assert.equal(result.ok, true, `${args.action}: ${result.reason}`)
  const marker = result.post !== undefined && Object.hasOwn(result.post, 'direction')
  const meta = result.noop === true
    ? undefined
    : {
        intentRouter: {
          type: 'intent-router/post',
          version: marker ? 2 : 1,
          stateVersion: marker ? 2 : 1,
          callId,
          action: args.action,
          baseRev: args.baseRev,
          contentRev: args.contentRev ?? state.contentRev,
          post: result.post,
        },
      }
  const resultEvent = {
    type: 'tool/result', seq: seq + 1,
    data: {
      message: { role: 'tool', toolCallId: callId, isError: false, content: [] },
      ...(meta === undefined ? {} : { meta }),
    },
  }
  return { call, next: apply(call, resultEvent), callEvent, resultEvent }
}

function buildDirectionProjection() {
  let state = apply(init(), humanEvent(1, '把订单页的评价按优先级排序'))
  state = appendHuman(state, {
    action: 'edit', opId: 'op-g', baseRev: state.rev, value: { kind: 'goal', text: '把订单页的评价按优先级排序' },
  }, 2).state
  state = appendHuman(state, {
    action: 'edit', opId: 'op-rank', baseRev: state.rev,
    value: { kind: 'criterion', text: '不能付款的问题排在配色之前' },
  }, 3).state
  state = appendHuman(state, {
    action: 'edit', opId: 'op-privacy', baseRev: state.rev,
    value: { kind: 'criterion', text: '导出页不展示客户手机号' },
  }, 4).state
  const rankId = state.items.find(item => item.text.includes('不能付款')).id
  const privacyId = state.items.find(item => item.text.includes('手机号')).id
  state = applyTool(state, 'call-base-check', {
    action: 'check', baseRev: state.rev, contentRev: state.contentRev,
    checks: [
      { criterionId: rankId, result: 'met', evidence: '演示记录：当前榜单先列不能付款' },
      { criterionId: privacyId, result: 'met', evidence: '演示记录：样本已脱敏' },
    ],
  }, 5).next
  return { state, rankId, privacyId }
}

test('many changes to one topic replay as one reminder, without copying history into posts', t => {
  const { state: original, rankId } = buildDirectionProjection()
  const events = []
  let state = original
  const size = value => Buffer.byteLength(JSON.stringify(value))
  const count = 48
  for (let i = 0; i < count; i++) {
    const args = { action: 'report', baseRev: state.rev, contentRev: state.contentRev, directionRev: i,
      report: { key: 'rank', kind: 'choice', risk: 'consequential', stage: 'planned', subject: '排序方式',
        summary: i % 2 ? '按交易影响排' : '按人数排', impact: i % 2 ? '付款优先' : '搜索优先', affected: [rankId] } }
    const seq = events.length + 7
    const update = applyToolForDirection(state, `write-${i}`, args, seq)
    const expected = view(update.next)
    const repeat = applyToolForDirection(update.next, `repeat-${i}`, { ...args, directionRev: i + 1 }, seq + 2)
    const noise = { type: 'tool/call', seq: seq + 4, data: { name: 'unrelated', callId: `other-${i}`, arguments: 'not part of the direction' } }
    events.push(update.callEvent, update.resultEvent, repeat.callEvent, repeat.resultEvent, noise)
    state = apply(repeat.next, noise)
    assert.equal(view(state), expected)
    assert.equal(expected.direction.topics.length, 1)
    assert.equal(expected.direction.rev, i + 1)
    assert.equal('trail' in toPost(state), false)
    assert.equal('directionHistory' in toPost(state), false)
  }
  const start = performance.now()
  const replay = events.reduce(apply, original)
  const ms = performance.now() - start
  assert.deepEqual(replay, state)
  const summary = view(replay).directionHistory
  assert.equal(summary.length, 1)
  assert.equal(summary[0].count, count - 1)
  assert.equal(summary[0].first.at, 1)
  assert.equal(summary[0].last.at, count - 1)
  validateView(view(replay))
  t.diagnostic(`direction: ${events.length} events, ${ms.toFixed(2)} ms, post ${size(toPost(replay))} bytes, view ${size(view(replay))} bytes`)
})

test('one fixed fictional v1 record still replays exactly and wire view stays clean', () => {
  const oldMessage = {
    id: 'ir-op-goal-old',
    role: 'user',
    content: [{ type: 'text', text: '[dsh-myintent] old fixture; body is context only' }],
    source: {
      kind: 'intent-router', type: 'intent-router/change', version: 1, origin: 'user',
      action: 'edit', opId: 'op-goal-old', baseRev: 1, contentRev: 1,
      changeId: 'chg-8a9386e24180c91a',
      request: {
        action: 'edit', opId: 'op-goal-old', baseRev: 1,
        value: { kind: 'goal', text: '导出方案，不写代码' },
      },
      post: {
        hasRequest: true,
        requestRef: { messageId: 'msg-1', seq: 1, text: '给我导出方案' },
        mode: 'balance', rev: 2, contentRev: 2,
        items: [{ id: 'itm-72758a287feba4f0', kind: 'goal', text: '导出方案，不写代码', source: 'confirmed', locked: true, rev: 1 }],
        proposals: [],
        receipt: { revision: 2, changeId: 'chg-8a9386e24180c91a', messageId: 'ir-op-goal-old', phase: 'queued' },
        checks: [],
      },
    },
  }
  let state = apply(init(), humanEvent(1, '给我导出方案'))
  state = apply(state, {
    type: 'agent/inbox/spliced', seq: 2,
    data: { target: 'next-step', start: 0, inserted: [oldMessage] },
  })
  assert.equal(state.hasRequest, true)
  assert.equal(state.rev, 2)
  assert.equal(state.contentRev, 2)
  assert.equal(state.items.length, 1)
  assert.equal(state.items[0].text, '导出方案，不写代码')
  assert.equal(state.receipt.messageId, 'ir-op-goal-old')
  assert.equal(state.receipt.changeId, 'chg-8a9386e24180c91a')
  assert.equal(Object.hasOwn(state, 'direction'), false)
  assert.equal(Object.hasOwn(state, 'trail'), false)
  validate(state)
  validatePost(toPost(state))
  validateView(view(state))
  assert.equal(postEquals(toPost(state), oldMessage.source.post), true)
  assert.equal(JSON.stringify(view(state)).includes('"trail"'), false)
  assert.equal(JSON.stringify(toPost(state)).includes('"trail"'), false)
})

test('projection cache version advances to 2 and report replay rejects v1 writes once direction is active', () => {
  assert.equal(projectionDefinition.key, 'intentRouter')
  assert.equal(projectionDefinition.stateVersion, 2)
  const first = buildDirectionProjection()
  const base = first.state
  const reportArgs = {
    action: 'report', baseRev: base.rev, contentRev: base.contentRev, directionRev: 0,
    report: {
      key: 'priority', kind: 'choice', stage: 'planned', risk: 'consequential',
      subject: '排序方式', summary: '按反馈条数排序', impact: '配色可能排在不能付款之前',
      alternative: '先处理不能付款的问题', affected: [first.rankId],
    },
  }
  const reportCall = { type: 'tool/call', seq: 7, data: { callId: 'call-report-1', name: 'intent_alignment', arguments: JSON.stringify(reportArgs) } }
  const beforeCall = view(base)
  const pending = apply(base, reportCall)
  assert.equal(view(pending), beforeCall, 'an unconfirmed call alone does not change the view')
  assert.ok(pending.pendingCalls['call-report-1'])
  const reported = applyToolForDirection(base, 'call-report-1', reportArgs, 7)
  const state = reported.next
  assert.equal(state.direction.rev, 1)
  assert.equal(state.pendingCalls['call-report-1'], undefined)
  assert.equal(view(state).checks.find(check => check.criterionId === first.rankId).result, 'unverified')
  assert.equal(view(state).checks.find(check => check.criterionId === first.privacyId).result, 'met')
  validate(state)
  validatePost(toPost(state))
  const wireView = view(state)
  validateView(wireView)
  for (const key of ['operations', 'pendingCalls', 'trail']) {
    assert.equal(key in wireView, false, key)
    assert.equal(key in toPost(state), false, key)
    assert.equal(JSON.stringify(wireView).includes(`"${key}"`), false, key)
    assert.equal(JSON.stringify(toPost(state)).includes(`"${key}"`), false, key)
  }
  assert.equal(JSON.stringify(state).includes('call-base-check'), true, 'internal operation ids stay only in state')
  assert.equal(JSON.stringify(toPost(state)).includes('call-base-check'), false)
  // Replaying the identical event log twice yields the identical state and view.
  const replay = buildDirectionProjection()
  const replayReport = applyToolForDirection(replay.state, 'call-report-1', reportArgs, 7)
  assert.equal(stableStringify(replayReport.next), stableStringify(state))
  assert.deepEqual(view(replayReport.next), wireView)
  assert.equal(postEquals(toPost(replayReport.next), reported.resultEvent.data.meta.intentRouter.post), true)
  // Duplicate report content is a no-op that keeps the cached view reference.
  const duplicateArgs = { ...reportArgs, baseRev: state.rev, contentRev: state.contentRev, directionRev: state.direction.rev }
  const duplicate = applyToolForDirection(state, 'call-report-dup', duplicateArgs, 9)
  assert.equal(duplicate.next.direction.rev, 1)
  assert.equal(view(duplicate.next), view(state))
  // A newer event format may still use an older cache version. Never write past it.
  const forgedArgs = { ...duplicateArgs, report: { ...duplicateArgs.report, summary: '按反馈人数排序', impact: '少数人集中反馈的问题可能被压低' } }
  const forgedCallEvent = { type: 'tool/call', seq: 11, data: { callId: 'call-future', name: 'intent_alignment', arguments: JSON.stringify(forgedArgs) } }
  const forgedCall = apply(state, forgedCallEvent)
  const forgedNext = apply(forgedCall, {
    type: 'tool/result', seq: 12,
    data: {
      message: { role: 'tool', toolCallId: 'call-future', isError: false, content: [] },
      meta: {
        intentRouter: {
          type: 'intent-router/post', version: 3, stateVersion: 2, callId: 'call-future',
          action: 'report', baseRev: state.rev, contentRev: state.contentRev,
          post: decide(forgedCall, { ...forgedArgs, opId: 'call-future' }, 'ai').post,
        },
      },
    },
  })
  assert.equal(forgedNext.direction.rev, 1)
  assert.equal(forgedNext.pendingCalls['call-future'], undefined)
  assert.deepEqual(view(forgedNext), { ...view(state), incompatible: true })
  assert.equal(decide(forgedNext, { action: 'mode', opId: 'no-write', baseRev: state.rev, value: 'deep' }, 'user').ok, false)
  const future = structuredClone(reported.resultEvent)
  future.data.meta.intentRouter.version = 3
  future.data.meta.intentRouter.stateVersion = 3
  future.data.meta.intentRouter.extraFromFutureFormat = true
  const incompatible = apply(pending, future)
  assert.equal(view(incompatible).incompatible, true)
  assert.equal(decide(incompatible, { action: 'mode', opId: 'blocked', baseRev: base.rev, value: 'deep' }, 'user').ok, false)
  // Once direction is active, a v1-formatted human edit is refused.
  const editRequest = { action: 'edit', opId: 'op-v1-after-direction', baseRev: state.rev, value: { kind: 'boundary', text: '不修改原始评价数据' } }
  const editDecision = decide(state, editRequest, 'user')
  assert.equal(editDecision.ok, true, editDecision.reason)
  const v2Message = buildHumanMessage(state, editDecision.state, editRequest, editDecision)
  const futureHuman = structuredClone(v2Message)
  futureHuman.source.version = 3
  delete futureHuman.source.request
  delete futureHuman.source.baseRev
  const protectedState = apply(state, { type: 'agent/inbox/spliced', data: { inserted: [futureHuman, v2Message] } })
  assert.equal(view(protectedState).incompatible, true)
  assert.deepEqual(protectedState.items, state.items)
  assert.equal(v2Message.source.version, 2)
  assert.equal(v2Message.source.post.direction.rev, 1)
  const v1Message = JSON.parse(JSON.stringify(v2Message))
  v1Message.source.version = 1
  const afterV1 = apply(state, {
    type: 'agent/inbox/spliced', seq: 13,
    data: { target: 'next-step', start: 0, inserted: [v1Message] },
  })
  assert.deepEqual(afterV1, state)
  assert.equal(afterV1.direction.rev, 1)
  // Fork keeps direction and history, marks inheritance, and clears parent delivery state.
  const forked = apply(state, { type: 'session/end-seed', seq: 14, data: { inherited: true } })
  assert.equal(forked.direction.rev, state.direction.rev)
  assert.deepEqual(forked.direction.topics.map(topic => topic.key), state.direction.topics.map(topic => topic.key))
  assert.equal(forked.inheritedThrough, state.direction.rev)
  assert.equal(Object.hasOwn(forked, 'receipt'), false)
  assert.deepEqual(forked.pendingCalls, {})
  assert.deepEqual(forked.items, state.items)
  validate(forked)
  validatePost(toPost(forked))
  validateView(view(forked))
})
