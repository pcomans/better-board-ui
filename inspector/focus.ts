import type { TaskFilter, TaskRoot } from './store.ts'

// These are saved Board queries. Kinds and labels are free text on each board.
export const views = [
  { state: 'blocked', name: 'Needs attention', description: 'Blocked tasks you own', empty: 'None of your tasks are blocked.' },
  { state: 'claimed', name: 'In progress', description: 'Your tasks with an active claim', empty: 'None of your tasks have an active claim.' },
  { state: 'completed', name: 'Logbook', description: 'Completed tasks across channels', empty: 'No completed tasks yet.' },
] as const

export type Focus = (typeof views)[number]

export const inputKinds = ['needs_input', 'awaiting_approval'] as const

// A narrower view of the owner's blocked tasks. Board sets "edited" on an
// external edit. The other two kinds are documented conventions, not recipients.
export function inputRequested({ task }: TaskRoot, principal: string) {
  const kind = task.blocked?.kind
  return task.state === 'blocked' && task.owner === principal &&
    (kind === 'edited' || inputKinds.some(value => value === kind))
}

export function focusFilter(view: Focus, principal: string): TaskFilter {
  return { state: view.state, label: [], ...(view.state === 'completed' ? {} : {owner: principal}) }
}

export function focusLink(view: Focus, principal: string): string {
  const {state, owner} = focusFilter(view, principal)
  return '/tasks?' + new URLSearchParams(owner ? {state, owner} : {state})
}

export function focusAt(params: URLSearchParams, principal: string) {
  return views.find(view => params.get('state') === view.state &&
    (params.get('owner') || undefined) === focusFilter(view, principal).owner &&
    !params.has('for') && !params.has('label'))
}
