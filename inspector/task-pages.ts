import { placesUnder, type TaskFilter } from './store.ts'

type Page = { cursor: string; more: boolean } | { refused: string; tooWide: boolean }
type Read = (filter: TaskFilter, after?: string) => Promise<Page>

// For a restricted Board, the native API accepts up to 50 readable channels
// per subtree. Use its exact channel and trailing-slash prefix syntax.
export function scopes(channels: string[], under?: string): string[] {
  const work = placesUnder(channels, under)
  const result: string[] = []
  for (const {place, channels: size} of work) {
    if (size <= 50) result.push(place)
    else work.push(...placesUnder(channels, place))
  }
  return result
}

// Runs only on opening a saved view after Board refuses its broad query.
// Each native response merges into the same versioned store as the live feed.
export async function loadByPlace(channels: string[], filter: TaskFilter, read: Read, active: () => boolean) {
  const work = scopes(channels, filter.channel)
  let next = 0
  let failed = 0
  const worker = async () => {
    while (active() && next < work.length) {
      const channel = work[next++]!
      const seen = new Set<string>()
      let after: string | undefined
      while (active()) {
        const page = await read({ ...filter, channel }, after)
        if ('refused' in page) {
          failed++
          break
        }
        if (!page.more) break
        if (!page.cursor || seen.has(page.cursor)) {
          failed++
          break
        }
        seen.add(page.cursor)
        after = page.cursor
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(4, work.length)}, worker))
  return failed
}
