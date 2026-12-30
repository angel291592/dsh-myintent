import test from 'node:test'
import assert from 'node:assert/strict'
import {
  HOST_ERROR_TEXT,
  createEmptyState,
  validate,
} from '../src/contract.js'
import { apply as project, init } from '../src/projection.js'
import {
  commandErrorText,
  ERROR_TEXT,
  registerActions,
  withSessionLock,
} from '../src/commands.js'
import { TOOL_NAME, registerAlignment } from '../src/tool.js'
import {
  DRAFT_REMINDER,
  DRAFT_REMINDER_SECTION,
  registerDraftReminder,
} from '../src/reminder.js'
import { pilotDefinition } from '../src/observation.js'
import { registerInterventions } from '../src/intervention.js'
import { readLive } from '../src/config.js'
import { apply as applyPlugin, Config, inject as hostInject, name as pluginName } from '../index.js'

function createHost(options = {}) {
  let seq = 0
  const pilot = options.pilot === true
  let state = options.state ?? (pilot ? pilotDefinition.init({}, 0) : createEmptyState())
  const applyProjection = pilot ? pilotDefinition.apply : project
  const emitted = []
  const handle = { stateOf: () => (pilot ? state.core : state) }
  const snapshotHandle = { stateOf: () => state }
  const calls = { injected: [], steered: [], commands: [] }
  const session = { id: 'session-1' }
  const agent = {
    id: 'session-1',
    session,
    status: 'idle',
    inbox: { nextTurn: [], nextStep: [] },
    inject(message) {
      calls.injected.push(message)
      emit({ type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [message] } })
      this.inbox.nextStep.push(message)
    },
    steer(message) {
      calls.steered.push(message)
      emit({ type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [message] } })
      this.inbox.nextStep.push(message)
    },
  }
  function emit(event) {
    const full = { seq, ...event }
    seq += 1
    emitted.push(full)
    state = applyProjection(state, full)
    return full
  }
  const registry = { commands: [], tools: [], projections: [], sections: [] }
  const subagents = options.subagents === 'missing'
    ? undefined
    : options.subagents === 'throw'
      ? { rootOf() { throw new Error('unavailable') } }
      : options.subagents ?? { rootOf: candidate => options.rootOf ? options.rootOf(candidate) : candidate }
  const services = {
    sessionProjections: {
      async register(definition) {
        registry.projections.push(definition)
        return handle
      },
    },
    commands: {
      register(definition) {
        registry.commands.push(definition)
        return () => {}
      },
    },
    tools: {
      register(definition) {
        registry.tools.push(definition)
        return () => {}
      },
      get(serviceName, scope) {
        return serviceName === TOOL_NAME && scope !== undefined ? registry.tools[0] : undefined
      },
    },
    systemPrompt: {
      getSectionOrder(sectionName) {
        return { TEAM_POLICY: 600, TOOL_GOAL: 2400 }[sectionName]
      },
      section(definition) {
        registry.sections.push(definition)
        return () => {
          const index = registry.sections.indexOf(definition)
          if (index !== -1) registry.sections.splice(index, 1)
        }
      },
    },
    ...(subagents === undefined ? {} : { subagents }),
  }
  const ctx = {
    commands: services.commands,
    tools: services.tools,
    systemPrompt: services.systemPrompt,
    get(serviceName) {
      return services[serviceName]
    },
    effect(run) {
      const dispose = run()
      return () => { if (typeof dispose === 'function') dispose() }
    },
  }
  registerActions(ctx, handle)
  if (pilot) registerAlignment(ctx, handle, { pilot: true, snapshotHandle })
  else registerAlignment(ctx, handle)
  if (!pilot) registerDraftReminder(ctx, handle)
  const commandDef = registry.commands[0]
  const toolDef = registry.tools[0]
  let commandCounter = 0
  let callCounter = 0

  function startRequest(text = '只给订单页做一份导出方案，不写代码') {
    return emit({
      type: 'user/message',
      data: {
        id: 'human-1', role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' },
      },
    })
  }

  async function command(payload, { signal, rawInput, agentOverride, attachments } = {}) {
    const raw = rawInput ?? (typeof payload === 'string' ? payload : JSON.stringify(payload))
    commandCounter += 1
    const result = await commandDef.handler({
      commandId: `cmd-${commandCounter}`,
      agent: agentOverride === undefined ? agent : agentOverride,
      rawInput: raw,
      attachments: attachments ?? [],
      signal: signal ?? new AbortController().signal,
    })
    calls.commands.push(result)
    return result
  }

  async function tool(args, { callId, signal, agentOverride, log = true } = {}) {
    callCounter += 1
    const id = callId ?? `call-${callCounter}`
    if (log) {
      emit({ type: 'tool/call', data: { callId: id, name: TOOL_NAME, arguments: JSON.stringify(args) } })
    }
    try {
      const value = await toolDef.execute(args, {
        callId: id,
        agent: agentOverride === undefined ? agent : agentOverride,
        signal: signal ?? new AbortController().signal,
      })
      if (log) {
        emit({
          type: 'tool/result',
          data: {
            message: { role: 'tool', toolCallId: id, isError: false, content: [{ type: 'text', text: value.message }] },
            ...(value.meta === undefined ? {} : { meta: { intentRouter: value.meta } }),
          },
        })
      }
      return { ok: true, value }
    } catch (error) {
      if (log) {
        emit({
          type: 'tool/result',
          data: {
            message: { role: 'tool', toolCallId: id, isError: true, content: [] },
            error: { message: error instanceof Error ? error.message : String(error) },
          },
        })
      }
      return { ok: false, error }
    }
  }

  function deliver(message) {
    for (const queueName of ['nextTurn', 'nextStep']) {
      agent.inbox[queueName] = agent.inbox[queueName].filter(item => item.id !== message.id)
    }
    return emit({
      type: 'user/message',
      data: {
        id: message.id,
        role: 'user',
        content: message.content ?? [{ type: 'text', text: 'injected context' }],
        source: message.source,
      },
    })
  }

  return {
    ctx, agent, session, handle, registry, commandDef, toolDef, calls, emitted,
    get state() { return pilot ? state.core : state },
    get snapshot() { return state },
    get seq() { return seq },
    emit, startRequest, command, tool, deliver,
  }
}

function commandPayload(opId, action, extra = {}) {
  return { action, opId, baseRev: extra.baseRev, ...extra }
}

test('command registration is human-only, silent about raw input, and saves an edit through inject', async () => {
  const host = createHost()
  host.startRequest()
  assert.equal(host.commandDef.name, 'ir-intent')
  assert.equal(host.commandDef.recordInput, false)
  assert.equal(typeof host.commandDef.handler, 'function')
  const baseRev = host.state.rev
  const result = await host.command({
    action: 'edit', opId: 'op-edit-1', baseRev, value: { kind: 'goal', text: '只交付方案，不写代码' },
  })
  assert.deepEqual(result, { kind: 'success', text: 'Saved.' })
  assert.equal(host.calls.injected.length, 1)
  assert.equal(host.calls.steered.length, 0)
  const message = host.calls.injected[0]
  assert.equal(message.id, 'ir-op-edit-1')
  assert.equal(message.role, 'user')
  assert.equal(message.source.kind, 'intent-router')
  assert.equal(message.source.type, 'intent-router/change')
  assert.equal(message.source.origin, 'user')
  assert.equal(message.source.request.opId, 'op-edit-1')
  assert.match(message.content[0].text, /changeId=chg-/)
  assert.match(message.content[0].text, /contentRev 2/)
  assert.match(message.content[0].text, /只交付方案，不写代码/)
  assert.match(message.content[0].text, /Still in effect:/)
  assert.equal(host.state.items[0].text, '只交付方案，不写代码')
  assert.equal(host.state.receipt.messageId, message.id)
  validate(host.state)
})

test('undo after two rejections restores only the last named draft, preserving the edited goal', async () => {
  const host = createHost()
  const apply = async (opId, action, fields) => {
    const result = await host.command({ action, opId, baseRev: host.state.rev, ...fields })
    assert.equal(result.kind, 'success')
    validate(host.state)
  }
  await apply('start', 'edit', { value: { kind: 'goal', text: 'Plan the export' } })
  const goalId = host.state.items[0].id
  await apply('revise', 'edit', { itemId: goalId, value: { text: 'Plan a CSV export', locked: true } })
  const savedGoal = host.state.items[0]
  const draft = await host.tool({ action: 'propose', baseRev: host.state.rev, items: [
    { kind: 'boundary', text: 'Skip cancelled orders' },
    { kind: 'boundary', text: 'Omit private notes' },
  ] })
  assert.equal(draft.ok, true)
  const [, first, second] = host.state.items
  for (const item of [first, second]) {
    await apply(`reject-${item.id}`, 'reject', { itemId: item.id })
    const removed = host.state.history.filter(entry => entry.changeId === host.state.receipt.changeId)
    assert.equal(removed.length, 1)
    assert.equal(removed[0].before.text, item.text)
    assert.equal(removed[0].after, null)
  }
  assert.deepEqual(host.state.items, [savedGoal])
  await apply('restore-second', 'undo', { itemId: second.id })
  assert.deepEqual(host.state.items.map(item => item.text), [savedGoal.text, second.text])
  assert.deepEqual(host.state.items[0], savedGoal)
  assert.equal(host.state.items[1].source, 'ai')
  assert.equal(host.state.items[1].locked, false)
  assert.equal(host.calls.steered.length, 0)
})

test('command mode switches without wake or a new receipt and can be a no-op', async () => {
  const host = createHost()
  host.startRequest()
  await host.command({ action: 'edit', opId: 'op-g', baseRev: host.state.rev, value: { kind: 'goal', text: '只给方案' } })
  const oldReceipt = host.state.receipt
  const changed = await host.command({ action: 'mode', opId: 'op-mode', baseRev: host.state.rev, value: 'deep' })
  assert.equal(changed.kind, 'success')
  assert.equal(host.calls.injected.length, 2)
  assert.equal(host.calls.steered.length, 0)
  const modeMessage = host.calls.injected[1]
  assert.equal(modeMessage.source.changeId, undefined)
  assert.equal(host.state.mode, 'deep')
  assert.deepEqual(host.state.receipt, oldReceipt)
  // Same mode value does not inject or bump.
  const beforeSeq = host.seq
  const noop = await host.command({ action: 'mode', opId: 'op-mode-2', baseRev: host.state.rev, value: 'deep' })
  assert.equal(noop.kind, 'success')
  assert.equal(host.calls.injected.length, 2)
  assert.equal(host.seq, beforeSeq)
  // Wake is forbidden for mode, even false.
  const wake = await host.command({ action: 'mode', opId: 'op-mode-3', baseRev: host.state.rev, value: 'low', wake: false })
  assert.deepEqual(wake, { kind: 'error', text: HOST_ERROR_TEXT.input })
  assert.equal(host.calls.injected.length, 2)
  assert.equal(host.state.mode, 'deep')
})

test('command error text keeps duplicate, missing-item and pending-difference failures actionable', () => {
  assert.equal(commandErrorText({ ok: false, code: 'DUPLICATE_ITEM' }), HOST_ERROR_TEXT.duplicate)
  assert.equal(commandErrorText({ ok: false, code: 'NOT_FOUND' }), HOST_ERROR_TEXT.notFound)
  assert.equal(commandErrorText({ ok: false, code: 'PENDING_PROPOSAL' }), HOST_ERROR_TEXT.pending)
  assert.equal(commandErrorText({ ok: false, code: 'INVALID_ITEM' }), HOST_ERROR_TEXT.input)
  assert.match(commandErrorText({ ok: false, code: 'DUPLICATE_ITEM' }), /edit the existing item/u)
})

test('explicit wake uses steer once and never injects as well', async () => {
  const host = createHost()
  host.startRequest()
  const result = await host.command({
    action: 'edit', opId: 'op-wake', baseRev: host.state.rev, value: { kind: 'goal', text: '立即给我方案' }, wake: true,
  })
  assert.equal(result.kind, 'success')
  assert.equal(host.calls.steered.length, 1)
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.calls.steered[0].source.request.wake, true)
  assert.equal(host.state.receipt.messageId, host.calls.steered[0].id)
})

test('command refuses subagents, missing root verification and malformed or forged payloads', async () => {
  const host = createHost({ subagents: 'missing' })
  host.startRequest()
  const payload = { action: 'edit', opId: 'op-1', baseRev: host.state.rev, value: { kind: 'goal', text: '目标' } }
  const missing = await host.command(payload)
  assert.deepEqual(missing, { kind: 'error', text: HOST_ERROR_TEXT.unavailable })
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.state.items.length, 0)

  const throwing = createHost({ subagents: 'throw' })
  throwing.startRequest()
  assert.deepEqual(await throwing.command(payload), { kind: 'error', text: HOST_ERROR_TEXT.unavailable })

  const subHost = createHost({ rootOf: () => ({ id: 'parent-session' }) })
  subHost.startRequest()
  assert.deepEqual(await subHost.command(payload), { kind: 'error', text: HOST_ERROR_TEXT.unavailable })
  assert.equal(subHost.calls.injected.length, 0)

  const normal = createHost()
  normal.startRequest()
  assert.deepEqual(await normal.command('{bad json'), { kind: 'error', text: HOST_ERROR_TEXT.input })
  assert.deepEqual(await normal.command(''), { kind: 'error', text: HOST_ERROR_TEXT.input })
  assert.deepEqual(await normal.command({ ...payload, sessionId: 'other-session' }), { kind: 'error', text: HOST_ERROR_TEXT.input })
  assert.deepEqual(await normal.command(payload, { attachments: [{ type: 'file', receiptId: 'x' }] }), { kind: 'error', text: HOST_ERROR_TEXT.input })
  assert.equal(normal.calls.injected.length, 0)
  assert.equal(normal.state.items.length, 0)
})

test('command cancellation is checked before writing and queued writers re-check after acquiring the lock', async () => {
  const host = createHost()
  host.startRequest()
  const controller = new AbortController()
  controller.abort()
  const result = await host.command({
    action: 'edit', opId: 'op-cancel', baseRev: host.state.rev, value: { kind: 'goal', text: '不应写入' },
  }, { signal: controller.signal })
  assert.deepEqual(result, { kind: 'error', text: HOST_ERROR_TEXT.cancelled })
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.state.items.length, 0)

  const session = {}
  let release
  const first = withSessionLock(session, undefined, async () => {
    await new Promise(resolve => { release = resolve })
    return 'first'
  })
  await new Promise(resolve => setImmediate(resolve))
  const controller2 = new AbortController()
  let secondRan = false
  const second = withSessionLock(session, controller2.signal, async () => {
    secondRan = true
    return 'second'
  })
  controller2.abort()
  release()
  assert.equal(await first, 'first')
  await assert.rejects(second, error => error.code === 'CANCELLED')
  assert.equal(secondRan, false)
})

test('concurrent same-base command writes serialize: the first wins and the stale second conflicts', async () => {
  const host = createHost()
  host.startRequest()
  const baseRev = host.state.rev
  const [first, second] = await Promise.all([
    host.command({ action: 'edit', opId: 'op-a', baseRev, value: { kind: 'goal', text: '目标 A' } }),
    host.command({ action: 'edit', opId: 'op-b', baseRev, value: { kind: 'goal', text: '目标 B' } }),
  ])
  const results = [first, second]
  assert.equal(results.filter(result => result.kind === 'success').length, 1)
  assert.equal(results.filter(result => result.kind === 'error').length, 1)
  assert.equal(results.find(result => result.kind === 'error').text, HOST_ERROR_TEXT.conflict)
  assert.equal(host.calls.injected.length, 1)
  assert.equal(host.state.items.length, 1)
  assert.equal(host.state.operations.length, 1)
})

test('command opId dedupe returns the original outcome; different payload reuse is rejected', async () => {
  const host = createHost()
  host.startRequest()
  const baseRev = host.state.rev
  const request = { action: 'edit', opId: 'op-same', baseRev, value: { kind: 'goal', text: '目标' } }
  const first = await host.command(request)
  assert.equal(first.kind, 'success')
  const second = await host.command(request)
  assert.equal(second.kind, 'success')
  assert.equal(host.calls.injected.length, 1)
  const reused = await host.command({ ...request, value: { kind: 'goal', text: '另一个目标' } })
  assert.deepEqual(reused, { kind: 'error', text: HOST_ERROR_TEXT.reused })
  assert.equal(host.calls.injected.length, 1)
  assert.equal(host.state.items[0].text, '目标')
})

test('resend refuses queued or already acknowledged receipts and succeeds only after removal', async () => {
  const host = createHost()
  host.startRequest()
  await host.command({ action: 'edit', opId: 'op-g', baseRev: host.state.rev, value: { kind: 'goal', text: '只交付方案' } })
  const first = host.calls.injected[0]
  assert.equal(host.state.receipt.phase, 'queued')
  assert.equal(host.agent.inbox.nextStep.some(message => message.id === first.id), true)
  const whileQueued = await host.command({ action: 'resend', opId: 'op-resend-1', baseRev: host.state.rev })
  assert.deepEqual(whileQueued, { kind: 'error', text: HOST_ERROR_TEXT.queued })
  assert.equal(host.calls.injected.length, 1)
  // Simulate an item removed before entering model input.
  host.agent.inbox.nextStep = []
  const resent = await host.command({ action: 'resend', opId: 'op-resend-2', baseRev: host.state.rev })
  assert.deepEqual(resent, { kind: 'success', text: 'Saved.' })
  assert.equal(host.calls.injected.length, 2)
  const second = host.calls.injected[1]
  assert.notEqual(second.id, first.id)
  assert.equal(second.source.changeId, first.source.changeId)
  assert.equal(second.source.request.action, 'resend')
  assert.equal(host.state.receipt.messageId, second.id)
  assert.equal(host.state.receipt.changeId, first.source.changeId)
  assert.equal(host.state.rev, first.source.baseRev + 1, 'resend keeps the business revision')
  // Replaying the same resend command while its new message is queued is idempotent.
  const replay = await host.command({ action: 'resend', opId: 'op-resend-2', baseRev: host.state.rev })
  assert.deepEqual(replay, { kind: 'success', text: 'Saved.' })
  assert.equal(host.calls.injected.length, 2)
  // After it enters model input, resend is blocked as in-progress; after ack, blocked too.
  host.deliver(second)
  assert.equal(host.state.receipt.phase, 'entered')
  const inProgress = await host.command({ action: 'resend', opId: 'op-resend-3', baseRev: host.state.rev })
  assert.equal(inProgress.kind, 'error')
  assert.equal(host.calls.injected.length, 2)
})

test('tool registration includes direction reporting but no user actions', () => {
  const host = createHost()
  const tool = host.toolDef
  assert.equal(tool.name, 'intent_alignment')
  assert.deepEqual(tool.parameters.properties.action.enum, ['read', 'propose', 'ack', 'check', 'report', 'respond'])
  assert.equal(tool.parameters.additionalProperties, false)
  assert.equal(tool.parameters.required.includes('action'), true)
  assert.equal(typeof tool.execute, 'function')
  assert.equal(typeof tool.output.schema, 'object')
  assert.equal(typeof tool.output.render, 'function')
  assert.equal(typeof tool.output.presentationMeta, 'function')
  assert.match(tool.description, /User-only edits, confirmation, rejection, removal, undo, restart and mode switches are not available here/u)
  assert.equal(tool.guidance.order, 'TOOL_GOAL')
  assert.match(tool.guidance.text, /Skip intent_alignment for greetings/u)
  assert.match(tool.guidance.text, /Never present a guess/u)
  // Existing semantics stay while the first-draft rules are model-readable guidance.
  assert.match(tool.guidance.text, /check checkable facts first/u)
  assert.match(tool.guidance.text, /acknowledge that correction before proposing a new understanding/u)
  assert.match(tool.guidance.text, /A user edit to one item changes only that item: treat every other current item as still in force exactly as written/u)
  assert.match(tool.guidance.text, /Do not rewrite, tighten, reframe, or reformat any other item—including AI-draft boundaries or criteria—when acknowledging or applying the user's edit/u)
  assert.match(tool.guidance.text, /leave it untouched, do not call propose on it, and mention the suggestion in your reply for the user to decide/u)
  assert.match(tool.guidance.text, /Questioning modes: deep/u)
  assert.match(tool.guidance.text, /Confirming or editing items in the dsh-myintent pane is not host tool approval/u)
  assert.match(tool.guidance.text, /in the same normal reply \(not a separate background turn\)/u)
  assert.match(tool.guidance.text, /call intent_alignment with action read and then call propose once\./u)
  assert.match(tool.guidance.text, /Build the first draft with exactly these separate roles: \(1\) goal = a concise name for the deliverable only/u)
  assert.match(tool.guidance.text, /never containing scope words like "只导出\.\.\.", constraints like "不含手机号" or "不写代码", format requests, or acceptance text/u)
  assert.match(tool.guidance.text, /before doing side-effectful work or giving the final deliverable/u)
  assert.match(tool.guidance.text, /\(2\) outcome = each positive scope or sub-result the deliverable covers/u)
  assert.match(tool.guidance.text, /\(3\) boundary = one item per explicit constraint, prohibition, or invariant, including prohibited data fields and actions/u)
  assert.match(tool.guidance.text, /\(4\) criterion = each acceptance check inferable from the request, phrased against "the current scope"/u)
  assert.match(tool.guidance.text, /Do not name checked\/selected rows, phone numbers, code, files, or sample counts in any criterion; use generic wording such as "the current scope", "the current field restrictions", or "the current delivery requirements"/u)
  assert.match(tool.guidance.text, /Classify by meaning: "export only checked rows" is a positive scope and therefore an outcome, not a boundary/u)
  assert.match(tool.guidance.text, /Every prohibition or exclusion—"no phone numbers", "exclude phone numbers", "omit X", "without Y", "do not include Z", "no code", "do not create files"—is always its own boundary item, never an outcome, never inside the goal, and not just mentioned in a criterion/u)
  assert.match(tool.guidance.text, /Never absorb a boundary into the goal or an outcome, never put scope inside a boundary/u)
  assert.match(tool.guidance.text, /never pack outcomes, boundaries or criteria into the goal text/u)
  assert.match(tool.guidance.text, /New items contain only kind and text—never your own id; use id only to patch an existing item from read, and patch that item instead of adding a duplicate/u)
  assert.match(tool.guidance.text, /never invent details/u)
  assert.match(tool.guidance.text, /still record a clear goal if no outcome, boundary, or criterion is known yet/u)
  assert.match(tool.guidance.text, /goal "给订单页出导出方案"/u)
  assert.match(tool.guidance.text, /two separate boundary items "不含手机号" and "不写代码"/u)
  assert.match(tool.guidance.text, /When only the scope changes later, patch just that outcome and keep the criterion phrased against the current scope/u)
  assert.match(tool.guidance.text, /background or teammate messages/u)
  assert.match(tool.guidance.text, /skip first creation/u)
  assert.match(tool.guidance.text, /explicit goal item and omit its source field/u)
  assert.match(tool.guidance.text, /ai-authored, unlocked and unconfirmed/u)
  assert.match(tool.guidance.text, /call read again only to verify that it took effect/u)
  assert.match(tool.guidance.text, /do not claim it is recorded based on the tool confirmation wording alone/u)
  assert.match(tool.guidance.text, /criterionId \(the current criterion item id from read\), result \("met", "missed", or "unverified"\), and concrete evidence/u)
  assert.match(tool.guidance.text, /do not invent other field names such as criterion, itemId, or status/u)
  assert.match(tool.guidance.text, /re-read at most once/u)
  assert.match(tool.guidance.text, /retry propose at most once only if that re-read shows no goal and the task is still the same clear one/u)
  assert.match(tool.guidance.text, /stop first creation immediately/u)
  assert.match(tool.guidance.text, /do not automatically wake the model or inject a new turn/u)
  assert.match(tool.guidance.text, /do not alter existing data/u)
  assert.match(tool.guidance.text, /not yet recorded/u)
  assert.match(tool.guidance.text, /enter it manually/u)
  assert.match(tool.guidance.text, /do not continue any action that awaits a necessary decision/u)
  assert.match(tool.guidance.text, /reported, not independently verified/u)
  assert.match(tool.guidance.text, /never include contentRev or directionRev in propose/u)
  assert.match(tool.guidance.text, /Put every topic field inside the nested report object/u)
  assert.match(tool.guidance.text, /make at most one corrected retry for the same call/u)
  assert.deepEqual(Object.keys(tool.parameters.properties), ['action', 'baseRev', 'contentRev', 'changeId', 'impact', 'items', 'checks', 'directionRev', 'report', 'feedbackId'])
  assert.equal(tool.parameters.additionalProperties, false)
  assert.equal(Object.hasOwn(tool.parameters.properties, 'opId'), false)
  // No user-only action is accepted through the tool.
  for (const action of ['edit', 'confirm', 'reject', 'accept', 'remove', 'undo', 'restart', 'mode', 'resend', 'feedback', 'retryFeedback']) {
    assert.equal(tool.parameters.properties.action.enum.includes(action), false)
  }
})

test('malformed tool calls name the supported shape without echoing input or changing state', async () => {
  const host = createHost()
  host.startRequest('整理合同，不要丢失签名')
  const before = host.state
  const wrongPropose = await host.tool({
    action: 'propose', baseRev: host.state.rev, contentRev: host.state.contentRev,
    directionRev: 0, items: [{ kind: 'goal', text: '整理合同' }],
  }, { log: false })
  assert.equal(wrongPropose.ok, false)
  assert.match(wrongPropose.error.message, /Invalid propose arguments/u)
  assert.match(wrongPropose.error.message, /action, baseRev and items/u)
  assert.match(wrongPropose.error.message, /omit contentRev and directionRev/u)
  const wrongReport = await host.tool({
    action: 'report', baseRev: host.state.rev, contentRev: host.state.contentRev, directionRev: 0,
    key: 'copies', kind: 'operation', stage: 'planned', risk: 'irreversible',
    subject: '同名合同', summary: '只保留新版', impact: '可能丢失签字页', affected: [],
    privateEchoProbe: 'do-not-echo-this',
  }, { log: false })
  assert.equal(wrongReport.ok, false)
  assert.match(wrongReport.error.message, /Invalid report arguments/u)
  assert.match(wrongReport.error.message, /fields inside the nested report object, not at the top level/u)
  assert.doesNotMatch(wrongReport.error.message, /do-not-echo-this|privateEchoProbe/u)
  const badCheck = await host.tool({ action: 'check', baseRev: host.state.rev, contentRev: host.state.contentRev }, { log: false })
  assert.match(badCheck.error.message, /Invalid check arguments.*action, baseRev, contentRev, directionRev and checks/u)
  const badRespond = await host.tool({ action: 'respond', baseRev: host.state.rev, contentRev: host.state.contentRev, directionRev: 0, feedbackId: 'f' }, { log: false })
  assert.match(badRespond.error.message, /Invalid respond arguments.*feedbackId and impact/u)
  const unknown = await host.tool({ action: 'confirm', baseRev: host.state.rev }, { log: false })
  assert.match(unknown.error.message, /Unsupported action.*read, propose, ack, check, report or respond/u)
  assert.deepEqual(host.state, before)
  assert.equal((await host.tool({ action: 'read' })).ok, true)
})

test('reported actions and human feedback survive projection, resend and delivery without implying success', async () => {
  const host = createHost()
  host.startRequest('整理合同，不要丢失签名')
  const read = async () => JSON.parse((await host.tool({ action: 'read' })).value.message)
  const versions = () => ({ baseRev: host.state.rev, contentRev: host.state.contentRev, directionRev: host.state.direction?.rev ?? 0 })
  await host.tool({ action: 'propose', baseRev: host.state.rev, items: [{ kind: 'goal', text: '整理合同' }, { kind: 'criterion', text: '签字页仍在' }] })
  const criterionId = host.state.items[1].id
  const report = { key: 'copies', kind: 'operation', risk: 'irreversible', stage: 'partial', subject: '核对合同', summary: '清理中断', impact: '可能缺少签名页', affected: [criterionId] }
  const original = versions()
  const result = await host.tool({ action: 'report', ...original, report })
  assert.equal(result.value.meta.version, 2)
  assert.equal((await host.tool({ action: 'report', ...original, report })).ok, false)
  assert.equal((await read()).topics[0].openImpact.summary, report.impact)
  const feedback = { action: 'feedback', ...versions(), value: { key: 'copies', at: 1, text: '先核对原件，不做恢复' }, opId: 'steer-copies' }
  assert.equal((await host.tool(feedback)).ok, false)
  assert.equal((await host.command(feedback)).kind, 'success')
  assert.equal(host.calls.injected.length, 1)
  const queued = (await read()).feedback
  assert.equal(queued.phase, 'queued')
  assert.equal(queued.messageId, undefined)
  const first = host.calls.injected[0]
  host.emit({ type: 'turn/end', data: {} })
  assert.equal((await read()).feedback.phase, 'queued')
  const retry = { action: 'retryFeedback', ...versions(), opId: 'retry-copy', value: { id: queued.id }, wake: true }
  assert.equal((await host.command(retry)).kind, 'error')
  host.agent.inbox.nextStep = []
  assert.equal((await host.command(retry)).kind, 'success')
  assert.equal(host.calls.steered.length, 1)
  host.deliver(first)
  assert.equal((await read()).feedback.phase, 'queued')
  const second = host.calls.steered[0]
  host.emit({ type: 'user/message', data: { ...second, source: { ...second.source, origin: 'ai' } } })
  assert.equal((await read()).feedback.phase, 'queued')
  const altered = structuredClone(second)
  altered.source.post.items[0].text = '换了要求的旧消息'
  host.emit({ type: 'user/message', data: altered })
  assert.equal((await read()).feedback.phase, 'queued', 'delivery must match the original business snapshot')
  assert.equal((await host.tool({ action: 'report', ...versions(), report: { ...report, key: 'inventory', risk: 'consequential', stage: 'planned', subject: '原件清单', summary: '比对目录', impact: '只查缺项' } })).ok, true)
  host.deliver(second)
  assert.equal((await read()).feedback.phase, 'entered')
  host.emit({ type: 'turn/end', data: {} })
  assert.equal((await read()).feedback.phase, 'unanswered')
  const response = await host.tool({ action: 'respond', ...versions(), feedbackId: queued.id, impact: '先查清单，未确认是否停止' })
  assert.equal(response.ok, true)
  assert.equal((await read()).feedback.phase, 'acknowledged')
  assert.equal(host.state.direction.topics[0].stage, 'partial')
  const next = { ...report, stage: 'planned', summary: '先核对原件', impact: '不主动恢复', feedbackId: queued.id }
  assert.equal((await host.tool({ action: 'report', ...versions(), report: next })).ok, true)
  const actual = await read()
  assert.equal(actual.topics.find(t => t.key === 'copies').openImpact.summary, report.impact)
  assert.equal(actual.feedback, null)
  assert.equal(actual.contentRev, original.contentRev)
  assert.equal(actual.directionRev, 5)
  assert.equal((await host.tool({ action: 'check', ...versions(), checks: [{ criterionId, result: 'missed', evidence: '两份原件只找到一份' }] })).ok, true)
  assert.equal((await read()).checks[0].result, 'missed')
  const edit = { action: 'edit', baseRev: host.state.rev, opId: 'protect-originals', value: { kind: 'boundary', text: '保留所有签字原件', locked: true } }
  assert.equal((await host.command(edit)).kind, 'success')
  const correction = host.calls.injected.at(-1)
  assert.equal(correction.source.version, 2)
  host.deliver(correction)
  const edited = await read()
  assert.equal(edited.topics.length, 0)
  assert.equal(edited.directionRev, actual.directionRev)
  assert.equal(edited.checks[0].result, 'unverified')
  assert.equal(edited.receipt.phase, 'entered')
  assert.equal((await host.tool({ action: 'ack', baseRev: edited.rev, contentRev: edited.contentRev,
    changeId: edited.latestChangeId, impact: '保留原件，重新核对签字页' })).ok, true)
  assert.equal((await read()).receipt.phase, 'acknowledged')
  assert.ok(host.state.trail.some(row => row.topic.openImpact?.summary === report.impact))
  const replayed = host.emitted.reduce(project, init())
  assert.deepEqual(replayed, host.state)
  assert.equal('queuedFeedbackPost' in replayed, false)
})

test('concurrent reports and delayed feedback cannot claim a write or consume a later response', async () => {
  const host = createHost()
  host.startRequest('先处理交易受阻')
  await host.command({ action: 'edit', baseRev: 1, opId: 'goal', value: '整理反馈' })
  const base = { baseRev: host.state.rev, contentRev: host.state.contentRev }
  const report = { key: 'rank', kind: 'choice', stage: 'planned', risk: 'consequential', subject: '排序方式', summary: '按条数排', impact: '配色排第一', affected: [] }
  await Promise.all([report, { ...report, summary: '按人数排', impact: '搜索排第一' }].map(item => host.tool({ action: 'report', ...base, directionRev: 0, report: item })))
  assert.equal(host.state.direction.rev, 1)
  assert.equal(host.state.direction.topics.length, 1)
  const feedback = { action: 'feedback', opId: 'choose', ...base, directionRev: 1, value: { key: 'rank', at: 1, text: '交易受阻第一' } }
  let pending
  const delayed = { ...host.agent, inject: message => { pending = message } }
  assert.equal((await host.command(feedback, { agentOverride: delayed })).kind, 'success')
  assert.equal(host.state.direction.feedback, undefined)
  host.emit({ type: 'agent/inbox/spliced', data: { inserted: [pending] } })
  const first = host.state.direction.feedback
  assert.equal((await host.command({ ...feedback, opId: 'revise', directionRev: 2, value: { ...feedback.value, text: '先区分失败原因' } })).kind, 'success')
  host.deliver(pending)
  assert.equal(host.state.direction.feedback.phase, 'queued')
  host.deliver(host.calls.injected.at(-1))
  const respond = { action: 'respond', ...base, directionRev: 3, feedbackId: first.id, impact: '按原因整理' }
  assert.equal((await host.tool(respond)).ok, false)
  assert.equal((await host.tool({ ...respond, feedbackId: host.state.direction.feedback.id })).ok, true)
  assert.equal(host.state.receipt.messageId, 'ir-goal')
  assert.deepEqual(host.emitted.reduce(project, init()), host.state)
})

test('tool read is side-effect-free and returns effective constraints and versions without internals', async () => {
  const host = createHost()
  host.startRequest()
  await host.command({ action: 'edit', opId: 'op-g', baseRev: host.state.rev, value: { kind: 'goal', text: '只交付方案' } })
  const before = host.state
  const seqBefore = host.seq
  const result = await host.tool({ action: 'read' })
  assert.equal(result.ok, true)
  assert.equal(result.value.meta, undefined)
  const payload = JSON.parse(result.value.message)
  assert.equal(payload.mode, 'balance')
  assert.equal(payload.rev, before.rev)
  assert.equal(payload.contentRev, before.contentRev)
  assert.equal(payload.hasRequest, true)
  assert.equal(payload.latestChangeId, before.receipt.changeId)
  assert.equal(payload.items.length, 1)
  assert.equal(payload.items[0].text, '只交付方案')
  assert.equal(payload.proposals.length, 0)
  assert.equal(payload.checks.length, 0)
  assert.equal(payload.receipt.phase, 'queued')
  assert.equal('operations' in payload, false)
  assert.equal('pendingCalls' in payload, false)
  assert.equal('history' in payload, false)
  assert.equal(payload.receipt.messageId, undefined)
  assert.equal(host.state, before, 'read does not mutate state')
  assert.equal(host.seq, seqBefore + 2, 'only the call/result log pair is appended')
})

test('tool propose writes a structured post marker and duplicate calls are idempotent', async () => {
  const host = createHost()
  host.startRequest()
  const args = {
    action: 'propose', baseRev: host.state.rev, items: [{ kind: 'goal', text: '只交付方案' }, { kind: 'boundary', text: '不含手机号' }],
  }
  const result = await host.tool(args, { callId: 'call-propose-1' })
  assert.equal(result.ok, true)
  assert.match(result.value.message, /Submitted understanding/u)
  assert.equal(result.value.meta.type, 'intent-router/post')
  assert.equal(result.value.meta.version, 1)
  assert.equal(result.value.meta.callId, 'call-propose-1')
  assert.equal(result.value.meta.action, 'propose')
  assert.equal(result.value.meta.baseRev, args.baseRev)
  assert.equal(result.value.meta.contentRev, 1)
  assert.equal(host.state.items.length, 2)
  assert.equal(host.state.items[0].source, 'ai')
  assert.equal(host.state.items[0].locked, false)
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.calls.steered.length, 0)
  const before = host.state
  const duplicate = await host.tool(args, { callId: 'call-propose-1' })
  assert.equal(duplicate.ok, true)
  assert.match(duplicate.value.message, /Submitted understanding/u)
  assert.equal(duplicate.value.meta, undefined)
  assert.equal(JSON.stringify(host.state), JSON.stringify(before))
  // Different arguments with the same call id are rejected.
  const reused = await host.tool({ ...args, items: [{ kind: 'boundary', text: '另一条' }] }, { callId: 'call-propose-1' })
  assert.equal(reused.ok, false)
  assert.match(reused.error.message, /different arguments/u)
  validate(host.state)
})

// The tests below drive the registered tool through the in-memory createHost fixture.
// They verify what the host records and returns for the call sequences the guidance
// asks the model to follow. They are not a real-model evaluation and do not prove
// that a model follows the guidance.
test('a guided first draft records separated items as ai, unlocked and unconfirmed, and a read verifies it', async () => {
  const host = createHost()
  const request = '给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码'
  host.startRequest(request)
  const firstRead = await host.tool({ action: 'read' })
  assert.equal(firstRead.ok, true)
  const seen = JSON.parse(firstRead.value.message)
  assert.equal(seen.hasRequest, true)
  assert.deepEqual(seen.items, [])
  const draftItems = [
    { kind: 'goal', text: '给订单页出导出方案' },
    { kind: 'outcome', text: '只导出勾选行' },
    { kind: 'boundary', text: '不含手机号' },
    { kind: 'boundary', text: '不写代码' },
    { kind: 'criterion', text: '用样例核对当前导出范围和列是否符合要求' },
  ]
  const proposed = await host.tool({ action: 'propose', baseRev: seen.rev, items: draftItems }, { callId: 'call-first-draft' })
  assert.equal(proposed.ok, true)
  assert.equal(proposed.value.meta.type, 'intent-router/post')
  assert.equal(proposed.value.meta.action, 'propose')
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.calls.steered.length, 0)
  validate(host.state)
  const items = host.state.items
  assert.deepEqual(items.map(item => item.kind), ['goal', 'outcome', 'boundary', 'boundary', 'criterion'])
  assert.deepEqual(items.map(item => item.text), draftItems.map(item => item.text))
  assert.equal(items.filter(item => item.kind === 'goal').length, 1, 'the explicit goal is used instead of the first-message fallback')
  const goal = items.find(item => item.kind === 'goal')
  assert.notEqual(goal.text, host.state.requestRef.text)
  assert.equal(goal.parentId, undefined)
  assert.doesNotMatch(goal.text, /只导出勾选行|不含手机号|不写代码|样例核对/u)
  for (const item of items) {
    assert.equal(item.source, 'ai')
    assert.equal(item.locked, false)
    assert.equal(item.rev, 1)
    assert.equal(Object.hasOwn(item, 'ref'), false)
  }
  assert.equal(items.find(item => item.kind === 'outcome').parentId, goal.id)
  assert.equal(host.state.proposals.length, 0)
  assert.equal(host.state.checks.length, 0)
  assert.equal(host.state.receipt, undefined, 'an AI draft is neither user-confirmed nor a correction receipt')
  assert.equal(host.state.operations.length, 1)
  assert.equal(host.state.operations[0].actor, 'ai')
  assert.equal(host.state.requestRef.text, request, 'the raw first message remains only the request record')
  // Success is verified by reading again, not by the confirmation text alone.
  const stateBeforeVerify = host.state
  const verified = await host.tool({ action: 'read' })
  assert.equal(verified.ok, true)
  const payload = JSON.parse(verified.value.message)
  assert.deepEqual(payload.items.map(item => item.kind), draftItems.map(item => item.kind))
  assert.deepEqual(payload.items.map(item => item.text), draftItems.map(item => item.text))
  assert.equal(payload.items.every(item => item.source === 'ai' && item.locked === false), true)
  assert.equal(payload.proposals.length, 0)
  assert.equal(payload.checks.length, 0)
  assert.equal(payload.receipt, null)
  assert.equal(host.state, stateBeforeVerify, 'the verification read does not change state')
})

test('a clear task with no stated outcome, boundary or criterion still records a goal-only draft', async () => {
  const host = createHost()
  host.startRequest('给订单页做一份导出方案')
  const firstRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  const proposed = await host.tool({
    action: 'propose', baseRev: firstRead.rev, items: [{ kind: 'goal', text: '给订单页出导出方案' }],
  }, { callId: 'call-goal-only' })
  assert.equal(proposed.ok, true)
  validate(host.state)
  assert.equal(host.state.items.length, 1)
  assert.equal(host.state.items[0].kind, 'goal')
  assert.equal(host.state.items[0].text, '给订单页出导出方案')
  assert.equal(host.state.items[0].source, 'ai')
  assert.equal(host.state.items[0].locked, false)
  assert.equal(host.state.proposals.length, 0)
  assert.equal(host.state.receipt, undefined)
  const verified = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.deepEqual(verified.items, host.state.items)
})

test('read detects a user-written goal, first creation is skipped, and later goal changes stay pending proposals', async () => {
  const host = createHost()
  host.startRequest('给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码')
  const saved = await host.command({
    action: 'edit', opId: 'op-user-goal', baseRev: host.state.rev, value: { kind: 'goal', text: '用户先写下的目标' },
  })
  assert.equal(saved.kind, 'success')
  const beforeRead = host.state
  const firstRead = await host.tool({ action: 'read' })
  const seen = JSON.parse(firstRead.value.message)
  assert.equal(seen.items.length, 1)
  assert.equal(seen.items[0].kind, 'goal')
  assert.equal(seen.items[0].text, '用户先写下的目标')
  assert.equal(seen.items[0].source, 'confirmed')
  assert.equal(seen.items[0].locked, true)
  assert.equal(host.state, beforeRead, 'reading an existing goal neither duplicates nor rewrites it')
  // A guided model skips first creation here. A later task change remains a proposal and never overwrites the goal.
  const goalId = seen.items[0].id
  const proposed = await host.tool({
    action: 'propose', baseRev: seen.rev, items: [{ id: goalId, text: '改成导出筛选出的订单' }],
  }, { callId: 'call-goal-change' })
  assert.equal(proposed.ok, true)
  assert.equal(host.state.items.length, 1)
  assert.equal(host.state.items[0].text, '用户先写下的目标')
  assert.equal(host.state.items[0].source, 'confirmed')
  assert.equal(host.state.items[0].locked, true)
  assert.equal(host.state.proposals.length, 1)
  assert.equal(host.state.proposals[0].itemId, goalId)
  assert.equal(host.state.proposals[0].before, '用户先写下的目标')
  assert.equal(host.state.proposals[0].after, '改成导出筛选出的订单')
  const reread = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(reread.items[0].text, '用户先写下的目标')
  assert.equal(reread.proposals.length, 1)
  validate(host.state)
})

test('a non-conflict propose failure leaves the draft unrecorded without auto-waking, and manual entry still works', async () => {
  const host = createHost()
  host.startRequest('给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码')
  const firstRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  const stateBeforeFailure = JSON.stringify(host.state)
  const seqBeforeFailure = host.seq
  const inboxBefore = { nextStep: host.agent.inbox.nextStep.length, nextTurn: host.agent.inbox.nextTurn.length }
  const failedItems = [
    { kind: 'goal', text: '给订单页出导出方案' },
    { kind: 'outcome', text: '只导出勾选行' },
    { kind: 'boundary', text: '不含手机号' },
    { kind: 'boundary', text: '不含手机号' },
  ]
  const failed = await host.tool({ action: 'propose', baseRev: firstRead.rev, items: failedItems }, { callId: 'call-bad-draft' })
  assert.equal(failed.ok, false)
  assert.match(failed.error.message, /An equivalent item already exists/u)
  assert.equal(JSON.stringify(host.state), stateBeforeFailure, 'the failed propose leaves intent data untouched')
  assert.equal(host.state.items.length, 0)
  assert.equal(host.state.operations.length, 0)
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.calls.steered.length, 0)
  assert.deepEqual(
    { nextStep: host.agent.inbox.nextStep.length, nextTurn: host.agent.inbox.nextTurn.length },
    inboxBefore,
    'no new turn or queued message is created',
  )
  assert.equal(host.seq, seqBeforeFailure + 2, 'only the failed call/result log pair is appended')
  // What the model should say is not observable here; the fixture proves the host keeps the draft unrecorded and quiet.
  const reread = await host.tool({ action: 'read' })
  const payload = JSON.parse(reread.value.message)
  assert.deepEqual(payload.items, [])
  assert.equal(payload.receipt, null)
  assert.equal(payload.proposals.length, 0)
  // The existing human command can still record the goal by hand.
  const manual = await host.command({
    action: 'edit', opId: 'op-manual-goal', baseRev: host.state.rev, value: { kind: 'goal', text: '手工填写的目标' },
  })
  assert.equal(manual.kind, 'success')
  assert.equal(host.state.items.length, 1)
  assert.equal(host.state.items[0].text, '手工填写的目标')
  assert.equal(host.state.items[0].source, 'confirmed')
  assert.equal(host.state.items[0].locked, true)
  validate(host.state)
})

test('a stale first draft is retried once after one re-read when no goal appeared and the task is unchanged', async () => {
  const host = createHost()
  host.startRequest('给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码')
  const firstRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.deepEqual(firstRead.items, [])
  // A concurrent human change bumps rev without creating a goal.
  const modeChanged = await host.command({ action: 'mode', opId: 'op-mode-race', baseRev: host.state.rev, value: 'deep' })
  assert.equal(modeChanged.kind, 'success')
  assert.equal(host.state.rev, firstRead.rev + 1)
  assert.deepEqual(host.state.items, [])
  const draftItems = [
    { kind: 'goal', text: '给订单页出导出方案' },
    { kind: 'outcome', text: '只导出勾选行' },
    { kind: 'boundary', text: '不含手机号' },
    { kind: 'boundary', text: '不写代码' },
    { kind: 'criterion', text: '用样例核对当前导出范围和列是否符合要求' },
  ]
  const stale = await host.tool({ action: 'propose', baseRev: firstRead.rev, items: draftItems }, { callId: 'call-stale-draft' })
  assert.equal(stale.ok, false)
  assert.match(stale.error.message, /Intent changed since it was read; call intent_alignment read and retry/u)
  assert.deepEqual(host.state.items, [])
  // Simulated guided sequence: one re-read confirms no goal and the same clear task, then one propose retry with the fresh rev.
  const secondRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(secondRead.rev, host.state.rev)
  assert.deepEqual(secondRead.items, [])
  assert.equal(secondRead.hasRequest, true)
  const retried = await host.tool({ action: 'propose', baseRev: secondRead.rev, items: draftItems }, { callId: 'call-retry-draft' })
  assert.equal(retried.ok, true)
  assert.equal(host.state.items.length, 5)
  const verified = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.deepEqual(verified.items.map(item => item.kind), draftItems.map(item => item.kind))
  assert.deepEqual(verified.items.map(item => item.text), draftItems.map(item => item.text))
  assert.equal(verified.items.every(item => item.source === 'ai' && item.locked === false), true)
  assert.equal(verified.proposals.length, 0)
  assert.equal(verified.receipt, null)
  validate(host.state)
})

test('when a stale propose is followed by a re-read that shows a concurrent goal, first creation stops and that goal stays', async () => {
  const host = createHost()
  host.startRequest('给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码')
  const firstRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.deepEqual(firstRead.items, [])
  const concurrent = await host.tool({
    action: 'propose', baseRev: firstRead.rev, items: [{ kind: 'goal', text: '并发的目标' }],
  }, { callId: 'call-concurrent-draft' })
  assert.equal(concurrent.ok, true)
  const stale = await host.tool({
    action: 'propose', baseRev: firstRead.rev, items: [{ kind: 'goal', text: '迟到的目标' }],
  }, { callId: 'call-late-draft' })
  assert.equal(stale.ok, false)
  assert.match(stale.error.message, /Intent changed since it was read/u)
  // Simulated guided sequence: the single re-read now shows a goal, so no retry propose is issued.
  const reread = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(reread.items.length, 1)
  assert.equal(reread.items[0].text, '并发的目标')
  assert.equal(reread.items[0].source, 'ai')
  assert.equal(reread.items[0].locked, false)
  assert.equal(reread.proposals.length, 0)
  assert.equal(host.state.items.length, 1)
  assert.equal(host.state.items[0].text, '并发的目标')
  assert.equal(host.state.proposals.length, 0)
  assert.equal(host.calls.injected.length, 0)
  assert.equal(host.calls.steered.length, 0)
  validate(host.state)
})

test('tool ack requires entered delivery and matching changeId/contentRev, then updates only receipt', async () => {
  const host = createHost()
  host.startRequest()
  await host.command({ action: 'edit', opId: 'op-g', baseRev: host.state.rev, value: { kind: 'goal', text: '只交付方案' } })
  const message = host.calls.injected[0]
  const receipt = host.state.receipt
  const args = {
    action: 'ack', baseRev: host.state.rev, contentRev: host.state.contentRev,
    changeId: receipt.changeId, impact: 'stop implementation; keep the plan; existing draft is unaffected',
  }
  // Not yet entered: rejected and nothing changes.
  const before = host.state
  const early = await host.tool(args, { callId: 'call-ack-early' })
  assert.equal(early.ok, false)
  assert.match(early.error.message, /not entered model input/u)
  assert.equal(host.state.receipt.phase, 'queued')
  assert.equal(host.state.receipt.impact, undefined)
  assert.equal(host.state.rev, before.rev)
  // Deliver the injected message then acknowledge.
  host.deliver(message)
  assert.equal(host.state.receipt.phase, 'entered')
  const acked = await host.tool({ ...args, baseRev: host.state.rev }, { callId: 'call-ack-1' })
  assert.equal(acked.ok, true)
  assert.match(acked.value.message, /Submitted acknowledgment/u)
  assert.equal(acked.value.meta.action, 'ack')
  assert.equal(acked.value.meta.callId, 'call-ack-1')
  assert.equal(host.state.receipt.phase, 'acknowledged')
  assert.equal(host.state.receipt.impact, args.impact)
  assert.equal(host.state.contentRev, before.contentRev)
  assert.equal(host.state.rev, before.rev)
  // A late ack with the old changeId after a content edit is rejected.
  await host.command({ action: 'edit', opId: 'op-g2', baseRev: host.state.rev, itemId: host.state.items[0].id, value: '只交付方案，不写实现' })
  const changed = host.state
  const stale = await host.tool({
    ...args, baseRev: changed.rev, contentRev: changed.contentRev,
  }, { callId: 'call-ack-2' })
  assert.equal(stale.ok, false)
  assert.equal(host.state.receipt.phase, 'queued')
  assert.equal(host.state.receipt.changeId, changed.receipt.changeId)
})

test('tool check records evidence, downgrades missing evidence, and rejects old contentRev', async () => {
  const host = createHost()
  host.startRequest()
  await host.command({ action: 'edit', opId: 'op-g', baseRev: host.state.rev, value: { kind: 'goal', text: '导出方案' } })
  await host.command({ action: 'edit', opId: 'op-c', baseRev: host.state.rev, value: { kind: 'criterion', text: '导出样本不含手机号列' } })
  const criterion = host.state.items.find(item => item.kind === 'criterion')
  const checked = await host.tool({
    action: 'check', baseRev: host.state.rev, contentRev: host.state.contentRev,
    checks: [{ criterionId: criterion.id, result: 'met', evidence: 'file:export.csv column list has no phone' }],
  }, { callId: 'call-check-1' })
  assert.equal(checked.ok, true)
  assert.match(checked.value.message, /Submitted checks/u)
  assert.equal(checked.value.meta.action, 'check')
  assert.equal(host.state.checks[0].result, 'met')
  assert.equal(host.state.checks[0].revision, host.state.contentRev)
  assert.match(host.state.checks[0].evidence, /export\.csv/u)
  // Missing evidence downgrades to unverified instead of overclaiming.
  const downgraded = await host.tool({
    action: 'check', baseRev: host.state.rev, contentRev: host.state.contentRev,
    checks: [{ criterionId: criterion.id, result: 'missed' }],
  }, { callId: 'call-check-2' })
  assert.equal(downgraded.ok, true)
  assert.equal(host.state.checks[0].result, 'unverified')
  assert.equal(host.state.checks[0].evidence, undefined)
  // An old contentRev is rejected before logging a success.
  const stale = await host.tool({
    action: 'check', baseRev: host.state.rev, contentRev: host.state.contentRev - 1,
    checks: [{ criterionId: criterion.id, result: 'met', evidence: 'old' }],
  }, { callId: 'call-check-3' })
  assert.equal(stale.ok, false)
  assert.match(stale.error.message, /Content changed/u)
  assert.equal(host.state.checks[0].result, 'unverified')
})

test('tool and command authority checks reject subagents and missing root verification', async () => {
  const subHost = createHost({ rootOf: () => ({ id: 'parent-session' }) })
  subHost.startRequest()
  const read = await subHost.tool({ action: 'read' }, { log: false })
  assert.equal(read.ok, false)
  assert.match(read.error.message, /cannot change intent/u)
  const write = await subHost.tool({ action: 'propose', baseRev: subHost.state.rev, items: [{ kind: 'goal', text: 'x' }] }, { log: false })
  assert.equal(write.ok, false)
  assert.match(write.error.message, /cannot change intent/u)
  assert.equal(subHost.state.items.length, 0)
  const missing = createHost({ subagents: 'missing' })
  missing.startRequest()
  const unavailable = await missing.tool({ action: 'read' }, { log: false })
  assert.equal(unavailable.ok, false)
})

test('tool ignores signals that abort before a write and hides opId from its parameters', async () => {
  const host = createHost()
  host.startRequest()
  const controller = new AbortController()
  controller.abort()
  const result = await host.tool({
    action: 'propose', baseRev: host.state.rev, items: [{ kind: 'goal', text: 'x' }],
  }, { signal: controller.signal, log: false })
  assert.equal(result.ok, false)
  assert.match(result.error.message, /cancelled/u)
  assert.equal(host.state.items.length, 0)
  const before = JSON.stringify(host.state)
  const forbidden = await host.tool({ action: 'edit', baseRev: host.state.rev, value: 'x' }, { log: false })
  assert.equal(forbidden.ok, false)
  assert.equal(JSON.stringify(host.state), before)
  const injectedOpId = await host.tool({ action: 'propose', baseRev: host.state.rev, items: [], opId: 'forged' }, { log: false })
  assert.equal(injectedOpId.ok, false)
  assert.equal(Object.hasOwn(host.toolDef.parameters.properties, 'opId'), false)
  await assert.rejects(
    toolDefCheck(host),
    /requires a session/u,
  )
})

function toolDefCheck(host) {
  return host.toolDef.execute({ action: 'read' }, { callId: 'c', signal: new AbortController().signal })
}

test('index.apply awaits projection registration before exposing command and tool', async () => {
  assert.equal(pluginName, 'dsh-myintent')
  assert.deepEqual(hostInject, ['sessionProjections', 'commands', 'tools', 'systemPrompt'])
  const logs = []
  const makeCtx = (missing) => {
    const handle = { stateOf: () => createEmptyState() }
    const services = {
      sessionProjections: {
        async register() {
          logs.push('projection-start')
          await new Promise(resolve => setImmediate(resolve))
          logs.push('projection-done')
          return handle
        },
      },
      commands: {
        register() { logs.push('command'); return () => {} },
      },
      tools: {
        register() { logs.push('tool'); return () => {} },
      },
      systemPrompt: {
        getSectionOrder() { return 600 },
        section() { logs.push('reminder'); return () => {} },
      },
    }
    const commands = services.commands
    const tools = services.tools
    if (missing === 'tools') delete services.tools
    const disposers = []
    return {
      commands,
      tools,
      get(serviceName) { return services[serviceName] },
      effect(run) {
        const disposer = run()
        if (typeof disposer === 'function') disposers.push(disposer)
        return disposer
      },
      dispose() {
        for (const disposer of disposers.reverse()) disposer()
        disposers.length = 0
      },
    }
  }
  const ctx = makeCtx()
  await applyPlugin(ctx)
  assert.deepEqual(logs, ['projection-start', 'projection-done', 'command', 'tool', 'reminder'])
  await applyPlugin(ctx)
  assert.deepEqual(logs, ['projection-start', 'projection-done', 'command', 'tool', 'reminder'], 'same instance registers once')
  const other = makeCtx()
  await applyPlugin(other)
  assert.deepEqual(logs, ['projection-start', 'projection-done', 'command', 'tool', 'reminder', 'projection-start', 'projection-done', 'command', 'tool', 'reminder'])
  const beforeReload = logs.length
  ctx.dispose()
  await applyPlugin(ctx)
  assert.deepEqual(logs.slice(beforeReload), ['projection-start', 'projection-done', 'command', 'tool', 'reminder'], 'unload releases the lifetime guard for a clean re-register')
  const missing = makeCtx('tools')
  await assert.rejects(() => applyPlugin(missing), /requires sessionProjections, commands, and tools services/u)
  assert.deepEqual(logs.slice(beforeReload + 5), [], 'a failed registration exposes no command, tool, or reminder')
})

test('conditional first-draft reminder follows a root session with no goal yet', async () => {
  const host = createHost()
  assert.equal(host.registry.sections.length, 1)
  const section = host.registry.sections[0]
  assert.equal(section.name, DRAFT_REMINDER_SECTION)
  assert.equal(section.order, 602)
  const context = { session: host.session, scope: { id: 'root' } }
  assert.equal(section.text(context), DRAFT_REMINDER, 'visible at the first step, before DSH commits the user message to the projection')
  assert.equal(section.text({ scope: context.scope }), '', 'no session, no reminder')
  assert.equal(section.text(), '')
  assert.equal(section.text({ session: { id: 'child', header: { delegationDepth: 1 } }, scope: context.scope }), '', 'subagents are not reminded')
  assert.equal(section.text({ session: { id: 'root', header: { delegationDepth: 0 } }, scope: context.scope }), DRAFT_REMINDER)

  host.startRequest()
  assert.equal(section.text(context), DRAFT_REMINDER)
  assert.match(section.text(context), /call intent_alignment read for the current rev, then call propose once before any other tool call/u)
  assert.match(section.text(context), /do not postpone it until after reconnaissance, delegation, or edits/u)
  assert.match(section.text(context), /"action":"propose","baseRev":n,"items":\[\.\.\.\]/u)
  assert.match(section.text(context), /ignore this reminder and do not create a placeholder goal/u)

  const realGet = host.ctx.tools.get
  host.ctx.tools.get = () => undefined
  assert.equal(section.text(context), '', 'the reminder is hidden when the tool is unavailable in scope')
  host.ctx.tools.get = realGet
  const result = await host.tool({
    action: 'propose', baseRev: host.state.rev, items: [{ kind: 'goal', text: '导出方案' }],
  })
  assert.equal(result.ok, true)
  assert.equal(section.text(context), '', 'a recorded goal withdraws the reminder')
})

test('reminder tolerates missing services, read failures, and unknown newer records', () => {
  const tool = { name: TOOL_NAME }
  let disposed = false
  const makeCtx = (stateOf, options = {}) => {
    const registered = []
    const ctx = {
      tools: options.noToolGet ? {} : { get: () => (options.hidden ? undefined : tool) },
      get(serviceName) { return serviceName === 'systemPrompt' ? undefined : undefined },
      effect(run) { return run() },
    }
    if (!options.noSystemPrompt) {
      ctx.systemPrompt = {
        getSectionOrder(name) { return name === 'TEAM_POLICY' ? 600 : undefined },
        section(definition) {
          registered.push(definition)
          return () => { disposed = true }
        },
      }
    }
    registerDraftReminder(ctx, { stateOf })
    return { registered, dispose: () => { disposed = true } }
  }
  const throwing = makeCtx(() => { throw new Error('not adopted') })
  assert.equal(throwing.registered.length, 1)
  assert.equal(throwing.registered[0].text({ session: {}, scope: {} }), '')

  const incompatible = makeCtx(() => ({ hasRequest: true, incompatible: true, items: [] }))
  assert.equal(incompatible.registered[0].text({ session: {}, scope: {} }), '')

  const hidden = makeCtx(() => ({ hasRequest: true, items: [] }), { hidden: true })
  assert.equal(hidden.registered[0].text({ session: {}, scope: {} }), '')

  const fallbackOrder = makeCtx(() => ({ hasRequest: true, items: [] }), { noToolGet: true })
  assert.equal(fallbackOrder.registered[0].order, 602)
  assert.equal(fallbackOrder.registered[0].text({ session: {}, scope: {} }), DRAFT_REMINDER)

  const noService = makeCtx(() => ({ hasRequest: true, items: [] }), { noSystemPrompt: true })
  assert.equal(noService.registered.length, 0)

  let effectDisposer
  let returnedDisposer
  const ctx = {
    tools: { get: () => tool },
    systemPrompt: {
      getSectionOrder: () => 600,
      section() { return () => { effectDisposer = 'section disposed' } },
    },
    effect(run) {
      returnedDisposer = run()
      return returnedDisposer
    },
  }
  registerDraftReminder(ctx, { stateOf: () => ({ hasRequest: true, items: [] }) })
  assert.equal(typeof returnedDisposer, 'function')
  returnedDisposer()
  assert.equal(effectDisposer, 'section disposed')
})

test('config schema keeps evidence pilot opt-in and autoUpdate volatile', () => {
  const defaults = Config({})
  assert.equal(readLive(defaults, 'autoUpdate'), true)
  assert.equal(typeof defaults.autoUpdate?.get, 'function')
  assert.equal(defaults.evidencePilot, false)
  const chosen = Config({ autoUpdate: false, evidencePilot: true })
  assert.equal(readLive(chosen, 'autoUpdate'), false)
  assert.equal(chosen.evidencePilot, true)
})

test('apply registers the evidence pilot only when configured and falls back cleanly without hooks', async () => {
  const makeCtx = (withOn) => {
    const projections = []
    const tools = []
    const sections = []
    const registered = []
    const listeners = {}
    const handle = {
      stateOf: () => createEmptyState(),
      dispose() { registered.push('dispose') },
    }
    const services = {
      sessionProjections: {
        async register(definition) {
          projections.push(definition)
          return handle
        },
      },
      commands: { register() { return () => {} } },
      tools: {
        register(definition) { tools.push(definition); return () => {} },
        get() { return tools[0] },
      },
      systemPrompt: {
        getSectionOrder: () => 600,
        section(definition) { sections.push(definition); return () => {} },
      },
    }
    const ctx = {
      commands: services.commands,
      tools: services.tools,
      systemPrompt: services.systemPrompt,
      get(name) { return services[name] },
      effect(run) { return run() },
      ...(withOn ? {
        on(name, listener) {
          (listeners[name] ??= []).push(listener)
          return () => {
            listeners[name] = listeners[name].filter(item => item !== listener)
          }
        },
      } : {}),
    }
    return { ctx, projections, tools, sections, handle, listeners }
  }

  const pilot = makeCtx(true)
  await applyPlugin(pilot.ctx, { evidencePilot: true })
  assert.equal(pilot.projections.length, 1)
  assert.equal(pilot.projections[0].stateVersion, 3)
  assert.equal(pilot.sections.length, 0, 'pilot mode replaces the first-draft reminder')
  assert.match(pilot.tools[0].guidance.text, /Use intent_alignment only when the user asks to record requirements/u)
  assert.equal(typeof pilot.listeners['agent/pre-step']?.[0], 'function')

  const fallback = makeCtx(false)
  await applyPlugin(fallback.ctx, { evidencePilot: true })
  assert.equal(fallback.projections.length, 2, 'pilot fallback re-registers the classic projection')
  assert.equal(fallback.projections[1].stateVersion, 2)
  assert.equal(fallback.sections.length, 1, 'classic reminder returns with the fallback')
  assert.match(fallback.tools[0].guidance.text, /When the user states a clear task that will produce a deliverable/u)

  const classic = makeCtx(true)
  await applyPlugin(classic.ctx, { evidencePilot: false })
  assert.equal(classic.projections.length, 1)
  assert.equal(classic.projections[0].stateVersion, 2)
  assert.equal(classic.listeners['agent/pre-step'], undefined)
})

test('evidence pilot keeps AI draft semantics and conservatively downgrades old claims', async () => {
  const host = createHost({ pilot: true })
  assert.equal(host.registry.sections.length, 0)
  host.startRequest('给订单页做一份导出方案，只导出勾选行，不含手机号，不写代码')
  const firstRead = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(firstRead.hasRequest, true)
  assert.deepEqual(firstRead.items, [])
  assert.equal(firstRead.advice.v, 1)
  assert.equal(firstRead.advice.needsReview, false)
  assert.equal(firstRead.advice.unavailable, false)
  const items = [
    { kind: 'goal', text: '给订单页出导出方案' },
    { kind: 'outcome', text: '只导出勾选行' },
    { kind: 'boundary', text: '不含手机号' },
    { kind: 'boundary', text: '不写代码' },
    { kind: 'criterion', text: '用样例核对当前导出范围和列是否符合要求' },
  ]
  const proposed = await host.tool({ action: 'propose', baseRev: firstRead.rev, items }, { callId: 'pilot-propose' })
  assert.equal(proposed.ok, true)
  const afterDraft = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.deepEqual(afterDraft.items.map(item => item.kind), items.map(item => item.kind))
  assert.equal(afterDraft.items.every(item => item.source === 'ai' && item.locked === false), true)
  assert.equal(afterDraft.proposals.length, 0)
  const criterionId = afterDraft.items.find(item => item.kind === 'criterion').id
  const checked = await host.tool({
    action: 'check', baseRev: afterDraft.rev, contentRev: afterDraft.contentRev,
    checks: [{ criterionId, result: 'met', evidence: '样例核对当前范围和列符合要求' }],
  }, { callId: 'pilot-check' })
  assert.equal(checked.ok, true)
  const verified = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(verified.checks.find(check => check.criterionId === criterionId).result, 'met')
  assert.equal(verified.advice.needsReview, false)
  assert.deepEqual(verified.advice.priorClaims, [])

  host.emit({
    type: 'user/message',
    data: {
      id: 'human-2', role: 'user', content: [{ type: 'text', text: '改为导出全部订单' }], source: { kind: 'user' },
    },
  })
  const changed = JSON.parse((await host.tool({ action: 'read' })).value.message)
  const degraded = changed.checks.find(check => check.criterionId === criterionId)
  assert.equal(degraded.result, 'unverified')
  assert.equal(degraded.revision, host.state.contentRev)
  assert.equal(degraded.evidence, undefined)
  assert.equal(changed.advice.needsReview, true)
  assert.deepEqual(changed.advice.priorClaims, [{ criterionId, result: 'met' }])
  assert.equal(host.state.checks.find(check => check.criterionId === criterionId).result, 'met',
    'pilot view downgrades without overwriting the stored claim')
  assert.equal(host.state.items.length, items.length, 'viewing changes does not rewrite items')
  validate(host.state)
})

test('evidence pilot reports indirect operation failure and missing receipts without exposing tool data', async () => {
  const host = createHost({ pilot: true })
  host.startRequest('整理合同，不要丢失签名')
  const before = host.state
  host.emit({
    type: 'tool/call',
    data: { callId: 'write-1', name: 'write', arguments: '{"path":"secret.txt"}', turn: 0, step: 0 },
  })
  host.emit({
    type: 'tool/result',
    data: {
      turn: 0, step: 0, isError: true, error: { message: 'hidden failure detail' },
      message: { role: 'tool', toolCallId: 'write-1', isError: true, source: { kind: 'tool', callId: 'write-1' }, content: [] },
    },
  })
  const failed = JSON.parse((await host.tool({ action: 'read' })).value.message)
  assert.equal(failed.advice.attemptIssue, 'error')
  assert.equal(JSON.stringify(failed).includes('secret.txt'), false)
  assert.equal(JSON.stringify(failed).includes('hidden failure detail'), false)
  assert.equal(host.state.rev, before.rev)
  assert.equal(host.state.contentRev, before.contentRev)

  const missing = createHost({ pilot: true })
  missing.startRequest()
  missing.emit({
    type: 'tool/call',
    data: { callId: 'write-2', name: 'write', arguments: '{}', turn: 0, step: 0 },
  })
  missing.emit({ type: 'step/end', data: { turn: 0, step: 0 } })
  const unknown = JSON.parse((await missing.tool({ action: 'read' })).value.message)
  assert.equal(unknown.advice.attemptIssue, 'unknown')
  const unavailable = pilotDefinition.wire.view(pilotDefinition.init({ isSeeded: false }, 1))
  assert.equal(unavailable.advice.unavailable, true)
  assert.equal(unavailable.advice.attemptIssue, 'unknown')
  assert.deepEqual(unavailable.checks, [])
})
