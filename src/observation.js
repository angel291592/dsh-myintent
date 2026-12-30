/**
 * Experimental, read-only observation layer for MyIntent.
 *
 * The authoritative state is still `contract.decide`; this module only derives
 * bounded, log-replayable risk facts and a conservative client explanation.
 * Nothing here is persisted in user receipts, check markers or session logs.
 */

import {
  effectiveChecks,
  stableStringify,
  stateSchema as coreStateSchema,
  validateView,
} from './contract.js'
import { projectionDefinition } from './projection.js'

export const WATCH_VERSION = 1
export const MAX_PAIRS = 64
export const TARGET_TOOLS = Object.freeze([
  'write',
  'edit',
  'apply_patch',
  'pwsh',
  'job_output',
  'job_kill',
])

const TARGET_SET = new Set(TARGET_TOOLS)
const ADVICE_KEYS = ['v', 'needsReview', 'priorClaims', 'attemptIssue', 'unavailable']
const WATCH_KEYS = [
  'v', 'inheritedLeft', 'turn', 'step', 'turnOpen', 'stepOpen',
  'pending', 'settled', 'overflow', 'risk', 'review', 'unavailable',
]
const RISK_KEYS = ['seq', 'kind', 'turn', 'count']
const REVIEW_KEYS = ['seq', 'criteria']
const PENDING_KEYS = ['seq', 'turn', 'step', 'callId', 'tool', 'category']
const SETTLED_KEYS = [...PENDING_KEYS, 'resultSeq', 'error', 'issue']
const CLAIM_KEYS = ['criterionId', 'result', 'evidence']

function isPlainObject(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonNegInt(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function isPositiveInt(value) {
  return Number.isSafeInteger(value) && value > 0
}

function isBoundedString(value, max = 200) {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every(key => allowed.includes(key))
}

function exactKeys(value, keys) {
  return hasOnlyKeys(value, keys) && keys.every(key => Object.hasOwn(value, key))
}

function categoryOf(tool) {
  if (tool === 'write' || tool === 'edit') return 'file'
  if (tool === 'apply_patch') return 'patch'
  if (tool === 'pwsh') return 'shell'
  if (tool === 'job_output' || tool === 'job_kill') return 'job'
  return 'unknown'
}

function validRisk(risk) {
  if (risk === null) return true
  if (!isPlainObject(risk) || !exactKeys(risk, RISK_KEYS)) return false
  return isNonNegInt(risk.seq)
    && (risk.kind === 'error' || risk.kind === 'unknown')
    && isNonNegInt(risk.turn)
    && isPositiveInt(risk.count)
}

function validReview(review) {
  if (review === null) return true
  if (!isPlainObject(review) || !exactKeys(review, REVIEW_KEYS)) return false
  if (!isNonNegInt(review.seq) || !Array.isArray(review.criteria) || review.criteria.length > 1000) return false
  const seen = new Set()
  for (const id of review.criteria) {
    if (!isBoundedString(id) || seen.has(id)) return false
    seen.add(id)
  }
  return true
}

function validPending(entry) {
  if (!isPlainObject(entry) || !exactKeys(entry, PENDING_KEYS)) return false
  return isNonNegInt(entry.seq)
    && isNonNegInt(entry.turn)
    && isNonNegInt(entry.step)
    && isBoundedString(entry.callId)
    && TARGET_SET.has(entry.tool)
    && entry.category === categoryOf(entry.tool)
}

function validSettled(entry) {
  if (!isPlainObject(entry) || !exactKeys(entry, SETTLED_KEYS)) return false
  return isNonNegInt(entry.seq)
    && isNonNegInt(entry.turn)
    && isNonNegInt(entry.step)
    && isBoundedString(entry.callId)
    && TARGET_SET.has(entry.tool)
    && entry.category === categoryOf(entry.tool)
    && isNonNegInt(entry.resultSeq)
    && typeof entry.error === 'boolean'
    && (entry.issue === 'error' || entry.issue === 'unknown' || entry.issue === 'returned')
}

export function validateWatch(watch) {
  if (!isPlainObject(watch) || !exactKeys(watch, WATCH_KEYS)) throw new Error('Invalid watch')
  if (watch.v !== WATCH_VERSION) throw new Error('Invalid watch version')
  if (!isNonNegInt(watch.inheritedLeft) || !isNonNegInt(watch.turn) || !isNonNegInt(watch.step)) {
    throw new Error('Invalid watch position')
  }
  for (const key of ['turnOpen', 'stepOpen', 'overflow', 'unavailable']) {
    if (typeof watch[key] !== 'boolean') throw new Error('Invalid watch flag')
  }
  if (!Array.isArray(watch.pending) || !Array.isArray(watch.settled)) throw new Error('Invalid watch list')
  if (watch.pending.length > MAX_PAIRS || watch.settled.length > MAX_PAIRS
    || watch.pending.length + watch.settled.length > MAX_PAIRS) throw new Error('Watch overflow')
  if (!watch.pending.every(validPending) || !watch.settled.every(validSettled)) throw new Error('Invalid watch entry')
  if (!validRisk(watch.risk) || !validReview(watch.review)) throw new Error('Invalid watch signal')
  return watch
}

function validAdvice(advice, view) {
  if (!isPlainObject(advice) || !exactKeys(advice, ADVICE_KEYS)) throw new Error('Invalid advice')
  if (advice.v !== 1) throw new Error('Invalid advice version')
  if (typeof advice.needsReview !== 'boolean' || typeof advice.unavailable !== 'boolean') throw new Error('Invalid advice flag')
  if (!['none', 'error', 'unknown'].includes(advice.attemptIssue)) throw new Error('Invalid attempt issue')
  if (!Array.isArray(advice.priorClaims) || advice.priorClaims.length > 1000) throw new Error('Invalid prior claims')
  const criteria = new Set(view.items.filter(item => item.kind === 'criterion').map(item => item.id))
  const seen = new Set()
  for (const claim of advice.priorClaims) {
    if (!isPlainObject(claim) || !hasOnlyKeys(claim, CLAIM_KEYS)) throw new Error('Invalid prior claim')
    if (!Object.hasOwn(claim, 'criterionId') || !Object.hasOwn(claim, 'result')) throw new Error('Invalid prior claim fields')
    if (!criteria.has(claim.criterionId) || seen.has(claim.criterionId)) throw new Error('Unknown prior claim criterion')
    if (claim.result !== 'met' && claim.result !== 'missed') throw new Error('Invalid prior claim result')
    if (Object.hasOwn(claim, 'evidence') && typeof claim.evidence !== 'string') throw new Error('Invalid prior claim evidence')
    seen.add(claim.criterionId)
  }
  if (advice.priorClaims.length > 0 && advice.needsReview !== true) throw new Error('Invalid advice consistency')
  return advice
}

export const pilotViewSchema = {
  parse(value) {
    if (!isPlainObject(value)) throw new Error('Invalid view')
    const { advice, ...base } = value
    validateView(base)
    validAdvice(advice, base)
    return value
  },
}

export const pilotStateSchema = {
  parse(value) {
    if (!isPlainObject(value) || !exactKeys(value, ['core', 'watch'])) throw new Error('Invalid pilot state')
    coreStateSchema.parse(value.core)
    validateWatch(value.watch)
    return value
  },
}

/**
 * Conservative, auditable prefix classifier. It only recognizes a small set of
 * clear directive openings; a hit means "possibly changed", never permission.
 */
export function classifyInput(message) {
  if (!isPlainObject(message) || message.role !== 'user' || !isPlainObject(message.source)
    || message.source.kind !== 'user') return false
  const content = message.content
  if (!Array.isArray(content) || content.length === 0) return false
  let text = ''
  for (const block of content) {
    if (!isPlainObject(block) || block.type !== 'text' || typeof block.text !== 'string') return false
    if (text.length > 0) text += '\n'
    text += block.text
  }
  const trimmed = text.trim()
  if (trimmed.length === 0) return false
  if (/```|`[^`]*`|^\s*>/m.test(text)) return false
  if (/(如果|假如|假设|是否|能否|可否|怎么|为什么|何为|什么叫|是不是|可不可以|该不该|要不要|会不会|有没有|对吗|好吗)/.test(trimmed)) return false
  if (/(if|whether|suppose|assuming|should i|can i|could i|would it|is it|what if|do you|does it|did i|why|how about)\b/i.test(trimmed)) return false
  if (/吗\s*[？?]?/.test(trimmed) || /[？?]/.test(trimmed)) return false
  if (/(不要不|不能不|不可不|不得不|不是不|并非不|不无|非不|不要停|不要停止|不要再停|别停)/.test(trimmed)) return false
  if (/\b(do not stop|don't stop|not impossible|cannot not|not fail to|don't stop)\b/i.test(trimmed)) return false
  if (/^(?:[(（\[【]?\s*)?(?:更正|纠正)\s*[：:]/.test(trimmed)) return true
  if (/^(?:改为|改成|撤回|取消|暂停|先暂停|不要再|不用再|别再|不再|改做|换成)/.test(trimmed)) return true
  if (/^(?:correction|corrected)\s*[:：,]|^(?:instead|rather than|stop|pause|cancel|withdraw|retract|never mind|no longer|do not|don't|switch to|change to|hold off)\b/i.test(trimmed)) return true
  return false
}

function eventSeq(event) {
  return isPlainObject(event) && isNonNegInt(event.seq) ? event.seq : 0
}

function severity(left, right) {
  if (left === 'error' || right === 'error') return 'error'
  if (left === 'unknown' || right === 'unknown') return 'unknown'
  return 'none'
}

function recordRisk(watch, kind, seq, turn = watch.turn) {
  const previous = watch.risk
  const combined = previous ? severity(previous.kind, kind) : kind
  return {
    ...watch,
    risk: {
      seq,
      kind: combined,
      turn,
      count: previous ? previous.count + 1 : 1,
    },
  }
}

function clearedWatch(watch, inheritedLeft = watch.inheritedLeft) {
  return {
    v: WATCH_VERSION,
    inheritedLeft: isNonNegInt(inheritedLeft) ? inheritedLeft : 0,
    turn: 0,
    step: 0,
    turnOpen: false,
    stepOpen: false,
    pending: [],
    settled: [],
    overflow: false,
    risk: null,
    review: null,
    unavailable: watch.unavailable,
  }
}

function unavailableWatch(watch) {
  if (watch.unavailable && watch.pending.length === 0 && watch.settled.length === 0
    && watch.risk === null && watch.review === null && !watch.overflow) return watch
  return { ...clearedWatch(watch), unavailable: true }
}

function validHeader(header, inheritedEventCount = 0) {
  if (!isNonNegInt(inheritedEventCount)) return false
  if (header === undefined) return inheritedEventCount === 0
  if (!isPlainObject(header)) return false
  if (header.isSeeded !== undefined && typeof header.isSeeded !== 'boolean') return false
  if (header.isSeeded === false && inheritedEventCount > 0) return false
  if (header.version !== undefined && !isPositiveInt(header.version)) return false
  if (header.id !== undefined && !isBoundedString(header.id, 200)) return false
  return true
}

function initialWatch(header, inheritedEventCount) {
  const count = inheritedEventCount === undefined ? 0 : inheritedEventCount
  if (!validHeader(header, count)) {
    return { ...clearedWatch({ unavailable: true }), unavailable: true }
  }
  return {
    v: WATCH_VERSION,
    inheritedLeft: count,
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
  }
}

function isSeed(event) {
  return isPlainObject(event) && event.type === 'session/end-seed'
    && isPlainObject(event.data) && event.data.inherited === true
}

function isAcceptedRestart(prevCore, core, event) {
  if (!isPlainObject(event) || event.type !== 'agent/inbox/spliced' || !isPlainObject(event.data)) return false
  const inserted = Array.isArray(event.data.inserted) ? event.data.inserted : []
  const restart = inserted.some(message => isPlainObject(message)
    && isPlainObject(message.source)
    && message.source.kind === 'intent-router'
    && message.source.type === 'intent-router/change'
    && isPlainObject(message.source.request)
    && message.source.request.action === 'restart')
  return restart && (core.contentRev > prevCore.contentRev || core.rev > prevCore.rev)
}

function criterionIdsOf(core) {
  return new Set(core.items.filter(item => item.kind === 'criterion').map(item => item.id))
}

function markReview(watch, core, event) {
  const ids = criterionIdsOf(core)
  const existing = (watch.review?.criteria ?? []).filter(id => ids.has(id))
  const checked = core.checks
    .filter(check => (check.result === 'met' || check.result === 'missed') && ids.has(check.criterionId))
    .map(check => check.criterionId)
  const merged = [...existing]
  for (const id of checked) if (!merged.includes(id)) merged.push(id)
  if (merged.length === 0) return watch.review === null ? watch : { ...watch, review: null }
  if (merged.length > 1000) return unavailableWatch(watch)
  return { ...watch, review: { seq: eventSeq(event), criteria: merged } }
}

function cleanupReview(watch, prevCore, core) {
  if (watch.review === null) return watch
  const ids = criterionIdsOf(core)
  const next = watch.review.criteria.filter(id => {
    if (!ids.has(id)) return false
    const before = prevCore.checks.find(check => check.criterionId === id)
    const after = core.checks.find(check => check.criterionId === id)
    if (!after) return false
    if (!before) return false
    return stableStringify(before) === stableStringify(after)
  })
  if (next.length === watch.review.criteria.length) return watch
  return { ...watch, review: next.length === 0 ? null : { ...watch.review, criteria: next } }
}

function addPending(watch, entry, seq) {
  if (watch.pending.some(p => p.callId === entry.callId)
    || watch.settled.some(p => p.callId === entry.callId)) {
    return recordRisk(watch, 'unknown', seq)
  }
  if (watch.pending.length + watch.settled.length >= MAX_PAIRS) {
    return { ...recordRisk(watch, 'unknown', seq), overflow: true }
  }
  return { ...watch, pending: [...watch.pending, entry] }
}

function applyToolCall(watch, event) {
  const data = event.data
  const seq = eventSeq(event)
  if (!isPlainObject(data)) return recordRisk(watch, 'unknown', seq)
  if (typeof data.name !== 'string' || !TARGET_SET.has(data.name)) return watch
  if (!isBoundedString(data.callId) || !isNonNegInt(data.turn) || !isNonNegInt(data.step)) {
    return recordRisk(watch, 'unknown', seq)
  }
  let next = watch
  if (watch.stepOpen && (data.turn !== watch.turn || data.step !== watch.step)) {
    next = recordRisk(next, 'unknown', seq)
  }
  return addPending(next, {
    seq,
    turn: data.turn,
    step: data.step,
    callId: data.callId,
    tool: data.name,
    category: categoryOf(data.name),
  }, seq)
}

function consumePending(watch, match) {
  return {
    ...watch,
    pending: watch.pending.filter(entry => !match(entry)),
  }
}

function applyToolResult(watch, event) {
  const data = event.data
  const seq = eventSeq(event)
  if (!isPlainObject(data)) {
    return watch.pending.length > 0 ? recordRisk(watch, 'unknown', seq) : watch
  }
  const message = isPlainObject(data.message) ? data.message : undefined
  const callId = message?.toolCallId
  const matches = isBoundedString(callId)
    ? watch.pending.filter(entry => entry.callId === callId)
    : []
  if (matches.length === 0 && !watch.settled.some(entry => isBoundedString(callId) && entry.callId === callId)) {
    // Results for unrelated tools are normal log noise. A missing receipt for a
    // pending target call is recorded at the step/turn boundary, not guessed here.
    return watch
  }
  const validShape = message !== undefined
    && message.role === 'tool'
    && isPlainObject(message.source)
    && message.source.kind === 'tool'
    && isBoundedString(callId)
    && message.source.callId === callId
    && isNonNegInt(data.turn)
    && isNonNegInt(data.step)
  if (!validShape) {
    const next = consumePending(watch, entry => entry.callId === callId)
    return recordRisk(next, 'unknown', seq)
  }
  if (matches.length !== 1) {
    if (matches.length > 1) {
      return recordRisk(consumePending(watch, entry => entry.callId === callId), 'unknown', seq)
    }
    if (watch.settled.some(entry => entry.callId === callId)) {
      return recordRisk(watch, 'unknown', seq)
    }
    return watch
  }
  const pending = matches[0]
  if (pending.turn !== data.turn || pending.step !== data.step) {
    return recordRisk(consumePending(watch, entry => entry.callId === callId), 'unknown', seq)
  }
  const error = data.isError === true || data.error !== undefined || message.isError === true
  const settled = {
    ...pending,
    resultSeq: seq,
    error,
    issue: error ? 'error' : 'returned',
  }
  const next = consumePending(watch, entry => entry.callId === callId)
  const withEntry = { ...next, settled: [...next.settled, settled] }
  return error ? recordRisk(withEntry, 'error', seq) : withEntry
}

function observe(prevWatch, prevCore, core, event) {
  if (!isPlainObject(event) || typeof event.type !== 'string') return prevWatch
  if (prevWatch.unavailable) return prevWatch
  if (core.incompatible) return unavailableWatch(prevWatch)

  let watch = prevWatch
  if (watch.inheritedLeft > 0) {
    const left = watch.inheritedLeft - 1
    if (left === 0 || isSeed(event)) {
      return clearedWatch(watch, isSeed(event) ? 0 : left)
    }
    return { ...watch, inheritedLeft: left }
  }
  if (isSeed(event)) return clearedWatch(watch)
  if (isAcceptedRestart(prevCore, core, event)) return clearedWatch(watch)

  if (core.contentRev !== prevCore.contentRev && watch.review !== null) {
    watch = { ...watch, review: null }
  }

  if (event.type === 'user/message') {
    const message = isPlainObject(event.data) && isPlainObject(event.data.message)
      ? event.data.message
      : event.data
    if (isPlainObject(message) && classifyInput(message)) {
      watch = markReview(watch, core, event)
    }
    return cleanupReview(watch, prevCore, core)
  }

  switch (event.type) {
    case 'turn/start': {
      const turn = isPlainObject(event.data) && isNonNegInt(event.data.turn) ? event.data.turn : watch.turn
      const leftover = watch.pending.length > 0
      watch = {
        ...watch,
        turn,
        step: 0,
        turnOpen: true,
        stepOpen: false,
        pending: [],
        settled: [],
        overflow: false,
        risk: null,
      }
      if (leftover) watch = recordRisk(watch, 'unknown', eventSeq(event), turn)
      break
    }
    case 'turn/end': {
      if (watch.pending.length > 0) watch = recordRisk(watch, 'unknown', eventSeq(event))
      watch = { ...watch, turnOpen: false, stepOpen: false, pending: [], settled: [], overflow: false }
      break
    }
    case 'step/start': {
      const data = event.data
      if (!isPlainObject(data) || !isNonNegInt(data.turn) || !isNonNegInt(data.step)) {
        watch = recordRisk({ ...watch, pending: [], settled: [], stepOpen: false, overflow: false }, 'unknown', eventSeq(event))
        break
      }
      const leftover = watch.pending.length > 0
      watch = {
        ...watch,
        turn: data.turn,
        step: data.step,
        turnOpen: true,
        stepOpen: true,
        pending: [],
        settled: [],
        overflow: false,
      }
      if (leftover) watch = recordRisk(watch, 'unknown', eventSeq(event), data.turn)
      break
    }
    case 'step/end': {
      const data = event.data
      if (watch.pending.length > 0) watch = recordRisk(watch, 'unknown', eventSeq(event))
      if (!isPlainObject(data) || !isNonNegInt(data.turn) || !isNonNegInt(data.step)) {
        watch = recordRisk(watch, 'unknown', eventSeq(event))
      }
      watch = { ...watch, stepOpen: false, pending: [] }
      break
    }
    case 'tool/call':
      watch = applyToolCall(watch, event)
      break
    case 'tool/result':
      watch = applyToolResult(watch, event)
      break
    default:
      break
  }
  return cleanupReview(watch, prevCore, core)
}

function degradeChecks(core, watch) {
  let effective
  try {
    effective = effectiveChecks(core)
  } catch {
    return {
      checks: [],
      checksBlocked: false,
      advice: { v: 1, needsReview: false, priorClaims: [], attemptIssue: 'unknown', unavailable: true },
    }
  }
  const unavailable = Boolean(core.incompatible) || watch.unavailable
  const criteria = criterionIdsOf(core)
  const reviewIds = unavailable || watch.review === null
    ? []
    : watch.review.criteria.filter(id => criteria.has(id))
  const reviewSet = new Set(reviewIds)
  const priorClaims = []
  if (!unavailable && !effective.checksBlocked) {
    for (const check of effective.checks) {
      if ((check.result === 'met' || check.result === 'missed') && reviewSet.has(check.criterionId)) {
        priorClaims.push({
          criterionId: check.criterionId,
          result: check.result,
          ...(check.evidence === undefined ? {} : { evidence: check.evidence }),
        })
      }
    }
  }
  const checks = effective.checks.map(check => {
    if (unavailable || reviewSet.has(check.criterionId)) {
      return { criterionId: check.criterionId, revision: core.contentRev, result: 'unverified' }
    }
    return check
  })
  let attemptIssue = 'none'
  if (unavailable) attemptIssue = 'unknown'
  else if (watch.risk) attemptIssue = watch.risk.kind
  return {
    checks,
    checksBlocked: Boolean(effective.checksBlocked),
    advice: {
      v: 1,
      needsReview: !unavailable && reviewIds.length > 0,
      priorClaims,
      attemptIssue,
      unavailable,
    },
  }
}

/** Explain checks conservatively without mutating the authoritative state. */
export function explain(core, watch) {
  if (!isPlainObject(core) || !isPlainObject(watch)) {
    return degradeChecks({ incompatible: true, contentRev: 0, items: [], checks: [] }, { unavailable: true, review: null, risk: null })
  }
  try {
    validateWatch(watch)
  } catch {
    return degradeChecks(core, { unavailable: true, review: null, risk: null })
  }
  if (watch.unavailable || core.incompatible) return degradeChecks(core, watch)
  return degradeChecks(core, watch)
}

function fallbackView() {
  return {
    checks: [],
    checksBlocked: false,
    advice: { v: 1, needsReview: false, priorClaims: [], attemptIssue: 'unknown', unavailable: true },
  }
}

const viewCache = new WeakMap()
const previousView = new WeakMap()

/** Pilot view = original view + conservative checks + fixed advice shape. */
export function view(state) {
  const cached = viewCache.get(state)
  if (cached !== undefined) return cached
  const base = projectionDefinition.wire.view(state.core)
  let explained
  try {
    explained = explain(state.core, state.watch)
  } catch {
    explained = fallbackView()
  }
  const next = {
    ...base,
    checks: explained.checks,
    ...(explained.checksBlocked ? { checksBlocked: true } : {}),
    advice: explained.advice,
  }
  if (next.checksBlocked === undefined) delete next.checksBlocked
  const previous = previousView.get(state)
  if (previous !== undefined && stableStringify(previous) === stableStringify(next)) {
    viewCache.set(state, previous)
    return previous
  }
  viewCache.set(state, next)
  return next
}

export const pilotDefinition = Object.freeze({
  key: 'intentRouter',
  stateVersion: 3,
  stateSchema: pilotStateSchema,
  init(header, inheritedEventCount) {
    const core = projectionDefinition.init(header, inheritedEventCount)
    return { core, watch: initialWatch(header, inheritedEventCount) }
  },
  apply(prev, event) {
    const core = projectionDefinition.apply(prev.core, event)
    let watch
    try {
      watch = observe(prev.watch, prev.core, core, event)
    } catch {
      watch = unavailableWatch(prev.watch)
    }
    if (core === prev.core && watch === prev.watch) return prev
    const next = { core, watch }
    previousView.set(next, view(prev))
    return next
  },
  wire: {
    viewSchema: pilotViewSchema,
    view,
    summary: false,
  },
})

function statusIssue(status) {
  if (status === 'failed') return 'error'
  if (status === 'killed') return 'unknown'
  if (status === 'running' || status === 'stopping') return 'unknown'
  if (status === 'completed') return 'returned'
  return 'unknown'
}

/**
 * Classify a live tool result without retaining its value or output text.
 * Only a small closed vocabulary leaves this function.
 */
export function classifyLiveResult(tool, result) {
  if (!isPlainObject(result)) return 'unknown'
  if (result.isError === true || result.error !== undefined) return 'error'
  const value = result.value
  if (!isPlainObject(value)) return 'unknown'
  if (tool === 'write' || tool === 'edit') return 'returned'
  if (tool === 'apply_patch') {
    if (value.phase !== 'commit' || value.cancelled === true
      || !Array.isArray(value.operations) || value.operations.length === 0) return 'unknown'
    return value.operations.every(operation => isPlainObject(operation) && operation.status === 'completed')
      ? 'returned'
      : 'unknown'
  }
  if (tool === 'pwsh') {
    if (value.kind === 'background' || value.kind === 'promoted') return 'unknown'
    if (value.kind !== 'foreground') return 'unknown'
    if (value.timedOut === true || value.aborted === true || value.signal !== null && value.signal !== undefined
      || value.stopped !== undefined || value.sandbox?.runnerFailed === true || value.sandbox?.denied === true) {
      return 'error'
    }
    if (value.exitCode === 0) return 'returned'
    if (Number.isSafeInteger(value.exitCode) && value.exitCode !== 0) return 'error'
    return 'unknown'
  }
  if (tool === 'job_output') {
    if (!isPlainObject(value.job)) return 'unknown'
    return statusIssue(value.job.status)
  }
  if (tool === 'job_kill') {
    if (value.outcome === 'cancellation-requested') return 'unknown'
    if (value.outcome === 'already-finished') {
      if (!isPlainObject(value.job)) return 'unknown'
      return statusIssue(value.job.status)
    }
    return 'unknown'
  }
  return 'unknown'
}

export function combineIssue(left, right) {
  return severity(left, right)
}

export { isPlainObject, categoryOf }
