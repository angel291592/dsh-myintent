import z from '@deepseek-ai/schemastery'

export const Config = z.object({
  autoUpdate: z.boolean().default(true).volatile(),
  evidencePilot: z.boolean().default(false),
})

/** Cordis keeps live references; direct tests may pass ordinary values. */
export function readLive(config, field) {
  const value = config?.[field]
  return typeof value?.get === 'function' ? value.get() : value
}
