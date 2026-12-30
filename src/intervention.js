/**
 * Host-side interventions for the opt-in evidence pilot.
 *
 * Two channels only:
 *  - `tools/result` keeps a tiny, in-memory classification for the next step;
 *  - `agent/pre-step` appends one fixed, source-attributed reminder to the
 *    admitted messages, after calling `next()` exactly once.
 *
 * No tool is blocked, no result is mutated, no retry or wake is scheduled.
 */

import { authorizeAgent } from './commands.js'
import {
  MAX_PAIRS,
  TARGET_TOOLS,
  categoryOf,
  classifyInput,
  classifyLiveResult,
  combineIssue,
  isPlainObject,
} from './observation.js'

const TARGET_SET = new Set(TARGET_TOOLS)
let adviceCounter = 0

const CHANGE_TEXT = '要求可能变了。只重看相关操作，保留其他约束；在途工作先查状态。'
const ATTEMPT_TEXT = '操作可能未完成。核实相关结果；无法核实时说清缺口，不要声称已完成。'

function service(ctx, name) {
  try {
    return ctx?.[name] ?? ctx?.get?.(name)
  } catch {
    return undefined
  }
}

/** Real host Agent/Session objects are class instances, not plain records. */
function isObjectLike(value) {
  return value !== null && typeof value === 'object'
}

function visibleTool(tools, name, agent) {
  try {
    if (typeof tools.getRegistration === 'function') {
      return tools.getRegistration(name, agent) !== undefined
    }
    if (typeof tools.get === 'function') {
      return tools.get(name, agent) !== undefined
    }
    if (typeof tools.getAll === 'function') {
      const all = tools.getAll(agent)
      return Array.isArray(all) && all.some(tool => tool?.name === name)
    }
  } catch {
    return false
  }
  return false
}

function isRealUserMessage(message) {
  return isPlainObject(message)
    && message.role === 'user'
    && isPlainObject(message.source)
    && message.source.kind === 'user'
}

function isPanelCorrection(messages) {
  return messages.some(message => isPlainObject(message)
    && isPlainObject(message.source)
    && message.source.kind === 'intent-router'
    && message.source.type === 'intent-router/change'
    && message.source.origin === 'user')
}

function adviceMessage(text) {
  adviceCounter += 1
  return {
    id: `ir-advice-${Date.now().toString(36)}-${adviceCounter.toString(36)}`,
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'myintent-advice' },
  }
}

function memoryFor(live, agent) {
  let memory = live.get(agent)
  if (memory === undefined) {
    memory = {
      sessionId: undefined,
      entries: new Map(),
      overflowTurn: undefined,
      deliveredReviewSeq: undefined,
      deliveredRiskKey: undefined,
      pendingChangeReview: undefined,
    }
    live.set(agent, memory)
  }
  const sessionId = agent?.session?.id
  if (memory.sessionId !== sessionId) {
    memory.sessionId = sessionId
    memory.entries.clear()
    memory.overflowTurn = undefined
    memory.deliveredReviewSeq = undefined
    memory.deliveredRiskKey = undefined
    memory.pendingChangeReview = undefined
  }
  return memory
}

function consumeLive(memory, turn, step, settled) {
  let issue = 'none'
  if (!Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return issue
  if (memory.overflowTurn !== undefined && memory.overflowTurn < turn) {
    memory.overflowTurn = undefined
  }
  const settledKeys = new Set()
  if (Array.isArray(settled)) {
    for (const entry of settled) {
      if (isPlainObject(entry) && Number.isSafeInteger(entry.turn)
        && Number.isSafeInteger(entry.step) && typeof entry.callId === 'string') {
        settledKeys.add(`${entry.turn}:${entry.step}:${entry.callId}`)
      }
    }
  }
  for (const [callId, entry] of memory.entries) {
    if (entry.turn < turn) {
      memory.entries.delete(callId)
    } else if (entry.turn === turn && entry.step < step) {
      if (settledKeys.has(`${entry.turn}:${entry.step}:${entry.callId}`)) {
        issue = combineIssue(issue, entry.issue)
      }
      memory.entries.delete(callId)
    }
  }
  if (memory.overflowTurn === turn) {
    issue = combineIssue(issue, 'unknown')
    memory.overflowTurn = undefined
  }
  return issue
}

function riskKey(risk) {
  if (!isPlainObject(risk)) return undefined
  return `${risk.turn}:${risk.seq}:${risk.count}:${risk.kind}`
}

function addAdvice(messages, text) {
  return [...messages, adviceMessage(text)]
}

/**
 * Register the pilot listeners. Returns an idempotent disposer on success and
 * `false` when the host surface is unavailable (caller falls back to classic).
 */
export function registerInterventions(ctx, handle) {
  if (ctx === null || typeof ctx !== 'object' || typeof ctx.on !== 'function') return false
  if (handle === null || typeof handle !== 'object' || typeof handle.stateOf !== 'function') return false
  const tools = service(ctx, 'tools')
  if (tools === undefined || tools === null) return false

  const live = new WeakMap()
  let disposed = false
  const offs = []

  const dispose = () => {
    if (disposed) return
    disposed = true
    for (const off of offs) {
      try {
        if (typeof off === 'function') off()
      } catch {
        // The host owns disposal; a failed unsubscribe must not escape unload.
      }
    }
    offs.length = 0
  }

  const onToolResult = (exec, result) => {
    try {
      if (disposed || !isPlainObject(exec)) return
      const name = exec.name
      if (typeof name !== 'string' || !TARGET_SET.has(name)) return
      const agent = exec.agent
      if (!isObjectLike(agent) || !isObjectLike(agent.session)) return
      if (exec.parent !== undefined || exec.host !== undefined) return
      if (exec.signal !== undefined && exec.signal?.aborted === true) return
      const toolStep = exec.toolStep
      if (!isObjectLike(toolStep)) return
      if (typeof exec.callId !== 'string' || exec.callId.length === 0) return
      const auth = authorizeAgent(ctx, agent)
      if (!auth.ok) return
      if (!visibleTool(tools, name, agent)) return
      const state = handle.stateOf(agent.session)
      if (!isPlainObject(state) || !isPlainObject(state.core) || !isPlainObject(state.watch)) return
      if (state.core.incompatible || state.watch.unavailable) return
      if (!Array.isArray(state.watch.pending)) return
      const bound = state.watch.pending.filter(entry => isPlainObject(entry)
        && entry.callId === exec.callId)
      if (bound.length !== 1) return
      const binding = bound[0]
      if (binding.tool !== name
        || !Number.isSafeInteger(binding.turn)
        || !Number.isSafeInteger(binding.step)) return
      const issue = classifyLiveResult(name, result)
      if (issue === 'returned') return
      const memory = memoryFor(live, agent)
      const previous = memory.entries.get(exec.callId)
      if (previous === undefined && memory.entries.size >= MAX_PAIRS) {
        memory.overflowTurn = binding.turn
      } else {
        memory.entries.set(exec.callId, {
          callId: exec.callId,
          turn: binding.turn,
          step: binding.step,
          category: categoryOf(name),
          issue: previous === undefined ? issue : combineIssue(previous.issue, issue),
        })
      }
    } catch {
      // Observers must never alter or block tool results.
    }
  }

  async function onPreStep(input, next) {
    let decision
    try {
      decision = await next()
    } catch (error) {
      throw error
    }
    try {
      if (disposed || !isPlainObject(input) || !isPlainObject(decision)) return decision
      if (decision.kind === 'reject' || !Array.isArray(decision.messages)) return decision
      const agent = isObjectLike(input.agent) ? input.agent : this
      if (!isObjectLike(agent) || !isObjectLike(agent.session)) return decision
      if (input.signal?.aborted === true) {
        const memory = memoryFor(live, agent)
        memory.entries.clear()
        memory.overflowTurn = undefined
        return decision
      }
      const auth = authorizeAgent(ctx, agent)
      if (!auth.ok) return decision
      const panel = isPanelCorrection(decision.messages)
      let state
      try {
        state = handle.stateOf(agent.session)
      } catch {
        return decision
      }
      if (!isPlainObject(state) || !isPlainObject(state.core) || !isPlainObject(state.watch)) return decision
      const { core, watch } = state
      if (core.incompatible || watch.unavailable === true) return decision
      if (!Array.isArray(watch.pending) || !Array.isArray(watch.settled)) return decision
      const memory = memoryFor(live, agent)
      const turn = input.turn
      const step = input.step
      const userInputs = decision.messages.filter(isRealUserMessage)
      const toolInputs = decision.messages.filter(message => isPlainObject(message) && message.role === 'tool')
      const review = isPlainObject(watch.review) && Number.isSafeInteger(watch.review.seq)
        && Array.isArray(watch.review.criteria) && watch.review.criteria.length > 0
        ? watch.review
        : null
      if (memory.pendingChangeReview !== undefined) {
        if (review !== null && review.seq !== memory.pendingChangeReview.priorSeq) {
          memory.deliveredReviewSeq = review.seq
        }
        memory.pendingChangeReview = undefined
      }
      const turnIsCurrent = Number.isSafeInteger(turn) && Number.isSafeInteger(step) && watch.turn === turn
      const naturalInput = panel || userInputs.length > 0
      const toolContinuation = toolInputs.length > 0 && turnIsCurrent
      const continuation = turnIsCurrent && watch.turnOpen === true
        && watch.stepOpen === false && watch.step > 0 && step > watch.step
      if (!naturalInput && !toolContinuation && !continuation) return decision
      if (decision.messages.some(message => message?.source?.kind === 'myintent-advice')) return decision

      const liveIssue = consumeLive(memory, turn, step, watch.settled)
      const currentChange = userInputs.some(classifyInput)
      const freshReview = review !== null && review.seq !== memory.deliveredReviewSeq
      const changeWanted = !panel && (currentChange || freshReview)

      const risk = isPlainObject(watch.risk) && (watch.risk.kind === 'error' || watch.risk.kind === 'unknown')
        ? watch.risk
        : null
      const key = riskKey(risk)
      const durableWanted = risk !== null && key !== memory.deliveredRiskKey
      const attemptIssue = combineIssue(durableWanted ? risk.kind : 'none', liveIssue)

      if (!changeWanted && attemptIssue === 'none') {
        if (panel && review !== null) memory.deliveredReviewSeq = review.seq
        return decision
      }

      const parts = []
      if (changeWanted) parts.push(CHANGE_TEXT)
      if (attemptIssue !== 'none') parts.push(ATTEMPT_TEXT)
      const messages = addAdvice(decision.messages, parts.join(' '))
      if (changeWanted && review !== null) memory.deliveredReviewSeq = review.seq
      if (panel && review !== null) memory.deliveredReviewSeq = review.seq
      if (currentChange && !panel) memory.pendingChangeReview = { priorSeq: review?.seq ?? null }
      if (durableWanted && key !== undefined) memory.deliveredRiskKey = key
      return { ...decision, messages }
    } catch {
      return decision
    }
  }

  try {
    const offPre = ctx.on('agent/pre-step', onPreStep, { prepend: true })
    if (typeof offPre === 'function') offs.push(offPre)
    const offResult = ctx.on('tools/result', onToolResult)
    if (typeof offResult === 'function') offs.push(offResult)
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => dispose, 'intent-router: interventions')
    } else if (typeof ctx.on === 'function') {
      const offDispose = ctx.on('dispose', dispose)
      if (typeof offDispose === 'function') offs.push(offDispose)
    }
  } catch {
    dispose()
    return false
  }
  return dispose
}
