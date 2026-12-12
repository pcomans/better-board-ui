// Modified for the desktop Board inspector.
import { ArrowUpRight, ListTodo, Pin, PinOff, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MessageView, SyncedView } from '@vercel/board'
import * as board from './board.ts'
import { setEditing } from './chrome.ts'
import { Composer } from './composer.tsx'
import { CopyMenu } from './copy.tsx'
import { Feed } from './feed.tsx'
import { FollowToggle } from './inbox.tsx'
import { Divider, Messages, Pendings, type RowOptions } from './message.tsx'
import { here, Link, navigate, type Where } from './nav.tsx'
import { arriving, isTask, lastOwn, lookedAt, mentionables, namesOf, newFromFor, profilesOf, thread as threadOf, threadItem, threadSchedules, typingLine, type State, type Viewer } from './store.ts'
import { actorFor, TaskCard, taskIds } from './task.tsx'
import { Ask, Header, nativeMenu, type KnownLabels } from './ui.tsx'
import { cadence, firstLine, subject, until } from './words.ts'

function ThreadLabels({root}: {root: MessageView}) {
  const labels = Object.entries(root.labels).filter(([key]) => !key.startsWith('board.'))
  if (!labels.length) return null
  return <div className="tags">
    {labels.map(([key, value]) => {
      const label = key + '=' + value
      const query = new URLSearchParams({label, thread:root.id})
      return <button key={key} title={'Filter by '+label} onClick={() => navigate('/c/'+root.channel+'?'+query)}>
        <b>{key}</b>={value}
      </button>
    })}
  </div>
}

function ThreadTitle({ title }: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const element = heading.current!
    const measure = () => setLong(element.scrollHeight > 3 * parseFloat(getComputedStyle(element).lineHeight) + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [title])
  return <>
    <h2 id="thread-title" ref={heading} className={expanded ? 'expanded' : ''}>{title}</h2>
    {long && <button className="expand-title" aria-expanded={expanded} aria-controls="thread-title" onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show less' : 'Show full title'}
    </button>}
  </>
}

/**
 * A thread: beside a view, where opening it reads it, or with `one`, the item the inbox is at,
 * which the inbox reads as it's opened. `one` is why the item is there and how much was new, and
 * where that starts: the item's `unreadFrom`, as its reader came to it.
 */
export function ThreadPane(props: { preview?: boolean; id: string; target: Where['target']; state: State; viewer: Viewer; now: number; known: KnownLabels; one?: { why: string; newFrom: string | null } }) {
  const { id, state, viewer } = props
  const [missing, setMissing] = useState(false)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (board.threadHidden(id)) return
    void board.loadThread(id).then(() => {setMissing(!board.getState().messages[id]); setLoaded(true)})
  }, [id, state.hiddenPrefixes])
  const t = useMemo(() => threadOf(state, id), [state.messages, state.ops, state.pending, state.actors, id])
  // Opening a thread reads its item, and so does what arrives while it's open and looked at: in a tab
  // nobody is looking at, once they come back to it. Your own item: as a profile, it's read when you say.
  const item = threadItem(state, id)
  // What its task did counts as one more thing to read: opening the thread reads that too.
  const unread = (item?.unread ?? 0) + (item?.unreadTask ? 1 : 0)
  // Opening reads it, so the pane keeps where what was new started: the item's `unreadFrom` as its
  // reader came to it. The line stays there while they read on. A page still loading waits for the
  // item, or for the unread list to say there's none. Read as someone else, it starts over as theirs.
  const reader = state.inbox.reader
  const unreadFrom = item?.unreadFrom ?? null
  const held = item !== undefined || state.inbox.older.unread !== undefined
  const [place, setPlace] = useState(arriving)
  useEffect(() => {
    if (!held || props.one !== undefined) return
    const look = () => setPlace((was) => lookedAt(was, reader, unreadFrom, document.visibilityState === 'visible'))
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [id, reader, unreadFrom, held, props.one !== undefined])
  useEffect(() => {
    if (props.preview || unread === 0 || props.one !== undefined) return
    const read = () => {
      if (document.visibilityState === 'visible') void board.readOpened(id)
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [id, unread, props.one !== undefined, props.preview])
  // The inbox reads its own item, and says where its line is: where what was new started as its reader came to it.
  const newFrom = props.one ? props.one.newFrom : newFromFor(place, reader)
  // Where the thread's copies are, on the platforms it syncs with.
  const [synced, setSynced] = useState<SyncedView['targets']>([])
  useEffect(() => {
    if (t) void board.loadSynced(id).then(setSynced)
  }, [id, !!t])
  const scheduled = threadSchedules(state, id)
  const platforms = Object.fromEntries((state.discovery?.sync ?? []).map((entry) => [entry.key, entry.platform]))
  const names = namesOf(state)
  const options: RowOptions = { me: state.me!.actor, now: props.now, known: props.known, platforms, schemas: state.schemas, names }
  const title = t ? subject(t.root, names) : ''
  const pinned = state.pins.some(p => p.thread === id)
  const heading = useRef<HTMLDivElement>(null)
  // Leave the full title in normal flow. Swapping just the toolbar label
  // never changes scroll height, even with an expanded multi-line title.
  useLayoutEffect(() => {
    const element = heading.current
    const feed = element?.closest('.feed')
    if (!element || !feed) return
    const update = () => feed.toggleAttribute('data-compact', feed.scrollTop >= element.offsetHeight)
    update()
    const resize = new ResizeObserver(update)
    resize.observe(element)
    feed.addEventListener('scroll', update)
    return () => {
      resize.disconnect()
      feed.removeEventListener('scroll', update)
      feed.removeAttribute('data-compact')
    }
  }, [id, !!t])
  const header = (
    <Header lead={t && <button className="compact-title" title={title} onClick={() => {
      heading.current?.closest('.feed')?.scrollTo({ top: 0 })
    }}>{title}</button>} title={t ? '#'+t.root.channel : 'Thread'} meta={t ? `/  ${isTask(t.root) ? 'Task' : 'Discussion'}${props.one ? ` · ${props.one.why}` : ''}` : undefined}>
      {props.one && t && (
        <Link
          className="tool open-in-channel"
          to={{ channel: t.root.channel, thread: t.root.id, message: props.target?.id }}
          label="Open in channel"
          title={`Open this thread in #${t.root.channel}`}
        >
          <span>Open in channel</span>
          <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      )}
      {t && !isTask(t.root) && !t.root.deleted && viewer.may('label', t.root.channel) && (
        <Ask
          label={<ListTodo size={15} strokeWidth={1.75} />}
          className="tool"
          title="Make this thread a task"
          submit="Make it a task"
          note="You own it, and agents claim it."
          fields={[
            { name: 'needs', placeholder: 'Needs: task IDs it waits for (optional)' },
            { name: 'for', placeholder: 'For one of your profiles (optional)', items: profilesOf(state, viewer.principal) },
          ]}
          onSubmit={(values) => void board.makeTask(id, { needs: taskIds(values.needs ?? ''), for: values.for ? actorFor(viewer.principal, values.for) : null })}
        />
      )}
      {t && (!t.root.deleted || pinned) && (
        <button type="button" className={pinned ? 'tool thread-pin on' : 'tool thread-pin'}
          title={pinned ? 'Unpin thread' : 'Pin thread to your sidebar'}
          aria-label={pinned ? 'Unpin thread' : 'Pin thread to your sidebar'}
          onKeyDown={event => { if (event.key === ' ') event.stopPropagation() }}
          onClick={() => board.pinThread({ thread: t.root.id, channel: t.root.channel }, !pinned)}>
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
          <span>{pinned ? 'Unpin' : 'Pin for me'}</span>
        </button>
      )}
      {t && <CopyMenu to={{ channel: t.root.channel, thread: t.root.id }} />}
      {t && <FollowToggle what={{ thread: id }} state={state} />}
      {props.one === undefined && (
        <button className="tool" title="Close (Esc)" onClick={() => navigate(here({ thread: null, params:{closed:props.preview !== undefined ? '1' : null,message:null} }))}>
          <X size={15} strokeWidth={1.75} />
        </button>
      )}
    </Header>
  )
  return (
    <>
      <Feed startAtTop loading={!loaded} scope={`thread:${id}`} target={props.target} first={id} last={`${t?.replies.at(-1)?.id ?? id}+${t?.pending.length ?? 0}`}>
        {t && <div ref={heading} className="thread-heading">
          <ThreadTitle key={id} title={title} />
        </div>}
        {t && isTask(t.root) ? (
          <TaskCard key={t.root.id} root={t.root} state={state} viewer={viewer} header={header}>
            <ThreadLabels root={t.root} />
          </TaskCard>
        ) : <>
          <div className="thread-bar">{header}</div>
          {t && <div className="thread-labels"><ThreadLabels root={t.root} /></div>}
        </>}
        {(synced.length > 0 || scheduled.length > 0) && (
          <dl className="facts thread-facts" {...nativeMenu}>
            {synced.length > 0 && (
              <>
                <dt>Synced</dt>
                <dd className="copies">
                  {synced.map((copy) => (
                    <span key={copy.target}>
                      {copy.url ? (
                        <a href={copy.url} target="_blank" rel="noreferrer" className="text-link">
                          {copy.target}
                        </a>
                      ) : (
                        copy.target
                      )}
                      {copy.undelivered && <span className="error-text"> didn't arrive: {copy.undelivered}</span>}
                    </span>
                  ))}
                </dd>
              </>
            )}
            {scheduled.map((schedule) => (
              <div key={schedule.id} className="fact">
                <dt>Later</dt>
                <dd className="later">
                  <span className="later-text" title={schedule.text}>
                    {schedule.next ? until(schedule.next, props.now) : ''} · {cadence(schedule)} · {firstLine(schedule.text)}
                  </span>
                  {(schedule.by.principal === viewer.principal || viewer.may('manage', schedule.channel)) && (
                    <button className="clear" onClick={() => void board.cancelSchedule(schedule.id)}>
                      Cancel
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!t ? (
          <p className="empty">{board.threadHidden(id) ? 'This thread is in a hidden channel.' : missing ? 'No such thread' : 'Loading…'}</p>
        ) : (
          <>
            <Messages messages={[t.root]} now={props.now} options={{ ...options, labelsInHeading: true }} newFrom={newFrom} />
            {/* The first reply's line is this one. */}
            <Divider fresh={newFrom !== null && newFrom === t.replies[0]?.id}>{t.replies.length === 1 ? '1 reply' : `${t.replies.length} replies`}</Divider>
            <Messages messages={t.replies} now={props.now} options={options} after={t.root} newFrom={newFrom === t.replies[0]?.id ? null : newFrom} />
            <Pendings posts={t.pending} me={state.me!} after={t.replies.at(-1)} />
          </>
        )}
      </Feed>
      {/* Always there, a line tall, so who starts and stops typing never moves what's being read. */}
      {t && (
        <p className="typing-line" aria-live="polite">
          {typingLine(state, id)}
        </p>
      )}
      {t && (
        <Composer
          scope={`thread:${id}`}
          role="thread"
          placeholder="Reply to thread…"
          known={props.known}
          people={mentionables(state)}
          // The inbox's item is acted on by keys, which a field with focus would take: typing starts the reply.
          unfocused
          onSend={({ text, noSync, labels, files, later }) => void board.send({ channel: t.root.channel, re: id, text, noSync, labels, files, ...(later ? { later } : {}) })}
          onTyping={() => board.typing(id)}
          onEditLast={() => {
            const mine = lastOwn([t.root, ...t.replies], state.me!.actor)
            if (mine) setEditing(mine.id)
          }}
        />
      )}
    </>
  )
}
