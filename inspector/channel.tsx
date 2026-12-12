// Modified for the desktop Board inspector.
// Adapted from @vercel/board's channel view for a separate list and reader.
import { FilterTab } from './geist.tsx'
import { MessageCircle, Pin, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as board from './board.ts'
import { Composer } from './composer.tsx'
import { FilterChips, FilterControls, type Filters } from './filters.tsx'
import { FollowToggle } from './inbox.tsx'
import { Pendings } from './message.tsx'
import { Mirror } from './mirror.tsx'
import { here, Link, navigate, useLocation, useTypeToFocus } from './nav.tsx'
import { channelRows, channelThreads, filtering, itemUnread, listingOf, matches, mentionables, nameOf, namesOf, stateNow, threadItem, type State, type TaskState } from './store.ts'
import { Chart } from './summary.tsx'
import { breakdown, colors, states } from './states.ts'
import { MARKS, useLapse } from './task.tsx'
import { type KnownLabels } from './ui.tsx'
import { capital, subject } from './words.ts'

const groups = ['claimed','blocked','waiting','ready','discussion','failed','canceled','completed'] as const
const kinds = ['All','Tasks','Discussions'] as const

export function Channel(props: {
  channel: string; state: State; known: KnownLabels; lead: ReactNode; filters: Filters
  reader: (id: string | null, preview: boolean) => ReactNode
}) {
  const { channel, state, filters } = props
  const pinned = useMemo(() => new Set(state.pins.map(p => p.thread)), [state.pins])
  const { filter } = filters
  const { thread, params } = useLocation()
  const [composing, setComposing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [preview, setPreview] = useState<string>()
  const list = useRef<HTMLDivElement>(null)
  useTypeToFocus('main')
  useEffect(() => {
    let active = true
    void board.loadChannel(channel).then(async () => {
      if (!active) return
      setLoading(false)
      // Page only the channel on screen. Bound background work on very large histories.
      setMore(true)
      for (let page = 1; active && page < 10; page++) {
        const before = listingOf(board.getState(), channel)?.older
        if (!before || !await board.loadOlder(channel)) break
        if (before === listingOf(board.getState(), channel)?.older) break
      }
      if (active) setMore(false)
    })
    return () => { active = false }
  }, [channel])
  const key = JSON.stringify(filter)
  useEffect(() => {
    if (filtering(filter)) void board.loadFiltered(channel, filter)
  }, [channel, key])
  const listing = listingOf(state, channel)
  const partial = Boolean(listing?.older)
  const { threads, pending } = useMemo(() => listing ? channelRows(state, channel) : channelThreads(state, channel),
    [state.messages, state.ops, state.pending, state.actors, listing, channel])
  const names = namesOf(state)
  const clock = Date.now()
  const expiry = threads.reduce<string | undefined>((soonest, {root}) => {
    const until = root.task?.claim?.until
    return until && Date.parse(until) > clock && (!soonest || until < soonest) ? until : soonest
  }, undefined)
  const now = useLapse(expiry)
  const rows = threads.slice().reverse().map(row => ({...row, status: row.root.task ? stateNow(row.root.task, now) : 'discussion' as const}))
  const matching = filtering(filter)
    ? rows.filter(row => matches(state, row.root, filter) || row.replies.some(r => matches(state, r, filter)))
    : rows
  const data = breakdown(matching.flatMap(row => row.status === 'discussion' ? [] : [row.status]))
  const counts = { All: matching.length, Tasks: data.total, Discussions: matching.length - data.total }
  const kind = kinds.find(k => k === params.get('kind')) ?? 'All'
  const status = states.find(k => k === params.get('state'))
  const choose = (kind: typeof kinds[number], state: TaskState | null = null, reset = false) => {
    navigate(here({thread:null, params:{kind:kind === 'All' ? null : kind, state, message:null, closed:null}, ...(reset ? {filter:{label:[]}} : {})}))
  }
  const taskState = {
    value: status,
    pick: (value: TaskState | null) => choose(value ? 'Tasks' : kind, value),
    clearAll: () => choose('All', null, true),
  }
  const visible = matching.filter(row =>
    (!status || status === row.status) &&
    (kind === 'All' || (kind === 'Discussions') === (row.status === 'discussion')))
  const sections = groups.map(group => ({ group, items:visible.filter(r => r.status === group) })).filter(s => s.items.length)
  const first = sections[0]?.items[0]?.root.id
  // A preview stays put across new arrivals, and never marks anything read.
  const selected = thread ?? (params.has('closed') || loading ? null :
    visible.find(r => r.root.id === preview)?.root.id ?? first ?? null)
  useEffect(() => { if (selected) setPreview(selected) }, [selected])
  useEffect(() => { if (list.current) list.current.scrollTop = 0 }, [key, kind, status])
  // A deep link may only appear in the list after an older page arrives.
  const threadListed = !!thread && visible.some(row => row.root.id === thread)
  useEffect(() => {
    if (threadListed) list.current?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'})
  }, [thread, threadListed, loading])

  return <>
    <section className="sheet">
      <div className="channel-top">
        <div className="channel-title">
          {props.lead}
          <Chart data={data} partial={partial} pick={value => value ? taskState.pick(value) : taskState.clearAll()}/>
          <h1 title={'#'+channel}>#{channel}</h1>
          <div className="channel-actions">
            <Mirror channel={channel} state={state}/>
            <FollowToggle what={{channel}} state={state}/>
          </div>
        </div>
        <div className="kinds" role="group" aria-label="Thread filters">
          {kinds.map(k => (
            <FilterTab key={k} aria-pressed={kind===k} onClick={() => choose(k)} partial={partial}
              count={loading ? '…' : counts[k] + (partial ? '+' : '')}>{k}</FilterTab>
          ))}
          <FilterControls filters={filters} taskState={taskState}/>
        </div>
      </div>
      <FilterChips filter={filter} onChange={filters.setFilter} taskState={taskState}/>
      <div className="thread-list" ref={list}>
        <Pendings posts={pending} me={state.me!}/>
        {loading && !visible.length && <p className="empty">Loading…</p>}
        {!loading && !visible.length && <p className="empty">{threads.length ? 'No matching threads' : 'No threads yet'}</p>}
        {sections.map(({group, items}) => <section key={group}>
          <h2>{group === 'discussion' ? 'Discussions' : capital(group)} <small>{items.length}</small></h2>
          {items.map(({root,summary,status}) => {
            const title = subject(root, names)
            const Icon = status === 'discussion' ? MessageCircle : MARKS[status]
            const item = threadItem(state, root.id)
            const unread = item && itemUnread(item)
            const note = status === 'blocked' ? root.task?.blocked?.reason :
              status === 'claimed' && root.task?.claim ? 'Claimed by ' + nameOf(state, root.task.claim.actor) :
              status === 'failed' || status === 'canceled' ? root.task?.reason : null
            const replies = summary.count ? summary.count === 1 ? '1 reply' : summary.count+' replies' : null
            return <Link key={root.id} className={unread ? 'thread-link unread' : 'thread-link'} to={here({thread:root.id, params:{message:null,closed:null}})} title={title} current={selected === root.id}>
              <Icon size={14} strokeWidth={2.3} color={status === 'discussion' ? 'var(--faint)' : colors[status]}/>
              <span>
                <strong>{pinned.has(root.id) && <Pin className="row-pin" size={13} aria-label="Pinned" />}{title}</strong>
                {(unread || note || replies) && <small className="row-info">
                  {unread && <span className="unread-mark">● Unread</span>}
                  {note && <span className="row-note">{note}</span>}
                  {replies && <span>{replies}</span>}
                </small>}
              </span>
            </Link>
          })}
        </section>)}
        {partial && <button className="load-threads" disabled={more} onClick={async () => {
          setMore(true)
          await board.loadOlder(channel)
          setMore(false)
        }}>{more ? 'Loading…' : 'Load earlier threads'}</button>}
      </div>
      <div className="new-thread">
        <button aria-expanded={composing} onClick={() => setComposing(!composing)}>{composing ? <X size={15}/> : <Plus size={16}/>}New thread</button>
        {composing && <Composer scope={'channel:'+channel} role="main" placeholder={'Message #'+channel+'…'} known={props.known} people={mentionables(state)} tasks={{state}}
          onSend={({text,noSync,labels,files,task,later}) => {
            void board.send({ channel, re:null, text,noSync,labels,files,...(task ? {task} : {}),...(later ? {later} : {}) })
            setComposing(false)
          }}/>}
      </div>
    </section>
    {props.reader(selected, !thread)}
  </>
}
