// Modified for the desktop Board inspector.
import { FilterTab, Button } from './geist.tsx'
import { ListFilter, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MessageView } from '@vercel/board'
import * as board from './board.ts'
import { Composer } from './composer.tsx'
import { inputRequested, type Focus } from './focus.ts'
import { describe } from './filters.tsx'
import { Pendings } from './message.tsx'
import { Ago, here, Link, navigate, useTypeToFocus, type Where } from './nav.tsx'
import { isTask, itemUnread, mentionables, nameOf, namesOf, placesUnder, stateNow, tasks, threadItem, type State, type TaskFilter, type TaskRoot } from './store.ts'
import { Lease, MARKS, Needs, StateMark, useLapse } from './task.tsx'
import { Header, nativeMenu, Panel, Suggest, type KnownLabels } from './ui.tsx'
import { loadByPlace } from './task-pages.ts'
import { colors } from './states.ts'
import { capital, firstLine, subject } from './words.ts'

// The board's tasks as a queue: open ones, oldest first, the order they're worked in. Each row is
// its thread, which is where a task is read and worked.

const STATES = ['open', 'waiting', 'ready', 'claimed', 'blocked', 'completed', 'failed', 'canceled', 'all'] as const

/** The view's filter, from its URL: `/tasks?state=ready&channel=work/&label=step=fix`. */
function readFilter(params: URLSearchParams): TaskFilter {
  const state = params.get('state') ?? 'open'
  const one = (name: 'channel' | 'owner' | 'for') => (params.get(name) ? { [name]: params.get(name)! } : {})
  return {
    state: (STATES as readonly string[]).includes(state) ? (state as TaskFilter['state']) : 'open',
    label: params.getAll('label').filter(Boolean),
    ...one('channel'),
    ...one('owner'),
    ...one('for'),
  }
}

const setFilter = (changes: Record<string, string | string[] | null>) => navigate(here({ params: changes }), true)

type TaskProps = {
  state: State
  now: number
  lead: ReactNode
  where: Where
  known: KnownLabels
  focus?: Focus
  reader: (id: string | null, preview: boolean) => ReactNode
}

export function Tasks(props: TaskProps) {
  const { state, where } = props
  useTypeToFocus('main')
  const query = where.params.toString()
  const filter = useMemo(() => readFilter(where.params), [query])
  const key = JSON.stringify(filter)
  // Where the board's list ended, for the filter it was asked with: the list stops there while the board has more.
  const [listed, setListed] = useState<{ key: string; cursor: string; last: MessageView | undefined; more: boolean } | null>(null)
  // What the board answered instead of the list, when it refused: `tooWide` when its tree holds more channels than one list reads.
  const [refused, setRefused] = useState<{ text: string; tooWide: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [partial, setPartial] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    setLoading(true)
    // A refusal was the last filter's: this one says its own once the board answers.
    setRefused(null)
    setPartial(false)
    void board.loadTasks(filter).then(async (page) => {
      if (!current) return
      if ('refused' in page && page.tooWide && props.focus && (!filter.channel || filter.channel.endsWith('/'))) {
        setListed(null)
        const channels = Object.values(board.getState().channels).filter(c => c.threads !== 0).map(c => c.path)
        const failures = await loadByPlace(channels, filter, board.loadTasks, () => current)
        if (!current) return
        if (!failures && filter.owner && filter.state === 'blocked' && !filter.channel) board.markAttentionCounted(filter.owner)
        setPartial(failures > 0)
        setLoading(false)
        return
      }
      setLoading(false)
      setRefused('refused' in page ? { text: page.refused, tooWide: page.tooWide } : null)
      setListed('cursor' in page ? { key, ...page } : null)
    })
    return () => {
      current = false
    }
  }, [key, attempt, state.hiddenPrefixes])
  const end = listed?.key === key && listed.more ? listed.last : undefined
  const candidates = useMemo(() => tasks(state, filter, props.now, end), [state.messages, state.ops, state.actors, key, props.now, end])
  const clock = Date.now()
  const expiry = filter.state === 'claimed' ? candidates.reduce<string | undefined>((first, row) => {
    const until = row.task.claim?.until
    return until && Date.parse(until) > clock && (!first || until < first) ? until : first
  }, undefined) : undefined
  const now = useLapse(expiry)
  const rows = filter.state === 'claimed' ? candidates.filter(row => stateNow(row.task, now) === 'claimed') : candidates

  // A task can wait for one this list doesn't hold (a completed one, say): its thread says its state.
  const missing = props.focus ? [] : [...new Set(rows.flatMap((row) => row.task.needs))].filter((id) => !state.messages[id] && !board.threadHidden(id)).slice(0, 30)
  useEffect(() => {
    for (const id of missing) void board.loadThread(id)
  }, [missing.join(' ')])

  const more = listed?.key === key && listed.more
  const loadMore = more && (
    <button className="clear more" disabled={loading} onClick={async () => {
      setLoading(true)
      const page = await board.loadTasks(filter, listed.cursor)
      if ('cursor' in page) setListed({key, ...page})
      else setRefused({text:page.refused, tooWide:page.tooWide})
      setLoading(false)
    }}>Load more</button>
  )
  if (props.focus) return (
    <FocusList key={key} {...props} view={props.focus} partial={partial} retry={() => setAttempt(n => n + 1)} rows={rows} loading={loading} channel={filter.channel} loadMore={loadMore}>
      {refused?.tooWide ? <Places channels={Object.keys(state.channels)} under={filter.channel} /> :
        refused && <p className="empty error">{refused.text}</p>}
    </FocusList>
  )

  const owners = [...new Set(Object.values(state.messages).flatMap((m) => (isTask(m) ? [m.task.owner] : [])))]
  const assignees = [...new Set(Object.values(state.messages).flatMap((m) => (isTask(m) && m.task.for ? [m.task.for] : [])))]
  const chips: { key: string; text: string; drop: Record<string, string | string[] | null> }[] = [
    ...(filter.channel ? [{ key: 'channel', text: `In #${filter.channel}`, drop: { channel: null } }] : []),
    ...filter.label.map((label) => ({ key: `label:${label}`, text: describe(label), drop: { label: filter.label.filter((l) => l !== label) } })),
    ...(filter.owner ? [{ key: 'owner', text: `Owner ${nameOf(state, filter.owner)}`, drop: { owner: null } }] : []),
    ...(filter.for ? [{ key: 'for', text: `For ${nameOf(state, filter.for)}`, drop: { for: null } }] : []),
  ]
  // Tasks on their way, and any the board refused, with why.
  const pending = state.pending.filter((post) => post.task !== undefined && post.re === null)
  return (
    <>
      <Header title="Tasks" meta="Oldest first"  lead={props.lead}>
        <TaskFilterButton filter={filter} channels={Object.keys(state.channels).sort()} owners={owners} assignees={assignees} state={state} known={props.known} count={chips.length} />
      </Header>
      <nav className="tabs plain">
        {STATES.map((name) => (
          <Link key={name} to={here({ params: { state: name === 'open' ? null : name } })} className="tab" current={filter.state === name}>
            {capital(name)}
          </Link>
        ))}
        {chips.map((chip) => (
          <span key={chip.key} className="label">
            {chip.text}
            <button title="Remove" onClick={() => setFilter(chip.drop)}>
              <X size={11} />
            </button>
          </span>
        ))}
      </nav>
      <div className="page">
        {refused?.tooWide ? (
          <Places channels={Object.keys(state.channels)} under={filter.channel} />
        ) : refused !== null ? (
          <p className="empty error">{refused.text}</p>
        ) : rows.length === 0 && pending.length === 0 ? (
          <p className="empty">{loading ? 'Loading…' : chips.length > 0 || filter.state !== 'open' ? 'No tasks match' : 'No open tasks'}</p>
        ) : (
          <div className="task-rows">
            {rows.map((row) => (
              <TaskRow key={row.id} root={row} state={state} open={where.thread === row.id} />
            ))}
          </div>
        )}
        <Pendings posts={pending} me={state.me!} />
        {loadMore}
      </div>
      <Composer
        scope="tasks"
        role="main"
        placeholder="Start a task…"
        known={props.known}
        people={mentionables(state)}
        channels={Object.keys(state.channels).sort()}
        {...(filter.channel && !filter.channel.endsWith('/') ? { channel: filter.channel } : {})}
        tasks={{ state, always: true }}
        onSend={({ text, noSync, channel, labels, files, task }) => void board.send({ channel, re: null, text, noSync, labels, files, ...(task ? { task } : {}) })}
      />
    </>
  )
}

function FocusList({ view, partial, retry, where, state, rows: all, channel, loading, lead, reader, children, loadMore }: TaskProps & {
  view: Focus
  partial: boolean
  retry: () => void
  rows: TaskRoot[]
  channel?: string
  loading: boolean
  children: ReactNode
  loadMore: ReactNode
}) {
  const [preview, setPreview] = useState<string>()
  const list = useRef<HTMLDivElement>(null)
  const names = namesOf(state)
  const Icon = MARKS[view.state]
  const attention = view.state === 'blocked'
  const inputOnly = attention && where.params.get('attention') === 'input'
  const requests = attention ? all.filter(row => inputRequested(row, state.me!.principal)) : []
  const rows = inputOnly ? requests : all
  const selectAttention = (input: boolean) => {
    navigate(here({thread: null, params: {attention: input ? 'input' : null, closed: null, message: null}}))
  }
  const total = (count: number) => loading && !count ? '…' : count + (partial || loading || loadMore ? '+' : '')
  const groups = new Map<string, TaskRoot[]>()
  for (const row of rows) {
    const group = groups.get(row.channel)
    if (group) group.push(row)
    else groups.set(row.channel, [row])
  }
  const selected = where.thread ?? (where.params.has('closed') || children || (loading && !loadMore)
    ? null : rows.find(row => row.id === preview)?.id ?? rows[0]?.id ?? null)
  useEffect(() => { if (selected) setPreview(selected) }, [selected])
  useEffect(() => { if (list.current) list.current.scrollTop = 0 }, [inputOnly])
  useEffect(() => {
    if (where.thread) list.current?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
  }, [where.thread, loading])
  return <>
    <section className="sheet focus-list">
      <div className="channel-top">
        <div className="channel-title">
          {lead}
          <Icon color={attention ? "var(--attention)" : "currentColor"} size={22}/>
          <h1>{view.name}</h1>
        </div>
        {attention ? <>
          <div className="kinds" role="group" aria-label="Needs attention filters">
            <FilterTab aria-pressed={!inputOnly} onClick={() => selectAttention(false)} count={total(all.length)}>My blocked tasks</FilterTab>
            <FilterTab aria-pressed={inputOnly} onClick={() => selectAttention(true)} count={total(requests.length)}>Requires my input</FilterTab>
          </div>
          {inputOnly && <p className="attention-note">Your blocked tasks marked for input, approval or review after an edit.</p>}
        </> : <div className="subtitle">{view.description}</div>}
        {channel && <button className="label" onClick={() => setFilter({channel:null, thread:null})}>#{channel} <X size={12}/></button>}
      </div>
      <div className="thread-list" ref={list}>
        {children || <>
          {loading && <p className="empty" role="status">Loading tasks…</p>}
          {partial && <p className="empty" role="status">Some channels could not be loaded. <button className="clear" onClick={retry}>Retry</button></p>}
          {!partial && !loading && rows.length === 0 && <p className="empty">{loadMore ? 'No matches on this page.' : inputOnly ? 'No tasks marked for your input.' : view.empty}</p>}
          {[...groups].map(([path, items]) => (
            <section key={path}>
              <h2><Link to={'/c/' + path}>#{path}</Link> <small>{items.length}</small></h2>
              {items.map(root => {
                const {task} = root
                const title = subject(root, names)
                const item = threadItem(state, root.id)
                const unread = item && itemUnread(item)
                return <Link key={root.id} to={here({thread:root.id, params:{closed:null}})} className={unread ? 'thread-link unread' : 'thread-link'} current={selected === root.id} title={title}>
                  <Icon color={colors[view.state]} size={14} strokeWidth={2.6}/>
                  <span>
                    <strong>{title}</strong>
                    {task.blocked && <small className="reason">{task.blocked.reason}</small>}
                    {task.claim && <small>Claimed by {nameOf(state, task.claim.actor)}</small>}
                    {task.result && <small className="reason">{task.result}</small>}
                  </span>
                </Link>
              })}
            </section>
          ))}
          {loadMore}
        </>}
      </div>
    </section>
    {reader(selected, !where.thread)}
  </>
}

/**
 * Where to look, when the board lists tasks a tree at a time: Vercel's does for a caller who doesn't
 * read every channel. Each place filters the list to it, and one that's still too big shows its own.
 */
function Places({ channels, under }: { channels: string[]; under: string | undefined }) {
  const places = placesUnder(channels, under)
  return (
    <>
      <p className="empty">
        {under ? `#${under} has` : 'This board has'} too many channels to list tasks from at once, since you don't read every channel here. Pick where to look:
      </p>
      <div className="task-places">
        {places.map(({ place, channels: count }) => (
          <Link key={place} to={here({ params: { channel: place } })} className="task-place">
            <span className="name">#{place}</span>
            {place.endsWith('/') && <span className="count">{count === 1 ? '1 channel' : `${count} channels`}</span>}
          </Link>
        ))}
      </div>
    </>
  )
}

/** One task: its state, what it says, and the one thing about it that matters now. Opens its thread. */
function TaskRow({ root, state, open }: { root: TaskRoot; state: State; open: boolean }) {
  const { task } = root
  const now = useLapse(task.claim?.until)
  const current = stateNow(task, now)
  const labels = Object.entries(root.labels).filter(([key]) => !key.startsWith('board.'))
  return (
    <div
      className="task-row"
      role="link"
      tabIndex={0}
      aria-current={open ? 'true' : undefined}
      onClick={(event) => {
        // A link inside the row (what it needs) goes where it says.
        if (!(event.target as HTMLElement).closest('a')) navigate(here({ thread: root.id }))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') navigate(here({ thread: root.id }))
      }}
    >
      <StateMark state={current} />
      <span className="task-title" {...nativeMenu}>
        {/* A task can be its files alone. */}
        <span className="faint">#{root.id}</span> {firstLine(root.text) || (root.attachments ?? []).map((file) => file.name).join(', ') || 'Message removed'}
        {labels.map(([key, value]) => (
          <span key={key} className="label">
            {key}={value}
          </span>
        ))}
      </span>
      <span className="task-now">
        {current === 'claimed' && task.claim && (
          <>
            {nameOf(state, task.claim.actor)} · <Lease until={task.claim.until} />
          </>
        )}
        {current === 'ready' && (task.state === 'claimed' ? 'Lease ran out' : task.for ? `For ${nameOf(state, task.for)}` : '')}
        {current === 'waiting' && (
          <>
            Needs <Needs ids={task.needs} state={state} />
          </>
        )}
        {current === 'blocked' && (task.blocked?.kind ?? task.blocked?.reason)}
        {current === 'completed' && task.result}
        {(current === 'failed' || current === 'canceled') && task.reason}
      </span>
      <span className="task-where">#{root.channel}</span>
      <Ago iso={root.createdAt} />
    </div>
  )
}

function TaskFilterButton(props: { filter: TaskFilter; channels: string[]; owners: string[]; assignees: string[]; state: State; known: KnownLabels; count: number }) {
  const { filter, state } = props
  const [open, setOpen] = useState(false)
  const [channel, setChannel] = useState(filter.channel ?? '')
  const [key, setKey] = useState('')
  const [value, setValue] = useState('')
  const valueRef = useRef<HTMLDivElement>(null)
  useEffect(() => setChannel(filter.channel ?? ''), [filter.channel])
  // A channel, or with a trailing slash it and everything under it.
  const places = [...new Set(props.channels.flatMap((path) => [path, ...(path.includes('/') ? [`${path.slice(0, path.indexOf('/'))}/`] : [])]))].sort()
  const addLabel = () => {
    const k = key.trim()
    if (!k) return
    const label = value.trim() ? `${k}=${value.trim()}` : k
    if (!filter.label.includes(label)) setFilter({ label: [...filter.label, label] })
    setKey('')
    setValue('')
  }
  const who = (name: 'owner' | 'for', ids: string[]) => (
    <div className="segments">
      {['', ...ids].map((id) => (
        <button key={id || 'any'} className={`segment${(filter[name] ?? '') === id ? ' on' : ''}`} title={id} onClick={() => setFilter({ [name]: id || null })}>
          {id ? nameOf(state, id) : 'Anyone'}
        </button>
      ))}
    </div>
  )
  return (
    <Panel
      title="Filter tasks"
      trigger={
        <>
          <ListFilter size={15} strokeWidth={1.75} />
          {props.count > 0 && <span className="count">{props.count}</span>}
        </>
      }
      open={open}
      onOpenChange={setOpen}
    >
      <div className="filter-form">
        <div className="filter-row">
          <span className="filter-name">Channel</span>
          <Suggest
            prefix="#"
            value={channel}
            onChange={(next) => {
              setChannel(next)
              // Picking one from the list filters at once; typing waits for Enter.
              if (places.includes(next) || next === '') setFilter({ channel: next || null })
            }}
            items={places}
            placeholder="any (work/ for all under it)"
            onEnter={() => setFilter({ channel: channel.trim().replace(/^#/, '') || null })}
          />
        </div>
        <div className="filter-row">
          <span className="filter-name">Labels</span>
          <div className="label-add">
            <Suggest value={key} onChange={setKey} items={[...props.known.keys()].filter((k) => !k.startsWith('board.'))} placeholder="Key" onEnter={() => (value ? addLabel() : valueRef.current?.querySelector('input')?.focus())} />
            <span className="faint">=</span>
            <div ref={valueRef} className="grow">
              <Suggest value={value} onChange={setValue} items={[...(props.known.get(key.trim()) ?? [])]} placeholder="Any (or a|b)" onEnter={addLabel} />
            </div>
            <Button variant="primary" className="send" disabled={!key.trim()} onClick={addLabel}>
              Add
            </Button>
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-name">Owner</span>
          {who('owner', props.owners)}
        </div>
        <div className="filter-row">
          <span className="filter-name">For</span>
          {who('for', props.assignees)}
        </div>
      </div>
    </Panel>
  )
}
