import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { themes, themeOf } from './inspector/theme.ts'
import { breakdown, colors, states } from './inspector/states.ts'
import { initialState, moves, stateNow } from './inspector/store.ts'
import { DEEPEST, groupsOver, held, nest } from './inspector/nest.ts'

test('All seven task states contribute to the chart, four to the open count', () => {
  const { active, total, counts, background } = breakdown([...states, 'ready', 'claimed'])
  assert.equal(active, 6)
  assert.equal(total, 9)
  assert.deepEqual(counts, { waiting: 1, ready: 2, claimed: 2, blocked: 1, completed: 1, failed: 1, canceled: 1 })
  assert.match(background, /^conic-gradient\(.*360deg\)$/)
  assert.equal(breakdown([]).total, 0)
  assert.doesNotMatch(breakdown([]).background, /NaN|gradient/)
})
test('A lapsed claim counts as ready', () => {
  const task = { state:'claimed', claim: {until:new Date(5000).toISOString()} }
  assert.equal(stateNow(task, 4999), 'claimed')
  assert.equal(stateNow(task, 5000), 'ready')
})
test('Owner actions respect the current state and permissions', () => {
  const viewer = {principal:'person',actor:'person', profile:null, may:permission => permission === 'post'}
  const actions = (state, owner = 'person') => moves(initialState, {channel:'test',id:'1',task:{owner,state,claim:null}}, viewer, 0)
  assert.equal(actions('claimed').hold, false)
  assert.equal(actions('claimed').assign, true)
  assert.equal(actions('blocked').unblock, true)
  assert.equal(actions('failed').reopen, true)
  assert.equal(actions('ready','another').assign, false)
  assert.equal(actions('completed').cancel, false)
})
test('Channel groups keep every nested path', () => {
  const paths = Array.from({length:500}, (_, i) => 'team/' + i%12 + '/channel-' + i)
  assert.deepEqual(nest(paths).flatMap(held).sort(), paths.sort())
})
test('A channel is its own parent row and folded counts include each path once', () => {
  const paths = ['project/work/dev', 'project/intake', 'project', 'project/work', 'project/decisions']
  const tree = nest(paths)
  assert.deepEqual(tree, nest([...paths].reverse()))
  assert.equal(tree.length, 1)
  const parent = tree[0]
  assert.equal(parent.channel, true)
  assert.deepEqual(parent.groups.map(child => child.label), ['decisions', 'intake', 'work'])
  assert.equal(parent.groups[2].groups[0].label, 'dev')
  assert.deepEqual(held(parent).sort(), paths.sort())
  assert.deepEqual(groupsOver('project/work/dev'), ['project/work/dev', 'project/work', 'project'])
})

test('Implicit folders compress without swallowing a real channel', () => {
  const [folder] = nest(['org/team/web', 'org/team/web/docs'])
  assert.equal(folder.channel, false)
  assert.equal(folder.label, 'org/team')
  assert.equal(folder.groups[0].label, 'web')
  assert.equal(folder.groups[0].channel, true)
  assert.deepEqual(held(folder), ['org/team/web', 'org/team/web/docs'])
})

test('A very deep suffix stays addressable without unbounded nesting', () => {
  const path = Array(1000).fill('part').join('/')
  const paths = [path, path + '/more']
  assert.equal(groupsOver(path).length, DEEPEST + 1)
  assert.deepEqual(nest(paths).flatMap(held), paths)
})

import { focusAt, focusFilter, focusLink, inputRequested, views } from './inspector/focus.ts'
import { taskMatches } from './inspector/store.ts'

test('Sidebar and Quick Find use the same native task URLs', () => {
  const principal = 'team:user:a+b'
  for (const view of views) {
    const params = new URLSearchParams(focusLink(view, principal).split('?')[1])
    params.set('thread', '42')
    assert.equal(focusAt(params, principal), view)
    params.set('label', 'anything')
    assert.equal(focusAt(params, principal), undefined)
  }
  assert.equal(focusAt(new URLSearchParams('state=blocked&owner=someone'), principal), undefined)
})

test('Needs attention starts with all blocked tasks I own, across channels', () => {
  const filter = focusFilter(views[0], 'me')
  const row = { channel: 'a', labels: {}, task: {owner:'me', state:'blocked', blocked:{kind:null,reason:'Parked'}} }
  assert.equal(taskMatches(row, filter, 100), true)
  row.channel = 'b'
  row.task.blocked = {kind:'custom',reason:'Any reason'}
  assert.equal(taskMatches(row, filter, 100), true)
  row.labels.for = 'owner'
  row.task.owner = 'other'
  assert.equal(taskMatches(row, filter, 100), false)
  row.task.owner = 'me'
  row.task.state = 'waiting'
  assert.equal(taskMatches(row, filter, 100), false)
  row.task.state = 'blocked'
  row.deleted = true
  assert.equal(taskMatches(row, filter, 100), false)
})

test('Requires my input checks the hold on an owned blocked task, never the text, labels or assignee', () => {
  const row = { text:'Please approve', labels:{for:'owner', kind:'needs_input'}, task:{
    owner:'me', for:'me+agent', state:'blocked', blocked:{kind:null,reason:'approval needed'}
  }}
  for (const kind of [null, 'custom', 'parked', 'needs_input_later']) {
    row.task.blocked.kind = kind
    assert.equal(inputRequested(row, 'me'), false)
  }
  for (const kind of ['needs_input', 'awaiting_approval', 'edited']) {
    row.task.blocked.kind = kind
    assert.equal(inputRequested(row, 'me'), true)
    assert.equal(inputRequested(row, 'other'), false)
  }
  row.task.state = 'ready'
  assert.equal(inputRequested(row, 'me'), false)
  const params = new URLSearchParams('state=blocked&owner=me&attention=input&thread=4')
  assert.equal(focusAt(params, 'me')?.name, 'Needs attention')
})

test('In progress requires an active claim on my task. Logbook covers completed tasks.', () => {
  const progress = focusFilter(views[1], 'me')
  const logbook = focusFilter(views[2], 'me')
  const row = { task:{ state:'claimed', owner:'me', claim:{actor:'someone', until:new Date(5000).toISOString()} } }
  assert.equal(taskMatches(row, progress, 4999), true)
  assert.equal(taskMatches(row, progress, 5000), false)
  row.task.owner = 'other'
  assert.equal(taskMatches(row, progress, 4999), false)
  assert.equal(taskMatches(row, logbook, 4999), false)
  row.task.state = 'completed'
  assert.equal(taskMatches(row, logbook, 5000), true)
})

import { loadByPlace, scopes } from './inspector/task-pages.ts'

test('Wide lists split into disjoint Board scopes of at most 50 channels', () => {
  const channels = ['team','design','empty', ...Array.from({length:135}, (_,i) => 'team/group-' + i%3 + '/c-' + i)]
  const parts = scopes(channels)
  assert.equal(parts.length, 6)
  const rows = parts.flatMap(part => {
    const selected = channels.filter(c => part.endsWith('/') ? c.startsWith(part) || c === part.slice(0,-1) : c === part)
    assert.ok(selected.length <= 50)
    return selected
  })
  assert.deepEqual(rows.sort(), channels.sort())
})

test('Wide views preserve ownership, page each scope and report incomplete reads', async () => {
  const filter = focusFilter(views[0], 'me')
  const calls = []
  const failed = await loadByPlace(['a','b','c'], filter, async (query, cursor) => {
    assert.deepEqual(query, {...filter,channel:query.channel})
    calls.push(query.channel + (cursor || ''))
    if (query.channel === 'b') return {refused:'not accessible', tooWide:false}
    return {cursor:'2',more:!cursor}
  }, () => true)
  assert.equal(failed, 1)
  assert.deepEqual(calls.sort(), ['a','a2','b','c','c2'])
})

test('Leaving a view stops new requests. Repeated cursors cannot loop.', async () => {
  const filter = focusFilter(views[0], 'me')
  let calls = 0
  const read = async () => {calls++; return {cursor:'same',more:true}}
  await loadByPlace(['a','b'], filter, read, () => false)
  assert.equal(calls, 0)
  assert.equal(await loadByPlace(['a'], filter, read, () => true), 1)
  assert.equal(calls, 2)
})

test('Appearance follows the system by default and accepts only the supported overrides', () => {
  for (const preference of themes) assert.equal(themeOf(preference), preference)
  for (const invalid of [null, '', 'auto', 'DARK']) assert.equal(themeOf(invalid), 'system')
})

test('The pie and list share a theme token for each native task state', () => {
  for (const state of states) {
    assert.equal(colors[state], 'var(--state-' + state + ')')
    assert.equal(breakdown([state]).background, 'conic-gradient(' + colors[state] + ' 0deg 360deg)')
  }
  assert.equal(breakdown([]).background, 'var(--shade-hover)')
})

test('UI colors come from the local Geist palette', () => {
  const dir = new URL('./inspector/', import.meta.url)
  const read = file => readFileSync(new URL(file, dir), 'utf8')
  const palette = read('palette.css')
  for (const file of readdirSync(dir).filter(f => /\.(css|tsx)$/.test(f) && f !== 'palette.css')) {
    const source = read(file)
    assert.doesNotMatch(source, /#[a-f0-9]{3,8}\b|\b(?:rgba?|hsla?|oklch|color-mix)\(/i, file)
    for (const [token] of source.matchAll(/--ds-[a-z0-9-]+/g)) {
      assert.ok(palette.includes(token + ':'), 'Missing ' + token)
    }
  }
})

import { hidden, prefixesFrom, visibleState } from './inspector/visibility.ts'
import { inboxRows, itemKey, nextUnread, unreadIn, tasks, recent } from './inspector/store.ts'

test('Prefixes match literal path starts, accept pasted # names, and ignore empty entries', () => {
  const rules = prefixesFrom(JSON.stringify(['#Build-', 'build-', ' Test/ ', '#', null, 'a.b']))
  assert.deepEqual(rules, ['build-', 'test/', 'a.b'])
  for (const path of ['BUILD-32', '#build-45', 'Test/sub/abc', 'a.b']) assert.ok(hidden(path, rules))
  for (const path of ['test', 'another/test/sub', 'pre-build-32', 'axb', 'constructor']) assert.ok(!hidden(path, rules))
  for (const value of [null, 'invalid', '{}']) assert.deepEqual(prefixesFrom(value), [])
})

test('Hiding applies to cached and live rows without mutating Board data or unread status', () => {
  const paths = ['test-1', 'public', 'test-2/sub']
  const records = factory => Object.fromEntries(paths.map((path,i) => [path, factory(path,i)]))
  const messages = records((channel, i) => ({
    id: channel, channel, re: null, text: channel, createdAt: new Date(i).toISOString(), by: {actor:'me'},
    labels: {}, task: { state: 'blocked', owner: 'me' }
  }))
  const items = paths.map(path => ({reader:'me',thread:path,message:null,first:messages[path],unread:1,snoozed:null,at:messages[path].createdAt}))
  const raw = {
    ...initialState, channels: records(path => ({path})), listings: records(() => null), messages,
    pending: paths.map(channel => ({channel})),
    schedules: {is:'here',items:paths.map(channel => ({channel}))},
    syncs: paths.map(channel => ({channel})),
    watchers: {is:'here',items:[{watch:records(path => ({tail:path+' --all'})),sync:[]}]},
    inbox:{...initialState.inbox,reader:'me',items:Object.fromEntries(items.map(i=>[itemKey(i),i])),unseen:10,
      follows:Object.fromEntries(paths.map(channel => ['#'+channel, {channel}]))}
  }
  assert.equal(visibleState(raw),raw)
  const state = visibleState({...raw,hiddenPrefixes:['test-']})
  for (const group of [state.channels,state.messages,state.listings,state.watchers.items[0].watch])
    assert.deepEqual(Object.keys(group), ['public'])
  for (const rows of [state.pending,state.schedules.items,state.syncs,recent(state),tasks(state,focusFilter(views[0],'me'),10)])
    assert.deepEqual(rows.map(i=>i.channel), ['public'])
  assert.deepEqual(Object.keys(state.inbox.follows), ['#public'])
  for (const list of ['all','unread']) assert.deepEqual(inboxRows(state,list,10),[items[1]])
  assert.equal(unreadIn(state,10).total,1)
  assert.equal(nextUnread(state,null,10),items[1])
  assert.equal(nextUnread(state,items[1],10),null)
  const live = visibleState({...raw,hiddenPrefixes:['test-'],channels:{...raw.channels,'test-new':{path:'test-new'}}})
  assert.deepEqual(Object.keys(live.channels),['public'])
  assert.equal(unreadIn(raw,10).total,13)
  assert.deepEqual(Object.keys(visibleState({...raw,hiddenPrefixes:[]}).channels),paths)
})
