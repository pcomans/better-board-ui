// Local UI preferences only. The inspector selects the file, never the browser.
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const list = value => Array.isArray(value) && value.every(item => typeof item === 'string')
const width = value => Number.isFinite(value) && value > 0
const pin = value => value && typeof value === 'object' && Object.keys(value).length === 2 &&
  typeof value.channel === 'string' && /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*$/.test(value.channel) &&
  typeof value.thread === 'string' && /^[a-zA-Z0-9_-]+$/.test(value.thread)
const fields = {
  pins: value => Array.isArray(value) && value.every(pin),
  theme: value => ['system', 'dark', 'light'].includes(value),
  sidebarWidth: width,
  sidebarCollapsed: value => typeof value === 'boolean',
  paneWidth: width,
  hiddenPrefixes: list,
  folded: list,
}

function valid(settings) {
  return settings && typeof settings === 'object' && !Array.isArray(settings) &&
    Object.entries(settings).every(([key, value]) => Object.hasOwn(fields, key) && fields[key](value))
}

export function preferences(board, principal, directory = join(homedir(), '.config', 'better-board-ui')) {
  const scope = createHash('sha256').update(JSON.stringify([board, principal])).digest('hex')
  const file = join(directory, scope + '.json')
  async function load() {
    try {
      const settings = JSON.parse(await readFile(file, 'utf8'))
      if (!valid(settings)) throw Error('Invalid preferences')
      return settings
    } catch (error) {
      if (error.code === 'ENOENT') return {}
      throw error
    }
  }

  // Two inspectors on different ports can update different fields concurrently.
  async function update(patch, importOnly = false) {
    const editingPin = !importOnly && patch && pin(patch.pin) && typeof patch.on === 'boolean' && Object.keys(patch).length === 2
    if (!editingPin && !valid(patch)) throw TypeError('Invalid preferences')
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const lock = file + '.lock'
    let handle
    for (let attempt = 0; !handle; attempt++) {
      try { handle = await open(lock, 'wx', 0o600) }
      catch (error) {
        if (error.code !== 'EEXIST' || attempt >= 50) throw error
        await delay(20)
      }
    }
    const temp = file + '.' + randomUUID()
    try {
      const saved = await load()
      if (editingPin) {
        const rest = (saved.pins ?? []).filter(p => p.thread !== patch.pin.thread)
        patch = { pins: patch.on ? [patch.pin, ...rest] : rest }
      }
      const next = importOnly ? { ...patch, ...saved } : { ...saved, ...patch }
      await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
      await rename(temp, file)
      return next
    } finally {
      await handle.close()
      await unlink(lock)
      await unlink(temp).catch(() => {})
    }
  }
  return { scope, load, update }
}

// Called inside the inspector's authenticated request handler, before forwarding.
export async function servePreferences(store, request, response, read, json) {
  try {
    if (request.method === 'GET') return json(response, 200, { scope: store.scope, settings: await store.load() })
    if (!['PATCH', 'POST'].includes(request.method)) return json(response, 405, {})
    let patch
    try { patch = JSON.parse(Buffer.from(await read(request, 256 * 1024)).toString()) }
    catch { return json(response, 400, {}) }
    await store.update(patch, request.method === 'POST')
    return json(response, 200, {})
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Invalid preferences') return json(response, 400, {})
    return json(response, 500, { error: 'Local preferences unavailable' })
  }
}
