// Modified for the desktop Board inspector.
import { Button } from './geist.tsx'
import { ListFilter, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { capital } from './words.ts'
import { colors, states } from './states.ts'
import type { Filter, TaskState } from './store.ts'
import { Panel, Suggest, type KnownLabels } from './ui.tsx'

// A view's filters, the board's own: where messages came from, labels (on the
// message or its thread's root; `a|b` for either value), and words in the text.

export function describe(label: string): string {
  return label.includes('=') ? label.replace('|', ' or ') : `Has ${label}`
}

type StateControl = {
  value?: TaskState
  pick: (state: TaskState | null) => void
  clearAll: () => void
}

export function FilterButton(props: {
  taskState?: StateControl
  filter: Filter
  onChange: (filter: Filter) => void
  sources: string[]
  known: KnownLabels
}) {
  const { filter, onChange, taskState } = props
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState('')
  const [value, setValue] = useState('')
  const [text, setText] = useState(filter.text ?? '')
  const valueRef = useRef<HTMLDivElement>(null)
  const count = (taskState?.value ? 1 : 0) + (filter.from ? 1 : 0) + filter.label.length + (filter.text ? 1 : 0)

  // Typing filters as you go, without a history entry per keystroke.
  useEffect(() => setText(filter.text ?? ''), [filter.text])
  useEffect(() => {
    if (text === (filter.text ?? '')) return
    const timer = setTimeout(() => onChange({ ...filter, ...(text ? { text } : { text: undefined }) }), 250)
    return () => clearTimeout(timer)
  }, [text, filter.from, JSON.stringify(filter.label)])

  const addLabel = () => {
    const k = key.trim()
    if (!k) return
    const label = value.trim() ? `${k}=${value.trim()}` : k
    if (!filter.label.includes(label)) onChange({ ...filter, label: [...filter.label, label] })
    setKey('')
    setValue('')
  }

  return (
    <Panel
      title="Filters"
      triggerTitle="Filter messages"
      trigger={
        <>
          <ListFilter size={15} strokeWidth={1.75} />
          {count > 0 && <span className="count">{count}</span>}
        </>
      }
      open={open}
      onOpenChange={setOpen}
    >
      <div className="filter-form">
        {taskState && <div className="filter-row">
          <label className="filter-name" htmlFor="task-state">State</label>
          <select id="task-state" aria-label="Task state" value={taskState.value ?? ''}
            onChange={event => taskState.pick(states.find(k => k === event.target.value) ?? null)}>
            <option value="">All states</option>
            {states.map(k => <option key={k} value={k}>{capital(k)}</option>)}
          </select>
        </div>}
        <div className="filter-row">
          <span className="filter-name">From</span>
          <div className="segments">
            {['', 'board', ...props.sources].map((source) => (
              <button
                key={source || 'any'}
                className={`segment${(filter.from ?? '') === source ? ' on' : ''}`}
                onClick={() => onChange({ ...filter, ...(source ? { from: source } : { from: undefined }) })}
              >
                {source || 'Any'}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-name">Labels</span>
          <div className="grow">
            {filter.label.length > 0 && (
              <div className="chips">
                {filter.label.map((label) => (
                  <span key={label} className="label">
                    {describe(label)}
                    <button title="Remove" onClick={() => onChange({ ...filter, label: filter.label.filter((l) => l !== label) })}>
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="label-add">
              <Suggest
                value={key}
                onChange={setKey}
                items={[...props.known.keys()]}
                placeholder="Key"
                onEnter={() => (value ? addLabel() : valueRef.current?.querySelector('input')?.focus())}
              />
              <span className="faint">=</span>
              <div ref={valueRef} className="grow">
                <Suggest value={value} onChange={setValue} items={[...(props.known.get(key.trim()) ?? [])]} placeholder="Any (or a|b)" onEnter={addLabel} />
              </div>
              <Button variant="primary" className="send" disabled={!key.trim()} onClick={addLabel}>
                Add
              </Button>
            </div>
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-name">Text</span>
          <label className="suggest grow">
            <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Contains…" spellCheck={false} />
          </label>
        </div>
        {count > 0 && (
          <button className="clear" onClick={() => {
            setText('')
            if (taskState) taskState.clearAll()
            else onChange({ label: [] })
          }}>
            Clear filters
          </button>
        )}
      </div>
    </Panel>
  )
}

/** The active filters, each removable, under the view's header. */
export function FilterChips({ filter, onChange, taskState }: { taskState?: StateControl; filter: Filter; onChange: (filter: Filter) => void }) {
  const chips: { key: string; text: string; remove: Filter }[] = [
    ...(filter.from ? [{ key: 'from', text: `From ${filter.from}`, remove: { ...filter, from: undefined } }] : []),
    ...filter.label.map((label) => ({ key: `label:${label}`, text: describe(label), remove: { ...filter, label: filter.label.filter((l) => l !== label) } })),
    ...(filter.text ? [{ key: 'text', text: `“${filter.text}”`, remove: { ...filter, text: undefined } }] : []),
  ]
  if (chips.length === 0 && !taskState?.value) return null
  return (
    <div className="filter-bar">
      {taskState?.value && <button className="state-chip" aria-label={'Remove ' + capital(taskState.value) + ' filter'} onClick={() => taskState.pick(null)}>
        <i style={{background:colors[taskState.value]}} />{capital(taskState.value)}<X size={12}/>
      </button>}
      {chips.map((chip) => (
        <span key={chip.key} className="label">
          {chip.text}
          <button title="Remove" onClick={() => onChange(chip.remove)}>
            <X size={11} />
          </button>
        </span>
      ))}
      {chips.length > 0 && <button className="clear" onClick={() => taskState ? taskState.clearAll() : onChange({ label: [] })}>
        Clear
      </button>}
    </div>
  )
}

/** A view's filter, as its header and its chips take it: what's on, how it changes, and what there is to pick from. */
export type Filters = { filter: Filter; setFilter: (filter: Filter) => void; sources: string[]; known: KnownLabels }

/** The filter's button in a view's header. */
export function FilterControls({ filters, taskState }: { filters: Filters; taskState?: StateControl }) {
  return <FilterButton taskState={taskState} filter={filters.filter} onChange={filters.setFilter} sources={filters.sources} known={filters.known} />
}
