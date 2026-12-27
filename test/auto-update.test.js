import test from 'node:test'
import assert from 'node:assert/strict'
import { Config, apply as applyPlugin } from '../index.js'
import { readLive } from '../src/config.js'
import {
  AUTO_UPDATE_DEFAULTS,
  compareVersions,
  parseStableVersion,
  pickUpdateVersion,
  startAutoUpdate,
} from '../src/auto-update.js'

const flush = () => new Promise(resolve => setImmediate(resolve))

function createClock(start = 0) {
  let sequence = 0
  const timers = new Map()
  const clock = {
    now: start,
    setTimeout(fn, ms) {
      const timer = { id: (sequence += 1), at: clock.now + ms, fn, unref() {} }
      timers.set(timer.id, timer)
      return timer
    },
    clearTimeout(timer) {
      if (timer) timers.delete(timer.id)
    },
    pending() {
      return [...timers.values()].sort((left, right) => left.at - right.at || left.id - right.id)
    },
    delays() {
      return clock.pending().map(timer => timer.at - clock.now)
    },
    async advance(ms) {
      const target = clock.now + ms
      for (;;) {
        const due = clock.pending().find(timer => timer.at <= target)
        if (!due) break
        timers.delete(due.id)
        clock.now = Math.max(clock.now, due.at)
        due.fn()
        await flush()
      }
      clock.now = target
    },
  }
  return clock
}

function createLogger() {
  const lines = []
  const record = level => text => lines.push({ level, text })
  return { lines, info: record('info'), warn: record('warn'), error: record('error') }
}

function createApplyContext(manager) {
  const effects = []
  const logger = createLogger()
  const ctx = {
    logger,
    effect(fn, label) {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    get(service) {
      if (service === 'sessionProjections') return { register: async () => ({ stateOf: () => ({}) }) }
      if (service === 'commands') return { register: () => () => {} }
      if (service === 'tools') return { register: () => () => {} }
      if (service === 'systemPrompt') return { getSectionOrder: () => undefined, section: () => () => {} }
      if (service === 'pluginManager') return manager
      return undefined
    },
  }
  return { ctx, effects, logger }
}

function createManager({ listing, listError, updateError, outcome, onList, onUpdate } = {}) {
  const calls = { list: [], update: [] }
  return {
    calls,
    async listVersions(...args) {
      calls.list.push(args)
      if (onList) await onList(...args)
      if (listError) throw listError
      return typeof listing === 'function' ? await listing(...args) : listing
    },
    async updateBundle(...args) {
      calls.update.push(args)
      if (onUpdate) await onUpdate(...args)
      if (updateError) throw updateError
      return typeof outcome === 'function' ? await outcome(...args) : outcome
    },
  }
}

function listed(versions, overrides = {}) {
  return { status: 'listed', installed: '3.3.0', versions, ...overrides }
}

function stable(version, extra = {}) {
  return { version, bundle: true, tags: ['latest'], prerelease: false, ...extra }
}

function start(options) {
  return startAutoUpdate({
    clock: options.clock,
    logger: options.logger,
    getManager: () => options.manager,
    now: options.now ?? (() => 1700000000000),
    random: options.random ?? (() => 0.5),
    ...options.overrides,
  })
}

test('stable version parsing and comparison reject prerelease and unsafe numbers', () => {
  assert.deepEqual(parseStableVersion('3.3.0'), [3, 3, 0])
  assert.deepEqual(parseStableVersion('10.20.30'), [10, 20, 30])
  for (const value of [
    'v3.3.0',
    '3.3',
    '3.3.0-rc.1',
    '3.3.0+build',
    '03.3.0',
    '999999999999999999999.0.0',
    '',
    null,
    undefined,
  ]) {
    assert.equal(parseStableVersion(value), null, String(value))
  }
  assert.ok(compareVersions([3, 3, 1], [3, 3, 0]) > 0)
  assert.ok(compareVersions([3, 2, 9], [3, 3, 0]) < 0)
  assert.equal(compareVersions([3, 3, 0], [3, 3, 0]), 0)
  assert.equal(AUTO_UPDATE_DEFAULTS.initialDelayMs, 30_000)
  assert.equal(AUTO_UPDATE_DEFAULTS.intervalMs, 6 * 60 * 60 * 1_000)
  assert.equal(AUTO_UPDATE_DEFAULTS.retryMaxMs, 30 * 60 * 1_000)
})

test('version selection only accepts newer stable bundle versions tagged latest', () => {
  const versions = [
    stable('3.3.0'),
    stable('3.4.0', { tags: ['next'] }),
    stable('3.5.0-rc.1', { prerelease: true }),
    stable('3.6.0', { bundle: false }),
    stable('3.7.0', { deprecated: 'superseded' }),
    stable('3.8.0', { incompatible: ['dsh'] }),
    stable('3.9.0', { incompatible: true }),
    stable('4.0.0', { tags: ['latest', 'next'] }),
    stable('3.8.5'),
  ]
  assert.equal(pickUpdateVersion(versions, '3.3.0'), '4.0.0')
  assert.equal(pickUpdateVersion([stable('3.3.0')], '3.3.0'), undefined)
  assert.equal(pickUpdateVersion([stable('3.3.1')], '3.3.0-rc.1'), undefined)
  assert.equal(pickUpdateVersion('not-an-array', '3.3.0'), undefined)
})

test('successful update waits 30 seconds, installs the latest stable version, and stops', async () => {
  const clock = createClock()
  const logger = createLogger()
  const manager = createManager({
    listing: listed([stable('3.3.0'), stable('3.4.0')], { registry: 'https://registry.example' }),
    outcome: { step: 'install', to: '3.4.0', result: { application: 'applied' } },
  })
  const stop = start({ clock, logger, manager })
  try {
    assert.deepEqual(clock.delays(), [30_000])
    await clock.advance(29_999)
    assert.equal(manager.calls.list.length, 0)
    await clock.advance(1)
    assert.equal(manager.calls.list.length, 1)
    assert.equal(manager.calls.list[0][0], 'dsh-myintent')
    assert.equal(manager.calls.list[0][1], undefined)
    assert.ok(manager.calls.list[0][2] instanceof AbortSignal)
    assert.equal(manager.calls.list[0][2].aborted, false)
    assert.equal(manager.calls.update.length, 1)
    const [packageName, target, request] = manager.calls.update[0]
    assert.equal(packageName, 'dsh-myintent')
    assert.equal(target, '3.4.0')
    assert.match(request.requestId, /^dsh-myintent-auto-1700000000000-[a-z0-9]+$/u)
    assert.equal(request.registry, 'https://registry.example')
    assert.deepEqual(clock.pending(), [])
    assert.match(logger.lines.at(-1).text, /已自动更新到 3\.4\.0，新版本已生效/u)
    await clock.advance(24 * 60 * 60 * 1_000)
    assert.equal(manager.calls.list.length, 1)
  } finally {
    stop()
  }
})

test('a successful install requiring restart stops background checks and omits empty registry', async () => {
  const clock = createClock()
  const logger = createLogger()
  const manager = createManager({
    listing: listed([stable('3.4.0')], { registry: '' }),
    outcome: { step: 'install', to: '3.4.0', result: { application: 'restart-required' } },
  })
  const stop = start({ clock, logger, manager })
  try {
    await clock.advance(30_000)
    assert.equal(manager.calls.update.length, 1)
    assert.equal('registry' in manager.calls.update[0][2], false)
    assert.deepEqual(clock.pending(), [])
    assert.match(logger.lines.at(-1).text, /重启 DSH 后生效/u)
    await clock.advance(48 * 60 * 60 * 1_000)
    assert.equal(manager.calls.list.length, 1)
  } finally {
    stop()
  }
})

test('no available update resets the schedule to a six-hour interval', async () => {
  const clock = createClock()
  const logger = createLogger()
  const manager = createManager({
    listing: listed([stable('3.3.0'), stable('3.4.0', { tags: ['next'] })]),
  })
  const stop = start({ clock, logger, manager })
  try {
    await clock.advance(30_000)
    assert.equal(manager.calls.list.length, 1)
    assert.deepEqual(clock.delays(), [6 * 60 * 60 * 1_000])
    await clock.advance(6 * 60 * 60 * 1_000 - 1)
    assert.equal(manager.calls.list.length, 1)
    await clock.advance(1)
    assert.equal(manager.calls.list.length, 2)
    assert.equal(manager.calls.update.length, 0)
    assert.match(logger.lines.at(-1).text, /当前已是最新可用版本（3\.3\.0）/u)
  } finally {
    stop()
  }
})

test('failures back off from one minute to a thirty-minute cap without exposing raw errors', async () => {
  const clock = createClock()
  const logger = createLogger()
  const secret = new Error('https://user:secret-token@example.invalid/path')
  secret.code = 'E_TEST'
  const manager = createManager({ listError: secret })
  const stop = start({ clock, logger, manager })
  try {
    const delays = [60_000, 120_000, 240_000, 480_000, 960_000, 1_800_000, 1_800_000]
    await clock.advance(30_000)
    assert.equal(manager.calls.list.length, 1)
    for (const delay of delays) {
      assert.deepEqual(clock.delays(), [delay])
      await clock.advance(delay)
    }
    assert.equal(manager.calls.list.length, 8)
    const warning = logger.lines.find(line => line.level === 'warn').text
    assert.match(warning, /E_TEST/u)
    assert.doesNotMatch(warning, /secret-token|example\.invalid/u)
  } finally {
    stop()
  }
})

test('a successful check after failures resets the backoff to the regular interval', async () => {
  const clock = createClock()
  const logger = createLogger()
  let fail = true
  const manager = createManager({
    listing: () => {
      if (fail) throw Object.assign(new Error('offline'), { name: 'NetworkError' })
      return listed([stable('3.3.0')])
    },
  })
  const stop = start({ clock, logger, manager })
  try {
    await clock.advance(30_000)
    assert.deepEqual(clock.delays(), [60_000])
    await clock.advance(60_000)
    assert.deepEqual(clock.delays(), [120_000])
    fail = false
    await clock.advance(120_000)
    assert.deepEqual(clock.delays(), [6 * 60 * 60 * 1_000])
    fail = true
    await clock.advance(6 * 60 * 60 * 1_000)
    assert.deepEqual(clock.delays(), [60_000])
  } finally {
    stop()
  }
})

test('a hung version listing is aborted after the timeout and retried later', async () => {
  const clock = createClock()
  const logger = createLogger()
  let signal
  const manager = createManager({
    onList: (...args) => {
      signal = args[2]
      return new Promise(() => {})
    },
  })
  const stop = start({ clock, logger, manager, overrides: { checkTimeoutMs: 1_000 } })
  try {
    await clock.advance(30_000)
    assert.equal(manager.calls.list.length, 1)
    assert.equal(signal.aborted, false)
    assert.deepEqual(clock.delays(), [1_000])
    await clock.advance(1_000)
    assert.equal(signal.aborted, true)
    assert.deepEqual(clock.delays(), [60_000])
    assert.match(logger.lines.find(line => line.level === 'warn').text, /TimeoutError/u)
  } finally {
    stop()
  }
})

test('missing plugin-manager APIs stop auto-update quietly and never retry', async () => {
  for (const manager of [undefined, {}, { listVersions() {} }]) {
    const clock = createClock()
    const logger = createLogger()
    const stop = start({ clock, logger, manager })
    try {
      await clock.advance(30_000)
      assert.deepEqual(clock.pending(), [])
      assert.match(logger.lines.at(-1).text, /不提供插件更新接口/u)
      await clock.advance(48 * 60 * 60 * 1_000)
    } finally {
      stop()
    }
  }
})

test('not-updatable installs pause forever while other refused checks retry with backoff', async () => {
  const clock = createClock()
  const logger = createLogger()
  const notUpdatable = createManager({ listing: { status: 'refused', problem: 'not-updatable' } })
  const stop = start({ clock, logger, manager: notUpdatable })
  try {
    await clock.advance(30_000)
    assert.deepEqual(clock.pending(), [])
    assert.match(logger.lines.at(-1).text, /跳过自动更新/u)
    await clock.advance(48 * 60 * 60 * 1_000)
    assert.equal(notUpdatable.calls.list.length, 1)
  } finally {
    stop()
  }

  const retryClock = createClock()
  const retryLogger = createLogger()
  const refused = createManager({
    listing: { status: 'refused', problem: 'https://user:secret@example.invalid/error' },
  })
  const stopRetry = start({ clock: retryClock, logger: retryLogger, manager: refused })
  try {
    await retryClock.advance(30_000)
    assert.deepEqual(retryClock.delays(), [60_000])
    const warning = retryLogger.lines.find(line => line.level === 'warn').text
    assert.match(warning, /unknown/u)
    assert.doesNotMatch(warning, /secret|example\.invalid/u)
  } finally {
    stopRetry()
  }
})

test('disabling during the initial wait skips the query, and enabling resumes at the next interval', async () => {
  const clock = createClock()
  const logger = createLogger()
  let enabled = false
  const manager = createManager({ listing: listed([stable('3.4.0')]) })
  const stop = start({ clock, logger, manager, overrides: { enabled: () => enabled } })
  try {
    await clock.advance(30_000)
    assert.equal(manager.calls.list.length, 0)
    assert.deepEqual(clock.delays(), [6 * 60 * 60 * 1_000])
    enabled = true
    await clock.advance(6 * 60 * 60 * 1_000)
    assert.equal(manager.calls.list.length, 1)
    assert.equal(manager.calls.update.length, 1)
  } finally {
    stop()
  }
})

test('disabling while a listing is in flight prevents the installation and keeps the regular interval', async () => {
  const clock = createClock()
  const logger = createLogger()
  let enabled = true
  let disableAfterFirstListing = true
  const manager = createManager({
    listing: async () => listed([stable('3.4.0')]),
    onList: () => {
      if (disableAfterFirstListing) {
        enabled = false
        disableAfterFirstListing = false
      }
    },
  })
  const stop = start({ clock, logger, manager, overrides: { enabled: () => enabled } })
  try {
    await clock.advance(30_000)
    assert.equal(manager.calls.list.length, 1)
    assert.equal(manager.calls.update.length, 0)
    assert.deepEqual(clock.delays(), [6 * 60 * 60 * 1_000])
    enabled = true
    await clock.advance(6 * 60 * 60 * 1_000)
    assert.equal(manager.calls.update.length, 1)
  } finally {
    stop()
  }
})

test('two updater instances do not run overlapping checks', async () => {
  const clock = createClock()
  const logger = createLogger()
  let release
  const pending = new Promise(resolve => {
    release = resolve
  })
  const first = createManager({
    onList: () => pending,
    listing: listed([stable('3.3.0')]),
  })
  const second = createManager({ listing: listed([stable('3.4.0')]) })
  const stopFirst = startAutoUpdate({
    clock,
    logger,
    getManager: () => first,
    initialDelayMs: 10,
    intervalMs: 5_000,
  })
  const stopSecond = startAutoUpdate({
    clock,
    logger,
    getManager: () => second,
    initialDelayMs: 10,
    intervalMs: 5_000,
  })
  try {
    await clock.advance(10)
    assert.equal(first.calls.list.length, 1)
    assert.equal(second.calls.list.length, 0)
    release()
    await flush()
    assert.equal(second.calls.list.length, 0)
    assert.deepEqual(clock.delays(), [5_000, 5_000])
  } finally {
    stopFirst()
    stopSecond()
  }
})

test('stopping is idempotent, clears timers, and aborts an in-flight version listing', async () => {
  const clock = createClock()
  const logger = createLogger()
  let signal
  let release
  const manager = createManager({
    onList: (...args) => {
      signal = args[2]
      return new Promise(resolve => {
        release = () => resolve(listed([stable('3.3.0')]))
      })
    },
  })
  const stop = start({ clock, logger, manager })
  await clock.advance(30_000)
  assert.equal(signal.aborted, false)
  assert.ok(clock.pending().length > 0)
  stop()
  stop()
  assert.equal(signal.aborted, true)
  assert.deepEqual(clock.pending(), [])
  release()
  await flush()
  assert.equal(manager.calls.list.length, 1)
  assert.equal(logger.lines.some(line => line.level === 'warn'), false)
})

test('the public Config schema exposes a live default-on autoUpdate field', () => {
  assert.equal(typeof Config, 'function')
  assert.equal(Config({}).autoUpdate.get(), true)
  assert.equal(Config({ autoUpdate: false }).autoUpdate.get(), false)
  assert.equal(readLive(Config({}), 'autoUpdate'), true)
  assert.equal(readLive(Config({ autoUpdate: false }), 'autoUpdate'), false)
  assert.equal(readLive({ autoUpdate: true }, 'autoUpdate'), true)
  assert.equal(readLive(undefined, 'autoUpdate'), undefined)
})

test('registered apply starts the default-on updater, schedules its first check, and cleans up on dispose', async () => {
  const manager = createManager({ listing: listed([]) })
  const { ctx, effects, logger } = createApplyContext(manager)
  const realSetTimeout = globalThis.setTimeout
  const realClearTimeout = globalThis.clearTimeout
  const timers = new Map()
  let nextId = 0
  globalThis.setTimeout = (fn, ms) => {
    const timer = {
      id: (nextId += 1),
      ms,
      unref() {},
      run() {
        timers.delete(timer.id)
        fn()
      },
    }
    timers.set(timer.id, timer)
    return timer
  }
  globalThis.clearTimeout = timer => {
    if (timer) timers.delete(timer.id)
  }
  try {
    await applyPlugin(ctx, Config({}))
    assert.equal(manager.calls.list.length, 0)
    assert.equal(timers.size, 1)
    const first = [...timers.values()][0]
    assert.equal(first.ms, 30_000)
    first.run()
    for (let i = 0; i < 20 && manager.calls.list.length === 0; i += 1) await flush()
    assert.equal(manager.calls.list.length, 1)
    assert.equal(manager.calls.list[0][0], 'dsh-myintent')
    for (let i = 0; i < 20 && ![...timers.values()].some(timer => timer.ms === 21_600_000); i += 1) await flush()
    assert.deepEqual([...timers.values()].map(timer => timer.ms), [21_600_000])
    assert.ok(logger.lines.some(line => line.level === 'info' && line.text.includes('当前已是最新可用版本（3.3.0）')))
    const effect = effects.find(entry => entry.label === 'intent-router: auto update')
    assert.equal(typeof effect?.dispose, 'function')
    effect.dispose()
    assert.equal(timers.size, 0)
  } finally {
    globalThis.setTimeout = realSetTimeout
    globalThis.clearTimeout = realClearTimeout
  }
})
