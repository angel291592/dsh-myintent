import test from 'node:test'
import assert from 'node:assert/strict'
import { decide } from '../src/contract.js'
import { apply as applyProjection, init as initProjection, projectionDefinition } from '../src/projection.js'
import { buildHumanMessage } from '../src/commands.js'
import {
  MAX_PAIRS,
  WATCH_VERSION,
  classifyInput,
  classifyLiveResult,
  explain,
  pilotDefinition,
  pilotStateSchema,
  pilotViewSchema,
  validateWatch,
  view,
} from '../src/observation.js'

function humanEvent(seq, text, source = { kind: 'user' }) {
  return {
    type: 'user/message',
    seq,
    data: {
      id: `msg-${seq}`,
      role: 'user',
      content: [{ type: 'text', text }],
      source,
    },
  }
}

function callEvent(seq, callId, name, turn, step) {
  return {
    type: 'tool/call',
    seq,
    data: { callId, name, arguments: '{}', turn, step },
  }
}

function resultEvent(seq, callId, turn, step, options = {}) {
  return {
    type: 'tool/result',
    seq,
    data: {
      turn,
      step,
      message: {
        role: 'tool',
        toolCallId: callId,
        source: { kind: 'tool', callId },
        isError: options.isError === true,
        content: [],
      },
      ...(options.error === undefined ? {} : { error: options.error }),
      ...(options.isError === true ? { isError: true } : {}),
      ...(options.messageExtra ?? {}),
    },
  }
}

function apply(state, event) {
  return pilotDefinition.apply(state, event)
}

function toolEvents(core, callId, args, seq) {
  const call = applyProjection(core, {
    type: 'tool/call',
    seq,
    data: { callId, name: 'intent_alignment', arguments: JSON.stringify(args) },
  })
  const result = decide(call, { ...args, opId: callId }, 'ai')
  assert.equal(result.ok, true, result.reason)
  const meta = {
    intentRouter: {
      type: 'intent-router/post',
      version: 1,
      stateVersion: 1,
      callId,
      action: args.action,
      baseRev: args.baseRev,
      contentRev: args.contentRev ?? core.contentRev,
      post: result.post,
    },
  }
  const events = [
    { type: 'tool/call', seq, data: { callId, name: 'intent_alignment', arguments: JSON.stringify(args) } },
    {
      type: 'tool/result',
      seq: seq + 1,
      data: {
        message: { role: 'tool', toolCallId: callId, isError: false, content: [] },
        meta,
      },
    },
  ]
  const nextCore = applyProjection(call, events[1])
  return { events, nextCore }
}

function replayPilot(events) {
  let state = pilotDefinition.init()
  for (const event of events) state = apply(state, event)
  return state
}

function checkedCore() {
  let core = applyProjection(initProjection(), humanEvent(1, '做订单导出方案'))
  const proposed = toolEvents(core, 'c-propose', {
    action: 'propose',
    baseRev: core.rev,
    items: [
      { kind: 'goal', text: '导出订单' },
      { kind: 'criterion', text: '样例核对' },
    ],
  }, 2)
  core = proposed.nextCore
  const criterionId = core.items.find(item => item.kind === 'criterion').id
  const checked = toolEvents(core, 'c-check', {
    action: 'check',
    baseRev: core.rev,
    contentRev: core.contentRev,
    checks: [{ criterionId, result: 'met', evidence: '样例通过' }],
  }, 4)
  return { core: checked.nextCore, criterionId, events: [...proposed.events, ...checked.events] }
}

function baseWatch(overrides = {}) {
  return {
    v: WATCH_VERSION,
    inheritedLeft: 0,
    turn: 0,
    step: 0,
    turnOpen: false,
    stepOpen: false,
    pending: [],
    settled: [],
    overflow: false,
    risk: null,
    review: null,
    unavailable: false,
    ...overrides,
  }
}

test('pilotDefinition declares the opt-in log schema without touching the classic definition', () => {
  assert.equal(pilotDefinition.key, 'intentRouter')
  assert.equal(pilotDefinition.stateVersion, 3)
  assert.equal(pilotDefinition.wire.summary, false)
  const state = pilotDefinition.init(undefined, 0)
  assert.equal(state.watch.v, WATCH_VERSION)
  assert.deepEqual(state.core, initProjection())
  assert.equal(pilotStateSchema.parse(state), state)
  assert.throws(() => pilotStateSchema.parse({ ...state, extra: true }), /Invalid pilot state/)
  assert.throws(() => validateWatch({ ...state.watch, pending: new Array(MAX_PAIRS + 1) }), /Invalid pending|Watch overflow/)
  assert.equal(pilotDefinition.init({ id: 'session-a', version: 2, isSeeded: true }, 0).watch.unavailable, false)
  assert.equal(pilotDefinition.init({ id: 'session-a', version: 2, isSeeded: false }, 1).watch.unavailable, true)
  assert.equal(pilotDefinition.init({ id: 'session-a', version: 2 }, -1).watch.unavailable, true)
})

test('classifyInput only flags clear directive openings and rejects questions, negations and code quotes', () => {
  const message = text => humanEvent(1, text).data
  for (const text of [
    '改为只导出选中行',
    '撤回刚才的方案',
    '暂停一下，先别动目录',
    '不要再发邮件',
    '更正：不包含手机号',
    'Correction: export only the selected rows',
    'Instead, keep the existing columns',
    "Don't touch the archive directory",
    'Switch to the compact layout',
  ]) {
    assert.equal(classifyInput(message(text)), true, text)
  }
  for (const text of [
    '顺便再补充一份说明',
    '如果改成只导出选中行，会怎样？',
    '不要停止当前检查',
    'Do not stop the running check',
    '把 `改为只导出` 这段文案贴到帮助页',
    '```\n改为不写代码\n```',
    '改为只导出\n> 引用内容',
    '改为只导出\n正文\n```\n改为不写代码\n```',
    '会不会需要修改导出？',
    '好吗',
  ]) {
    assert.equal(classifyInput(message(text)), false, text)
  }
  assert.equal(classifyInput({ ...message('改为只导出'), source: { kind: 'agent' } }), false)
  assert.equal(classifyInput({
    ...message('改为只导出'),
    content: [{ type: 'text', text: '改为只导出' }, { type: 'image' }],
  }), false)
  assert.equal(classifyInput({ ...message('改为只导出'), content: [] }), false)
  const hostile = message('改为只导出')
  Object.defineProperty(hostile.content[0], 'text', { get() { throw new Error('hostile text') } })
  assert.throws(() => classifyInput(hostile), /hostile text/u)
})

test('classifyLiveResult keeps only closed outcome categories and never claims completion from launch or cancel requests', () => {
  assert.equal(classifyLiveResult('write', { value: { path: 'a' } }), 'returned')
  assert.equal(classifyLiveResult('edit', { value: {} }), 'returned')
  assert.equal(classifyLiveResult('write', { isError: true }), 'error')
  assert.equal(classifyLiveResult('write', { error: 'failed' }), 'error')
  assert.equal(classifyLiveResult('write', {}), 'unknown')
  assert.equal(classifyLiveResult('write', null), 'unknown')
  assert.equal(classifyLiveResult('apply_patch', {
    value: { phase: 'commit', operations: [{ status: 'completed' }, { status: 'completed' }] },
  }), 'returned')
  assert.equal(classifyLiveResult('apply_patch', {
    value: { phase: 'commit', operations: [{ status: 'completed' }, { status: 'failed' }] },
  }), 'unknown')
  assert.equal(classifyLiveResult('apply_patch', { value: { phase: 'preview', operations: [{ status: 'completed' }] } }), 'unknown')
  assert.equal(classifyLiveResult('apply_patch', { value: { phase: 'commit', cancelled: true, operations: [{ status: 'completed' }] } }), 'unknown')
  assert.equal(classifyLiveResult('apply_patch', { value: { phase: 'commit', operations: [] } }), 'unknown')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'foreground', exitCode: 0 } }), 'returned')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'foreground', exitCode: 2 } }), 'error')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'foreground', exitCode: 0, timedOut: true } }), 'error')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'foreground', exitCode: 0, sandbox: { denied: true } } }), 'error')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'background', jobId: 'j1' } }), 'unknown')
  assert.equal(classifyLiveResult('pwsh', { value: { kind: 'foreground', exitCode: null } }), 'unknown')
  assert.equal(classifyLiveResult('job_output', { value: { job: { status: 'completed' } } }), 'returned')
  assert.equal(classifyLiveResult('job_output', { value: { job: { status: 'failed' } } }), 'error')
  assert.equal(classifyLiveResult('job_output', { value: { job: { status: 'killed' } } }), 'unknown')
  assert.equal(classifyLiveResult('job_output', { value: { job: { status: 'running' } } }), 'unknown')
  assert.equal(classifyLiveResult('job_kill', { value: { outcome: 'cancellation-requested' } }), 'unknown')
  assert.equal(classifyLiveResult('job_kill', { value: { outcome: 'already-finished', job: { status: 'completed' } } }), 'returned')
  assert.equal(classifyLiveResult('job_kill', { value: { outcome: 'already-finished', job: { status: 'killed' } } }), 'unknown')
})

test('observe pairs calls with structured results, keeps mixed outcomes and clears transient risk at turn boundaries', () => {
  let state = apply(pilotDefinition.init(), { type: 'step/start', seq: 1, data: { turn: 1, step: 1 } })
  assert.equal(state.watch.turn, 1)
  assert.equal(state.watch.step, 1)
  assert.equal(state.watch.stepOpen, true)
  state = apply(state, callEvent(2, 'c1', 'write', 1, 1))
  assert.equal(state.watch.pending.length, 1)
  assert.equal(state.watch.pending[0].category, 'file')
  state = apply(state, resultEvent(3, 'c1', 1, 1))
  assert.equal(state.watch.pending.length, 0)
  assert.equal(state.watch.settled.length, 1)
  assert.equal(state.watch.settled[0].issue, 'returned')
  assert.equal(state.watch.risk, null)

  state = apply(state, callEvent(4, 'c2', 'pwsh', 1, 1))
  state = apply(state, resultEvent(5, 'c2', 1, 1, { isError: true }))
  assert.equal(state.watch.risk.kind, 'error')
  assert.equal(state.watch.risk.count, 1)
  assert.equal(state.watch.settled.at(-1).issue, 'error')

  state = apply(state, callEvent(6, 'c3', 'apply_patch', 1, 1))
  state = apply(state, {
    type: 'tool/result',
    seq: 7,
    data: {
      turn: 1,
      step: 1,
      message: {
        role: 'tool',
        toolCallId: 'c3',
        source: { kind: 'other', callId: 'c3' },
        content: [],
      },
    },
  })
  assert.equal(state.watch.pending.length, 0)
  assert.equal(state.watch.risk.kind, 'error', 'an unknown pairing cannot downgrade an earlier observed error')
  assert.equal(state.watch.risk.count, 2)
  assert.equal(state.watch.settled.some(entry => entry.callId === 'c3'), false)

  const duplicate = apply(state, callEvent(8, 'c1', 'edit', 1, 1))
  assert.equal(duplicate.watch.pending.length, 0)
  assert.equal(duplicate.watch.risk.count, 3)
  assert.equal(duplicate.watch.settled.some(entry => entry.callId === 'c1'), true)

  const withPending = apply(duplicate, callEvent(9, 'c4', 'edit', 1, 1))
  const endedStep = apply(withPending, { type: 'step/end', seq: 10, data: { turn: 1, step: 1 } })
  assert.equal(endedStep.watch.pending.length, 0)
  assert.equal(endedStep.watch.stepOpen, false)
  assert.equal(endedStep.watch.risk.count, 4)
  let settledWatch = apply(pilotDefinition.init(), { type: 'step/start', seq: 1, data: { turn: 1, step: 1 } })
  settledWatch = apply(settledWatch, callEvent(2, 'c-settled', 'write', 1, 1))
  settledWatch = apply(settledWatch, resultEvent(3, 'c-settled', 1, 1))
  const staleReceipt = apply(settledWatch, resultEvent(4, 'c-settled', 2, 2))
  assert.equal(staleReceipt.watch.risk.kind, 'unknown')
  const nextTurn = apply(endedStep, { type: 'turn/start', seq: 11, data: { turn: 2 } })
  assert.equal(nextTurn.watch.turn, 2)
  assert.equal(nextTurn.watch.risk, null)
  assert.equal(nextTurn.watch.settled.length, 0)
})

test('watch bounds outstanding pairs and marks overflow instead of growing without limit', () => {
  let state = apply(pilotDefinition.init(), { type: 'step/start', seq: 1, data: { turn: 2, step: 1 } })
  for (let index = 0; index < MAX_PAIRS; index += 1) {
    state = apply(state, callEvent(index + 2, `call-${index}`, 'write', 2, 1))
  }
  assert.equal(state.watch.pending.length, MAX_PAIRS)
  assert.equal(state.watch.overflow, false)
  assert.equal(validateWatch(state.watch), state.watch)
  state = apply(state, callEvent(MAX_PAIRS + 2, 'call-overflow', 'write', 2, 1))
  assert.equal(state.watch.pending.length, MAX_PAIRS)
  assert.equal(state.watch.overflow, true)
  assert.equal(state.watch.risk.kind, 'unknown')
  assert.equal(validateWatch(state.watch), state.watch)
  const cleared = apply(state, { type: 'turn/start', seq: MAX_PAIRS + 3, data: { turn: 3 } })
  assert.equal(cleared.watch.pending.length, 0)
  assert.equal(cleared.watch.overflow, false)
  assert.equal(cleared.watch.risk.kind, 'unknown', 'pending work cut off by turn start is reported as unknown')
})

test('inherited prefixes and seeds are consumed by count; accepted restart clears observed state', () => {
  let inherited = pilotDefinition.init({ id: 'session-a', version: 1, isSeeded: true }, 2)
  inherited = apply(inherited, { type: 'step/start', seq: 1, data: { turn: 4, step: 2 } })
  assert.equal(inherited.watch.inheritedLeft, 1)
  assert.equal(inherited.watch.turn, 0)
  inherited = apply(inherited, callEvent(2, 'old-call', 'write', 4, 2))
  assert.equal(inherited.watch.inheritedLeft, 0)
  assert.equal(inherited.watch.pending.length, 0)
  inherited = apply(inherited, { type: 'step/start', seq: 3, data: { turn: 1, step: 1 } })
  assert.equal(inherited.watch.turn, 1)

  let seeded = apply(
    pilotDefinition.init({ id: 'session-b', version: 1, isSeeded: true }, 5),
    callEvent(1, 'inherited-call', 'write', 1, 1),
  )
  assert.equal(seeded.watch.inheritedLeft, 4)
  seeded = apply(seeded, { type: 'session/end-seed', seq: 2, data: { inherited: true } })
  assert.equal(seeded.watch.inheritedLeft, 0)
  assert.equal(seeded.watch.pending.length, 0)

  const fixture = checkedCore()
  let state = pilotDefinition.init()
  state = apply(state, humanEvent(1, '做订单导出方案'))
  state = apply(state, { type: 'step/start', seq: 2, data: { turn: 1, step: 1 } })
  for (const event of fixture.events) state = apply(state, event)
  assert.deepEqual(state.core, fixture.core)
  state = apply(state, callEvent(20, 'pending-write', 'write', 1, 1))
  state = apply(state, humanEvent(21, '改为只导出选中行'))
  assert.ok(state.watch.review.criteria.includes(fixture.criterionId))
  assert.equal(state.watch.pending.length, 1)

  const request = { action: 'restart', opId: 'op-restart', baseRev: state.core.rev, value: '只做新的导出任务' }
  const result = decide(state.core, request, 'user')
  assert.equal(result.ok, true, result.reason)
  const message = buildHumanMessage(state.core, result.state, request, result)
  state = apply(state, {
    type: 'agent/inbox/spliced',
    seq: 22,
    data: { target: 'next-step', start: 0, inserted: [message] },
  })
  assert.deepEqual(state.core, result.state)
  assert.equal(state.watch.pending.length, 0)
  assert.equal(state.watch.review, null)
  assert.equal(state.watch.turnOpen, false)
  assert.equal(state.watch.stepOpen, false)
})

test('review marks previously met claims as stale without mutating core; unavailable or invalid watch degrades conservatively', () => {
  const { core, criterionId } = checkedCore()
  assert.equal(core.checks[0].result, 'met')
  const watch = baseWatch({
    review: { seq: 7, criteria: [criterionId] },
    risk: { seq: 8, kind: 'error', turn: 1, count: 1 },
  })
  const explained = explain(core, watch)
  assert.equal(explained.advice.needsReview, true)
  assert.equal(explained.advice.attemptIssue, 'error')
  assert.deepEqual(explained.advice.priorClaims, [{ criterionId, result: 'met', evidence: '样例通过' }])
  assert.deepEqual(explained.checks, [{ criterionId, revision: core.contentRev, result: 'unverified' }])
  assert.equal(core.checks[0].result, 'met')
  assert.equal(core.checks[0].evidence, '样例通过')

  const unaffected = explain(core, baseWatch({ risk: { seq: 8, kind: 'error', turn: 1, count: 1 } }))
  assert.equal(unaffected.checks[0].result, 'met')
  assert.equal(unaffected.advice.needsReview, false)
  assert.equal(unaffected.advice.attemptIssue, 'error')

  const gone = explain(core, baseWatch({ review: { seq: 9, criteria: ['missing-id'] } }))
  assert.equal(gone.advice.needsReview, false)
  assert.deepEqual(gone.advice.priorClaims, [])
  assert.equal(gone.checks[0].result, 'met')

  const unavailable = explain(core, baseWatch({ unavailable: true }))
  assert.equal(unavailable.advice.unavailable, true)
  assert.equal(unavailable.advice.attemptIssue, 'unknown')
  assert.equal(unavailable.advice.needsReview, false)
  assert.deepEqual(unavailable.advice.priorClaims, [])
  assert.deepEqual(unavailable.checks, [{ criterionId, revision: core.contentRev, result: 'unverified' }])

  const invalid = explain(core, { ...baseWatch(), extra: true })
  assert.equal(invalid.advice.unavailable, true)
  assert.equal(invalid.advice.attemptIssue, 'unknown')
  const incompatible = explain({ ...core, incompatible: true }, baseWatch())
  assert.equal(incompatible.advice.unavailable, true)
  assert.equal(incompatible.advice.attemptIssue, 'unknown')

  const viewState = { core, watch: baseWatch({ review: { seq: 7, criteria: [criterionId] } }) }
  const goodView = view(viewState)
  assert.equal(goodView.advice.needsReview, true)
  const inconsistent = { ...goodView, advice: { ...goodView.advice, needsReview: false } }
  assert.throws(() => pilotViewSchema.parse(inconsistent), /Invalid advice consistency/u)
})

test('review is cleared by a new check result or a content revision, while attempt risk survives until turn boundary', () => {
  const fixture = checkedCore()
  let state = pilotDefinition.init()
  state = apply(state, humanEvent(1, '做订单导出方案'))
  state = apply(state, { type: 'step/start', seq: 2, data: { turn: 1, step: 1 } })
  for (const event of fixture.events) state = apply(state, event)
  state = apply(state, callEvent(20, 'c-fail', 'pwsh', 1, 1))
  state = apply(state, resultEvent(21, 'c-fail', 1, 1, { isError: true }))
  state = apply(state, humanEvent(22, '改为只导出选中行'))
  assert.equal(state.core.contentRev, fixture.core.contentRev)
  assert.deepEqual(state.watch.review.criteria, [fixture.criterionId])
  assert.equal(state.watch.risk.kind, 'error')

  const checkEvents = toolEvents(state.core, 'c-check-new', {
    action: 'check',
    baseRev: state.core.rev,
    contentRev: state.core.contentRev,
    checks: [{ criterionId: fixture.criterionId, result: 'met', evidence: '重新核对通过' }],
  }, 23)
  for (const event of checkEvents.events) state = apply(state, event)
  assert.equal(state.watch.review, null)
  assert.equal(state.watch.risk.kind, 'error')
  assert.equal(view(state).checks.find(check => check.criterionId === fixture.criterionId).result, 'met')

  state = apply(state, humanEvent(30, '改为只导出选中行'))
  assert.ok(state.watch.review !== null)
  const editRequest = { action: 'edit', opId: 'op-edit', baseRev: state.core.rev, itemId: fixture.criterionId, value: '只导出选中行并核对样例' }
  const edited = decide(state.core, editRequest, 'user')
  assert.equal(edited.ok, true, edited.reason)
  const message = buildHumanMessage(state.core, edited.state, editRequest, edited)
  state = apply(state, {
    type: 'agent/inbox/spliced',
    seq: 31,
    data: { target: 'next-step', start: 0, inserted: [message] },
  })
  assert.equal(state.watch.review, null)
  assert.equal(state.watch.risk.kind, 'error')
  assert.equal(view(state).advice.attemptIssue, 'error')
})

test('pilot replay matches classic core state, caches views safely, and keeps branches independent', () => {
  const events = [
    humanEvent(1, '做订单导出方案'),
    { type: 'step/start', seq: 2, data: { turn: 1, step: 1 } },
    callEvent(3, 'c1', 'write', 1, 1),
    resultEvent(4, 'c1', 1, 1, { isError: true }),
    { type: 'step/end', seq: 5, data: { turn: 1, step: 1 } },
    { type: 'turn/start', seq: 6, data: { turn: 2 } },
    { type: 'step/start', seq: 7, data: { turn: 2, step: 1 } },
  ]
  const pilot = replayPilot(events)
  let classic = initProjection()
  for (const event of events) classic = applyProjection(classic, event)
  assert.deepEqual(pilot.core, classic)
  assert.equal(pilotDefinition.wire.viewSchema.parse(view(pilot)), view(pilot))
  assert.equal(view(pilot), view(pilot), 'view cache is stable for the same immutable state')
  assert.equal(view(pilot).advice.attemptIssue, 'none', 'the previous turn risk was cleared')

  const stableBase = apply(pilotDefinition.init(), { type: 'step/start', seq: 1, data: { turn: 1, step: 1 } })
  const beforeInternal = view(stableBase)
  const internal = apply(stableBase, {
    type: 'tool/call',
    seq: 2,
    data: { callId: 'internal-propose', name: 'intent_alignment', arguments: '{"action":"propose"}' },
  })
  assert.notEqual(internal.core, stableBase.core)
  assert.equal(view(internal), beforeInternal, 'internal-only core changes reuse the previous view reference')

  const base = apply(pilotDefinition.init(), { type: 'step/start', seq: 1, data: { turn: 1, step: 1 } })
  const branchA = apply(base, callEvent(2, 'a', 'write', 1, 1))
  const branchB = apply(base, callEvent(2, 'b', 'edit', 1, 1))
  assert.equal(base.watch.pending.length, 0)
  assert.deepEqual(branchA.watch.pending.map(entry => entry.callId), ['a'])
  assert.deepEqual(branchB.watch.pending.map(entry => entry.callId), ['b'])
  const settledA = apply(branchA, resultEvent(3, 'a', 1, 1, { isError: true }))
  assert.equal(settledA.watch.risk.kind, 'error')
  assert.equal(branchB.watch.risk, null)
  assert.equal(branchA.watch.risk, null)

  const forbidden = { ...view(pilot), extra: true }
  assert.throws(() => pilotViewSchema.parse(forbidden), /Invalid view|unknown field/)
  assert.equal(projectionDefinition.stateVersion, 2)
  assert.equal(projectionDefinition.wire.summary, false)
})
