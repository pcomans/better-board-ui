// Modified for the desktop Board inspector.
import { Badge } from './geist.tsx'
import { BookCheck, ChevronDown, ChevronRight, CircleDot, CirclePause, Inbox, Lock, PanelLeftClose, Pin, PinOff, Plus, Search, Settings } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as board from './board.ts'
import { toast } from './chrome.ts'
import { focusAt, focusFilter, focusLink, views } from './focus.ts'
import { fold, useFolded } from './folds.ts'
import { JUMP_KEYS } from './jump.tsx'
import { Avatar } from './message.tsx'
import { SlackMark, slackOf } from './mirror.tsx'
import { inboxAt, Link, navigate, useLocation, useNow, type Page, type Route } from './nav.tsx'
import { groupsOver, held, nest, type Group } from './nest.ts'
import { mirrorOf, namesOf, shown, tasks, unreadIn, type State, type ThreadPin } from './store.ts'
import { ContextMenuArea, MenuItem } from './ui.tsx'
import { boardWords, shownName, subject } from './words.ts'

function PinnedRow({ pin, state, current }: { pin: ThreadPin; state: State; current: boolean }) {
  const root = shown(state, pin.thread)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!root) void board.pinRoot(pin).catch(() => setFailed(true))
  }, [pin, !!root])
  const title = root ? subject(root, namesOf(state)) : failed ? 'Thread unavailable' : 'Loading…'
  const unpin = 'Unpin ' + title
  return <div className="item pinned-row" data-current={current || undefined}>
    <Link to={pin} className="pinned-link" current={current} title={title + ' · #' + pin.channel}>
      <Pin size={14} aria-hidden="true" />
      <span className="name">{title}<small>#{pin.channel}</small></span>
    </Link>
    <button className="tool" title={unpin} aria-label={unpin}
      onKeyDown={event => { if (event.key === ' ') event.stopPropagation() }}
      onClick={() => board.pinThread(pin, false)}><PinOff size={14} /></button>
  </div>
}

// --- sidebar -------------------------------------------------------------------------

export function Sidebar({ state, current, pages = [], onCollapse, onJump }: { state: State; current: Route; pages?: readonly Page[]; onCollapse: () => void; onJump: () => void }) {
  // What's unread is the inbox's to say: the same numbers in every browser.
  const now = useNow()
  const unread = useMemo(() => unreadIn(state, now), [state.inbox, now])
  // Where this browser keeps what you folded on this board.
  const here = state.discovery?.url ?? location.host
  const folded = useFolded(here)
  // Keep nested paths in the same collapsible directory as top-level channels.
  const directory = useMemo<Group>(() => ({
    path: '', label: 'All channels', channel: false, groups: nest(Object.keys(state.channels)),
  }), [state.channels])
  const active = current.view === 'channel' ? current.channel : null
  const followed = Object.keys(state.inbox.follows ?? {}).filter(k => k.startsWith('#') && state.channels[k.slice(1)]).map(k => k.slice(1)).sort()
  const activeInFollowing = !!active && followed.includes(active) && !folded.includes('@followed')
  const channels = useRef<HTMLDivElement>(null)
  useEffect(() => {
    channels.current?.querySelector('.channel[data-current]')?.scrollIntoView({block:'nearest'})
  }, [active, activeInFollowing, Boolean(active && state.channels[active])])
  // How many of the items that reached you in a channel are unread, and nothing else: a number beside a channel is what waits there, never how much it holds.
  const waits = (path: string) => unread.channels.get(path) ?? 0
  const { params, thread } = useLocation()
  const pins = state.pins.filter(pin => Object.hasOwn(state.channels, pin.channel))
  const pinsShut = folded.includes('@pins')
  const me = state.me!
  const activeView = current.view === 'tasks' ? focusAt(params, me.principal) : undefined
  const needs = useMemo(() => tasks(state, focusFilter(views[0], me.principal), Date.now()).length,
    [state.messages, state.ops, me.principal])
  const where = boardWords(state.discovery)
  const [adding, setAdding] = useState(false)
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast(`Copied ${text}`))
  const row = ({ path, label, groups }: Group, following: boolean, shut: boolean, news: number) => {
    const mirror = mirrorOf(state, path)
    const selected = path === active && following === activeInFollowing
    const letters = Array.from(label)
    const toggle = (shut ? 'Expand' : 'Collapse') + ' subchannels of #' + path
    return (
      <ContextMenuArea
        menu={
          <>
            <MenuItem onClick={() => copy(path)}>Copy name</MenuItem>
            <MenuItem onClick={() => copy(`vb read ${path}`)}>Copy vb read command</MenuItem>
          </>
        }
      >
        <div className={`item channel${news > 0 ? ' unread' : ''}`} data-current={selected || undefined}>
          <Link to={`/c/${path}`} className="link" current={selected} title={path} label={'#' + path}>
            <span className="hash">#</span>
            <span className="name channel-name">
              <span>{letters.slice(0, -5).join('')}</span><span>{letters.slice(-5).join('')}</span>
            </span>
            {mirror?.state === 'active' && (
              <span className="mirrored" title={`Mirrored in ${slackOf(mirror)}`}>
                <SlackMark size={11} />
              </span>
            )}
          </Link>
          {news > 0 && (
            <Badge title={`${news} unread in your inbox`}>
              {news}
            </Badge>
          )}
          {groups.length > 0 && (
            <button
              className="fold"
              type="button"
              aria-expanded={!shut}
              aria-label={toggle}
              title={toggle}
              // Keep Space on the button instead of triggering type-to-focus.
              onKeyDown={event => { if (event.key === ' ') event.stopPropagation() }}
              onClick={() => fold(here, [path], !shut)}
            >
              {shut ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>
      </ContextMenuArea>
    )
  }
  const group = (one: Group, following = false): ReactNode => {
    const shut = one.groups.length > 0 && folded.includes(one.path)
    const under = shut ? held(one) : []
    const news = shut ? under.reduce((sum, path) => sum + waits(path), 0) : waits(one.path)
    const children = !shut && one.groups.length > 0 && (
      <div className={one.path && one.path !== '@followed' ? 'channel-children' : undefined}>
        {one.groups.map(child => group(child, one.path === '@followed'))}
      </div>
    )
    if (one.channel) {
      return (
        <div key={one.path}>
          {row(one, following, shut, news)}
          {children}
        </div>
      )
    }
    return (
      <section key={one.path} className="group">
        <h2>
          {one.groups.length > 0 ? (
            <button
              type="button"
              className={`group-name${news > 0 ? ' unread' : ''}`}
              aria-expanded={!shut}
              data-here={(shut && active !== null && under.includes(active)) || undefined}
              title={one.path === '@followed' ? undefined : one.path || undefined}
              onClick={() => fold(here, [one.path], !shut)}
            >
              <span className="name">{one.label || 'All channels'}</span>
              {shut ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            </button>
          ) : (
            <span className="group-name">
              <span className="name">{one.label || 'All channels'}</span>
            </span>
          )}
          {shut &&
            (news > 0 ? (
              <Badge title={`${news} unread in your inbox`}>
                {news}
              </Badge>
            ) : (
              <span className="count">{under.length}</span>
            ))}
          {one.path === '' && (
            <button className="tool" title="New channel" onClick={() => setAdding(true)}>
              <Plus size={12} />
            </button>
          )}
        </h2>
        {/* A channel is listed where it was made: the groups you folded over it open for it. */}
        {one.path === '' && adding && <NewChannel onDone={() => setAdding(false)} onMade={(path) => fold(here, ['', ...groupsOver(path).slice(1)], false)} />}
        {children}
      </section>
    )
  }
  return (
    <div className="sidebar-col">
      <div className="brand" title={where.name}>
        <b aria-hidden="true"/>Board
        <button className="tool" title="Hide the sidebar" onClick={onCollapse}><PanelLeftClose size={15}/></button>
      </div>
      <span className={'connection ' + state.live} role="status" title={state.live === 'live' ? 'Receiving live Board updates' : 'Connecting to Board…'}>
        <i aria-hidden="true" />
        {state.live === 'live' ? 'Live' : state.live === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
      </span>
      <button className="quick" title={JUMP_KEYS} onClick={onJump}><Search size={14}/> Quick Find <kbd>{JUMP_KEYS}</kbd></button>
      <nav className="personal-views" aria-label="Personal views">
        {pages.map((page) => (
          <Link key={page.path} to={page.path} className="item view" current={current.view === 'page' && current.page.path === page.path}>
            {page.icon}
            <span className="name">{page.name}</span>
          </Link>
        ))}
        <Link to={inboxAt(pages)} className={`item view${unread.total > 0 ? ' unread' : ''}`} current={current.view === 'inbox'}>
          <Inbox size={15}/>
          <span className="name">Inbox</span>
          {unread.total > 0 && (
            <Badge title={`${unread.total} unread`}>
              {unread.total}
            </Badge>
          )}
        </Link>
        {views.map(view => (
          <Link key={view.state} to={focusLink(view, me.principal)} className={view.state === 'blocked' ? 'item view attention' : 'item view'} current={activeView === view} title={view.description}>
            {view.state === 'blocked' ? <CirclePause size={15}/> :
              view.state === 'claimed' ? <CircleDot size={15}/> : <BookCheck size={15}/>}
            <span className="name">{view.name}</span>
            {view.state === 'blocked' && needs > 0 && (
              <Badge title={state.attentionCounted ? 'Blocked tasks you own' : 'Count so far. Open Needs attention to load all channels.'}>
                {needs}{!state.attentionCounted && '+'}
              </Badge>
            )}
          </Link>
        ))}
      </nav>
      <div className="channel-nav" ref={channels}>
        {pins.length > 0 && <div className="pinned-threads">
          <section className="group" aria-label="Pinned threads">
            <h2>
              <button className="group-name" aria-expanded={!pinsShut} onClick={() => fold(here, ['@pins'], !pinsShut)}>
                <span className="name">Pinned</span>
                {pinsShut ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
              </button>
              {pinsShut && <span className="count">{pins.length}</span>}
            </h2>
            {!pinsShut && pins.map(pin => <PinnedRow key={pin.thread} pin={pin} state={state}
              current={active === pin.channel && thread === pin.thread} />)}
          </section>
        </div>}
        {followed.length > 0 && <div className="following">{group({
          path: '@followed', label: 'Following', channel: false,
          groups: followed.map(path => ({ path, label: path, channel: true, groups: [] })),
        })}</div>}
        <div className="sidebar-scroll">{group(directory)}</div>
      </div>
      <div className="sidebar-foot">
        <Link to="/settings/access" className="item settings" current={current.view === 'settings'}>
          <Settings aria-label="Settings" size={14} />
          <span>Settings</span>
        </Link>
        <div className="identity" title={me.actor}>
          <Avatar name={shownName(me)} url={me.avatar} size={24} /><span>{shownName(me)}</span>
        </div>
      </div>
    </div>
  )
}

/** A channel, made before anything posts to it. Private closes it to everyone but you. */
function NewChannel({ onDone, onMade }: { onDone: () => void; onMade: (path: string) => void }) {
  const [closed, setClosed] = useState(false)
  return (
    <form
      className="new-channel"
      onSubmit={(event) => {
        event.preventDefault()
        const path = new FormData(event.currentTarget).get('path')?.toString().trim().replace(/^#/, '')
        if (!path) return onDone()
        void board.createChannel(path, closed ? { private: true } : {}).then((made) => made && (onMade(path), navigate(`/c/${path}`)))
        onDone()
      }}
      onKeyDown={(event) => event.key === 'Escape' && onDone()}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && onDone()}
    >
      <input name="path" autoFocus placeholder="Name, e.g. incidents" pattern="[a-z0-9][a-z0-9_\-]*(/[a-z0-9][a-z0-9_\-]*)*" title="Lowercase letters, numbers, - and _, with / between parts" spellCheck={false} />
      <button
        type="button"
        className={`tool${closed ? ' on' : ''}`}
        aria-pressed={closed}
        title={closed ? 'Private: only you get in' : 'Make it private'}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setClosed(!closed)}
      >
        <Lock size={12} />
      </button>
    </form>
  )
}
