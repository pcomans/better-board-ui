import { useState } from 'react'
import type { TaskState } from './store.ts'
import { Panel } from './ui.tsx'
import { count, capital } from './words.ts'

import { type breakdown, colors, states } from './states.ts'

export function Chart({ data, pick, partial }: {data: ReturnType<typeof breakdown>; pick: (state: TaskState | null) => void; partial: boolean}) {
  const [open, setOpen] = useState(false)
  const pie = <span className="pie" aria-hidden="true" style={{background:data.background}}/>
  const select = (state: TaskState | null) => { setOpen(false); pick(state) }
  return <Panel title="Task breakdown" triggerTitle="Filter by task state" triggerClass="pie-button" align="start" trigger={pie} open={open} onOpenChange={setOpen}>
    <div className="breakdown">
      <div className="chart-total">{pie}<div><strong>{count(data.total, 'task')}</strong>{data.active} open{partial && ' · loaded so far'}</div></div>
      {states.map(key => <button key={key} onClick={() => select(key)}>
        <i style={{ background: colors[key] }}/>{capital(key)}<span>{data.counts[key]}</span>
      </button>)}
      <button className="reset-state" onClick={() => select(null)}>Show all threads</button>
    </div>
  </Panel>
}
