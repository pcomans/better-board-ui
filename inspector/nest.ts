// Modified for the desktop Board inspector.
// A path may be both a channel and a parent. Only real channels have a link.
export type Group = { path: string; label: string; channel: boolean; groups: Group[] }

// Bound recursion, even for a path with thousands of segments. The last row
// shows the remaining suffix as one label below the deepest parent.
export const DEEPEST = 8

/** From a channel to its outermost parent, including implicit folders. */
export function groupsOver(path: string): string[] {
  const parts = path.split('/')
  const levels = Math.min(parts.length - 1, DEEPEST)
  return [path, ...Array.from({ length: levels }, (_, i) => parts.slice(0, levels - i).join('/'))]
}

export function nest(channels: readonly string[]): Group[] {
  const at = new Map<string, Group>()
  const top: Group[] = []
  for (const channel of channels) {
    let siblings = top
    let start = 0
    for (const path of groupsOver(channel).reverse()) {
      let node = at.get(path)
      if (!node) {
        node = { path, label: path.slice(start), channel: false, groups: [] }
        at.set(path, node)
        siblings.push(node)
      }
      if (path === channel) node.channel = true
      siblings = node.groups
      start = path.length + 1
    }
  }

  // Keep channels first. Only join consecutive folder names when neither
  // represents a channel that needs its own navigation target.
  function tidy(nodes: Group[]): Group[] {
    return nodes.map(node => {
      const groups = tidy(node.groups)
      const only = groups.length === 1 ? groups[0] : undefined
      return !node.channel && only && !only.channel
        ? { ...only, label: node.label + '/' + only.label }
        : { ...node, groups }
    }).sort((a, b) => Number(b.channel) - Number(a.channel) || a.path.localeCompare(b.path))
  }
  return tidy(top)
}

/** Each real channel in a branch, including the parent itself, exactly once. */
export const held = (group: Group): string[] => [
  ...(group.channel ? [group.path] : []),
  ...group.groups.flatMap(held),
]
