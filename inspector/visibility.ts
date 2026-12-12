import type { State } from './store.ts'

// Match a literal prefix of the whole Board path, including nested channels.
export const cleanPrefix = (text: string) => text.trim().replace(/^#+/, '').trim().toLowerCase()
export function normalizePrefixes(list: readonly unknown[]): string[] {
  return [...new Set(list.flatMap(s => typeof s === 'string' ? [cleanPrefix(s)] : []).filter(Boolean))]
}

export function prefixesFrom(value: string | null): string[] {
  try {
    const list: unknown = JSON.parse(value ?? '[]')
    if (Array.isArray(list)) return normalizePrefixes(list)
  } catch { /* Treat an invalid preference like a new browser. */ }
  return []
}

export function hidden(path: string, prefixes: readonly string[]) {
  if (!prefixes.length) return false
  const name = cleanPrefix(path)
  return prefixes.some(prefix => name.startsWith(prefix))
}

function keep<T>(record: Record<string, T>, visible: (value: T, key: string) => boolean) {
  const entries = Object.entries(record)
  const filtered = entries.filter(([key, value]) => visible(value, key))
  return filtered.length === entries.length ? record : Object.fromEntries(filtered)
}

// Keep Board's authoritative cache and permissions intact. The UI and navigation
// use the same projection, so removing a prefix immediately restores cached rows.
export function visibleState(state: State, previous?: State, snapshot?: State): State {
  const prefixes = state.hiddenPrefixes
  if (!prefixes.length) return state
  // Typing and connection events must not rebuild every channel and message.
  const cache = previous?.hiddenPrefixes === prefixes ? snapshot : undefined
  const visible = ({ channel }: { channel: string }) => !hidden(channel, prefixes)
  const byName = (_: unknown, path: string) => !hidden(path, prefixes)
  const { inbox, schedules, watchers } = state
  return {
    ...state,
    pins: cache && previous?.pins === state.pins ? cache.pins : state.pins.filter(visible),
    channels: cache && previous?.channels === state.channels ? cache.channels : keep(state.channels, byName),
    listings: keep(state.listings, byName),
    messages: cache && previous?.messages === state.messages ? cache.messages : keep(state.messages, visible),
    pending: state.pending.filter(visible),
    inbox: cache && previous?.inbox === inbox ? cache.inbox : {
      ...inbox,
      items: keep(inbox.items, item => visible(item.first)),
      follows: inbox.follows && keep(inbox.follows, (_, key) => !key.startsWith('#') || !hidden(key, prefixes)),
      // The server's unseen total includes hidden items. Page unread items
      // separately to count only the ones that are visible in this browser.
      unseen: 0,
    },
    schedules: schedules.is === 'here' ? { ...schedules, items: schedules.items.filter(visible) } : schedules,
    syncs: state.syncs?.filter(visible) ?? null,
    watchers: watchers.is === 'here' ? { ...watchers, items: watchers.items.flatMap(reg => {
      const watch = keep(reg.watch, w => !hidden(w.tail.split(/\s+/)[0]!, prefixes))
      return Object.keys(watch).length || reg.sync.length ? [{ ...reg, watch }] : []
    }) } : watchers,
  }
}
