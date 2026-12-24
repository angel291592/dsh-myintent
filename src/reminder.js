/**
 * Conditional first-draft reminder.
 *
 * While a root session has no goal yet (including the first model step, before
 * the user message is committed to the projection), contribute one short
 * system-prompt section so the model records its understanding early. The
 * section is derived on each assembly, never changes session state or log
 * records, and withdraws itself as soon as any goal exists.
 */

import { TOOL_NAME } from './tool.js'

export const DRAFT_REMINDER_SECTION = 'myintent:first-draft-reminder'

export const DRAFT_REMINDER = [
  '## Draft the current intent first',
  'No goal is recorded for the current request yet. If this turn asks for a deliverable and the direction is clear enough, call intent_alignment read for the current rev, then call propose once before any other tool call; do not postpone it until after reconnaissance, delegation, or edits. Use the exact shape {"action":"propose","baseRev":n,"items":[...]} with no contentRev or directionRev. Keep the first draft short and supported by the request or checked facts: a concise goal, explicit outcomes and boundaries as separate items, and inferable criteria; never invent items.',
  "If this is a greeting, a pure explanation, a round with no change, or a task whose direction still depends on the user's answer, ignore this reminder and do not create a placeholder goal.",
].join('\n')

function needsDraft(state) {
  if (state === null || typeof state !== 'object') return false
  if (state.incompatible === true) return false
  const items = Array.isArray(state.items) ? state.items : []
  return !items.some(item => item?.kind === 'goal')
}

/**
 * Register the conditional reminder with the host system-prompt service.
 * @param ctx - plugin context with the tools service and optional systemPrompt.
 * @param projectionHandle - awaited Session projection handle.
 */
export function registerDraftReminder(ctx, projectionHandle) {
  const systemPrompt = ctx.systemPrompt ?? ctx.get('systemPrompt')
  if (systemPrompt === undefined || typeof systemPrompt.section !== 'function') return
  const tools = ctx.tools ?? ctx.get('tools')
  const base = typeof systemPrompt.getSectionOrder === 'function'
    ? systemPrompt.getSectionOrder('TEAM_POLICY')
    : 600
  const order = (Number.isFinite(base) ? base : 600) + 2
  const definition = {
    name: DRAFT_REMINDER_SECTION,
    order,
    text(context) {
      if (context?.session === undefined) return ''
      const depth = context.session?.header?.delegationDepth
      if (typeof depth === 'number' && depth > 0) return ''
      if (tools !== undefined && typeof tools.get === 'function' && context.scope !== undefined
        && tools.get(TOOL_NAME, context.scope) === undefined) return ''
      let state
      try {
        state = projectionHandle.stateOf(context.session)
      } catch {
        return ''
      }
      return needsDraft(state) ? DRAFT_REMINDER : ''
    },
  }
  ctx.effect(() => systemPrompt.section(definition), 'intent-router: first-draft reminder')
}
