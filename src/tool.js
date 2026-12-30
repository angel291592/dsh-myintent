/**
 * Model-facing `intent_alignment` tool.
 *
 * The tool shares `decide()` with the human command path. It only exposes
 * read/propose/ack/check/report/respond; user-only actions (edit, confirm, reject, remove,
 * undo, restart, mode) are intentionally absent from its schema and switch.
 */

import {
  HOST_ERROR_TEXT,
  STATE_VERSION,
  decide,
  effectiveChecks,
} from './contract.js'
import {
  authorizeAgent,
  toolErrorText,
  withSessionLock,
} from './commands.js'
import { explain } from './observation.js'

export const TOOL_NAME = 'intent_alignment'

const PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['action'],
  properties: {
    action: {
      type: 'string',
      enum: ['read', 'propose', 'ack', 'check', 'report', 'respond'],
      description: 'Read current state, propose requirements, ack user edits, report a key decision or action, respond to feedback, or check criteria. Send only the fields for the selected action; exact shapes are in the tool guidance.',
    },
    baseRev: {
      type: 'integer',
      description: 'Current rev from read. Required for every action except read.',
    },
    contentRev: {
      type: 'integer',
      description: 'Current contentRev from read. Required for ack, report, respond and check. Omit for read and propose.',
    },
    changeId: {
      type: 'string',
      description: 'Latest correction changeId from read. Required for ack.',
    },
    impact: {
      type: 'string',
      description: 'For ack or respond only: what stops, what stays, and how existing work is affected. Report impact belongs inside report.',
    },
    items: {
      type: 'array',
      description: 'For propose only: item patches keyed by existing id, or new items with kind and text. Omit contentRev and directionRev when proposing.',
      items: { type: 'object', additionalProperties: true },
    },
    checks: {
      type: 'array',
      description: 'For check: criterion results with evidence.',
      items: { type: 'object', additionalProperties: true },
    },
    directionRev: { type: 'integer', description: 'From read. Required for report and respond, and for check after the first report. Omit for propose.' },
    report: {
      type: 'object', additionalProperties: false,
      description: 'For report only: put every topic field inside this nested object, not at the top level.',
      required: ['key', 'kind', 'stage', 'risk', 'subject', 'summary', 'impact', 'affected'],
      properties: {
        key: { type: 'string', description: 'Reuse the same short stable topic id. No spaces.' },
        kind: { type: 'string', enum: ['choice', 'operation', 'gap'] },
        stage: { type: 'string', enum: ['planned', 'reported', 'partial', 'failed', 'unknown', 'withdrawn'] },
        risk: { type: 'string', enum: ['routine', 'consequential', 'irreversible'] },
        subject: { type: 'string', description: 'Short user-facing subject, e.g. 排序方式.' },
        summary: { type: 'string', description: 'One key choice or operation, not a log.' },
        impact: { type: 'string', description: 'Concrete consequence, possible loss or verification gap.' },
        affected: { oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string', enum: ['unknown'] }], description: 'Affected criterion ids or unknown. Empty only for an unrelated choice.' },
        why: { type: 'string' }, alternative: { type: 'string' }, evidence: { type: 'string' },
        feedbackId: { type: 'string', description: 'Include only for the first follow-up on answered feedback.' },
      },
    },
    feedbackId: { type: 'string', description: 'For respond only: id of the delivered feedback, with top-level impact. For a report that follows up answered feedback, put feedbackId inside the nested report instead.' },
  },
}

const OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['message'],
    properties: {
      message: { type: 'string' },
      meta: {},
    },
  },
  render(_args, value) {
    return [{ type: 'text', text: value.message }]
  },
  presentationMeta(_args, value) {
    return value.meta === undefined ? {} : { intentRouter: value.meta }
  },
}

const GUIDANCE = [
  'For a real deliverable, check checkable facts first, read the current intent, and submit your understanding with propose before acting on an assumption.',
  'When the user states a clear task that will produce a deliverable, in the same normal reply (not a separate background turn), before doing side-effectful work or giving the final deliverable, call intent_alignment with action read and then call propose once. Read-only fact checking may come first; do not wait for the user to fill in a form. Build the first draft with exactly these separate roles: (1) goal = a concise name for the deliverable only, never containing scope words like "只导出...", constraints like "不含手机号" or "不写代码", format requests, or acceptance text; (2) outcome = each positive scope or sub-result the deliverable covers, e.g. "只导出勾选行", never a generic statement like "a plan about exporting"; (3) boundary = one item per explicit constraint, prohibition, or invariant, including prohibited data fields and actions; (4) criterion = each acceptance check inferable from the request, phrased against "the current scope" and never restating the initial selection rule, checked/unchecked rows, or fixed counts such as 2 or 8. Do not name checked/selected rows, phone numbers, code, files, or sample counts in any criterion; use generic wording such as "the current scope", "the current field restrictions", or "the current delivery requirements". Classify by meaning: "export only checked rows" is a positive scope and therefore an outcome, not a boundary. Every prohibition or exclusion—"no phone numbers", "exclude phone numbers", "omit X", "without Y", "do not include Z", "no code", "do not create files"—is always its own boundary item, never an outcome, never inside the goal, and not just mentioned in a criterion. Never absorb a boundary into the goal or an outcome, never put scope inside a boundary, and never pack outcomes, boundaries or criteria into the goal text. Create only items supported by the request or checked facts—never invent details; still record a clear goal if no outcome, boundary, or criterion is known yet. New items contain only kind and text—never your own id; use id only to patch an existing item from read, and patch that item instead of adding a duplicate. Example: goal "给订单页出导出方案"; outcome "只导出勾选行"; two separate boundary items "不含手机号" and "不写代码"; criterion "用样例核对当前导出范围和列是否符合要求". When only the scope changes later, patch just that outcome and keep the criterion phrased against the current scope.',
  'If the task still has ambiguity that would change its direction, ask one key question as before and do not guess or create a goal; once the same turn clarifies enough, draft it then. Do not start a draft for greetings, pure explanations, rounds with no change, or background or teammate messages, and never fill a placeholder goal from small talk or missing attachments.',
  'If read shows a goal already exists (including a user-written goal, an old session or an inherited session), skip first creation; when the task changes, follow the existing proposal rules. The first draft must include an explicit goal item and omit its source field so it is recorded as ai-authored, unlocked and unconfirmed. After propose succeeds, call read again only to verify that it took effect; do not claim it is recorded based on the tool confirmation wording alone. For check, send checks as objects with criterionId (the current criterion item id from read), result ("met", "missed", or "unverified"), and concrete evidence for met or missed; do not invent other field names such as criterion, itemId, or status. On a version conflict, re-read at most once, and retry propose at most once only if that re-read shows no goal and the task is still the same clear one; if a concurrent write has created a goal, stop first creation immediately. If the draft is still not shown after any other failure or after a re-read, do not automatically wake the model or inject a new turn, and do not alter existing data; tell the user plainly that the intent is not yet recorded and that they can enter it manually. If nothing else blocks the work you may continue the task, but do not continue any action that awaits a necessary decision.',
  'When scope, boundaries or assumptions change, propose the difference. When the user corrects intent, read it and acknowledge that correction before proposing a new understanding; state in impact what stops, what stays and how existing work is affected. A user edit to one item changes only that item: treat every other current item as still in force exactly as written. Do not rewrite, tighten, reframe, or reformat any other item—including AI-draft boundaries or criteria—when acknowledging or applying the user\'s edit. If you think another item should change, leave it untouched, do not call propose on it, and mention the suggestion in your reply for the user to decide. Other work may still follow the old requirement, so verify through the existing collaboration channel instead of claiming it stopped. Before delivering, check each criterion with evidence.',
  'Keep requirements separate from how you work. At the first consequential assumption, a change of approach, a significant action or result, a milestone or delivery, consider what the user might choose differently or lose. Only report material changes; skip routine activity. Read first and verify after writing. For report, respond and check, use the latest baseRev, contentRev and directionRev from read. Reuse topic keys. Write short plain statements in the user’s language, not private reasoning, raw logs, commands, paths, secrets or personal details. Label predictions and examples. Compare the current outcome with an alternative if known.',
  'Before possible loss, disclosure, spending or crossing a boundary, report the plan and consequence. Pause that action for the actual decision and required approvals even when recording fails. Report partial or unknown outcomes honestly. Claims are AI-reported, not independently verified. A success message does not demonstrate saved data: check by reading it back or report the gap and mark unverified.',
  'For current delivered feedback use respond with feedbackId and impact, not ack. Explain what stops, what stays and what still needs verification. Ask one focused question if ambiguous. Check other work before claiming it stopped. Report the revised approach with report.feedbackId and verify the result separately; a response is not execution. Feedback is not approval and never changes requirements by itself. If a new operation affects the user while a response is pending, report it as a separate operation now, not as a change to the pending topic.',
  'Use these exact tool argument shapes: read = {"action":"read"}. propose = {"action":"propose","baseRev":n,"items":[...]}; never include contentRev or directionRev in propose. ack = {"action":"ack","baseRev":n,"contentRev":n,"changeId":"...","impact":"..."}. report = {"action":"report","baseRev":n,"contentRev":n,"directionRev":n,"report":{...}}. Put every topic field inside the nested report object, not at the top level. respond = {"action":"respond","baseRev":n,"contentRev":n,"directionRev":n,"feedbackId":"...","impact":"..."}. check = {"action":"check","baseRev":n,"contentRev":n,"directionRev":n,"checks":[...]}; directionRev is optional only before any direction data exists. Omit fields not listed for the chosen action. When a reply says the arguments are invalid, follow its stated shape and make at most one corrected retry for the same call; if it still fails, stop retrying and tell the user the tool call could not be completed.',
  'Questioning modes: deep — check existing conventions, then ask one next impactful user-owned question at a time (scope, acceptance example) and challenge contradictions; balance — keep existing formats, ask only the key user-owned question with a recommendation, and never ask about file libraries or function names; low — follow conventions for reversible details and mark assumptions as AI tentative, but still confirm before a scope or data-disclosure change or an irreversible act, never defaulting to full data or permission.',
  'In every mode, do not repeat confirmed answers, act when enough is known, and pause only the affected action while a key question is unanswered. Confirming or editing items in the dsh-myintent pane is not host tool approval and does not answer an existing question card. A mode change never changes confirmed needs, grants permission, restarts work or wakes an idle session.',
  'Skip intent_alignment for greetings, explanations, and rounds with no change. Never present a guess or an AI check as a user decision, and never use it to confirm, reject, edit, remove, undo, restart, or switch modes.',
].join(' ')

const PILOT_GUIDANCE = [
  'Use intent_alignment only when the user asks to record requirements, when a clear deliverable is being started, when a key constraint must survive across steps, or when direction clearly changes. Simple tasks go directly. Skip greetings, pure explanations, small edits and ordinary questions without calling it. Do not wake, retry or schedule another turn merely to fill records.',
  'Check checkable facts first; never invent unknowns. For a deliverable, read current intent and, if no goal exists, propose once before acting on an assumption. Keep goal to the deliverable name only (no scope, constraints, format or acceptance text); put each positive scope or sub-result in outcome (including "only checked rows"); put each prohibition, exclusion or invariant in its own boundary; phrase criteria against the current scope, without naming rows, code, files, phone numbers or sample counts. Create only request- or fact-supported items; a goal-only draft is valid. Ask one key user-owned question if ambiguity changes direction.',
  'New items contain only kind and text. Patch existing items only by id with the difference; changing one item leaves every other item as written. AI-created items are tentative and unconfirmed. A proposal is not acceptance, ack is not execution, a check is only an AI-reported claim, and a reminder or readback is not user confirmation. Never confirm, edit, remove, undo, restart or switch modes for the user. Label AI-filled source:verified only as "AI provided a source".',
  'When the user corrects intent, read first and acknowledge the correction before proposing a new understanding. State in impact what stops, what stays and how existing work is affected. A user edit to one item changes only that item; do not rewrite, tighten, reframe or reformat any other item. If another item should change, leave it untouched and say so for the user to decide. Other work may still follow the old requirement; check through the existing channel and do not claim it stopped.',
  'For delivered feedback use respond with feedbackId and impact, not ack. Explain what stops, what stays and what still needs verification. Put report.feedbackId inside report when following up and verify the result separately; a response is not execution, and feedback is not approval. If a new operation affects the user while a response is pending, report it as a separate operation now.',
  'Read first and verify after writing. After propose, ack or check, call read and claim saved only if readback shows it; if not shown after failure or re-read, do not wake or retry indefinitely and do not alter existing data, say plainly it is not yet recorded and manual entry can be used. Check acceptance criteria only when criteria exist and delivery is at hand, using concrete evidence for met/missed. Report partial or unknown outcomes honestly; a success message does not prove saved data. Claims are AI-reported, not independently verified.',
  'If read shows a goal already exists (including user-written, old or inherited), skip first creation; when scope, boundaries or assumptions change, propose only the difference. Use each action\'s latest baseRev, contentRev and directionRev from read; directionRev is optional only before any direction data exists. Report/respond/check shapes and topic fields stay exact. Reuse stable topic keys; keep statements short and plain in the user\'s language; label predictions and examples; skip routine activity.',
  'Before possible loss, disclosure, spending or crossing a boundary, report the plan and consequence. Pause that action for the actual decision and required approvals even when recording fails. Dangerous operations still require the user\'s own decision.',
  'Use these exact field shapes and omit anything not listed: read {"action":"read"}; propose action,baseRev,items; ack action,baseRev,contentRev,changeId,impact; check action,baseRev,contentRev,directionRev (when direction data exists),checks; report action,baseRev,contentRev,directionRev,report (all topic fields nested); respond action,baseRev,contentRev,directionRev,feedbackId,impact. On a version conflict, re-read at most once and retry propose at most once only if that re-read shows no goal and the task is unchanged; if a concurrent write created a goal, stop first creation immediately. If arguments are malformed, follow the stated error shape and make at most one corrected retry; if it still fails, stop and say the call could not be completed.',
  'Questioning modes: deep — check existing conventions, then ask one next impactful user-owned question at a time (scope, acceptance example) and challenge contradictions; balance — keep existing formats, ask only the key user-owned question with a recommendation, and never ask about file libraries or function names; low — follow conventions for reversible details and mark assumptions as AI tentative, but still confirm before a scope or data-disclosure change or an irreversible act, never defaulting to full data or permission. In every mode, do not repeat confirmed answers, act when enough is known, and pause only the affected action while a key question is unanswered. Confirming or editing items in the dsh-myintent pane is not host tool approval and does not answer an existing question card. A mode change never changes confirmed needs, grants permission, restarts work or wakes an idle session.',
  'Keep private reasoning, raw logs, commands, paths, secrets, personal details and internal implementation or routing details out of user-facing replies and tool fields; use neutral wording. Write impact plainly so a non-specialist can judge what stops, what stays and what may be lost.',
  'When a reminder says requirements may have changed, re-read the current user input and relevant work first; do not treat old checks as current evidence and keep unaffected constraints. When it says an operation may be incomplete, verify the relevant result; if you cannot, state what was attempted and what remains unknown, and never claim completion. Use returned advice only as review-status metadata, never as user confirmation; checks marked unverified remain unverified.',
].join(' ')

function isPlainObject(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const INVALID_ARGS = Object.freeze({
  read: 'Invalid read arguments. Send only {"action":"read"}.',
  propose: 'Invalid propose arguments. Send only action, baseRev and items; omit contentRev and directionRev.',
  ack: 'Invalid ack arguments. Send only action, baseRev, contentRev, changeId and impact.',
  check: 'Invalid check arguments. Send action, baseRev, contentRev, directionRev and checks; directionRev is optional only before direction data exists.',
  report: 'Invalid report arguments. Send action, baseRev, contentRev, directionRev and one report object; put topic fields inside the nested report object, not at the top level.',
  respond: 'Invalid respond arguments. Send action, baseRev, contentRev, directionRev, feedbackId and impact.',
})
const INVALID_ACTION = 'Unsupported action. Use read, propose, ack, check, report or respond.'

function invalidArgs(action) {
  throw new Error(INVALID_ARGS[action] ?? INVALID_ACTION)
}

function assertOnly(value, allowed, required, action) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) invalidArgs(action)
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key) || value[key] === undefined) invalidArgs(action)
  }
}

function normalizeToolArgs(args) {
  if (!isPlainObject(args)) throw new Error(INVALID_ACTION)
  const action = args.action
  if (action === 'read') {
    assertOnly(args, ['action'], ['action'], action)
    return args
  }
  if (action === 'propose') {
    assertOnly(args, ['action', 'baseRev', 'items'], ['action', 'baseRev', 'items'], action)
    if (!Array.isArray(args.items)) invalidArgs(action)
    return args
  }
  if (action === 'ack') {
    assertOnly(args, ['action', 'baseRev', 'contentRev', 'changeId', 'impact'], ['action', 'baseRev', 'contentRev', 'changeId', 'impact'], action)
    return args
  }
  if (action === 'check') {
    assertOnly(args, ['action', 'baseRev', 'contentRev', 'checks', 'directionRev'], ['action', 'baseRev', 'contentRev', 'checks'], action)
    if (!Array.isArray(args.checks)) invalidArgs(action)
    return args
  }
  if (action === 'report' || action === 'respond') {
    const fields = ['action', 'baseRev', 'contentRev', 'directionRev', ...(action === 'report' ? ['report'] : ['feedbackId', 'impact'])]
    assertOnly(args, fields, fields, action)
    return args
  }
  throw new Error(INVALID_ACTION)
}

function readStateForTool(ctx, projectionHandle, exec) {
  const agent = exec.agent
  if (agent === undefined) throw new Error('dsh-myintent requires a session.')
  const auth = authorizeAgent(ctx, agent)
  if (!auth.ok) throw new Error(auth.text)
  let raw
  try {
    raw = projectionHandle.stateOf(agent.session)
  } catch {
    throw new Error(HOST_ERROR_TEXT.unavailable)
  }
  const wrapped = isPlainObject(raw) && isPlainObject(raw.core) && isPlainObject(raw.watch) ? raw : undefined
  const state = wrapped === undefined ? raw : wrapped.core
  return { agent, state, ...(wrapped === undefined ? {} : { snapshot: wrapped }) }
}

function readPayload(state) {
  const feedback = state.direction?.feedback
  const currentReceipt = state.receipt !== undefined && state.receipt.revision === state.contentRev
    ? state.receipt
    : undefined
  return {
    mode: state.mode,
    rev: state.rev,
    contentRev: state.contentRev,
    hasRequest: state.hasRequest,
    latestChangeId: currentReceipt?.changeId ?? null,
    receipt: currentReceipt === undefined ? null : {
      changeId: currentReceipt.changeId,
      revision: currentReceipt.revision,
      phase: currentReceipt.phase,
      ...(currentReceipt.impact === undefined ? {} : { impact: currentReceipt.impact }),
    },
    items: state.items,
    proposals: state.proposals,
    ...effectiveChecks(state),
    directionRev: state.direction?.rev ?? 0,
    topics: state.direction?.topics ?? [],
    feedback: !feedback ? null : {
      id: feedback.id, key: feedback.key, at: feedback.at, basis: feedback.basis,
      text: feedback.text, phase: feedback.phase, ...(feedback.impact ? { impact: feedback.impact } : {}),
    },
    ...(state.incompatible ? { incompatible: true } : {}),
    ...(state.inheritedThrough === undefined ? {} : { inheritedThrough: state.inheritedThrough }),
  }
}

function readPilotPayload(snapshot) {
  const explained = explain(snapshot.core, snapshot.watch)
  const payload = readPayload(snapshot.core)
  payload.checks = explained.checks
  if (explained.checksBlocked) payload.checksBlocked = true
  else delete payload.checksBlocked
  payload.advice = {
    ...explained.advice,
    priorClaims: explained.advice.priorClaims.map(claim => ({
      criterionId: claim.criterionId,
      result: claim.result,
    })),
  }
  return payload
}

function summaryMessage(action, noop) {
  if (noop) return 'No change.'
  switch (action) {
    case 'propose':
      return 'Submitted understanding; no user confirmation is implied. Use intent_alignment read to verify.'
    case 'ack':
      return 'Submitted acknowledgment; use intent_alignment read to verify the resulting state.'
    case 'check':
      return 'Submitted checks; use intent_alignment read to verify the resulting state.'
    case 'report':
    case 'respond':
      return 'Submitted. Read back the latest approach and feedback. This does not authorize or execute work.'
    default:
      return 'Submitted.'
  }
}

async function executeTool(ctx, projectionHandle, args, exec, options = {}) {
  const clean = normalizeToolArgs(args)
  if (clean.action === 'read') {
    const snapshotHandle = options.snapshotHandle
    if (snapshotHandle !== undefined) {
      const agent = exec.agent
      if (agent === undefined) throw new Error('dsh-myintent requires a session.')
      const auth = authorizeAgent(ctx, agent)
      if (!auth.ok) throw new Error(auth.text)
      let snapshot
      try {
        snapshot = snapshotHandle.stateOf(agent.session)
      } catch {
        throw new Error(HOST_ERROR_TEXT.unavailable)
      }
      if (!isPlainObject(snapshot) || !isPlainObject(snapshot.core) || !isPlainObject(snapshot.watch)) {
        throw new Error(HOST_ERROR_TEXT.unavailable)
      }
      return { message: JSON.stringify(readPilotPayload(snapshot)) }
    }
    const { state, snapshot } = readStateForTool(ctx, projectionHandle, exec)
    return { message: JSON.stringify(snapshot === undefined ? readPayload(state) : readPilotPayload(snapshot)) }
  }
  if (exec.signal?.aborted) throw new Error('Operation cancelled.')
  const initial = readStateForTool(ctx, projectionHandle, exec)
  return withSessionLock(initial.agent.session, exec.signal, async () => {
    if (exec.signal?.aborted) throw new Error('Operation cancelled.')
    const { agent, state } = readStateForTool(ctx, projectionHandle, exec)
    const request = { ...clean, opId: exec.callId }
    const result = decide(state, request, 'ai')
    if (!result.ok) throw new Error(toolErrorText(result))
    if (result.duplicate) return { message: summaryMessage(clean.action, false) }
    if (result.noop || result.changed !== true) return { message: summaryMessage(clean.action, true) }
    const marker = {
      type: 'intent-router/post',
      version: result.post.direction ? 2 : 1,
      stateVersion: result.post.direction ? STATE_VERSION : 1,
      callId: exec.callId,
      action: clean.action,
      baseRev: clean.baseRev,
      contentRev: clean.contentRev ?? state.contentRev,
      post: result.post,
    }
    return {
      message: summaryMessage(clean.action, false),
      meta: marker,
    }
  })
}

/**
 * Register the intent alignment tool and its short prompt guidance.
 * @param ctx - plugin context with the tools service.
 * @param projectionHandle - awaited Session projection handle.
 */
export function registerAlignment(ctx, projectionHandle, options = {}) {
  const tools = ctx.tools ?? ctx.get('tools')
  const pilot = options?.pilot === true || options?.evidencePilot === true
  const snapshotHandle = options?.snapshotHandle ?? options?.handle ?? options?.observationHandle
  const definition = {
    name: TOOL_NAME,
    description: 'Read the current intent and versions; propose requirements, ack a user correction, report consequential choices or operations and their impact, respond to delivered feedback, and check acceptance criteria with evidence. User-only edits, confirmation, rejection, removal, undo, restart and mode switches are not available here.',
    parameters: PARAMETERS,
    output: OUTPUT,
    guidance: {
      order: 'TOOL_GOAL',
      text: pilot ? PILOT_GUIDANCE : GUIDANCE,
    },
    async execute(args, exec) {
      return executeTool(ctx, projectionHandle, args, exec, pilot ? { snapshotHandle } : {})
    },
  }
  ctx.effect(() => tools.register(definition), 'intent-router: tool')
}
