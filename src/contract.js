/**
 * Brittle-free dsh-myintent state contract.
 *
 * Everything in this file is plain JSON and synchronous: the Host projection,
 * the human command path and the agent tool path all share `decide()` so that
 * replaying a session log re-derives exactly the same business state.
 */

export const PROJECTION_KEY = 'intentRouter';
export const STATE_VERSION = 2;

export const MODES = Object.freeze(['deep', 'balance', 'low'])
export const ITEM_KINDS = Object.freeze(['goal', 'outcome', 'boundary', 'criterion', 'question'])
export const ITEM_SOURCES = Object.freeze(['user', 'confirmed', 'verified', 'ai'])
export const RECEIPT_PHASES = Object.freeze(['queued', 'entered', 'acknowledged', 'unanswered', 'undelivered'])
export const HUMAN_ACTIONS = Object.freeze([
  'edit', 'confirm', 'reject', 'accept', 'remove', 'undo', 'restart', 'mode', 'resend', 'feedback', 'retryFeedback',
])
export const AI_ACTIONS = Object.freeze(['propose', 'ack', 'check', 'report', 'respond'])
export const ALL_ACTIONS = Object.freeze([...HUMAN_ACTIONS, ...AI_ACTIONS])

export const DEFAULT_WHY = 'proposed-change'
export const MESSAGE_PREFIX = 'ir-'
export const CHANGE_PREFIX = 'chg-'

/** Canonical Host-to-UI error copy; the Client maps these exact strings to its locale. */
export const HOST_ERROR_TEXT = Object.freeze({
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
})

const MAX_ID = 200
const MAX_TEXT = 1_000_000

class ValidationError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ValidationError'
  }
}

function fail(message) {
  throw new ValidationError(message)
}

function isPlainObject(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function assertPlainObject(value, path) {
  if (!isPlainObject(value)) fail(`${path} must be a plain object`)
  return value
}

function assertKeys(object, allowed, required, path) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) fail(`${path} has unknown field "${key}"`)
  }
  for (const key of required) {
    if (!Object.hasOwn(object, key) || object[key] === undefined) fail(`${path}.${key} is required`)
  }
}

function assertString(value, path, { allowEmpty = false, max = MAX_TEXT } = {}) {
  if (typeof value !== 'string') fail(`${path} must be a string`)
  if (!allowEmpty && value.trim().length === 0) fail(`${path} must not be blank`)
  if (value.length > max) fail(`${path} is too long`)
  return value
}

function assertId(value, path) {
  assertString(value, path, { max: MAX_ID })
  if (value.trim() !== value) fail(`${path} must not have surrounding whitespace`)
  if (/[\u0000-\u001f\u007f]/u.test(value)) fail(`${path} contains a control character`)
  return value
}

function assertNonNegativeInteger(value, path) {
  if (!Number.isSafeInteger(value) || value < 0) fail(`${path} must be a non-negative safe integer`)
  return value
}

function assertBoolean(value, path) {
  if (typeof value !== 'boolean') fail(`${path} must be a boolean`)
  return value
}

/** Deterministic stringify used for fingerprints and deep equality. */
export function stableStringify(value) {
  if (value === null) return 'null'
  const type = typeof value
  if (type === 'string' || type === 'boolean') return JSON.stringify(value)
  if (type === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null'
  if (type === 'undefined' || type === 'function' || type === 'symbol') return 'undefined'
  if (Array.isArray(value)) {
    return `[${value.map(item => stableStringify(item)).join(',')}]`
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value).filter(key => value[key] !== undefined).sort()
    return `{${keys.map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function fnv1a(text) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

function shortHash(text) {
  return `${fnv1a(text)}${fnv1a(`2:${text}`)}`
}

export function messageIdFor(opId) {
  return `${MESSAGE_PREFIX}${opId}`
}

export function changeIdFor(opId) {
  return `${CHANGE_PREFIX}${shortHash(opId)}`
}

function normalizeText(value, path) {
  const text = assertString(value, path)
  return text.trim()
}

function normalizeKeyText(text) {
  return text.trim().replace(/\s+/gu, ' ').toLowerCase()
}

function snapshotItem(item) {
  const snapshot = {
    id: item.id,
    kind: item.kind,
    text: item.text,
    source: item.source,
    locked: item.locked,
    rev: item.rev,
  }
  if (item.parentId !== undefined) snapshot.parentId = item.parentId
  if (item.ref !== undefined) snapshot.ref = item.ref
  return snapshot
}

function validateItemSnapshot(item, path) {
  assertPlainObject(item, path)
  assertKeys(item, ['id', 'parentId', 'kind', 'text', 'source', 'ref', 'locked', 'rev'], ['id', 'kind', 'text', 'source', 'locked', 'rev'], path)
  assertId(item.id, `${path}.id`)
  assertString(item.text, `${path}.text`)
  if (!ITEM_KINDS.includes(item.kind)) fail(`${path}.kind is invalid`)
  if (!ITEM_SOURCES.includes(item.source)) fail(`${path}.source is invalid`)
  if (item.parentId !== undefined) assertId(item.parentId, `${path}.parentId`)
  if (item.ref !== undefined) assertString(item.ref, `${path}.ref`)
  if ((item.source === 'verified' || item.source === 'user') && item.ref === undefined) {
    fail(`${path}.ref is required for source "${item.source}"`)
  }
  assertBoolean(item.locked, `${path}.locked`)
  if (!Number.isSafeInteger(item.rev) || item.rev < 1) fail(`${path}.rev must be a positive safe integer`)
}

function validateItemsStructure(items, path) {
  const byId = new Map()
  for (const [index, item] of items.entries()) {
    validateItemSnapshot(item, `${path}[${index}]`)
    if (byId.has(item.id)) fail(`${path} has duplicate item id "${item.id}"`)
    byId.set(item.id, item)
  }
  const goals = items.filter(item => item.kind === 'goal')
  if (goals.length > 1) fail(`${path} must contain at most one goal`)
  if (items.length > 0 && goals.length === 0) fail(`${path} must contain a goal before any other item`)
  const goal = goals[0]
  if (goal !== undefined) {
    if (goal.parentId !== undefined) fail(`${path} goal must not have a parentId`)
    for (const item of items) {
      if (item.id === goal.id) continue
      if (item.kind === 'outcome') {
        if (item.parentId !== goal.id) fail(`${path} outcome "${item.id}" must be attached to the goal`)
        continue
      }
      if (item.parentId !== undefined) {
        if (item.parentId === item.id) fail(`${path} item "${item.id}" cannot be its own parent`)
        const parent = byId.get(item.parentId)
        if (parent === undefined) fail(`${path} item "${item.id}" references a missing parent`)
        if (parent.id !== goal.id && parent.kind !== 'outcome') {
          fail(`${path} item "${item.id}" may only attach to the goal or an outcome`)
        }
      }
    }
    // Guard against any malformed cycle (also covered by the depth rule above).
    for (const item of items) {
      const seen = new Set()
      let current = item
      while (current.parentId !== undefined) {
        if (seen.has(current.id)) fail(`${path} contains a parent cycle`)
        seen.add(current.id)
        current = byId.get(current.parentId)
        if (current === undefined) fail(`${path} contains an orphan`)
      }
    }
  }
  return { byId, goal }
}

function validateProposal(proposal, path, byId) {
  assertPlainObject(proposal, path)
  assertKeys(proposal, ['itemId', 'baseRev', 'before', 'after', 'why', 'ref'], ['itemId', 'baseRev', 'before', 'after', 'why'], path)
  assertId(proposal.itemId, `${path}.itemId`)
  assertNonNegativeInteger(proposal.baseRev, `${path}.baseRev`)
  assertString(proposal.before, `${path}.before`)
  assertString(proposal.after, `${path}.after`)
  assertString(proposal.why, `${path}.why`)
  if (proposal.ref !== undefined) assertString(proposal.ref, `${path}.ref`)
  const target = byId.get(proposal.itemId)
  if (target === undefined) fail(`${path} references a missing item`)
  if (target.locked || target.source === 'confirmed' || target.source === 'user' || target.kind === 'goal') {
    // A proposal may target a protected item; that is its purpose.
  }
  if (proposal.baseRev !== target.rev) fail(`${path}.baseRev must match the target item revision`)
  if (proposal.before !== target.text) fail(`${path}.before must match the target item text`)
}

function validateReceipt(receipt, path, contentRev) {
  assertPlainObject(receipt, path)
  assertKeys(receipt, ['revision', 'changeId', 'messageId', 'phase', 'impact'], ['revision', 'changeId', 'messageId', 'phase'], path)
  assertNonNegativeInteger(receipt.revision, `${path}.revision`)
  if (receipt.revision > contentRev) fail(`${path}.revision cannot exceed contentRev`)
  assertString(receipt.changeId, `${path}.changeId`, { max: MAX_ID })
  assertString(receipt.messageId, `${path}.messageId`, { max: MAX_ID })
  if (!RECEIPT_PHASES.includes(receipt.phase)) fail(`${path}.phase is invalid`)
  if (receipt.impact !== undefined) assertString(receipt.impact, `${path}.impact`)
}

function validateCheck(check, path, byId, contentRev) {
  assertPlainObject(check, path)
  assertKeys(check, ['criterionId', 'revision', 'result', 'evidence'], ['criterionId', 'revision', 'result'], path)
  assertId(check.criterionId, `${path}.criterionId`)
  assertNonNegativeInteger(check.revision, `${path}.revision`)
  if (check.revision !== contentRev) fail(`${path}.revision must equal contentRev`)
  if (!['unverified', 'met', 'missed'].includes(check.result)) fail(`${path}.result is invalid`)
  const item = byId.get(check.criterionId)
  if (item === undefined || item.kind !== 'criterion') fail(`${path} references a missing criterion`)
  if (check.evidence !== undefined) {
    assertString(check.evidence, `${path}.evidence`)
    if (check.result === 'unverified') fail(`${path}.evidence must be absent for unverified results`)
  }
  if ((check.result === 'met' || check.result === 'missed') && check.evidence === undefined) {
    fail(`${path}.evidence is required for result "${check.result}"`)
  }
}

function validateHistoryEntry(entry, path, contentRev) {
  assertPlainObject(entry, path)
  assertKeys(entry, ['revision', 'changeId', 'action', 'itemId', 'before', 'after', 'actor'], ['revision', 'changeId', 'action', 'itemId', 'before', 'after', 'actor'], path)
  assertNonNegativeInteger(entry.revision, `${path}.revision`)
  if (entry.revision > contentRev) fail(`${path}.revision cannot exceed contentRev`)
  assertString(entry.changeId, `${path}.changeId`, { max: MAX_ID })
  if (!ALL_ACTIONS.includes(entry.action)) fail(`${path}.action is invalid`)
  assertId(entry.itemId, `${path}.itemId`)
  if (!['user', 'ai'].includes(entry.actor)) fail(`${path}.actor is invalid`)
  if (entry.before !== null) {
    validateItemSnapshot(entry.before, `${path}.before`)
    if (entry.before.id !== entry.itemId) fail(`${path}.before.id must equal itemId`)
  }
  if (entry.after !== null) {
    validateItemSnapshot(entry.after, `${path}.after`)
    if (entry.after.id !== entry.itemId) fail(`${path}.after.id must equal itemId`)
  }
  if (entry.before === null && entry.after === null) fail(`${path} must retain a before or after item`)
}

function validateOperation(operation, path) {
  assertPlainObject(operation, path)
  assertKeys(operation, ['id', 'actor', 'action', 'fingerprint', 'result'], ['id', 'actor', 'action', 'fingerprint', 'result'], path)
  assertId(operation.id, `${path}.id`)
  if (!['user', 'ai'].includes(operation.actor)) fail(`${path}.actor is invalid`)
  if (!ALL_ACTIONS.includes(operation.action)) fail(`${path}.action is invalid`)
  assertString(operation.fingerprint, `${path}.fingerprint`, { max: MAX_TEXT })
  const result = assertPlainObject(operation.result, `${path}.result`)
  assertKeys(result, ['rev', 'contentRev', 'changeId'], ['rev', 'contentRev'], `${path}.result`)
  assertNonNegativeInteger(result.rev, `${path}.result.rev`)
  assertNonNegativeInteger(result.contentRev, `${path}.result.contentRev`)
  if (result.changeId !== undefined) assertString(result.changeId, `${path}.result.changeId`, { max: MAX_ID })
}

function validatePendingCall(call, path) {
  assertPlainObject(call, path)
  assertKeys(call, ['name', 'arguments', 'action', 'fingerprint'], ['name', 'arguments', 'action', 'fingerprint'], path)
  assertString(call.name, `${path}.name`, { max: MAX_ID })
  assertString(call.arguments, `${path}.arguments`, { allowEmpty: true })
  if (!AI_ACTIONS.includes(call.action)) fail(`${path}.action is invalid`)
  assertString(call.fingerprint, `${path}.fingerprint`, { max: MAX_TEXT })
}

// Direction records are reports, not instructions, approvals or proof of execution.
const REPORT_FIELDS = ['key', 'kind', 'stage', 'risk', 'subject', 'summary', 'impact', 'affected']
const REPORT_OPTIONAL = ['why', 'alternative', 'evidence']
const DIRECTION_ACTIONS = ['feedback', 'retryFeedback', 'report', 'respond']
const TRAIL_REASONS = ['replace', 'content', 'restart', 'fork']

function brief(value) {
  const text = assertString(value, 'summary')
  if (/[\u0000-\u001f\u007f]|```|(?:^|\s)(?:[a-z]:[\\/]|\\\\|\/(?:home|root|users|var|etc|tmp)\/)|\b(?:bearer\s+\S+|(?:api[_-]?key|password|token|secret)\s*[:=]\s*\S+)|-----BEGIN .*PRIVATE KEY/i.test(text)) {
    fail('Use a short description without logs or sensitive details')
  }
  return text.trim().replace(/\s+/gu, ' ')
}

function topicKey(value) {
  const key = assertId(value, 'topic key')
  if (Object.hasOwn(Object.prototype, key) || key === 'prototype' || !/^[\p{L}\p{N}_.-]+$/u.test(key)) fail('Invalid topic key')
  return key
}

function validateTopic(topic, current) {
  assertPlainObject(topic, 'topic')
  const required = [...REPORT_FIELDS, 'at', 'basis']
  assertKeys(topic, [...required, ...REPORT_OPTIONAL, 'openImpact'], required, 'topic')
  topicKey(topic.key)
  if (!['choice', 'operation', 'gap'].includes(topic.kind)
    || !['planned', 'reported', 'partial', 'failed', 'unknown', 'withdrawn'].includes(topic.stage)
    || !['consequential', 'irreversible'].includes(topic.risk)) fail('Invalid report classification')
  for (const field of ['subject', 'summary', 'impact', ...REPORT_OPTIONAL]) {
    if (topic[field] !== undefined) brief(topic[field])
  }
  if (assertNonNegativeInteger(topic.at, 'topic.at') === 0) fail('Invalid topic version')
  assertNonNegativeInteger(topic.basis, 'topic.basis')
  if (topic.affected !== 'unknown') {
    if (!Array.isArray(topic.affected) || (topic.kind !== 'choice' && !topic.affected.length)
      || new Set(topic.affected).size !== topic.affected.length) fail('Invalid affected criteria')
    for (const id of topic.affected) {
      assertId(id, 'criterion id')
      if (current && !current.has(id)) fail('Missing affected criterion')
    }
  }
  if (topic.openImpact !== undefined) {
    const risk = assertPlainObject(topic.openImpact, 'openImpact')
    assertKeys(risk, ['at', 'summary'], ['at', 'summary'], 'openImpact')
    if (!assertNonNegativeInteger(risk.at, 'impact.at') || risk.at > topic.at) fail('Invalid impact version')
    brief(risk.summary)
  }
}

function validateFeedback(value) {
  const fields = ['id', 'key', 'at', 'basis', 'text', 'messageId', 'phase']
  assertPlainObject(value, 'feedback')
  assertKeys(value, [...fields, 'impact'], fields, 'feedback')
  topicKey(value.key)
  assertId(value.id, 'feedback.id')
  assertId(value.messageId, 'feedback.messageId')
  assertNonNegativeInteger(value.at, 'feedback.at')
  assertNonNegativeInteger(value.basis, 'feedback.basis')
  brief(value.text)
  if (!['queued', 'entered', 'unanswered', 'acknowledged'].includes(value.phase)
    || (value.phase === 'acknowledged') !== (value.impact !== undefined)) fail('Invalid feedback status')
  if (value.impact !== undefined) brief(value.impact)
}

function validateDirection(state) {
  if (state.incompatible !== undefined && state.incompatible !== true) fail('Invalid compatibility flag')
  if (state.direction === undefined) {
    if (state.trail !== undefined || state.inheritedThrough !== undefined) fail('Direction is missing')
    return
  }
  const d = assertPlainObject(state.direction, 'direction')
  assertKeys(d, ['rev', 'topics', 'feedback'], ['rev', 'topics'], 'direction')
  if (assertNonNegativeInteger(d.rev, 'direction.rev') === 0 || !Array.isArray(d.topics)) fail('Invalid direction')
  if (state.inheritedThrough !== undefined && assertNonNegativeInteger(state.inheritedThrough, 'inheritedThrough') > d.rev) fail('Future inheritance')
  if (d.topics.length && !state.items.some(item => item.kind === 'goal')) fail('Direction needs a goal')
  const criteria = new Set(state.items.filter(item => item.kind === 'criterion').map(item => item.id))
  const keys = new Set()
  for (const topic of d.topics) {
    validateTopic(topic, criteria)
    if (keys.has(topic.key) || topic.basis !== state.contentRev || topic.at > d.rev) fail('Duplicate or stale topic')
    keys.add(topic.key)
  }
  const f = d.feedback
  if (f !== undefined) {
    validateFeedback(f)
    if (f.basis !== state.contentRev || !d.topics.some(t => t.key === f.key && t.at === f.at)) fail('Stale feedback')
  }
  if (!Array.isArray(state.trail)) fail('Direction history is missing')
  let previous = 0
  for (const entry of state.trail) {
    assertPlainObject(entry, 'trail')
    assertKeys(entry, ['at', 'basis', 'topic', 'feedback', 'reason'], ['at', 'basis', 'reason'], 'trail')
    if (assertNonNegativeInteger(entry.at, 'trail.at') < previous || entry.at > d.rev || !TRAIL_REASONS.includes(entry.reason)
      || assertNonNegativeInteger(entry.basis, 'trail.basis') > state.contentRev) fail('Invalid direction history')
    validateTopic(entry.topic)
    if (entry.topic.basis !== entry.basis || entry.topic.at > entry.at) fail('Invalid archived topic')
    if (entry.feedback !== undefined) {
      validateFeedback(entry.feedback)
      if (entry.feedback.key !== entry.topic.key || entry.feedback.at !== entry.topic.at || entry.feedback.basis !== entry.basis) fail('Invalid archived feedback')
    }
    previous = entry.at
  }
}

/** Validate one complete persisted projection state. Returns the value or throws. */
export function validate(state) {
  assertPlainObject(state, 'state')
  assertKeys(state, [
    'hasRequest', 'requestRef', 'mode', 'rev', 'contentRev', 'items', 'proposals',
    'receipt', 'checks', 'history', 'operations', 'pendingCalls', 'direction', 'trail', 'incompatible', 'inheritedThrough', 'queuedFeedbackPost',
  ], ['hasRequest', 'mode', 'rev', 'contentRev', 'items', 'proposals', 'checks', 'history', 'operations', 'pendingCalls'], 'state')
  assertBoolean(state.hasRequest, 'state.hasRequest')
  if (state.requestRef !== undefined) {
    assertPlainObject(state.requestRef, 'state.requestRef')
    assertKeys(state.requestRef, ['messageId', 'seq', 'text', 'attachments'], ['messageId', 'seq', 'text'], 'state.requestRef')
    assertString(state.requestRef.messageId, 'state.requestRef.messageId', { max: MAX_ID })
    assertNonNegativeInteger(state.requestRef.seq, 'state.requestRef.seq')
    assertString(state.requestRef.text, 'state.requestRef.text', { allowEmpty: true, max: MAX_TEXT })
    if (state.requestRef.attachments !== undefined && state.requestRef.attachments !== true) {
      fail('state.requestRef.attachments must be true when present')
    }
    if (state.requestRef.text.trim().length === 0 && state.requestRef.attachments !== true) {
      fail('state.requestRef.text must not be blank unless attachments are present')
    }
  }
  if (!MODES.includes(state.mode)) fail('state.mode is invalid')
  assertNonNegativeInteger(state.rev, 'state.rev')
  assertNonNegativeInteger(state.contentRev, 'state.contentRev')
  if (state.contentRev > state.rev) fail('state.contentRev cannot exceed state.rev')
  if (!Array.isArray(state.items)) fail('state.items must be an array')
  const { byId } = validateItemsStructure(state.items, 'state.items')
  validateDirection(state)
  if (state.queuedFeedbackPost !== undefined) {
    validatePost(state.queuedFeedbackPost)
    if (state.direction?.feedback?.phase !== 'queued' || !postEquals(state.queuedFeedbackPost.direction?.feedback, state.direction.feedback)) fail('Unmatched delivery')
  }
  if (!Array.isArray(state.proposals)) fail('state.proposals must be an array')
  const proposedIds = new Set()
  for (const [index, proposal] of state.proposals.entries()) {
    validateProposal(proposal, `state.proposals[${index}]`, byId)
    if (proposedIds.has(proposal.itemId)) fail(`state.proposals has duplicate itemId "${proposal.itemId}"`)
    proposedIds.add(proposal.itemId)
  }
  if (state.receipt !== undefined) validateReceipt(state.receipt, 'state.receipt', state.contentRev)
  if (!Array.isArray(state.checks)) fail('state.checks must be an array')
  const checkedIds = new Set()
  for (const [index, check] of state.checks.entries()) {
    validateCheck(check, `state.checks[${index}]`, byId, state.contentRev)
    if (checkedIds.has(check.criterionId)) fail(`state.checks has duplicate criterionId "${check.criterionId}"`)
    checkedIds.add(check.criterionId)
  }
  if (!Array.isArray(state.history)) fail('state.history must be an array')
  let previousRevision = -1
  for (const [index, entry] of state.history.entries()) {
    validateHistoryEntry(entry, `state.history[${index}]`, state.contentRev)
    if (entry.revision < previousRevision) fail('state.history must be ordered by revision')
    previousRevision = entry.revision
  }
  if (!Array.isArray(state.operations)) fail('state.operations must be an array')
  const operationIds = new Set()
  for (const [index, operation] of state.operations.entries()) {
    validateOperation(operation, `state.operations[${index}]`)
    if (operationIds.has(operation.id)) fail(`state.operations has duplicate id "${operation.id}"`)
    operationIds.add(operation.id)
  }
  assertPlainObject(state.pendingCalls, 'state.pendingCalls')
  for (const [key, call] of Object.entries(state.pendingCalls)) {
    if (key.trim().length === 0) fail('state.pendingCalls keys must not be blank')
    validatePendingCall(call, `state.pendingCalls[${JSON.stringify(key)}]`)
  }
  return state
}

/** Validate the client-visible wire view (no operations or pendingCalls). */
export function validateView(view) {
  assertPlainObject(view, 'view')
  const allowed = ['hasRequest', 'requestRef', 'mode', 'rev', 'contentRev', 'items', 'proposals', 'receipt', 'checks', 'history', 'direction', 'directionHistory', 'checksBlocked', 'incompatible', 'inheritedThrough']
  const required = ['hasRequest', 'mode', 'rev', 'contentRev', 'items', 'proposals', 'checks', 'history']
  assertKeys(view, allowed, required, 'view')
  const { directionHistory, checksBlocked, ...current } = view
  validate({ ...current, ...(view.direction ? { trail: [] } : {}), operations: [], pendingCalls: {} })
  if (checksBlocked !== undefined && checksBlocked !== true) fail('Invalid check flag')
  if (Boolean(checksBlocked) !== hasUnknownImpact(view) || (checksBlocked && view.checks.some(c => c.result !== 'unverified'))) fail('Unverified scope')
  if (directionHistory !== undefined) {
    if (!view.direction || !Array.isArray(directionHistory)) fail('Invalid direction history')
    for (const row of directionHistory) {
      const fields = ['key', 'basis', 'first', 'last', 'count', 'reason']
      assertPlainObject(row, 'summary')
      assertKeys(row, [...fields, 'lastFeedback'], fields, 'summary')
      if (assertNonNegativeInteger(row.count, 'count') < 1 || !TRAIL_REASONS.includes(row.reason)) fail('Invalid history summary')
      for (const topic of [row.first, row.last]) {
        validateTopic(topic)
        if (row.key !== topic.key || row.basis !== topic.basis || topic.at > view.direction.rev || topic.basis > view.contentRev) fail('Invalid topic summary')
      }
      if (row.first.at > row.last.at) fail('Reversed topic summary')
      if (row.lastFeedback !== undefined) {
        validateFeedback(row.lastFeedback)
        if (row.lastFeedback.key !== row.key || row.lastFeedback.basis !== row.basis || row.lastFeedback.at > row.last.at) fail('Unmatched feedback summary')
      }
    }
  }
  return view
}

/** The business post embedded in log records: no history chain, dedupe or pending calls. */
export function toPost(state) {
  const post = {
    hasRequest: state.hasRequest,
    ...(state.requestRef === undefined ? {} : { requestRef: state.requestRef }),
    mode: state.mode,
    rev: state.rev,
    contentRev: state.contentRev,
    items: state.items,
    proposals: state.proposals,
    ...(state.receipt === undefined ? {} : { receipt: state.receipt }),
    checks: state.checks,
    ...(state.direction === undefined ? {} : { direction: state.direction }),
  }
  return post
}

/** Validate the business post that accompanies a log record. */
export function validatePost(post) {
  assertPlainObject(post, 'post')
  assertKeys(post, ['hasRequest', 'requestRef', 'mode', 'rev', 'contentRev', 'items', 'proposals', 'receipt', 'checks', 'direction'], ['hasRequest', 'mode', 'rev', 'contentRev', 'items', 'proposals', 'checks'], 'post')
  validate({ ...post, ...(post.direction ? { trail: [] } : {}), history: [], operations: [], pendingCalls: {} })
  return post
}

export function postEquals(left, right) {
  return stableStringify(left) === stableStringify(right)
}

export function createEmptyState() {
  return {
    hasRequest: false,
    mode: 'balance',
    rev: 0,
    contentRev: 0,
    items: [],
    proposals: [],
    checks: [],
    history: [],
    operations: [],
    pendingCalls: {},
  }
}

/** Minimal parse-compatible schema for the Session projection registry. */
export const stateSchema = {
  parse(value) {
    return validate(value)
  },
}

/** Minimal parse-compatible wire schema for Session projection clients. */
export const viewSchema = {
  parse(value) {
    return validateView(value)
  },
}

function errorResult(state, code, reason) {
  return {
    ok: false,
    rev: state.rev,
    contentRev: state.contentRev,
    code,
    reason: reason || code,
  }
}

function noopResult(state, reason = 'no change') {
  return {
    ok: true,
    rev: state.rev,
    contentRev: state.contentRev,
    noop: true,
    changed: false,
    reason,
  }
}

function successResult(state, extra = {}) {
  const post = toPost(state)
  return {
    ok: true,
    rev: state.rev,
    contentRev: state.contentRev,
    ...(extra.changeId === undefined ? {} : { changeId: extra.changeId }),
    ...(extra.reason === undefined ? {} : { reason: extra.reason }),
    ...(extra.extra === undefined ? {} : extra.extra),
    changed: true,
    post,
    state,
  }
}

function makeOperation(request, actor, result) {
  return {
    id: request.opId,
    actor,
    action: request.action,
    fingerprint: stableStringify(request),
    result: {
      rev: result.rev,
      contentRev: result.contentRev,
      ...(result.changeId === undefined ? {} : { changeId: result.changeId }),
    },
  }
}

function historyEntry({ revision, changeId, action, itemId, before, after, actor }) {
  return {
    revision,
    changeId,
    action,
    itemId,
    before: before === null ? null : snapshotItem(before),
    after: after === null ? null : snapshotItem(after),
    actor,
  }
}

function resetChecks(checks, items, nextContentRev) {
  const criterionIds = new Set(items.filter(item => item.kind === 'criterion').map(item => item.id))
  return checks
    .filter(check => criterionIds.has(check.criterionId))
    .map(check => ({ criterionId: check.criterionId, revision: nextContentRev, result: 'unverified' }))
}

function hasUnknownImpact(state) {
  return state.direction?.topics.some(topic => topic.affected === 'unknown') ?? false
}

/** Unknown scope hides previous evidence without destroying unrelated checks. */
export function effectiveChecks(state) {
  return hasUnknownImpact(state)
    ? { checksBlocked: true, checks: resetChecks(state.checks, state.items, state.contentRev) }
    : { checks: state.checks }
}

function archived(direction, topic, reason) {
  const { rev: at, feedback } = direction
  return { at, basis: topic.basis, topic, reason, ...(feedback?.key === topic.key ? { feedback } : {}) }
}

/** Archive before a content change. A fork keeps the topics but not active delivery. */
export function closeDirection(state, reason) {
  const d = state.direction
  if (!d) return {}
  const fork = reason === 'fork'
  const old = fork ? d.topics.filter(t => t.key === d.feedback?.key) : d.topics
  return {
    direction: { rev: d.rev, topics: fork ? d.topics : [] },
    ...(state.queuedFeedbackPost ? { queuedFeedbackPost: undefined } : {}),
    trail: [...state.trail, ...old.map(topic => archived(d, topic, reason))],
    ...(fork ? { inheritedThrough: d.rev } : {}),
  }
}

export function directionHistory(state) {
  const groups = new Map()
  for (const { basis, topic, feedback, reason } of state.trail) {
    const id = `${basis}:${topic.key}`
    const row = groups.get(id) ?? { key: topic.key, basis, first: topic, count: 0 }
    if (row.last?.at !== topic.at) row.count++
    row.last = topic
    row.reason = reason
    if (feedback) row.lastFeedback = feedback
    groups.set(id, row)
  }
  return [...groups.values()]
}

function readReport(input, rev, state) {
  assertPlainObject(input, 'report')
  assertKeys(input, [...REPORT_FIELDS, ...REPORT_OPTIONAL, 'feedbackId'], REPORT_FIELDS, 'report')
  const { feedbackId, ...topic } = input
  if (feedbackId !== undefined) assertId(feedbackId, 'feedbackId')
  for (const field of ['subject', 'summary', 'impact', ...REPORT_OPTIONAL]) {
    if (topic[field] !== undefined) topic[field] = brief(topic[field])
  }
  if (Array.isArray(topic.affected)) topic.affected = [...new Set(topic.affected.map(id => assertId(id, 'affected')))].sort()
  topic.at = rev
  topic.basis = state.contentRev
  const criteria = new Set(state.items.filter(item => item.kind === 'criterion').map(item => item.id))
  if (topic.risk === 'routine') {
    validateTopic({ ...topic, risk: 'consequential' }, criteria)
    return null
  }
  validateTopic(topic, criteria)
  return topic
}

function directionChange(state, request, actor) {
  if (!state.items.some(item => item.kind === 'goal')) return errorResult(state, 'NOT_FOUND', 'A goal is required')
  const d = state.direction ?? { rev: 0, topics: [] }
  const { action, value, opId } = request
  const previous = d.feedback
  const direction = { ...d, rev: d.rev + (action === 'retryFeedback' ? 0 : 1) }
  const trail = [...(state.trail ?? [])]
  const invalidate = new Set()
  const mark = topic => {
    if (Array.isArray(topic?.affected)) for (const id of topic.affected) invalidate.add(id)
  }
  if (action === 'report') {
    const topic = readReport(request.report, direction.rev, state)
    if (!topic) return noopResult(state)
    const old = d.topics.find(t => t.key === topic.key)
    const follows = previous && previous.key === topic.key
    if (follows ? (previous.phase !== 'acknowledged' || previous.id !== request.report.feedbackId) : request.report.feedbackId !== undefined) {
      return errorResult(state, 'STALE_CHANGE', 'Address the latest feedback first')
    }
    const changed = !old || REPORT_FIELDS.some(key => !postEquals(old[key], topic[key]))
    if (!changed && !follows && REPORT_OPTIONAL.every(key => old[key] === topic[key])) return noopResult(state)
    if (old) trail.push(archived(d, old, 'replace'))
    if (changed || follows) { mark(old); mark(topic) }
    if (follows) delete direction.feedback
    if (changed && topic.kind === 'operation' && !['planned', 'withdrawn'].includes(topic.stage)) {
      topic.openImpact = { at: topic.at, summary: topic.impact }
    } else if (old?.openImpact) topic.openImpact = old.openImpact
    direction.topics = [...d.topics.filter(t => t.key !== topic.key), topic]
  } else if (action === 'feedback') {
    assertPlainObject(value, 'feedback')
    assertKeys(value, ['key', 'at', 'text'], ['key', 'at', 'text'], 'feedback')
    const topic = d.topics.find(t => t.key === value.key && t.at === value.at)
    if (!topic) return errorResult(state, 'STALE_BASE', 'Topic changed')
    const text = brief(value.text)
    if (previous?.key === topic.key && previous.text === text && previous.phase !== 'acknowledged') return noopResult(state)
    if (previous) trail.push(archived(d, d.topics.find(t => t.key === previous.key), 'replace'))
    direction.feedback = {
      id: changeIdFor(opId), key: topic.key, at: topic.at, basis: topic.basis,
      text, messageId: messageIdFor(opId), phase: 'queued',
    }
    mark(topic)
  } else if (action === 'retryFeedback') {
    assertPlainObject(value, 'retryFeedback')
    assertKeys(value, ['id'], ['id'], 'retryFeedback')
    if (!previous || previous.id !== value.id) return errorResult(state, 'STALE_CHANGE', 'Feedback changed')
    if (!['queued', 'unanswered'].includes(previous.phase)) return errorResult(state, 'IN_PROGRESS', 'Already delivered')
    // Only the live command can check the inbox; replay sees the accepted resend.
    direction.feedback = { ...previous, messageId: messageIdFor(opId), phase: 'queued' }
  } else {
    if (!previous || request.feedbackId !== previous.id) return errorResult(state, 'STALE_CHANGE', 'Feedback changed')
    if (previous.phase === 'acknowledged') return errorResult(state, 'ALREADY_ACKNOWLEDGED', 'Already answered')
    if (!['entered', 'unanswered'].includes(previous.phase)) return errorResult(state, 'NOT_ENTERED', 'Not delivered')
    direction.feedback = { ...previous, phase: 'acknowledged', impact: brief(request.impact) }
  }
  const checks = invalidate.size === 0 ? state.checks : state.checks.map(c => invalidate.has(c.criterionId)
    ? { criterionId: c.criterionId, revision: state.contentRev, result: 'unverified' } : c)
  const next = { ...state, direction, trail, checks, operations: [...state.operations, makeOperation(request, actor, state)] }
  // The projection binds at most one inbox snapshot. Another topic can change before it is delivered.
  if (actor === 'user') delete next.queuedFeedbackPost
  validate(next)
  return successResult(next)
}

function commitHumanContent(state, request, {
  items,
  proposals,
  history,
  hasRequest = state.hasRequest,
}) {
  const rev = state.rev + 1
  const contentRev = state.contentRev + 1
  const changeId = changeIdFor(request.opId)
  const messageId = messageIdFor(request.opId)
  const receipt = { revision: contentRev, changeId, messageId, phase: 'queued' }
  const checks = resetChecks(state.checks, items, contentRev)
  const entries = history.map(entry => historyEntry({
    revision: contentRev,
    changeId,
    action: entry.action,
    itemId: entry.itemId,
    before: entry.before,
    after: entry.after,
    actor: 'user',
  }))
  const result = { rev, contentRev, changeId }
  const next = {
    ...state,
    ...closeDirection(state, request.action === 'restart' ? 'restart' : 'content'),
    hasRequest,
    rev,
    contentRev,
    items,
    proposals,
    receipt,
    checks,
    history: [...state.history, ...entries],
    operations: [...state.operations, makeOperation(request, 'user', result)],
  }
  validate(next)
  return successResult(next, { changeId })
}

function commitHumanMode(state, request) {
  const rev = state.rev + 1
  const result = { rev, contentRev: state.contentRev }
  const next = {
    ...state,
    mode: request.value,
    rev,
    operations: [...state.operations, makeOperation(request, 'user', result)],
  }
  validate(next)
  return successResult(next)
}

function commitHumanResend(state, request) {
  const receipt = state.receipt
  const result = { rev: state.rev, contentRev: state.contentRev, changeId: receipt.changeId }
  const next = {
    ...state,
    receipt: {
      revision: state.contentRev,
      changeId: receipt.changeId,
      messageId: messageIdFor(request.opId),
      phase: 'queued',
    },
    operations: [...state.operations, makeOperation(request, 'user', result)],
  }
  validate(next)
  return successResult(next, { changeId: receipt.changeId })
}

function reservedIds(state) {
  const ids = new Set()
  for (const item of state.items) ids.add(item.id)
  for (const proposal of state.proposals) ids.add(proposal.itemId)
  for (const entry of state.history) ids.add(entry.itemId)
  return ids
}

function newItemId(opId, salt, reserved) {
  const base = `itm-${shortHash(`${opId}:${salt}`)}`
  if (!reserved.has(base)) {
    reserved.add(base)
    return base
  }
  let suffix = 1
  while (reserved.has(`${base}-${suffix}`)) suffix += 1
  const id = `${base}-${suffix}`
  reserved.add(id)
  return id
}

function descendantsOf(items, item) {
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
  return removed
}

function validateCommonRequest(request, actor) {
  assertPlainObject(request, 'request')
  if (actor === 'user') {
    if (!HUMAN_ACTIONS.includes(request.action)) return { ok: false, code: 'FORBIDDEN', reason: 'action is user-only or unknown' }
    const allowedByAction = {
      mode: ['action', 'opId', 'baseRev', 'value'],
      edit: ['action', 'opId', 'baseRev', 'itemId', 'value', 'wake'],
      confirm: ['action', 'opId', 'baseRev', 'itemId', 'wake'],
      reject: ['action', 'opId', 'baseRev', 'itemId', 'wake'],
      accept: ['action', 'opId', 'baseRev', 'itemId', 'wake'],
      remove: ['action', 'opId', 'baseRev', 'itemId', 'wake'],
      undo: ['action', 'opId', 'baseRev', 'itemId', 'wake'],
      restart: ['action', 'opId', 'baseRev', 'value', 'wake'],
      resend: ['action', 'opId', 'baseRev', 'wake'],
      feedback: ['action', 'opId', 'baseRev', 'contentRev', 'directionRev', 'value', 'wake'],
      retryFeedback: ['action', 'opId', 'baseRev', 'contentRev', 'directionRev', 'value', 'wake'],
    }
    assertKeys(request, allowedByAction[request.action], ['action', 'opId', 'baseRev'], 'request')
  } else {
    if (!AI_ACTIONS.includes(request.action)) return { ok: false, code: 'FORBIDDEN', reason: 'Not an AI action' }
    if (request.action === 'propose') {
      assertKeys(request, ['action', 'opId', 'baseRev', 'items'], ['action', 'opId', 'baseRev', 'items'], 'request')
    } else if (request.action === 'ack') {
      assertKeys(request, ['action', 'opId', 'baseRev', 'contentRev', 'changeId', 'impact'], ['action', 'opId', 'baseRev', 'contentRev', 'changeId', 'impact'], 'request')
      assertNonNegativeInteger(request.contentRev, 'request.contentRev')
      assertId(request.changeId, 'request.changeId')
      assertString(request.impact, 'request.impact')
    } else if (request.action === 'report' || request.action === 'respond') {
      const fields = ['action', 'opId', 'baseRev', 'contentRev', 'directionRev', ...(request.action === 'report' ? ['report'] : ['feedbackId', 'impact'])]
      assertKeys(request, fields, fields, 'request')
    } else {
      assertKeys(request, ['action', 'opId', 'baseRev', 'contentRev', 'directionRev', 'checks'], ['action', 'opId', 'baseRev', 'contentRev', 'checks'], 'request')
      assertNonNegativeInteger(request.contentRev, 'request.contentRev')
      if (!Array.isArray(request.checks) || request.checks.length === 0) fail('request.checks must be a non-empty array')
    }
  }
  assertId(request.opId, 'request.opId')
  assertNonNegativeInteger(request.baseRev, 'request.baseRev')
  if (DIRECTION_ACTIONS.includes(request.action)) assertNonNegativeInteger(request.contentRev, 'request.contentRev')
  if (DIRECTION_ACTIONS.includes(request.action) || request.directionRev !== undefined) assertNonNegativeInteger(request.directionRev, 'request.directionRev')
  if (request.itemId !== undefined) assertId(request.itemId, 'request.itemId')
  if (request.wake !== undefined) {
    assertBoolean(request.wake, 'request.wake')
    if (request.action === 'mode') fail('request.wake is not allowed for mode')
  }
  return { ok: true }
}

function retiredConflict(state, text) {
  const key = normalizeKeyText(text)
  for (const entry of state.history) {
    if (entry.after !== null || entry.before === null) continue
    if (normalizeKeyText(entry.before.text) === key) return true
  }
  return false
}

function sanitizeItemPatch(patch, index) {
  const path = `request.items[${index}]`
  assertPlainObject(patch, path)
  assertKeys(patch, ['id', 'kind', 'parentId', 'text', 'source', 'ref', 'why'], [], path)
  if (patch.id !== undefined) assertId(patch.id, `${path}.id`)
  if (patch.kind !== undefined && !ITEM_KINDS.includes(patch.kind)) fail(`${path}.kind is invalid`)
  if (patch.parentId !== undefined) assertId(patch.parentId, `${path}.parentId`)
  if (patch.text !== undefined) normalizeText(patch.text, `${path}.text`)
  if (patch.source !== undefined) {
    if (patch.source !== 'ai' && patch.source !== 'verified') {
      return { ok: false, code: 'FORBIDDEN', reason: 'AI cannot mark an item as user-confirmed' }
    }
  }
  if (patch.ref !== undefined) assertString(patch.ref, `${path}.ref`)
  if (patch.why !== undefined) assertString(patch.why, `${path}.why`)
  return { ok: true }
}

/**
 * Pure transition shared by the Host command path and the agent tool path.
 * @param state - validated projection state before the operation.
 * @param request - action payload; `opId` is the user operation id or tool call id.
 * @param actor - `'user'` or `'ai'`.
 * @returns business result with `post` and the full next state on success.
 */
export function decide(state, request, actor) {
  try {
    validate(state)
  } catch (error) {
    return errorResult(state, 'INVALID_STATE', error instanceof Error ? error.message : String(error))
  }
  if (actor !== 'user' && actor !== 'ai') return errorResult(state, 'INVALID_REQUEST', 'unknown actor')
  try {
    if (state.incompatible) return errorResult(state, 'INVALID_STATE', 'Unsupported session format')
    const shape = validateCommonRequest(request, actor)
    if (!shape.ok) return errorResult(state, shape.code, shape.reason)
    const existing = state.operations.find(operation => operation.id === request.opId)
    if (existing !== undefined) {
      if (existing.actor !== actor || existing.fingerprint !== stableStringify(request)) {
        return errorResult(state, 'OP_ID_REUSED', 'operation id reused with a different payload')
      }
      return {
        ok: true,
        rev: existing.result.rev,
        contentRev: existing.result.contentRev,
        ...(existing.result.changeId === undefined ? {} : { changeId: existing.result.changeId }),
        duplicate: true,
        changed: false,
        reason: 'duplicate operation',
      }
    }
    if (DIRECTION_ACTIONS.includes(request.action) || (request.action === 'check' && (state.direction || request.directionRev !== undefined))) {
      if (request.baseRev !== state.rev || request.directionRev !== (state.direction?.rev ?? 0)) return errorResult(state, 'STALE_BASE', 'Direction changed')
      if (request.contentRev !== state.contentRev) return errorResult(state, 'STALE_CONTENT', 'Requirements changed')
      if (request.action !== 'check') return directionChange(state, request, actor)
    } else if (actor === 'user') {
      if (request.baseRev !== state.rev) {
        return errorResult(state, 'STALE_BASE', `baseRev ${request.baseRev} does not match current rev ${state.rev}`)
      }
    } else if (request.action === 'propose') {
      if (request.baseRev !== state.rev) {
        return errorResult(state, 'STALE_BASE', `baseRev ${request.baseRev} does not match current rev ${state.rev}`)
      }
    } else {
      if (request.baseRev > state.rev) {
        return errorResult(state, 'STALE_BASE', `baseRev ${request.baseRev} is ahead of current rev ${state.rev}`)
      }
      if (request.contentRev !== state.contentRev) {
        return errorResult(state, 'STALE_CONTENT', `contentRev ${request.contentRev} does not match current contentRev ${state.contentRev}`)
      }
    }

    switch (request.action) {
      case 'mode': {
        if (!MODES.includes(request.value)) return errorResult(state, 'INVALID_REQUEST', 'mode value is invalid')
        if (request.value === state.mode) return noopResult(state, 'mode unchanged')
        return commitHumanMode(state, request)
      }
      case 'edit': {
        if (request.value === undefined) return errorResult(state, 'INVALID_REQUEST', 'edit requires value')
        const reserved = reservedIds(state)
        if (request.itemId !== undefined) {
          const index = state.items.findIndex(item => item.id === request.itemId)
          if (index < 0) return errorResult(state, 'NOT_FOUND', 'item does not exist or was deleted')
          const item = state.items[index]
          let text
          let locked
          if (typeof request.value === 'string') {
            text = normalizeText(request.value, 'request.value')
            locked = true
          } else {
            const value = request.value
            assertPlainObject(value, 'request.value')
            assertKeys(value, ['text', 'locked'], [], 'request.value')
            if (!Object.hasOwn(value, 'text') && !Object.hasOwn(value, 'locked')) {
              return errorResult(state, 'INVALID_REQUEST', 'edit value must change text or locked')
            }
            text = Object.hasOwn(value, 'text') ? normalizeText(value.text, 'request.value.text') : item.text
            locked = Object.hasOwn(value, 'locked') ? assertBoolean(value.locked, 'request.value.locked') : true
          }
          if (item.text === text && item.source === 'confirmed' && item.locked === locked) {
            return noopResult(state, 'item unchanged')
          }
          const before = snapshotItem(item)
          const nextItem = {
            ...snapshotItem(item),
            text,
            source: 'confirmed',
            locked,
            rev: item.rev + 1,
          }
          delete nextItem.ref
          const items = state.items.slice()
          items[index] = nextItem
          return commitHumanContent(state, request, {
            items,
            proposals: state.proposals.filter(proposal => proposal.itemId !== item.id),
            history: [{ action: 'edit', itemId: item.id, before, after: nextItem }],
            hasRequest: state.hasRequest || item.kind === 'goal',
          })
        }
        let kind
        let text
        let parentId
        let locked = true
        if (typeof request.value === 'string') {
          kind = 'goal'
          text = normalizeText(request.value, 'request.value')
        } else {
          const value = request.value
          assertPlainObject(value, 'request.value')
          assertKeys(value, ['kind', 'text', 'parentId', 'locked'], ['kind', 'text'], 'request.value')
          if (!ITEM_KINDS.includes(value.kind)) return errorResult(state, 'INVALID_REQUEST', 'item kind is invalid')
          kind = value.kind
          text = normalizeText(value.text, 'request.value.text')
          if (Object.hasOwn(value, 'parentId')) parentId = assertId(value.parentId, 'request.value.parentId')
          if (Object.hasOwn(value, 'locked')) locked = assertBoolean(value.locked, 'request.value.locked')
        }
        const goal = state.items.find(item => item.kind === 'goal')
        if (kind === 'goal') {
          if (goal !== undefined) return errorResult(state, 'INVALID_REQUEST', 'a goal already exists; use restart to begin a new target')
          if (parentId !== undefined) return errorResult(state, 'INVALID_REQUEST', 'a goal cannot have a parent')
        } else {
          if (goal === undefined) return errorResult(state, 'INVALID_REQUEST', 'write a goal before adding other items')
          if (kind === 'outcome') {
            if (parentId === undefined) parentId = goal.id
            else if (parentId !== goal.id) return errorResult(state, 'INVALID_REQUEST', 'an outcome must attach to the main goal')
          } else if (parentId !== undefined) {
            const parent = state.items.find(item => item.id === parentId)
            if (parent === undefined || (parent.id !== goal.id && parent.kind !== 'outcome')) {
              return errorResult(state, 'INVALID_REQUEST', 'item may only attach to the goal or an outcome')
            }
          }
        }
        if (state.items.some(item => item.kind === kind && normalizeKeyText(item.text) === normalizeKeyText(text))) {
          return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent item already exists')
        }
        const id = newItemId(request.opId, 0, reserved)
        const nextItem = {
          id,
          ...(parentId === undefined ? {} : { parentId }),
          kind,
          text,
          source: 'confirmed',
          locked,
          rev: 1,
        }
        return commitHumanContent(state, request, {
          items: [...state.items, nextItem],
          proposals: state.proposals,
          history: [{ action: 'edit', itemId: id, before: null, after: nextItem }],
          hasRequest: state.hasRequest || kind === 'goal',
        })
      }
      case 'confirm': {
        if (request.itemId === undefined) return errorResult(state, 'INVALID_REQUEST', 'confirm requires itemId')
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'confirm does not accept value')
        const item = state.items.find(candidate => candidate.id === request.itemId)
        if (item === undefined) return errorResult(state, 'NOT_FOUND', 'item does not exist')
          if (state.proposals.some(proposal => proposal.itemId === item.id)) {
            return errorResult(state, 'PENDING_PROPOSAL', 'resolve the pending difference first')
          }
        if (item.source === 'confirmed' && item.locked === true) return noopResult(state, 'item already confirmed')
        const before = snapshotItem(item)
        const nextItem = { ...snapshotItem(item), source: 'confirmed', locked: true, rev: item.rev + 1 }
        const items = state.items.map(candidate => candidate.id === item.id ? nextItem : candidate)
        return commitHumanContent(state, request, {
          items,
          proposals: state.proposals,
          history: [{ action: 'confirm', itemId: item.id, before, after: nextItem }],
        })
      }
      case 'reject': {
        if (request.itemId === undefined) return errorResult(state, 'INVALID_REQUEST', 'reject requires itemId')
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'reject does not accept value')
        const item = state.items.find(candidate => candidate.id === request.itemId)
        if (item === undefined) return errorResult(state, 'NOT_FOUND', 'item does not exist')
        const proposal = state.proposals.find(candidate => candidate.itemId === item.id)
        if (proposal !== undefined) {
          const before = snapshotItem(item)
          let nextItem = item
          if (!(item.source === 'confirmed' && item.locked === true)) {
            nextItem = { ...snapshotItem(item), source: 'confirmed', locked: true, rev: item.rev + 1 }
          }
          const items = nextItem === item
            ? state.items
            : state.items.map(candidate => candidate.id === item.id ? nextItem : candidate)
          return commitHumanContent(state, request, {
            items,
            proposals: state.proposals.filter(candidate => candidate.itemId !== item.id),
            history: [{ action: 'reject', itemId: item.id, before, after: snapshotItem(nextItem) }],
          })
        }
        if (item.source !== 'ai' || item.locked) {
          return errorResult(state, 'FORBIDDEN', 'a protected item cannot be rejected without a pending difference')
        }
        const removed = descendantsOf(state.items, item)
        const removedItems = state.items.filter(candidate => removed.has(candidate.id))
        const history = removedItems.map(candidate => ({
          action: 'reject',
          itemId: candidate.id,
          before: snapshotItem(candidate),
          after: null,
        }))
        return commitHumanContent(state, request, {
          items: state.items.filter(candidate => !removed.has(candidate.id)),
          proposals: state.proposals.filter(candidate => !removed.has(candidate.itemId)),
          history,
        })
      }
      case 'accept': {
        if (request.itemId === undefined) return errorResult(state, 'INVALID_REQUEST', 'accept requires itemId')
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'accept does not accept value')
        const item = state.items.find(candidate => candidate.id === request.itemId)
        if (item === undefined) return errorResult(state, 'NOT_FOUND', 'item does not exist')
        const proposal = state.proposals.find(candidate => candidate.itemId === item.id)
        if (proposal === undefined) return errorResult(state, 'NOT_FOUND', 'no pending difference for this item')
        const before = snapshotItem(item)
        const nextItem = {
          ...snapshotItem(item),
          text: proposal.after,
          source: 'confirmed',
          locked: true,
          rev: item.rev + 1,
        }
        if (proposal.ref !== undefined) nextItem.ref = proposal.ref
        else delete nextItem.ref
        const items = state.items.map(candidate => candidate.id === item.id ? nextItem : candidate)
        return commitHumanContent(state, request, {
          items,
          proposals: state.proposals.filter(candidate => candidate.itemId !== item.id),
          history: [{ action: 'accept', itemId: item.id, before, after: nextItem }],
        })
      }
      case 'remove': {
        if (request.itemId === undefined) return errorResult(state, 'INVALID_REQUEST', 'remove requires itemId')
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'remove does not accept value')
        const item = state.items.find(candidate => candidate.id === request.itemId)
        if (item === undefined) return errorResult(state, 'NOT_FOUND', 'item does not exist')
        const removed = descendantsOf(state.items, item)
        const removedItems = state.items.filter(candidate => removed.has(candidate.id))
        const history = removedItems.map(candidate => ({
          action: 'remove',
          itemId: candidate.id,
          before: snapshotItem(candidate),
          after: null,
        }))
        return commitHumanContent(state, request, {
          items: state.items.filter(candidate => !removed.has(candidate.id)),
          proposals: state.proposals.filter(candidate => !removed.has(candidate.itemId)),
          history,
        })
      }
      case 'undo': {
        let targetId = request.itemId
        if (targetId === undefined) {
          const last = [...state.history].reverse().find(entry => entry.action !== 'undo')
          if (last === undefined) return errorResult(state, 'NOT_FOUND', 'no change to undo')
          targetId = last.itemId
        }
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'undo does not accept value')
        const currentItem = state.items.find(item => item.id === targetId)
        const candidates = state.history.filter(entry => entry.itemId === targetId && entry.action !== 'undo')
        if (candidates.length === 0) return errorResult(state, 'NOT_FOUND', 'no change to undo for this item')
        const currentSnapshot = currentItem === undefined ? null : snapshotItem(currentItem)
        const currentKey = stableStringify(currentSnapshot)
        let chosen
        for (let index = candidates.length - 1; index >= 0; index -= 1) {
          const entry = candidates[index]
          if (stableStringify(entry.after) === currentKey) {
            chosen = entry
            break
          }
        }
        if (chosen === undefined) return errorResult(state, 'INVALID_REQUEST', 'current item does not match the recorded change')
        const beforeTarget = chosen.before
        if (beforeTarget === null) {
          if (currentItem === undefined) return errorResult(state, 'INVALID_REQUEST', 'nothing to restore')
          if (currentItem.kind === 'goal' && state.items.some(item => item.id !== currentItem.id)) {
            return errorResult(state, 'INVALID_REQUEST', 'remove child items before undoing the goal')
          }
          if (state.items.some(item => item.parentId === currentItem.id)) {
            return errorResult(state, 'INVALID_REQUEST', 'remove child items before undoing this item')
          }
          const history = [{
            action: 'undo',
            itemId: targetId,
            before: snapshotItem(currentItem),
            after: null,
          }]
          return commitHumanContent(state, request, {
            items: state.items.filter(item => item.id !== currentItem.id),
            proposals: state.proposals.filter(proposal => proposal.itemId !== targetId),
            history,
          })
        }
        // Restore only the selected item, as a new revision.
        const restored = snapshotItem(beforeTarget)
        const existingIndex = state.items.findIndex(item => item.id === targetId)
        const currentRev = currentItem === undefined ? 0 : currentItem.rev
        restored.rev = Math.max(beforeTarget.rev, currentRev) + 1
        let items
        if (existingIndex >= 0) {
          items = state.items.slice()
          items[existingIndex] = restored
        } else {
          items = [...state.items, restored]
        }
        const history = [{
          action: 'undo',
          itemId: targetId,
          before: currentItem === undefined ? null : snapshotItem(currentItem),
          after: restored,
        }]
        try {
          return commitHumanContent(state, request, {
            items,
            proposals: state.proposals.filter(proposal => proposal.itemId !== targetId),
            history,
            hasRequest: state.hasRequest || restored.kind === 'goal',
          })
        } catch (error) {
          if (error instanceof ValidationError) return errorResult(state, 'INVALID_REQUEST', 'the restored item would be orphaned; restore its parent first')
          throw error
        }
      }
      case 'restart': {
        if (request.itemId !== undefined) return errorResult(state, 'INVALID_REQUEST', 'restart does not accept itemId')
        let newGoalText
        if (request.value !== undefined) {
          if (typeof request.value !== 'string') return errorResult(state, 'INVALID_REQUEST', 'restart value must be text')
          newGoalText = normalizeText(request.value, 'request.value')
        }
        const history = state.items.map(item => ({
          action: 'restart',
          itemId: item.id,
          before: snapshotItem(item),
          after: null,
        }))
        let items = []
        if (newGoalText !== undefined) {
          const reserved = reservedIds(state)
          const id = newItemId(request.opId, 0, reserved)
          const goal = {
            id,
            kind: 'goal',
            text: newGoalText,
            source: 'confirmed',
            locked: true,
            rev: 1,
          }
          items = [goal]
          history.push({ action: 'restart', itemId: id, before: null, after: goal })
        }
        return commitHumanContent(state, request, {
          items,
          proposals: [],
          history,
          hasRequest: state.hasRequest || newGoalText !== undefined,
        })
      }
      case 'resend': {
        if (request.itemId !== undefined) return errorResult(state, 'INVALID_REQUEST', 'resend does not accept itemId')
        if (request.value !== undefined) return errorResult(state, 'INVALID_REQUEST', 'resend does not accept value')
        const receipt = state.receipt
        if (receipt === undefined) return errorResult(state, 'NO_RECEIPT', 'there is no correction to resend')
        if (receipt.phase === 'acknowledged') return errorResult(state, 'ALREADY_ACKNOWLEDGED', 'the correction was already acknowledged')
        if (receipt.phase === 'entered') return errorResult(state, 'IN_PROGRESS', 'the correction is already being processed')
        if (receipt.revision !== state.contentRev) return errorResult(state, 'STALE_CONTENT', 'content changed since the correction')
        return commitHumanResend(state, request)
      }
      case 'propose': {
        if (actor !== 'ai') return errorResult(state, 'FORBIDDEN', 'proposal is an AI action')
        const patches = request.items
        if (!Array.isArray(patches) || patches.length === 0) return errorResult(state, 'INVALID_REQUEST', 'items must be a non-empty array')
        const reserved = reservedIds(state)
        let items = state.items.slice()
        let proposals = state.proposals.slice()
        const history = []
        let contentChanged = false
        let candidateChanged = false
        let goalItem = items.find(item => item.kind === 'goal')
        let goalPatchIndex = -1

        for (let index = 0; index < patches.length; index += 1) {
          const result = sanitizeItemPatch(patches[index], index)
          if (!result.ok) return errorResult(state, result.code, result.reason)
        }
        const seenPatchIds = new Set()
        for (const patch of patches) {
          if (patch.id !== undefined) {
            if (seenPatchIds.has(patch.id)) return errorResult(state, 'INVALID_REQUEST', 'an item may only be patched once per call')
            seenPatchIds.add(patch.id)
          }
        }
        if (state.items.some(item => item.kind === 'goal') === false) {
          const index = patches.findIndex(patch => patch.id === undefined && patch.kind === 'goal')
          if (index >= 0) {
            const patch = patches[index]
            if (patch.text === undefined) return errorResult(state, 'INVALID_REQUEST', 'a new goal requires text')
            if (patch.source === 'verified' && patch.ref === undefined) {
              return errorResult(state, 'INVALID_REQUEST', 'verified items require ref')
            }
            const text = normalizeText(patch.text, `request.items[${index}].text`)
            if (retiredConflict(state, text)) {
              return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent goal was previously rejected or removed')
            }
            const id = newItemId(request.opId, index, reserved)
            const goal = {
              id,
              kind: 'goal',
              text,
              source: patch.source === 'verified' ? 'verified' : 'ai',
              ...(patch.ref === undefined ? {} : { ref: patch.ref }),
              locked: false,
              rev: 1,
            }
            items = [...items, goal]
            goalItem = goal
            goalPatchIndex = index
            history.push({ action: 'propose', itemId: id, before: null, after: goal })
            contentChanged = true
          }
        }
        const needsGoal = patches.some((patch, index) => index !== goalPatchIndex && patch.id === undefined && patch.kind !== 'goal')
        if (goalItem === undefined && needsGoal) {
          if (state.requestRef === undefined || state.requestRef.text.trim().length === 0) {
            return errorResult(state, 'INVALID_REQUEST', 'establish a tentative goal first')
          }
          const text = state.requestRef.text.trim().replace(/\s+/gu, ' ').slice(0, 240)
          const id = newItemId(request.opId, 'goal-auto', reserved)
          goalItem = { id, kind: 'goal', text, source: 'ai', locked: false, rev: 1 }
          items = [...items, goalItem]
          history.push({ action: 'propose', itemId: id, before: null, after: goalItem })
          contentChanged = true
        }

        for (let index = 0; index < patches.length; index += 1) {
          if (index === goalPatchIndex) continue
          const patch = patches[index]
          if (patch.id !== undefined) {
            const itemIndex = items.findIndex(item => item.id === patch.id)
            if (itemIndex < 0) return errorResult(state, 'NOT_FOUND', 'item does not exist or was deleted')
            const item = items[itemIndex]
            if (patch.kind !== undefined && patch.kind !== item.kind) {
              return errorResult(state, 'INVALID_REQUEST', 'propose cannot change an item kind')
            }
            if (patch.parentId !== undefined && patch.parentId !== item.parentId) {
              return errorResult(state, 'INVALID_REQUEST', 'propose cannot move an item')
            }
            const newText = patch.text === undefined ? item.text : normalizeText(patch.text, `request.items[${index}].text`)
            let newSource = item.source
            let newRef = item.ref
            if (patch.source === 'verified') {
              if (patch.ref === undefined) return errorResult(state, 'INVALID_REQUEST', 'verified items require ref')
              newSource = 'verified'
              newRef = patch.ref
            } else if (patch.source === 'ai') {
              newSource = 'ai'
              if (patch.ref !== undefined) newRef = patch.ref
              else if (newText !== item.text) newRef = undefined
            } else if (newText !== item.text) {
              newSource = 'ai'
              newRef = undefined
            } else if (patch.ref !== undefined) {
              newRef = patch.ref
            }
            const changed = newText !== item.text || newSource !== item.source || newRef !== item.ref
            if (!changed) continue
            if (newText !== item.text) {
              const duplicate = items.some(other => other.id !== item.id && normalizeKeyText(other.text) === normalizeKeyText(newText))
              if (duplicate) return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent item already exists')
            }
            const protectedItem = item.locked || item.source === 'confirmed' || item.source === 'user' || item.kind === 'goal'
            if (protectedItem) {
              if (newText === item.text) {
                return errorResult(state, 'FORBIDDEN', 'a protected item source or lock cannot be changed by AI')
              }
              const existingProposal = proposals.find(proposal => proposal.itemId === item.id)
              if (existingProposal !== undefined) {
                if (existingProposal.after === newText && existingProposal.why === (patch.why ?? DEFAULT_WHY)) continue
                return errorResult(state, 'PENDING_PROPOSAL', 'this item already has a pending difference')
              }
              const proposal = {
                itemId: item.id,
                baseRev: item.rev,
                before: item.text,
                after: newText,
                why: patch.why ?? DEFAULT_WHY,
                ...(patch.ref === undefined ? {} : { ref: patch.ref }),
              }
              proposals = [...proposals, proposal]
              candidateChanged = true
              continue
            }
            const nextItem = {
              ...snapshotItem(item),
              text: newText,
              source: newSource,
              rev: item.rev + 1,
            }
            if (newRef === undefined) delete nextItem.ref
            else nextItem.ref = newRef
            items = items.slice()
            items[itemIndex] = nextItem
            proposals = proposals.filter(proposal => proposal.itemId !== item.id)
            history.push({ action: 'propose', itemId: item.id, before: snapshotItem(item), after: nextItem })
            contentChanged = true
            continue
          }
          // New item (goal patches were either pre-created or are handled below).
          if (patch.kind === 'goal') {
            if (goalItem === undefined) return errorResult(state, 'INVALID_REQUEST', 'goal could not be established')
            const text = normalizeText(patch.text ?? '', `request.items[${index}].text`)
            if (text === goalItem.text) return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent goal already exists')
            if (retiredConflict(state, text)) {
              return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent goal was previously rejected or removed')
            }
            const existingProposal = proposals.find(proposal => proposal.itemId === goalItem.id)
            if (existingProposal !== undefined) {
              if (existingProposal.after === text && existingProposal.why === (patch.why ?? DEFAULT_WHY)) continue
              return errorResult(state, 'PENDING_PROPOSAL', 'the goal already has a pending difference')
            }
            proposals = [...proposals, {
              itemId: goalItem.id,
              baseRev: goalItem.rev,
              before: goalItem.text,
              after: text,
              why: patch.why ?? DEFAULT_WHY,
              ...(patch.ref === undefined ? {} : { ref: patch.ref }),
            }]
            candidateChanged = true
            continue
          }
          if (patch.kind === undefined) return errorResult(state, 'INVALID_REQUEST', 'a new item requires a kind')
          if (patch.text === undefined) return errorResult(state, 'INVALID_REQUEST', 'a new item requires text')
          if (goalItem === undefined) return errorResult(state, 'INVALID_REQUEST', 'establish a goal before adding items')
          const kind = patch.kind
          const text = normalizeText(patch.text, `request.items[${index}].text`)
          let parentId = patch.parentId
          if (kind === 'outcome') {
            if (parentId === undefined) parentId = goalItem.id
            else if (parentId !== goalItem.id) return errorResult(state, 'INVALID_REQUEST', 'an outcome must attach to the main goal')
          } else if (parentId !== undefined) {
            const parent = items.find(item => item.id === parentId)
            if (parent === undefined || (parent.id !== goalItem.id && parent.kind !== 'outcome')) {
              return errorResult(state, 'INVALID_REQUEST', 'item may only attach to the goal or an outcome')
            }
          }
          if (items.some(item => normalizeKeyText(item.text) === normalizeKeyText(text))) {
            return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent item already exists')
          }
          if (retiredConflict(state, text)) {
            return errorResult(state, 'DUPLICATE_ITEM', 'an equivalent item was previously rejected or removed')
          }
          if (patch.source === 'verified' && patch.ref === undefined) {
            return errorResult(state, 'INVALID_REQUEST', 'verified items require ref')
          }
          const id = newItemId(request.opId, index, reserved)
          const nextItem = {
            id,
            ...(parentId === undefined ? {} : { parentId }),
            kind,
            text,
            source: patch.source === 'verified' ? 'verified' : 'ai',
            ...(patch.ref === undefined ? {} : { ref: patch.ref }),
            locked: false,
            rev: 1,
          }
          items = [...items, nextItem]
          history.push({ action: 'propose', itemId: id, before: null, after: nextItem })
          contentChanged = true
        }

        if (!contentChanged && !candidateChanged) return noopResult(state, 'proposal unchanged')
        const rev = state.rev + 1
        const changeId = changeIdFor(request.opId)
        let next
        if (contentChanged) {
          const contentRev = state.contentRev + 1
          const checks = resetChecks(state.checks, items, contentRev)
          const entries = history.map(entry => historyEntry({
            revision: contentRev,
            changeId,
            action: entry.action,
            itemId: entry.itemId,
            before: entry.before,
            after: entry.after,
            actor: 'ai',
          }))
          next = {
            ...state,
            ...closeDirection(state, 'content'),
            rev,
            contentRev,
            items,
            proposals,
            checks,
            history: [...state.history, ...entries],
            operations: [...state.operations, makeOperation(request, 'ai', { rev, contentRev })],
          }
        } else {
          next = {
            ...state,
            rev,
            proposals,
            operations: [...state.operations, makeOperation(request, 'ai', { rev, contentRev: state.contentRev })],
          }
        }
        validate(next)
        return successResult(next)
      }
      case 'ack': {
        if (actor !== 'ai') return errorResult(state, 'FORBIDDEN', 'ack is an AI action')
        const receipt = state.receipt
        if (receipt === undefined) return errorResult(state, 'NO_RECEIPT', 'there is no correction to acknowledge')
        if (receipt.changeId !== request.changeId) return errorResult(state, 'STALE_CHANGE', 'changeId does not match the latest correction')
        if (receipt.revision !== state.contentRev) return errorResult(state, 'STALE_CONTENT', 'content changed since the correction')
        if (receipt.phase === 'acknowledged') return errorResult(state, 'ALREADY_ACKNOWLEDGED', 'the correction was already acknowledged')
        if (receipt.phase === 'queued' || receipt.phase === 'undelivered') {
          return errorResult(state, 'NOT_ENTERED', 'the correction has not entered model input yet')
        }
        const impact = normalizeText(request.impact, 'request.impact')
        const result = { rev: state.rev, contentRev: state.contentRev, changeId: receipt.changeId }
        const next = {
          ...state,
          receipt: { ...receipt, phase: 'acknowledged', impact },
          operations: [...state.operations, makeOperation(request, 'ai', result)],
        }
        validate(next)
        return successResult(next, { changeId: receipt.changeId })
      }
      case 'check': {
        if (actor !== 'ai') return errorResult(state, 'FORBIDDEN', 'check is an AI action')
        const criterionIds = new Set(state.items.filter(item => item.kind === 'criterion').map(item => item.id))
        const seen = new Set()
        const updated = state.checks.slice()
        let changed = false
        for (const [index, input] of request.checks.entries()) {
          const path = `request.checks[${index}]`
          assertPlainObject(input, path)
          assertKeys(input, ['criterionId', 'result', 'evidence'], ['criterionId', 'result'], path)
          assertId(input.criterionId, `${path}.criterionId`)
          if (!criterionIds.has(input.criterionId)) {
            return errorResult(state, 'NOT_FOUND', 'criterion does not exist')
          }
          if (seen.has(input.criterionId)) return errorResult(state, 'INVALID_REQUEST', 'duplicate criterion in one check call')
          seen.add(input.criterionId)
          if (!['unverified', 'met', 'missed'].includes(input.result)) {
            return errorResult(state, 'INVALID_REQUEST', 'check result is invalid')
          }
          const evidence = input.evidence === undefined ? undefined : assertString(input.evidence, `${path}.evidence`)
          let result = input.result
          let evidenceOut = evidence === undefined ? undefined : evidence.trim()
          if (result === 'met' || result === 'missed') {
            if (evidenceOut === undefined || evidenceOut.length === 0) {
              result = 'unverified'
              evidenceOut = undefined
            }
          } else {
            evidenceOut = undefined
          }
          if (result === 'met' && state.direction) {
            const feedback = state.direction.feedback
            const pending = feedback && feedback.phase !== 'acknowledged' && state.direction.topics.find(t => t.key === feedback.key)
            if (hasUnknownImpact(state) || pending?.affected?.includes(input.criterionId)) {
              return errorResult(state, 'STALE_CHANGE', 'Check the impact and respond to feedback before marking this as met')
            }
          }
          const nextCheck = {
            criterionId: input.criterionId,
            revision: state.contentRev,
            result,
            ...(evidenceOut === undefined ? {} : { evidence: evidenceOut }),
          }
          const existingIndex = updated.findIndex(check => check.criterionId === input.criterionId)
          if (existingIndex >= 0) {
            if (stableStringify(updated[existingIndex]) !== stableStringify(nextCheck)) {
              updated[existingIndex] = nextCheck
              changed = true
            }
          } else {
            updated.push(nextCheck)
            changed = true
          }
        }
        if (!changed) return noopResult(state, 'checks unchanged')
        const result = { rev: state.rev, contentRev: state.contentRev }
        const next = {
          ...state,
          checks: updated,
          operations: [...state.operations, makeOperation(request, 'ai', result)],
        }
        validate(next)
        return successResult(next)
      }
      default:
        return errorResult(state, 'INVALID_REQUEST', 'unknown action')
    }
  } catch (error) {
    if (error instanceof ValidationError) return errorResult(state, 'INVALID_REQUEST', error.message)
    throw error
  }
}
