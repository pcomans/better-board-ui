import type { TaskState } from './store.ts'

export const colors = {
  waiting: 'var(--state-waiting)', ready: 'var(--state-ready)', claimed: 'var(--state-claimed)', blocked: 'var(--state-blocked)',
  completed: 'var(--state-completed)', failed: 'var(--state-failed)', canceled: 'var(--state-canceled)',
} satisfies Record<TaskState, string>
export const states = Object.keys(colors) as TaskState[]

export function breakdown(tasks: TaskState[]) {
  const counts = Object.fromEntries(states.map(key => [key, 0])) as Record<TaskState, number>
  for (const key of tasks) counts[key]++
  const stops: string[] = []
  let start = 0
  for (const key of states) {
    if (!counts[key]) continue
    const end = start + counts[key] * 360 / tasks.length
    stops.push(colors[key] + ' ' + start + 'deg ' + end + 'deg')
    start = end
  }
  const background = stops.length ? 'conic-gradient(' + stops.join(',') + ')' : 'var(--shade-hover)'
  return { counts, background, total: tasks.length, active: counts.waiting + counts.ready + counts.claimed + counts.blocked }
}
