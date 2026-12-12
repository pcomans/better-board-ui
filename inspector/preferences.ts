import { toast } from './chrome.ts'
import type { ThreadPin } from './store.ts'

type Preferences = {
  theme: 'system' | 'light' | 'dark'
  sidebarWidth: number
  paneWidth: number
  sidebarCollapsed: boolean
  folded: string[]
  hiddenPrefixes: string[]
  pins: ThreadPin[]
}

const settings: Partial<Preferences> = {}
let scope = ''
let token = ''
let pending = Promise.resolve()

export async function initializePreferences(inspectorToken: string) {
  if (!inspectorToken || !['localhost', '127.0.0.1'].includes(location.hostname)) return
  try {
    const response = await fetch('/_preferences', {
      headers: { 'x-inspect-token': inspectorToken }, signal: AbortSignal.timeout(3000),
    })
    if (response.status === 403) return // Proxied inspectors keep browser preferences.
    if (!response.ok) throw Error()
    const data = await response.json()
    if (!data.scope || !data.settings) throw Error()
    scope = data.scope
    token = inspectorToken
    Object.assign(settings, data.settings)
  } catch {
    toast('Couldn’t load local settings. Using browser preferences.')
  }
}

// Browser storage remains a fallback and carries changes to tabs on the same port.
export const preferenceKey = (legacy: string) => scope ? `better-board-ui:${scope}:${legacy}` : legacy

function persist(patch: Partial<Preferences> | { pin: ThreadPin; on: boolean }, importing = false) {
  if (!scope) return
  // Serialize edits made in quick succession. Only update the field that changed.
  pending = pending.then(async () => {
    const result = await fetch('/_preferences', {
      method: importing ? 'POST' : 'PATCH',
      headers: { 'x-inspect-token': token, 'content-type': 'application/json' },
      body: JSON.stringify(patch), keepalive: true, signal: AbortSignal.timeout(5000),
    })
    if (!result.ok) throw Error()
  }).catch(() => toast('Couldn’t save to the settings file. Changes may not carry over to another port.'))
}

export function preference<K extends keyof Preferences>(key: K, legacy: string, parse: (value: string) => Preferences[K]): Preferences[K] | undefined {
  if (settings[key] !== undefined) return settings[key]
  try {
    const raw = localStorage.getItem(preferenceKey(legacy)) ?? localStorage.getItem(legacy)
    if (raw === null) return
    const value = parse(raw)
    settings[key] = value
    persist({ [key]: value }, true)
    return value
  } catch { return undefined }
}

export function savePreference<K extends keyof Preferences>(key: K, legacy: string, value: Preferences[K]) {
  settings[key] = value
  persist({ [key]: value })
  cache(legacy, value)
}

export function savePins(key: string, pins: ThreadPin[], pin: ThreadPin, on: boolean) {
  settings.pins = pins
  // Another port may have changed other pins since we last loaded the file.
  persist({ pin, on })
  cache(key, pins)
}

function cache(legacy: string, value: Preferences[keyof Preferences]) {
  try {
    const text = typeof value === 'boolean' ? String(Number(value)) : Array.isArray(value) ? JSON.stringify(value) : String(value)
    localStorage.setItem(preferenceKey(legacy), text)
  } catch {
    if (!scope) toast('Settings will only last until this page reloads.')
  }
}
