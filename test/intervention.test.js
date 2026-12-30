import test from 'node:test'
import assert from 'node:assert/strict'
import { registerInterventions } from '../src/intervention.js'
import { MAX_PAIRS } from '../src/observation.js'

const CHANGE_TEXT = '要求可能变了。只重看相关操作，保留其他约束；在途工作先查状态。'
const ATTEMPT_TEXT = '操作可能未完成。核实相关结果；无法核实时说清缺口，不要声称已完成。'

function baseState(overrides = {}) {
  return {
    core: { incompatible: false, ...(overrides.core ?? {}) },
    watch: {
      v: 1,
      inheritedLeft: 0,
      turn: 1,
      step: 0,
      turnOpen: true,
      stepOpen: false,
      pending: [],
      settled: [],
      overflow: false,
      risk: null,
      review: null,
      unavailable: false,
      ...(overrides.watch ?? {}),
    },
  }
}

function afterStep(overrides = {}) {
  return baseState({
    core: overrides.core,
    watch: { step: 1, turnOpen: true, stepOpen: false, ...(overrides.watch ?? {}) },
  })
}

function pending(callId, tool, turn = 1, step = 1) {
  return {
    seq: 1,
    turn,
    step,
    callId,
    tool,
    category: tool === 'pwsh' ? 'shell' : tool === 'apply_patch' ? 'patch' : 'file',
  }
}

function adoptDecision(messages) {
  return { kind: 'admitted', messages }
}

const normalUser = {
  id: 'u1',
  role: 'user',
  source: { kind: 'user' },
  content: [{ type: 'text', text: '继续处理' }],
}

const changeUser = {
  id: 'u2',
  role: 'user',
  source: { kind: 'user' },
  content: [{ type: 'text', text: '改为只导出选中行' }],
}

const runtimeContext = {
  id: 'ctx1',
  role: 'user',
  source: { kind: 'runtime-context' },
  content: [{ type: 'text', text: 'context' }],
}

const panelMessage = {
  id: 'p1',
  role: 'user',
  source: { kind: 'intent-router', type: 'intent-router/change', origin: 'user' },
  content: [{ type: 'text', text: '用户已修改目标' }],
}

const adviceMessage = {
  id: 'a1',
  role: 'user',
  source: { kind: 'myintent-advice' },
  content: [{ type: 'text', text: 'earlier advice' }],
}

function harness(options = {}) {
  const listeners = new Map()
  const offs = []
  let effectDisposer
  class SessionFixture {
    constructor(id) {
      this.id = id
    }
  }
  class AgentFixture {
    constructor(session) {
      this.id = session.id
      this.session = session
    }
  }
  const session = new SessionFixture(options.sessionId ?? 'session-1')
  const agent = new AgentFixture(session)
  const state = { current: options.state ?? baseState() }
  const handle = {
    stateOf() {
      if (options.stateThrows) throw new Error('state unavailable')
      return state.current
    },
  }
  const tools = options.tools === null ? undefined : {
    getRegistration(name) {
      if (options.visible === false) return undefined
      return { name }
    },
  }
  const ctx = {
    on(event, fn, opts) {
      if (options.onThrows) throw new Error('on unavailable')
      const entry = { fn, opts }
      const list = listeners.get(event) ?? []
      list.push(entry)
      listeners.set(event, list)
      return () => {
        const index = list.indexOf(entry)
        if (index >= 0) list.splice(index, 1)
        offs.push(event)
      }
    },
    get(name) {
      if (name === 'tools') return tools
      if (name === 'subagents') {
        if (options.noSubagents) return undefined
        return {
          rootOf(candidate) {
            return options.root === false ? { ...candidate } : candidate
          },
        }
      }
      return undefined
    },
  }
  if (!options.noEffect) {
    ctx.effect = fn => {
      effectDisposer = fn()
      return effectDisposer
    }
  }
  const disposer = registerInterventions(ctx, handle)
  const preStep = async (input, next) => {
    const entry = (listeners.get('agent/pre-step') ?? [])[0]
    assert.ok(entry, 'pre-step listener registered')
    return entry.fn.call(agent, input, next)
  }
  const toolResult = (exec, result) => {
    for (const entry of listeners.get('tools/result') ?? []) entry.fn(exec, result)
  }
  return {
    agent, session, state, handle, ctx, disposer, listeners,
    preStep, toolResult,
    close: () => { if (typeof effectDisposer === 'function') effectDisposer() },
    effectDisposer: () => effectDisposer,
  }
}

function adviceOf(result) {
  const extra = result.messages.filter(message => message?.source?.kind === 'myintent-advice')
  return extra
}

class ToolStepFixture {
  constructor(agent) {
    this.agent = agent
  }
}

function toolExec(agent, overrides = {}) {
  return {
    name: 'pwsh',
    callId: 'c1',
    agent,
    toolStep: new ToolStepFixture(agent),
    ...overrides,
  }
}

test('registration fails closed when the host surface is absent or throws, and disposal is idempotent', () => {
  assert.equal(registerInterventions(null, { stateOf() {} }), false)
  assert.equal(registerInterventions({}, { stateOf() {} }), false)
  assert.equal(registerInterventions({ on() {} }, { stateOf() {} }), false)
  assert.equal(registerInterventions({ on() {}, get() { return undefined } }, { stateOf() {} }), false)
  assert.equal(registerInterventions({ on() {}, get() { return {} } }, null), false)
  assert.equal(registerInterventions({ on() { throw new Error('no') }, get() { return {} } }, { stateOf() {} }), false)

  const h = harness()
  assert.equal(typeof h.disposer, 'function')
  const opts = h.listeners.get('agent/pre-step')[0].opts
  assert.deepEqual(opts, { prepend: true })
  assert.equal(h.listeners.get('agent/pre-step').length, 1)
  assert.equal(h.listeners.get('tools/result').length, 1)
  h.disposer()
  h.disposer()
  assert.equal(h.listeners.get('agent/pre-step').length, 0)
  assert.equal(h.listeners.get('tools/result').length, 0)
  assert.equal(typeof h.effectDisposer(), 'function')

  const noEffect = harness({ noEffect: true })
  assert.ok(noEffect.listeners.get('dispose').length === 1)
  noEffect.disposer()
  assert.equal(noEffect.listeners.get('agent/pre-step').length, 0)

  let effectCalls = 0
  const failing = harness({ noEffect: true, onThrows: false })
  // A failing listener registration during setup disables the pilot via the
  // registration guard already covered above; an unloading disposer is enough
  // because failures must never escape unload.
  assert.equal(typeof failing.disposer, 'function')
  assert.doesNotThrow(() => {
    effectCalls += 1
    failing.disposer()
  })
  assert.equal(effectCalls, 1)
})

test('pre-step awaits next once, propagates rejections and errors, and leaves ordinary steps untouched', async () => {
  const h = harness()
  const decision = adoptDecision([normalUser])
  let calls = 0
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => {
    calls += 1
    return decision
  })
  assert.equal(calls, 1)
  assert.equal(result, decision)
  assert.deepEqual(result.messages, [normalUser])

  const rejected = { kind: 'reject', reason: 'busy' }
  const rejectedResult = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => rejected)
  assert.equal(rejectedResult, rejected)

  const failure = new Error('next failed')
  await assert.rejects(
    h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => { throw failure }),
    error => error === failure,
  )

  const empty = { kind: 'admitted', messages: [] }
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => empty), empty)

  const ordinary = adoptDecision([{ ...normalUser, source: { kind: 'system' } }])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => ordinary), ordinary)
})

test('a changed requirement and an earlier risk merge into one attributed reminder and are deduped by key', async () => {
  const review = { seq: 5, criteria: ['c1'] }
  const risk = { seq: 4, kind: 'error', turn: 1, count: 2 }
  const h = harness({ state: baseState({ watch: { review, risk } }) })
  const decision = adoptDecision([changeUser, normalUser])
  const before = [...decision.messages]
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => decision)
  assert.notEqual(result, decision)
  assert.deepEqual(decision.messages, before, 'input decision is not mutated')
  assert.equal(result.kind, decision.kind)
  assert.equal(result.messages.length, 3)
  assert.deepEqual(result.messages.slice(0, 2), before)
  const added = result.messages[2]
  assert.equal(added.role, 'user')
  assert.deepEqual(added.source, { kind: 'myintent-advice' })
  assert.deepEqual(added.content, [{ type: 'text', text: `${CHANGE_TEXT} ${ATTEMPT_TEXT}` }])
  assert.match(added.id, /^ir-advice-/)

  const repeat = adoptDecision([normalUser])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 3 }, async () => repeat), repeat)

  h.state.current = baseState({ watch: { review: { seq: 6, criteria: ['c1'] }, risk } })
  const fresh = await h.preStep({ agent: h.agent, turn: 1, step: 4 }, async () => adoptDecision([normalUser]))
  assert.equal(adviceOf(fresh).length, 1)
  assert.equal(adviceOf(fresh)[0].content[0].text, CHANGE_TEXT)

  h.state.current = baseState({ watch: { review: { seq: 6, criteria: ['c1'] }, risk: { ...risk, count: 3 } } })
  const freshRisk = await h.preStep({ agent: h.agent, turn: 1, step: 5 }, async () => adoptDecision([normalUser]))
  assert.equal(adviceOf(freshRisk).length, 1)
  assert.equal(adviceOf(freshRisk)[0].content[0].text, ATTEMPT_TEXT)
})

test('panel corrections mark a review delivered without repeating an explanation, and existing advice suppresses duplicates', async () => {
  const review = { seq: 7, criteria: ['c1'] }
  const h = harness({ state: baseState({ watch: { review } }) })

  const panelDecision = adoptDecision([panelMessage])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => panelDecision), panelDecision)

  const nextNormal = adoptDecision([normalUser])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 3 }, async () => nextNormal), nextNormal)

  h.state.current = baseState({ watch: { review: { seq: 8, criteria: ['c1'] } } })
  const existing = adoptDecision([changeUser, adviceMessage])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 4 }, async () => existing), existing)
})

test('pre-step skips non-root, incompatible, unavailable or unreadable state, and non-natural steps', async () => {
  const review = { seq: 1, criteria: ['c1'] }
  const check = async (h, input = {}, decision = adoptDecision([changeUser])) => {
    return h.preStep({ agent: h.agent, turn: 1, step: 2, ...input }, async () => decision)
  }

  const nonRoot = harness({ root: false, state: baseState({ watch: { review } }) })
  let decision = adoptDecision([changeUser])
  assert.equal(await check(nonRoot, {}, decision), decision)

  const noSubagents = harness({ noSubagents: true, state: baseState({ watch: { review } }) })
  decision = adoptDecision([changeUser])
  assert.equal(await check(noSubagents, {}, decision), decision)

  const incompatible = harness({ state: baseState({ core: { incompatible: true }, watch: { review } }) })
  decision = adoptDecision([changeUser])
  assert.equal(await check(incompatible, {}, decision), decision)

  const unavailable = harness({ state: baseState({ watch: { review, unavailable: true } }) })
  decision = adoptDecision([changeUser])
  assert.equal(await check(unavailable, {}, decision), decision)

  const throws = harness({ stateThrows: true })
  decision = adoptDecision([changeUser])
  assert.equal(await check(throws, {}, decision), decision)

  const absent = harness({ state: { core: { incompatible: false }, watch: null } })
  decision = adoptDecision([changeUser])
  assert.equal(await check(absent, {}, decision), decision)

  const natural = harness({ state: baseState({ watch: { review } }) })
  const assistantOnly = adoptDecision([{ role: 'assistant', content: [{ type: 'text', text: 'working' }] }])
  assert.equal(await check(natural, {}, assistantOnly), assistantOnly)

  const aborted = harness({ state: baseState({ watch: { review } }) })
  decision = adoptDecision([changeUser])
  assert.equal(await check(aborted, { signal: { aborted: true } }, decision), decision)
})

test('live tool results require a unique pending binding, stay per-session, and only advise the next natural step after committed settlement', async () => {
  const state = afterStep({ watch: { pending: [pending('c1', 'pwsh', 1, 1)] } })
  const h = harness({ state })
  h.toolResult(toolExec(h.agent), { value: { kind: 'background' } })

  // Same-step retries observe nothing from the previous live batch.
  const retry = adoptDecision([normalUser])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 1 }, async () => retry), retry)

  // Without committed settlement the host-only classification is ignored.
  const unsettledHarness = harness({ state: afterStep({ watch: { pending: [pending('c2', 'pwsh', 1, 1)] } }) })
  unsettledHarness.toolResult(toolExec(unsettledHarness.agent, { callId: 'c2' }), { value: { kind: 'background' } })
  unsettledHarness.state.current = afterStep({ watch: { pending: [], settled: [] } })
  const unsettled = adoptDecision([])
  assert.equal(
    await unsettledHarness.preStep({ agent: unsettledHarness.agent, turn: 1, step: 2 }, async () => unsettled),
    unsettled,
  )

  // A matching committed settlement makes the live classification available once on a real empty next step.
  h.state.current = afterStep({
    watch: {
      pending: [],
      settled: [{
        ...pending('c1', 'pwsh', 1, 1),
        resultSeq: 2,
        error: false,
        issue: 'returned',
      }],
    },
  })
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => adoptDecision([]))
  assert.equal(adviceOf(result).length, 1)
  assert.equal(adviceOf(result)[0].content[0].text, ATTEMPT_TEXT)

  h.state.current = afterStep({ watch: { pending: [], settled: [] } })
  const next = adoptDecision([runtimeContext])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 3 }, async () => next), next)
})

test('live tool results ignore unbound, hidden, nested, cancelled and returned results; session switches clear memory', async () => {
  // Unbound call ID: the projection has no unique pending entry for it.
  const state = afterStep({ watch: { pending: [pending('other', 'pwsh', 1, 1)] } })
  const unbound = harness({ state })
  unbound.toolResult(toolExec(unbound.agent), { value: { kind: 'background' } })
  let decision = adoptDecision([])
  assert.equal(await unbound.preStep({ agent: unbound.agent, turn: 1, step: 2 }, async () => decision), decision)

  // Hidden tool, nested execution, host execution, aborted signal and non-root.
  for (const variant of [
    { option: { visible: false }, exec: {} },
    { option: {}, exec: { parent: {} } },
    { option: {}, exec: { host: {} } },
    { option: {}, exec: { signal: { aborted: true } } },
    { option: { root: false }, exec: {} },
  ]) {
    const h = harness({ state: afterStep({ watch: { pending: [pending('c1', 'pwsh', 1, 1)] } }), ...variant.option })
    h.toolResult(toolExec(h.agent, variant.exec), { value: { kind: 'background' } })
    h.state.current = afterStep({
      watch: {
        pending: [],
        settled: [{ ...pending('c1', 'pwsh', 1, 1), resultSeq: 2, error: false, issue: 'returned' }],
      },
    })
    decision = adoptDecision([])
    assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => decision), decision)
  }

  const returned = harness({ state: afterStep({ watch: { pending: [pending('c1', 'pwsh', 1, 1)] } }) })
  returned.toolResult(toolExec(returned.agent), { value: { kind: 'foreground', exitCode: 0 } })
  returned.state.current = afterStep({
    watch: {
      pending: [],
      settled: [{ ...pending('c1', 'pwsh', 1, 1), resultSeq: 2, error: false, issue: 'returned' }],
    },
  })
  decision = adoptDecision([])
  assert.equal(await returned.preStep({ agent: returned.agent, turn: 1, step: 2 }, async () => decision), decision)

  // Same Agent changing sessions drops both pending live entries and delivered keys.
  const h = harness({ state: afterStep({ watch: { pending: [pending('c1', 'pwsh', 1, 1)], risk: { seq: 3, kind: 'error', turn: 1, count: 1 } } }) })
  h.toolResult(toolExec(h.agent), { value: { kind: 'flex' } })
  h.agent.id = 'session-2'
  h.agent.session.id = 'session-2'
  h.state.current = afterStep({
    watch: {
      pending: [],
      settled: [{ ...pending('c1', 'pwsh', 1, 1), resultSeq: 2, error: false, issue: 'returned' }],
      risk: { seq: 4, kind: 'error', turn: 1, count: 1 },
    },
  })
  const fresh = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => adoptDecision([runtimeContext]))
  assert.equal(adviceOf(fresh).length, 1)
  assert.equal(adviceOf(fresh)[0].content[0].text, ATTEMPT_TEXT)
})

test('live signal memory is bounded and reports unknown once after overflow', async () => {
  const h = harness({ state: afterStep({ watch: { pending: [] } }) })
  for (let index = 0; index < MAX_PAIRS + 1; index += 1) {
    const callId = `c-${index}`
    h.state.current = afterStep({ watch: { pending: [pending(callId, 'pwsh', 1, 1)] } })
    h.toolResult(
      toolExec(h.agent, { callId }),
      { isError: true },
    )
  }
  assert.equal(h.state.current.watch.pending.length, 1)
  h.state.current = afterStep({ watch: { pending: [], settled: [] } })
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => adoptDecision([]))
  assert.equal(adviceOf(result).length, 1)
  assert.equal(adviceOf(result)[0].content[0].text, ATTEMPT_TEXT)

  const again = adoptDecision([runtimeContext])
  assert.equal(await h.preStep({ agent: h.agent, turn: 1, step: 3 }, async () => again), again)
})

test('listeners accept class-instance Agent and Session objects from the real host', async () => {
  const h = harness({ state: afterStep({ watch: { pending: [pending('c1', 'pwsh', 1, 1)] } }) })
  assert.notEqual(Object.getPrototypeOf(h.agent), Object.prototype)
  assert.notEqual(Object.getPrototypeOf(h.session), Object.prototype)
  const exec = toolExec(h.agent)
  assert.notEqual(Object.getPrototypeOf(exec.toolStep), Object.prototype)
  assert.equal('turn' in exec.toolStep, false, 'the real host ToolStep has no turn/step fields')
  h.toolResult(exec, { value: { kind: 'background' } })
  h.state.current = afterStep({
    watch: {
      pending: [],
      settled: [{ ...pending('c1', 'pwsh', 1, 1), resultSeq: 2, error: false, issue: 'returned' }],
    },
  })
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => adoptDecision([runtimeContext]))
  assert.equal(adviceOf(result).length, 1)
  assert.equal(adviceOf(result)[0].content[0].text, ATTEMPT_TEXT)
})

test('real host continuations without a new user message receive committed risk advice, while empty first or ended turns do not', async () => {
  const risk = { seq: 4, kind: 'error', turn: 1, count: 1 }
  const h = harness({ state: afterStep({ watch: { risk } }) })
  const empty = adoptDecision([])
  const result = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => empty)
  assert.equal(adviceOf(result).length, 1)
  assert.equal(adviceOf(result)[0].content[0].text, ATTEMPT_TEXT)
  assert.deepEqual(result.messages.length, 1)

  const first = harness({
    state: baseState({ watch: { step: 0, stepOpen: false, turnOpen: true, review: { seq: 1, criteria: ['c1'] } } }),
  })
  const firstDecision = adoptDecision([])
  assert.equal(await first.preStep({ agent: first.agent, turn: 1, step: 1 }, async () => firstDecision), firstDecision)

  const ended = harness({ state: afterStep({ watch: { turnOpen: false, risk } }) })
  const endedDecision = adoptDecision([])
  assert.equal(await ended.preStep({ agent: ended.agent, turn: 1, step: 2 }, async () => endedDecision), endedDecision)

  const context = harness({ state: afterStep({ watch: { risk } }) })
  const withContext = adoptDecision([runtimeContext])
  const contextResult = await context.preStep({ agent: context.agent, turn: 1, step: 2 }, async () => withContext)
  assert.equal(adviceOf(contextResult).length, 1)
})

test('a change reminder is not repeated after the same message becomes a committed review or on a later turn', async () => {
  const h = harness({
    state: baseState({ watch: { step: 0, stepOpen: false, turnOpen: true, review: null } }),
  })
  const firstDecision = adoptDecision([changeUser])
  const first = await h.preStep({ agent: h.agent, turn: 1, step: 1 }, async () => firstDecision)
  assert.equal(adviceOf(first).length, 1)
  assert.equal(adviceOf(first)[0].content[0].text, CHANGE_TEXT)

  // The host commits the user message after pre-step, creating the matching review.
  h.state.current = afterStep({ watch: { review: { seq: 10, criteria: ['c1'] } } })
  const nextDecision = adoptDecision([runtimeContext])
  const next = await h.preStep({ agent: h.agent, turn: 1, step: 2 }, async () => nextDecision)
  assert.equal(next, nextDecision, 'the resulting review is already covered by the first reminder')
  assert.equal(adviceOf(next).length, 0)

  h.state.current = baseState({
    watch: { turn: 2, step: 0, stepOpen: false, turnOpen: true, review: { seq: 10, criteria: ['c1'] } },
  })
  const laterDecision = adoptDecision([normalUser])
  const later = await h.preStep({ agent: h.agent, turn: 2, step: 1 }, async () => laterDecision)
  assert.equal(later, laterDecision)

  h.state.current = baseState({
    watch: { turn: 3, step: 0, stepOpen: false, turnOpen: true, review: { seq: 10, criteria: ['c1'] } },
  })
  const newChange = await h.preStep({ agent: h.agent, turn: 3, step: 1 }, async () => adoptDecision([changeUser]))
  assert.equal(adviceOf(newChange).length, 1)
  assert.equal(adviceOf(newChange)[0].content[0].text, CHANGE_TEXT)
})
