/**
 * Host half of the dsh-myintent bundle.
 *
 * Registers the Session projection first, then exposes the human command and
 * the model-facing tool only after the projection handle is ready.
 */

import { projectionDefinition } from './src/projection.js'
import { pilotDefinition } from './src/observation.js'
import { registerInterventions } from './src/intervention.js'
import { registerActions } from './src/commands.js'
import { registerAlignment } from './src/tool.js'
import { registerDraftReminder } from './src/reminder.js'
import { Config, readLive } from './src/config.js'
import { startAutoUpdate } from './src/auto-update.js'

export { Config }

export const name = 'dsh-myintent'

/** Required Host services; root checks use the optional `subagents` service at write time. */
export const inject = ['sessionProjections', 'commands', 'tools', 'systemPrompt']

const registeredContexts = new WeakSet()

export async function apply(ctx, config) {
  if (registeredContexts.has(ctx)) return
  registeredContexts.add(ctx)
  try {
    const projections = ctx.get('sessionProjections')
    const commands = ctx.get('commands')
    const tools = ctx.get('tools')
    if (projections === undefined || commands === undefined || tools === undefined) {
      throw new Error('dsh-myintent requires sessionProjections, commands, and tools services')
    }
    let pilot = readLive(config, 'evidencePilot') === true
    let projectionHandle = await projections.register(pilot ? pilotDefinition : projectionDefinition)
    if (pilot) {
      const disposeInterventions = registerInterventions(ctx, projectionHandle)
      if (typeof disposeInterventions !== 'function') {
        try {
          if (typeof projectionHandle?.dispose === 'function') await projectionHandle.dispose()
        } catch {
          // Fall through to a clean error below; never claim the pilot is active.
        }
        projectionHandle = await projections.register(projectionDefinition)
        pilot = false
      }
    }
    const coreHandle = pilot
      ? { stateOf: session => projectionHandle.stateOf(session).core }
      : projectionHandle
    registerActions(ctx, coreHandle)
    registerAlignment(ctx, coreHandle, pilot ? { pilot: true, snapshotHandle: projectionHandle } : undefined)
    if (!pilot) registerDraftReminder(ctx, projectionHandle)
    try {
      const stopAutoUpdate = startAutoUpdate({
        ctx,
        enabled: () => readLive(config, 'autoUpdate') !== false,
      })
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => stopAutoUpdate, 'intent-router: auto update')
      } else if (typeof ctx.on === 'function') {
        ctx.on('dispose', stopAutoUpdate)
      }
    } catch (error) {
      const label = error && typeof error === 'object' && typeof error.name === 'string'
        ? error.name.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'Error'
        : 'Error'
      ctx.logger?.warn?.(`dsh-myintent: 自动更新初始化失败（${label}）`)
    }
    ctx.effect(() => () => {
      registeredContexts.delete(ctx)
    }, 'intent-router: registration lifetime')
  } catch (error) {
    registeredContexts.delete(ctx)
    throw error
  }
}
