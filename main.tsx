import { board } from '@vercel/board'
import { createRoot } from 'react-dom/client'
import { createHttp } from 'inspector-transport'
import { App } from './inspector/App.tsx'
import foundation from './inspector/style.css'
import palette from './inspector/palette.css'
import desktop from './inspector/desktop.css'
import sans from './node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2'
import mono from './node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2'
import { initializeTheme } from './inspector/theme.ts'
import { initializePreferences } from './inspector/preferences.ts'
import geist from './inspector/geist.css'

// Keep the inspector self-contained under Board's default-src 'none' policy.
for (const [name, data] of [['Geist', sans], ['Geist Mono', mono]] as const) {
  const face = new FontFace(name, data.buffer, { weight: '100 900', display: 'swap' })
  document.fonts.add(face)
  void face.load().catch(() => console.warn('Using fallback for ' + name))
}
const style = document.createElement('style')
style.textContent = [palette, foundation, geist, desktop].join('\n')
document.head.append(style)

// The native inspector serves this page and authenticates its same-origin proxy.
const meta = (name: string) => document.querySelector<HTMLMetaElement>('meta[name="inspect-' + name + '"]')?.content ?? ''
const base = meta('base')
if (!base && meta('named') !== '1') await initializePreferences(meta('token'))
initializeTheme()
const team = board({
  backend: createHttp(location.origin + base + '/board', {
    fetch(input, init) {
      const headers = new Headers(init?.headers)
      headers.set('x-inspect-token', meta('token'))
      return fetch(input, { ...init, headers })
    },
  }, null),
})
createRoot(document.getElementById('root')!).render(<App team={team} base={base} shared={meta('named') === '1'} />)
